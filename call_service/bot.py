import asyncio

from loguru import logger

from config import settings

from pipecat.adapters.schemas.function_schema import FunctionSchema
from pipecat.adapters.schemas.tools_schema import ToolsSchema
from pipecat.frames.frames import EndTaskFrame, LLMRunFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.runner import PipelineRunner
from pipecat.pipeline.task import PipelineParams, PipelineTask
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    AssistantTurnStoppedMessage,
    LLMContextAggregatorPair,
    UserTurnStoppedMessage,
)
from pipecat.processors.frame_processor import FrameDirection
from pipecat.runner.types import RunnerArguments
from pipecat.serializers.exotel import ExotelFrameSerializer
from pipecat.services.google.gemini_live.llm import GeminiLiveLLMService, GeminiVADParams
from google.genai.types import Content, EndSensitivity, Part, StartSensitivity
from pipecat.services.llm_service import FunctionCallParams
from pipecat.transports.base_transport import BaseTransport
from pipecat.transports.websocket.fastapi import (
    FastAPIWebsocketParams,
    FastAPIWebsocketTransport,
)

from llm.gemini import GeminiLiveLLMServiceWithToolPause
from prompt.builder import build_caller_context_message, build_initial_instruction, build_system_prompt, resolve_greeting
from tools.servicenow import make_snow_tools, get_tool_schemas
from tools.telephony import make_telephony_tools, get_telephony_tool_schemas
from tools.agentic import make_agentic_tools, get_agentic_tool_schemas


async def run_bot(transport: BaseTransport, runner_args: RunnerArguments, session: dict):
    """Run the voice bot pipeline with tenant-specific config."""
    config = session["agent_config"]
    snow_creds = session["snow_creds"]

    agent_name = config["agent_name"]
    system_prompt = config["system_prompt"]
    voice = config["voice"]
    accent = config.get("accent", "")
    greeting = config.get("greeting", "")
    silence_timeout = config.get("silence_timeout_seconds", 60)
    check_in_interval = config.get("check_in_interval_seconds", 15)
    max_call_duration = config.get("max_call_duration_seconds", 300)

    logger.info(f"Starting bot: agent='{agent_name}', voice='{voice}', timeout={silence_timeout}s, check_in={check_in_interval}s, max_duration={max_call_duration}s")

    tz_name = config.get("timezone") or "UTC"
    caller_info = session.get("caller_info")
    call_history = session.get("call_history", [])

    ticket_history = session.get("ticket_history", [])

    greeting = resolve_greeting(greeting, caller_info)

    caller_sys_id = (caller_info or {}).get("sys_id") or None
    caller_name = (caller_info or {}).get("name", "")
    caller_email = (caller_info or {}).get("email", "")
    create_user, create_ticket, get_ticket_status, update_ticket, search_kb, email_kb_article = make_snow_tools(
        snow_creds, caller_sys_id, caller_name, session.get("caller", ""), caller_email
    )

    send_whatsapp, schedule_calendar_invite, send_email_summary = make_agentic_tools(
        caller_name=caller_name,
        caller_number=session.get("caller", ""),
        caller_email=caller_email,
    )

    transfer_call, schedule_callback = make_telephony_tools(
        caller_number=session.get("caller", ""),
        called_number=session.get("called", ""),
        tenant_id=str(config["tenant_id"]),
        agent_id=str(config["agent_id"]),
    )

    async def end_conversation(params: FunctionCallParams):
        await params.result_callback({"success": True})
        await params.llm.push_frame(EndTaskFrame(), FrameDirection.UPSTREAM)

    end_conversation_schema = FunctionSchema(
        name="end_conversation",
        description="Gracefully end the call after the caller is done",
        properties={},
        required=[],
    )
    tools = ToolsSchema(standard_tools=[
        *get_tool_schemas(has_snow_creds=bool(snow_creds), caller_known=bool(caller_sys_id)),
        *get_telephony_tool_schemas(),
        *get_agentic_tool_schemas(),
        end_conversation_schema,
    ])

    llm = GeminiLiveLLMServiceWithToolPause(
        api_key=settings.GOOGLE_API_KEY,
        settings=GeminiLiveLLMService.Settings(
            model=settings.GEMINI_LIVE_MODEL,
            voice=voice,
            system_instruction=build_system_prompt(system_prompt, tz_name, accent=accent),
            vad=GeminiVADParams(
                start_sensitivity=StartSensitivity.START_SENSITIVITY_HIGH,
                end_sensitivity=EndSensitivity.END_SENSITIVITY_LOW,
                silence_duration_ms=500,
            ),
        ),
        tools=tools,
    )

    if snow_creds and not caller_sys_id:
        llm.register_function("create_user", create_user)
    llm.register_function("create_ticket", create_ticket)
    llm.register_function("get_ticket_status", get_ticket_status)
    llm.register_function("update_ticket", update_ticket)
    llm.register_function("end_conversation", end_conversation)
    if snow_creds:
        llm.register_function("search_kb", search_kb)
        llm.register_function("email_kb_article", email_kb_article)
    llm.register_function("transfer_call", transfer_call)
    llm.register_function("schedule_callback", schedule_callback)
    llm.register_function("send_whatsapp", send_whatsapp)
    llm.register_function("schedule_calendar_invite", schedule_calendar_invite)
    llm.register_function("send_email_summary", send_email_summary)

    initial_instruction = build_initial_instruction(greeting, caller_info, call_history, ticket_history)
    context_messages = [{"role": "developer", "content": initial_instruction}]
    caller_context_msg = build_caller_context_message(caller_info, call_history, ticket_history, tz_name)
    if caller_context_msg:
        context_messages.insert(0, {"role": "developer", "content": caller_context_msg})
    context = LLMContext(context_messages)

    last_user_activity = asyncio.get_event_loop().time()
    call_start_time = asyncio.get_event_loop().time()
    checkin_active = False
    is_bot_speaking = False

    user_aggregator, assistant_aggregator = LLMContextAggregatorPair(context)

    pipeline = Pipeline(
        [
            transport.input(),
            user_aggregator,
            llm,
            transport.output(),
            assistant_aggregator,
        ]
    )

    task = PipelineTask(
        pipeline,
        params=PipelineParams(
            enable_metrics=True,
            enable_usage_metrics=True,
        ),
        idle_timeout_secs=runner_args.pipeline_idle_timeout_secs,
    )

    @transport.event_handler("on_client_connected")
    async def on_client_connected(transport, client):
        logger.info("Caller connected")
        await task.queue_frames([LLMRunFrame()])

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("Caller disconnected")
        if not task.has_finished():
            await task.cancel()

    @user_aggregator.event_handler("on_user_turn_stopped")
    async def on_user_turn_stopped(aggregator, strategy, message: UserTurnStoppedMessage):
        nonlocal last_user_activity, checkin_active
        timestamp = f"[{message.timestamp}] " if message.timestamp else ""
        content = message.content or ""
        logger.info(f"Transcript - {timestamp}caller: {content}")
        session["transcript"].append({
            "role": "caller",
            "content": content,
            "timestamp": str(message.timestamp) if message.timestamp else None,
        })
        last_user_activity = asyncio.get_event_loop().time()
        checkin_active = False

    @assistant_aggregator.event_handler("on_assistant_turn_started")
    async def on_assistant_turn_started(aggregator):
        nonlocal is_bot_speaking
        is_bot_speaking = True

    @assistant_aggregator.event_handler("on_assistant_turn_stopped")
    async def on_assistant_turn_stopped(aggregator, message: AssistantTurnStoppedMessage):
        nonlocal last_user_activity, is_bot_speaking
        timestamp = f"[{message.timestamp}] " if message.timestamp else ""
        content = message.content or ""
        logger.info(f"Transcript - {timestamp}agent: {content}")
        session["transcript"].append({
            "role": "agent",
            "content": content,
            "timestamp": str(message.timestamp) if message.timestamp else None,
        })
        is_bot_speaking = False
        if not checkin_active:
            last_user_activity = asyncio.get_event_loop().time()

    async def silence_watchdog():
        """Monitor user silence and send check-ins. Disconnect when timeout reached."""
        nonlocal last_user_activity, checkin_active
        SILENCE_TIMEOUT = float(silence_timeout)
        CHECK_IN_INTERVAL = float(check_in_interval)
        CHECK_IN_MESSAGE = "[System: The caller has been silent. Gently ask if they are still there and wait for their response. Do NOT end the call.]"
        GOODBYE_MESSAGE = "[System: The caller has been silent too long. Say a brief goodbye and immediately call the end_conversation tool.]"

        last_check_in = 0.0

        while not task.has_finished():
            await asyncio.sleep(5.0)

            if task.has_finished():
                break

            current_time = asyncio.get_event_loop().time()
            elapsed_silence = current_time - last_user_activity

            if elapsed_silence >= SILENCE_TIMEOUT:
                logger.info(f"Silence timeout ({elapsed_silence:.1f}s) — sending goodbye")
                try:
                    if llm._session:
                        await llm._session.send_client_content(
                            turns=[Content(role="user", parts=[Part(text=GOODBYE_MESSAGE)])],
                            turn_complete=True,
                        )
                except Exception as e:
                    logger.error(f"Failed to send goodbye: {e}")

                for _ in range(10):
                    await asyncio.sleep(1.0)
                    if task.has_finished():
                        break
                else:
                    logger.warning("LLM did not end call after goodbye — forcing EndTaskFrame")
                    await task.queue_frames([EndTaskFrame()])
                break

            time_since_last_check_in = current_time - last_check_in
            if elapsed_silence >= CHECK_IN_INTERVAL and time_since_last_check_in >= CHECK_IN_INTERVAL:
                if (is_bot_speaking
                        or llm._tool_call_in_progress
                        or not getattr(llm, "_ready_for_realtime_input", True)):
                    pass
                else:
                    logger.info(f"Sending check-in nudge at {elapsed_silence:.1f}s of silence")
                    try:
                        if llm._session:
                            checkin_active = True
                            await llm._session.send_client_content(
                                turns=[Content(role="user", parts=[Part(text=CHECK_IN_MESSAGE)])],
                                turn_complete=True,
                            )
                            last_check_in = current_time
                    except Exception as e:
                        logger.warning(f"Failed to send check-in nudge: {e}")
                        checkin_active = False

    async def max_duration_watchdog():
        """Monitor total call duration and disconnect when max duration reached."""
        MAX_DURATION = float(max_call_duration)

        while not task.has_finished():
            await asyncio.sleep(10.0)

            if task.has_finished():
                break

            current_time = asyncio.get_event_loop().time()
            call_duration = current_time - call_start_time

            if call_duration >= MAX_DURATION:
                logger.info(f"Max call duration reached ({call_duration:.1f}s / {MAX_DURATION}s), ending call")
                try:
                    if llm._session:
                        await llm._session.send_client_content(
                            turns=[Content(role="user", parts=[Part(text="[System: The maximum call duration has been reached. Politely inform the caller the call must end, say goodbye, and immediately call the end_conversation tool.]")])],
                            turn_complete=True,
                        )
                except Exception as e:
                    logger.error(f"Failed to send graceful goodbye: {e}")
                    await task.queue_frames([EndTaskFrame()])
                break

    silence_task = asyncio.create_task(silence_watchdog())
    duration_task = asyncio.create_task(max_duration_watchdog())

    try:
        runner = PipelineRunner(handle_sigint=runner_args.handle_sigint)
        await runner.run(task)
    finally:
        for t in [silence_task, duration_task]:
            if not t.done():
                t.cancel()
                try:
                    await t
                except asyncio.CancelledError:
                    pass


async def bot(runner_args: RunnerArguments, session: dict):
    """Main bot entry point. Receives session config from server.py.

    server.py already consumed the Exotel `connected`/`start` events via
    parse_telephony_websocket() (it can only run once per connection), so the
    serializer + transport are wired explicitly here — never create_transport().
    """
    call_data = session["call_data"]
    serializer = ExotelFrameSerializer(
        stream_sid=call_data["stream_id"],
        call_sid=call_data["call_id"],
    )
    transport = FastAPIWebsocketTransport(
        websocket=runner_args.websocket,
        params=FastAPIWebsocketParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            add_wav_header=False,
            serializer=serializer,
            # 10 × 10 ms chunks at the 24 kHz transport rate resample to 8 kHz
            # on the wire → 1600-byte payloads (100 ms @ 8 kHz, a valid
            # multiple of 320). If Exotel enforces a 3200-BYTE minimum, fall
            # back to audio_out_10ms_chunks=20 (200 ms, adds latency) or a
            # 16 kHz applet + ExotelFrameSerializer.InputParams(exotel_sample_rate=16000).
            audio_out_10ms_chunks=10,
        ),
    )
    await run_bot(transport, runner_args, session)
