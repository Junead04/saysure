"""Exotel REST client — ExoPhone number lifecycle (v2_beta) + Call details (v1).

All requests use HTTP basic auth (EXOTEL_API_KEY, EXOTEL_API_TOKEN) via httpx's
``auth=`` parameter against ``https://{EXOTEL_SUBDOMAIN}``.
"""

import asyncio

import httpx
from loguru import logger

from app.config import settings

# ============================================================================
# Endpoint paths verified live against account aixploratechnologies3
# (Singapore cluster, 2026-07-12) — see scratchpad/exotel-api-verified.md.
#
# VERIFIED: search (type is a PATH segment, region filter is ?InRegion=<state
# code> — a "Region" query param is silently ignored; response is a BARE JSON
# array of snake_case objects), owned-number listing, VoiceUrl-based flow
# assignment shape (live numbers carry exactly this URL format).
# STILL UNVERIFIED (cost money / destructive): buy and release — parsing stays
# defensive; confirm on the first real purchase.
# ============================================================================
EXOPHONES_SEARCH_PATH = (
    "/v2_beta/Accounts/{account_sid}/AvailablePhoneNumbers/IN/{number_type}.json"
)
EXOPHONES_SEARCH_REGION_PARAM = "InRegion"  # state code filter, e.g. "KA", "MH"
EXOPHONES_BUY_PATH = "/v2_beta/Accounts/{account_sid}/IncomingPhoneNumbers.json"
EXOPHONES_BUY_NUMBER_PARAM = "PhoneNumber"
# Number update/delete use the v2_beta resource (LIVE-VERIFIED: the v1 PUT
# fails with "No tenant given"; v2_beta PUT returns the updated number).
# Assignment to an App Bazaar flow = pointing VoiceUrl at Exotel's hosted
# exoml renderer. No .json suffix on this resource.
EXOPHONES_NUMBER_PATH = "/v2_beta/Accounts/{account_sid}/IncomingPhoneNumbers/{number_sid}"
EXOPHONES_ASSIGN_PARAM = "VoiceUrl"
EXOML_APP_URL = "https://my.exotel.com/{account_sid}/exoml/start_voice/{app_id}"

# v1 Call details — stable API: parse json["Call"]["RecordingUrl"] defensively.
CALL_DETAILS_PATH = "/v1/Accounts/{account_sid}/Calls/{call_sid}.json"


def _base_url() -> str:
    return f"https://{settings.EXOTEL_SUBDOMAIN}"


def _auth() -> tuple[str, str]:
    return (settings.EXOTEL_API_KEY, settings.EXOTEL_API_TOKEN)


def _error_detail(resp: httpx.Response, default: str) -> str:
    """Pull a human-readable message out of an Exotel error response."""
    try:
        body = resp.json()
    except ValueError:
        return default
    if isinstance(body, dict):
        exc = body.get("RestException")
        if isinstance(exc, dict) and exc.get("Message"):
            return str(exc["Message"])
        for key in ("Message", "message", "detail", "error"):
            if body.get(key):
                return str(body[key])
    return default


def _first_value(item: dict, keys: tuple[str, ...]) -> str | None:
    """Return the first present key's value as a string, else None."""
    for key in keys:
        value = item.get(key)
        if value is not None:
            return str(value)
    return None


async def search_available(
    number_type: str = "Landline", region: str | None = None
) -> list[dict]:
    """Search Exotel for available Indian ExoPhones.

    Returns dicts with phone_number / region / upfront_cost / monthly_cost
    (costs are INR strings, or None when Exotel omits them).
    """
    params = {}
    if region:
        params[EXOPHONES_SEARCH_REGION_PARAM] = region

    url = _base_url() + EXOPHONES_SEARCH_PATH.format(
        account_sid=settings.EXOTEL_ACCOUNT_SID, number_type=number_type
    )
    async with httpx.AsyncClient(auth=_auth(), timeout=15.0) as client:
        resp = await client.get(url, params=params)

    if resp.status_code != 200:
        raise ExotelError(resp.status_code, _error_detail(resp, "Exotel number search failed"))

    try:
        body = resp.json()
    except ValueError:
        logger.error(f"Non-JSON Exotel search response: {resp.text[:500]}")
        raise ExotelError(502, "Invalid response from Exotel number search API")

    items = None
    if isinstance(body, dict):
        for key in ("AvailablePhoneNumbers", "available_phone_numbers", "PhoneNumbers", "phone_numbers"):
            if isinstance(body.get(key), list):
                items = body[key]
                break
    elif isinstance(body, list):
        items = body
    if items is None:
        logger.error(f"Unexpected Exotel search response shape: {body!r}")
        return []

    results = []
    for item in items:
        if not isinstance(item, dict):
            logger.error(f"Unexpected Exotel search item shape: {item!r}")
            continue
        phone_number = _first_value(item, ("PhoneNumber", "phone_number", "Number", "number"))
        if not phone_number:
            logger.error(f"Exotel search item missing phone number: {item!r}")
            continue
        results.append(
            {
                "phone_number": phone_number,
                "region": _first_value(item, ("Region", "region", "Circle", "circle")),
                "upfront_cost": _first_value(
                    item, ("OneTimePrice", "SetupPrice", "one_time_price", "setup_price")
                ),
                "monthly_cost": _first_value(
                    item, ("RentalPrice", "MonthlyPrice", "rental_price", "monthly_price")
                ),
            }
        )
    return results


async def purchase_number(phone_number: str) -> str | None:
    """Buy an ExoPhone. Returns its SID (None if the response omits it).

    Raises ExotelError when the purchase itself fails.
    """
    url = _base_url() + EXOPHONES_BUY_PATH.format(account_sid=settings.EXOTEL_ACCOUNT_SID)
    async with httpx.AsyncClient(auth=_auth(), timeout=30.0) as client:
        resp = await client.post(url, data={EXOPHONES_BUY_NUMBER_PARAM: phone_number})

    if resp.status_code not in (200, 201):
        raise ExotelError(
            resp.status_code, _error_detail(resp, "Failed to purchase number")
        )

    try:
        body = resp.json()
    except ValueError:
        logger.error(f"Non-JSON Exotel purchase response: {resp.text[:500]}")
        return None

    obj = body if isinstance(body, dict) else {}
    for key in ("IncomingPhoneNumber", "incoming_phone_number", "ExoPhone", "exophone"):
        if isinstance(obj.get(key), dict):
            obj = obj[key]
            break
    sid = _first_value(obj, ("Sid", "sid", "SID", "Id", "id"))
    if not sid:
        logger.error(f"Exotel purchase response missing ExoPhone SID: {body!r}")
    return sid


async def assign_app_in_background(number_sid: str | None) -> None:
    """Point a purchased ExoPhone at the shared App Bazaar flow (EXOTEL_APP_ID).

    Retries with 30s delays to allow number provisioning (3 attempts total).
    """
    if not number_sid:
        logger.error("Cannot assign Exotel app: missing ExoPhone SID")
        return
    if not settings.EXOTEL_APP_ID:
        logger.error("Cannot assign Exotel app: EXOTEL_APP_ID is not configured")
        return

    url = _base_url() + EXOPHONES_NUMBER_PATH.format(
        account_sid=settings.EXOTEL_ACCOUNT_SID, number_sid=number_sid
    )
    voice_url = EXOML_APP_URL.format(
        account_sid=settings.EXOTEL_ACCOUNT_SID, app_id=settings.EXOTEL_APP_ID
    )
    for attempt in range(3):
        if attempt > 0:
            await asyncio.sleep(30)
        try:
            async with httpx.AsyncClient(auth=_auth(), timeout=15.0) as client:
                resp = await client.put(url, data={EXOPHONES_ASSIGN_PARAM: voice_url})
            if resp.status_code in (200, 201):
                logger.info(f"Assigned ExoPhone {number_sid} to app {settings.EXOTEL_APP_ID}")
                return
            elif resp.status_code == 404 and attempt < 2:
                logger.info(f"ExoPhone not provisioned yet, retrying ({attempt + 1}/3)...")
            else:
                logger.warning(f"Exotel app assign failed: {resp.status_code} {resp.text}")
                return
        except Exception as e:
            logger.warning(f"Exotel app assign error: {e}")
            return


async def release_number(number_sid: str) -> bool:
    """Release an ExoPhone back to Exotel. Returns True on success; never raises."""
    url = _base_url() + EXOPHONES_NUMBER_PATH.format(
        account_sid=settings.EXOTEL_ACCOUNT_SID, number_sid=number_sid
    )
    try:
        async with httpx.AsyncClient(auth=_auth(), timeout=15.0) as client:
            resp = await client.delete(url)
        if resp.status_code in (200, 204):
            return True
        logger.warning(f"Exotel number release failed: {resp.status_code} {resp.text}")
        return False
    except Exception as e:
        logger.error(f"Error releasing ExoPhone {number_sid}: {e}")
        return False


async def get_call_details(call_sid: str) -> dict:
    """Fetch v1 Call details. Returns the "Call" object dict ({} if malformed).

    Raises ExotelError on API failure.
    """
    url = _base_url() + CALL_DETAILS_PATH.format(
        account_sid=settings.EXOTEL_ACCOUNT_SID, call_sid=call_sid
    )
    async with httpx.AsyncClient(auth=_auth(), timeout=15.0) as client:
        resp = await client.get(url)

    if resp.status_code != 200:
        raise ExotelError(
            resp.status_code, _error_detail(resp, "Failed to fetch call details")
        )

    try:
        body = resp.json()
    except ValueError:
        logger.error(f"Non-JSON Exotel call details response: {resp.text[:500]}")
        raise ExotelError(502, "Invalid response from Exotel call details API")

    call = body.get("Call") if isinstance(body, dict) else None
    if not isinstance(call, dict):
        logger.error(f"Unexpected Exotel call details shape: {body!r}")
        return {}
    return call


class ExotelError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
