import asyncio

import httpx
from loguru import logger

import services.db as db
from config import settings

# Exotel v1 Call details endpoint — returns call metadata including
# "RecordingUrl" once Exotel has finished processing the recording.
CALL_DETAILS_URL = "https://{subdomain}/v1/Accounts/{account_sid}/Calls/{call_sid}.json"

# Recording processing on Exotel's side can lag call end by minutes.
# Sleep-then-fetch backoff schedule (seconds) — ~8.5 min total before giving up.
RECORDING_POLL_DELAYS_SECS = (30, 60, 120, 300)


async def fetch_and_store_recording(call_sid: str) -> None:
    """Poll Exotel for the call's RecordingUrl and store it on the call log.

    Fire-and-forget background task launched at call teardown. Gives up with a
    warning after the backoff schedule — the backend keeps a lazy on-demand
    fallback for late recordings.
    """
    url = CALL_DETAILS_URL.format(
        subdomain=settings.EXOTEL_SUBDOMAIN,
        account_sid=settings.EXOTEL_ACCOUNT_SID,
        call_sid=call_sid,
    )
    auth = (settings.EXOTEL_API_KEY, settings.EXOTEL_API_TOKEN)

    for delay in RECORDING_POLL_DELAYS_SECS:
        await asyncio.sleep(delay)
        try:
            async with httpx.AsyncClient(auth=auth) as client:
                resp = await client.get(url, timeout=10.0)
            if resp.status_code != 200:
                logger.warning(
                    f"Exotel call details for {call_sid} returned "
                    f"{resp.status_code}: {resp.text[:200]}"
                )
                continue
            body = resp.json()
        except Exception as e:
            logger.error(f"Error fetching Exotel call details for {call_sid}: {e}")
            continue

        # Parse defensively — response shape is {"Call": {..., "RecordingUrl": ...}}
        call = body.get("Call") if isinstance(body, dict) else None
        recording_url = call.get("RecordingUrl") if isinstance(call, dict) else None
        if recording_url:
            try:
                await db.update_call_recording(call_sid, recording_url)
            except Exception as e:
                # Transient DB failure must not kill the fire-and-forget task —
                # stay on the backoff schedule and try the whole cycle again.
                logger.error(f"Failed to store recording URL for {call_sid}: {e}")
                continue
            logger.info(f"Recording URL stored for call {call_sid}")
            return
        logger.info(f"RecordingUrl not yet available for call {call_sid} — retrying")

    logger.warning(
        f"Gave up fetching RecordingUrl for call {call_sid} after "
        f"{len(RECORDING_POLL_DELAYS_SECS)} attempts"
    )
