from datetime import datetime, timezone

import httpx
from loguru import logger

from pipecat.adapters.schemas.function_schema import FunctionSchema
from pipecat.frames.frames import EndTaskFrame
from pipecat.processors.frame_processor import FrameDirection
from pipecat.services.llm_service import FunctionCallParams

from config import settings
import services.db as db

# Exotel Connect API — dials From first, then bridges To when From picks up.
_CONNECT_URL = "https://{subdomain}/v1/Accounts/{account_sid}/Calls/connect.json"


async def _exotel_connect(from_number: str, to_number: str, caller_id: str) -> bool:
    """Initiate an Exotel outbound bridged call. Returns True on success."""
    url = _CONNECT_URL.format(
        subdomain=settings.EXOTEL_SUBDOMAIN,
        account_sid=settings.EXOTEL_ACCOUNT_SID,
    )
    payload = {
        "From": from_number,
        "To": to_number,
        "CallerId": caller_id,
        "TimeLimit": "3600",
        "TimeOut": "30",
    }
    auth = (settings.EXOTEL_API_KEY, settings.EXOTEL_API_TOKEN)
    async with httpx.AsyncClient(auth=auth, timeout=15.0) as client:
        resp = await client.post(url, data=payload)
    if resp.status_code not in (200, 201):
        logger.warning(f"Exotel connect call failed: {resp.status_code} {resp.text[:200]}")
        return False
    return True


def make_telephony_tools(
    caller_number: str,
    called_number: str,
    tenant_id: str,
    agent_id: str,
):
    """Create transfer_call and schedule_callback closures bound to this call's context."""

    async def transfer_call(params: FunctionCallParams):
        to_number = params.arguments["to_number"].strip()
        reason = params.arguments.get("reason", "")

        logger.info(f"Transferring {caller_number} → {to_number}  reason={reason!r}")

        try:
            # Exotel dials the agent (to_number) first; when they pick up, bridges the caller.
            success = await _exotel_connect(
                from_number=to_number,
                to_number=caller_number,
                caller_id=called_number,
            )
        except Exception as e:
            logger.error(f"transfer_call error: {e}")
            success = False

        if not success:
            await params.result_callback({
                "success": False,
                "error": "Could not initiate the transfer. Please try again or give the caller the direct number.",
            })
            return

        await params.result_callback({"success": True, "message": f"Transfer initiated to {to_number}."})
        # End the bot session so Exotel drops the voicebot leg; the Connect call bridges the parties.
        await params.llm.push_frame(EndTaskFrame(), FrameDirection.UPSTREAM)

    async def schedule_callback(params: FunctionCallParams):
        scheduled_at_str = params.arguments["scheduled_at"].strip()
        notes = params.arguments.get("notes", "")

        try:
            scheduled_at = datetime.fromisoformat(scheduled_at_str)
            if scheduled_at.tzinfo is None:
                scheduled_at = scheduled_at.replace(tzinfo=timezone.utc)
        except ValueError:
            await params.result_callback({
                "success": False,
                "error": "Invalid datetime. Use ISO 8601 with offset, e.g. 2026-11-26T15:30:00+05:30",
            })
            return

        if scheduled_at <= datetime.now(timezone.utc):
            await params.result_callback({
                "success": False,
                "error": "Scheduled time must be in the future.",
            })
            return

        try:
            callback_id = await db.save_scheduled_callback(
                tenant_id=tenant_id,
                agent_id=agent_id,
                caller_number=caller_number,
                called_number=called_number,
                scheduled_at=scheduled_at,
                notes=notes,
            )
            logger.info(f"Callback scheduled id={callback_id} at={scheduled_at} for={caller_number}")
        except Exception as e:
            logger.error(f"Failed to save callback: {e}")
            await params.result_callback({
                "success": False,
                "error": "Could not save the callback. Please try again.",
            })
            return

        local_time = scheduled_at.strftime("%A, %B %d at %H:%M")
        await params.result_callback({
            "success": True,
            "message": f"Callback scheduled for {local_time}. We will call {caller_number} back then.",
        })

    return transfer_call, schedule_callback


def get_telephony_tool_schemas() -> list[FunctionSchema]:
    return [
        FunctionSchema(
            name="transfer_call",
            description=(
                "Transfer the caller to a human agent or another phone number. "
                "Use when the caller asks to speak to a human, escalate, or be transferred. "
                "Announce the transfer before calling this tool, then stay silent."
            ),
            properties={
                "to_number": {
                    "type": "string",
                    "description": "Destination phone number in E.164 format, e.g. +919876543210",
                },
                "reason": {
                    "type": "string",
                    "description": "Brief reason for the transfer, e.g. 'billing escalation'",
                },
            },
            required=["to_number"],
        ),
        FunctionSchema(
            name="schedule_callback",
            description=(
                "Schedule a callback for the caller at a specific date and time. "
                "Use when the caller asks to be called back later. "
                "Confirm the exact date and time with the caller before calling this tool."
            ),
            properties={
                "scheduled_at": {
                    "type": "string",
                    "description": (
                        "Callback date and time in ISO 8601 format with timezone offset, "
                        "e.g. 2026-11-26T15:30:00+05:30. Must be in the future."
                    ),
                },
                "notes": {
                    "type": "string",
                    "description": "Optional notes about the reason for the callback",
                },
            },
            required=["scheduled_at"],
        ),
    ]
