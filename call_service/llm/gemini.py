import asyncio

from loguru import logger

from google.genai.types import Content, Part
from pipecat.services.google.gemini_live.llm import GeminiLiveLLMService, GeminiVADParams  # noqa: F401 (re-exported)

import audio_fillers


class GeminiLiveLLMServiceWithToolPause(GeminiLiveLLMService):
    """Hardens the audio gate around tool calls to prevent Gemini 1008 errors.

    Gemini rejects all sendRealtimeInput frames while awaiting a tool response.
    This subclass:
    - Blocks audio via two gates (_audio_input_paused + _ready_for_realtime_input)
    - Uses try/finally to guarantee restore even on exceptions
    - On reconnect mid-tool-call: sets _run_llm_when_session_ready so the full
      context is replayed and Gemini resumes the pending action automatically
    - Overrides _handle_interruption to clear tool state when Gemini cancels
      the tool call via barge-in (Pipecat 0.0.108 has no ToolCallCancellation
      handler, so we hook the co-occurring interrupted signal instead)
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._tool_call_in_progress = False
        self._interrupted_tool_name: str | None = None
        self._reconnect_nudge: str | None = None
        settings_obj = kwargs.get("settings")
        self._filler_voice: str = getattr(settings_obj, "voice", "Kore") or "Kore"

    async def _handle_msg_tool_call(self, message):
        # Push a short filler clip so the caller hears something immediately.
        # Runs as a background task — tool gates and execution proceed without waiting.
        if message.tool_call and message.tool_call.function_calls:
            tool_name = message.tool_call.function_calls[0].name
            frames = audio_fillers.get_filler_frames(tool_name, self._filler_voice)
            if frames:
                await self.push_frame(frames[0])
                await asyncio.sleep(3)

        # Capture which tool is being called before we block input
        if message.tool_call and message.tool_call.function_calls:
            self._interrupted_tool_name = message.tool_call.function_calls[0].name
        self._tool_call_in_progress = True
        self._ready_for_realtime_input = False   # double gate: blocks _send_user_audio
        self.set_audio_input_paused(True)        # primary gate
        try:
            await super()._handle_msg_tool_call(message)
            # Tool completed and result sent successfully — clear interrupted state
            self._tool_call_in_progress = False
            self._interrupted_tool_name = None
        except Exception:
            # Tool was interrupted (e.g. 1008 during HTTP call).
            # Keep _tool_call_in_progress=True so _reconnect knows to inject context.
            raise
        finally:
            # Always restore audio. If we're reconnecting, _disconnect() immediately
            # overrides these back to False — that's fine.
            self._ready_for_realtime_input = True
            self.set_audio_input_paused(False)

    async def _handle_interruption(self):
        # Gemini sends sc.interrupted alongside ToolCallCancellation when a tool
        # call is cancelled due to user barge-in. Pipecat 0.0.108 has no
        # ToolCallCancellation handler, so we hook here.
        # Clear tool state so we don't inject a developer message on reconnect
        # (the tool was cancelled by the user, not by a network error).
        if self._tool_call_in_progress:
            self._tool_call_in_progress = False
            self._interrupted_tool_name = None
        await super()._handle_interruption()

    async def _reconnect(self):
        # Store a minimal nudge to send after reconnect — do NOT replay full
        # context via _run_llm_when_session_ready. Full context replay overwrites
        # the session handle state with our stale local copy, causing Gemini to
        # lose the latest user turn and re-ask questions already answered.
        # The session handle already has the correct full state — we just nudge
        # Gemini to continue from it.
        tool_hint = (
            f" You were in the middle of calling '{self._interrupted_tool_name}'."
            " Please continue and complete that action now without asking the"
            " caller to repeat themselves."
        ) if self._tool_call_in_progress and self._interrupted_tool_name else ""
        self._reconnect_nudge = (
            "The call experienced a brief technical interruption and has"
            f" reconnected.{tool_hint} Please continue from where you left off."
        )
        # Always clear tool state before reconnecting
        self._tool_call_in_progress = False
        self._interrupted_tool_name = None
        await super()._reconnect()

    async def _handle_session_ready(self, session):
        # Base _handle_session_ready does NOT restore _ready_for_realtime_input
        # on reconnects (only the initial LLMRunFrame flow does). Without this
        # override all caller audio is silently dropped after any 1008.
        await super()._handle_session_ready(session)
        self._ready_for_realtime_input = True
        self.set_audio_input_paused(False)
        # Send minimal nudge with turn_complete=True so Gemini resumes immediately
        # without waiting for user input. Trusts session handle for full context.
        if self._reconnect_nudge and self._session:
            try:
                await self._session.send_client_content(
                    turns=[Content(role="user", parts=[Part(text=self._reconnect_nudge)])],
                    turn_complete=True,
                )
            except Exception as e:
                logger.warning(f"Failed to send reconnect nudge: {e}")
            finally:
                self._reconnect_nudge = None
