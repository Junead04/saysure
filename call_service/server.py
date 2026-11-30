import asyncio
import base64
import sys
from datetime import datetime, timezone

import httpx
import uvicorn
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from pipecat.runner.types import WebSocketRunnerArguments

# ── Logging configuration ────────────────────────────────────────────────────

OUR_MODULES = {
    "bot", "server", "config",
    "tools", "llm", "prompt", "helpers", "services",
}

SUPPRESS_DEBUG_MODULES = {
    "pipecat.pipeline.task",
    "pipecat.pipeline.runner",
    "pipecat.processors.aggregators.llm_response_universal",
    "pipecat.processors.frame_processor",
    "pipecat.adapters.base_llm_adapter",
    "pipecat.adapters.services.gemini_adapter",
}

SUPPRESS_GEMINI_MESSAGES = (
    "Setting tools:",
    "Creating initial response:",
    "Bot stopped speaking based on",
)

INFO_LEVEL = 20


def log_filter(record):
    name = record["name"]
    if name.split(".")[0] in OUR_MODULES:
        return True
    if record["level"].no < INFO_LEVEL:
        if any(name.startswith(m) for m in SUPPRESS_DEBUG_MODULES):
            return False
        if record["message"].startswith(SUPPRESS_GEMINI_MESSAGES):
            return False
    return True


logger.remove()
logger.add(sys.stderr, level="DEBUG", filter=log_filter)

import bot as bot_module
import services.db as db
import services.exotel_api as exotel_api
import services.post_call as post_call
from config import settings
from helpers.encryption import decrypt_value
from helpers.phone import normalize_msisdn
from helpers.snow_lookup import snow_caller_lookup, snow_ticket_history
from pipecat.runner.utils import parse_telephony_websocket

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


_CONNECT_URL = "https://{subdomain}/v1/Accounts/{account_sid}/Calls/connect.json"


async def _fire_callback(cb: dict) -> bool:
    """Make an Exotel outbound call to deliver a scheduled callback."""
    url = _CONNECT_URL.format(
        subdomain=settings.EXOTEL_SUBDOMAIN,
        account_sid=settings.EXOTEL_ACCOUNT_SID,
    )
    # Calls the customer (caller_number); when they pick up, Exotel connects
    # them to the ExoPhone (called_number) which re-enters the voicebot flow.
    payload = {
        "From": cb["caller_number"],
        "To": cb["called_number"],
        "CallerId": cb["called_number"],
        "TimeLimit": "3600",
        "TimeOut": "30",
    }
    auth = (settings.EXOTEL_API_KEY, settings.EXOTEL_API_TOKEN)
    async with httpx.AsyncClient(auth=auth, timeout=15.0) as client:
        resp = await client.post(url, data=payload)
    if resp.status_code not in (200, 201):
        logger.warning(f"Callback call failed for {cb['caller_number']}: {resp.status_code} {resp.text[:200]}")
        return False
    return True


async def _callback_dispatcher():
    """Background task: fires pending scheduled callbacks every 30 seconds."""
    while True:
        await asyncio.sleep(30)
        try:
            pending = await db.get_pending_callbacks()
        except Exception as e:
            logger.error(f"Callback dispatcher: DB fetch failed: {e}")
            continue

        for cb in pending:
            callback_id = str(cb["id"])
            try:
                success = await _fire_callback(cb)
            except Exception as e:
                logger.error(f"Callback dispatch error id={callback_id}: {e}")
                success = False
            try:
                await db.mark_callback_fired(callback_id, success=success)
            except Exception as e:
                logger.error(f"Callback mark-fired error id={callback_id}: {e}")


@app.on_event("startup")
async def startup():
    await db.init_pool()
    import audio_fillers
    voices = await db.get_all_voices()
    if voices:
        await audio_fillers.generate_all(voices)
    asyncio.create_task(_callback_dispatcher())
    logger.info("Call service started")


@app.on_event("shutdown")
async def shutdown():
    await db.close_pool()


# Warmup budget for pre-bot lookups (SNOW caller/ticket history + call history).
# The Exotel Play applet covers this caller-facing gap.
WARMUP_TOTAL_SECS = 5.0
WARMUP_FIRST_STAGE_SECS = 3.0


async def _drain_ws(websocket: WebSocket):
    """Discard inbound WS frames while warmup runs.

    Unlike the old flow (warmup happened in a pre-call HTTP webhook, before
    any WS existed), Exotel's WS is already streaming ~50 media frames per
    second during warmup. Without draining, seconds of stale caller audio
    pile up and flood Gemini's VAD when the pipeline starts, and Exotel may
    drop the unserviced socket.
    """
    try:
        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                break
    except Exception:
        # Socket died mid-warmup — the bot start / teardown path handles it.
        pass


@app.get("/")
async def status():
    return {"status": "running", "service": "utternow-call-service"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()

    # Optional basic-auth gate (header configured on the Exotel Voicebot applet).
    if settings.EXOTEL_WS_AUTH_USER:
        expected = base64.b64encode(
            f"{settings.EXOTEL_WS_AUTH_USER}:{settings.EXOTEL_WS_AUTH_PASSWORD}".encode()
        ).decode()
        header = websocket.headers.get("authorization") or ""
        scheme, _, credentials = header.partition(" ")
        if scheme.lower() != "basic" or credentials.strip() != expected:
            logger.warning("WS rejected: missing or invalid basic auth")
            await websocket.close(code=1008)
            return

    # Parse the Exotel `start` event. The wss URL is static and guessable, so
    # scanner/garbage connections must fail cleanly HERE — before any session
    # state exists — and must never reach the teardown path below. The timeout
    # matters: the parser awaits two messages, and a client that connects but
    # never sends would otherwise park this handler forever.
    try:
        transport_type, call_data = await asyncio.wait_for(
            parse_telephony_websocket(websocket), timeout=10.0
        )
    except Exception as e:
        logger.warning(f"WS rejected: could not parse telephony start event: {e}")
        await websocket.close(code=1008)
        return

    if transport_type != "exotel":
        logger.warning(f"WS rejected: unexpected transport type {transport_type!r}")
        await websocket.close(code=1008)
        return

    call_sid = call_data["call_id"]
    caller = normalize_msisdn(call_data["from"])
    called = normalize_msisdn(call_data["to"])

    logger.info(f"Inbound call: {caller} → {called} (CallSid: {call_sid[:20]}...)")

    config = await db.get_agent_config(called)
    if not config:
        logger.warning(f"No agent configured for number {called}")
        await websocket.close()  # → flow falls through to the Hangup applet
        return

    has_credits = await db.check_credits(str(config["tenant_id"]))
    if not has_credits:
        logger.warning(f"Tenant {str(config['tenant_id'])[:8]}... has no credits — rejecting call")
        await websocket.close()
        return

    snow_creds = None
    if config.get("api_key_encrypted") or (config.get("username_encrypted") and config.get("password_encrypted")):
        try:
            snow_creds = {"instance_url": config["instance_url"]}

            if config.get("username_encrypted") and config.get("password_encrypted"):
                snow_creds["auth_method"] = "basic_auth"
                snow_creds["username"] = decrypt_value(config["username_encrypted"], settings.encryption_key_bytes)
                snow_creds["password"] = decrypt_value(config["password_encrypted"], settings.encryption_key_bytes)
            elif config.get("api_key_encrypted"):
                snow_creds["auth_method"] = "api_key"
                snow_creds["api_key"] = decrypt_value(config["api_key_encrypted"], settings.encryption_key_bytes)
        except Exception as e:
            logger.error(f"Failed to decrypt SNOW creds: {e}")
            snow_creds = None  # discard partial dict — don't pass incomplete creds to bot

    session = {
        "agent_config": config,
        "snow_creds": snow_creds,
        "caller": caller,
        "called": called,
        "call_data": call_data,
        "started_at": datetime.now(timezone.utc),
        "transcript": [],
    }

    logger.info(f"Session created for {call_sid[:20]}... → agent '{config['agent_name']}'")

    session["caller_info"] = None
    session["call_history"] = []
    session["ticket_history"] = []

    # Launch caller lookup + call history in parallel immediately
    call_history_task = asyncio.create_task(db.get_call_history(caller))
    caller_lookup_task = asyncio.create_task(snow_caller_lookup(snow_creds, caller)) if snow_creds else None
    ticket_history_task = None

    # ── Warmup (~5 s cap) — drain inbound frames concurrently (see _drain_ws) ──
    drain_task = asyncio.create_task(_drain_ws(websocket))
    warmup_start = asyncio.get_event_loop().time()
    try:
        # First stage — caller lookup is usually done by then
        first_stage = [t for t in (call_history_task, caller_lookup_task) if t]
        await asyncio.wait(first_stage, timeout=WARMUP_FIRST_STAGE_SECS)

        # If caller lookup finished, launch ticket history right away
        # (gets the remainder of the warmup budget to run)
        if caller_lookup_task and caller_lookup_task.done():
            try:
                session["caller_info"] = caller_lookup_task.result()
            except Exception as e:
                logger.warning(f"Caller lookup failed: {e}")
            caller_sys_id = (session["caller_info"] or {}).get("sys_id")
            if caller_sys_id:
                ticket_history_task = asyncio.create_task(snow_ticket_history(snow_creds, caller_sys_id))

        # Wait out the remainder of the warmup budget
        remaining = WARMUP_TOTAL_SECS - (asyncio.get_event_loop().time() - warmup_start)
        pending = [t for t in (call_history_task, caller_lookup_task, ticket_history_task) if t and not t.done()]
        if pending and remaining > 0:
            await asyncio.wait(pending, timeout=remaining)
    finally:
        # Stop draining just before the bot takes over the socket
        drain_task.cancel()
        try:
            await drain_task
        except asyncio.CancelledError:
            pass

    # Collect caller lookup if it wasn't done at the first-stage checkpoint
    if caller_lookup_task and session["caller_info"] is None:
        try:
            session["caller_info"] = caller_lookup_task.result() if caller_lookup_task.done() else None
        except Exception as e:
            logger.warning(f"Caller lookup failed: {e}")

    if session["caller_info"]:
        logger.info(f"Caller identified: {session['caller_info'].get('name')}")
    elif caller_lookup_task:
        logger.info(f"Caller lookup: no match found for {caller}")

    # Collect call history
    try:
        session["call_history"] = call_history_task.result() if call_history_task.done() else []
        if session["call_history"]:
            logger.info(f"Loaded {len(session['call_history'])} previous calls for {caller}")
    except Exception as e:
        logger.warning(f"Call history fetch failed: {e}")

    # Collect ticket history
    if ticket_history_task is not None:
        try:
            session["ticket_history"] = ticket_history_task.result() if ticket_history_task.done() else []
            if session["ticket_history"]:
                logger.info(f"Loaded {len(session['ticket_history'])} previous tickets for {caller}")
        except Exception as e:
            logger.warning(f"Ticket history fetch failed: {e}")

    # Billing starts post-warmup — duration is measured from ws_connected_at,
    # matching the old semantics where warmup ran pre-WS and was free.
    session["ws_connected_at"] = datetime.now(timezone.utc)

    runner_args = WebSocketRunnerArguments(websocket=websocket)
    runner_args.handle_sigint = False
    runner_args.pipeline_idle_timeout_secs = None

    try:
        await bot_module.bot(runner_args, session)
    except Exception as e:
        logger.error(f"Bot error: {e}")
    finally:
        try:
            ended_at = datetime.now(timezone.utc)
            started_at = session["started_at"]
            ws_connected_at = session.get("ws_connected_at", started_at)
            duration = int((ended_at - ws_connected_at).total_seconds())

            call_log_id = await db.save_call_log(
                tenant_id=str(session["agent_config"]["tenant_id"]),
                agent_id=str(session["agent_config"]["agent_id"]),
                call_sid=call_sid,
                caller_number=session["caller"],
                called_number=session["called"],
                started_at=started_at,
                ended_at=ended_at,
                duration_seconds=duration,
                transcript=session.get("transcript"),
                caller_name=(session.get("caller_info") or {}).get("name") or None,
            )
            logger.info(f"Call log saved for {call_sid[:20]}... ({duration}s)")

            # Fire-and-forget: classify sentiment + store summary in the background.
            # Failure only logs — never blocks call teardown.
            asyncio.create_task(
                post_call.classify_and_store(call_log_id, session.get("transcript"))
            )
        except Exception as e:
            logger.error(f"Failed to save call log: {e}")

        # Fire-and-forget: poll Exotel for the RecordingUrl and store it.
        asyncio.create_task(exotel_api.fetch_and_store_recording(call_sid))


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=7860)
