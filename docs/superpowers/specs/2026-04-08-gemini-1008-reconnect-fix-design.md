# Design: Gemini Live 1008 Reconnect & Audio Gate Fix

**Date:** 2026-04-08  
**File:** `call_service/bot.py`  
**Pipecat version:** 0.0.108 (pin this)

---

## Problem Summary

The voice bot experiences two types of Gemini WebSocket 1008 disconnections per call, plus a ~10-second silence after reconnect even when the caller speaks. Root causes identified from logs, Pipecat source, and Gemini Live API docs.

---

## Root Causes

### 1. 1008 During Tool Call (Race Condition)
When Gemini issues a `tool_call`, it enters an "awaiting tool response" state and rejects all `sendRealtimeInput` frames. Our `_handle_msg_tool_call` override calls `set_audio_input_paused(True)`, but there is a race window between:
- Gemini server entering "awaiting tool response" state
- Our code receiving the `tool_call` message and pausing audio

Any audio sent in that window triggers 1008. Adding `_ready_for_realtime_input = False` closes the second path in `_send_user_audio`.

### 2. 1008 During Barge-in (VAD Over-sensitivity)
`END_SENSITIVITY_HIGH` + `silence_duration_ms=200` is doubly aggressive. Callers giving digit strings in fragments (e.g. "HR", "000", "6576") trigger many rapid VAD end-of-speech events, causing state collisions while Gemini is mid-audio-output.

From Gemini docs: default `EndSensitivity` is `END_SENSITIVITY_LOW`. We should match that and raise `silence_duration_ms` to `700`.

### 3. 10-Second Silence After Reconnect
From Gemini Live API docs (SessionResumptionUpdate):
> "It might not be possible to resume session at some points — model executing function calls. Resuming in such state will result in some data loss."

Gemini sends `resumable=False` during tool calls, so `_session_resumption_handle` is automatically the last valid pre-tool-call checkpoint. After reconnect with that handle, Gemini resumes in a state where it is waiting — but nobody tells it to continue. `_run_llm_when_session_ready` is `False` on reconnect, so `_create_initial_response` is never called, no `turn_complete` is sent, and Gemini sits idle until the caller speaks again.

### 4. Missing `ToolCallCancellation` Handler
Gemini sends `BidiGenerateContentToolCallCancellation` when a tool call is cancelled due to user interruption (barge-in). Pipecat does not handle this message. If a tool call is cancelled this way, our `_tool_call_in_progress` flag would never be cleared and audio would stay paused permanently until the next reconnect.

### 5. `set_audio_input_paused(False)` Scattered in Tool Handlers
Each tool handler (`create_ticket`, `get_ticket_status`, `update_ticket`) manually calls `params.llm.set_audio_input_paused(False)`. This is wrong because:
- The subclass `_handle_msg_tool_call` owns the pause lifecycle
- With `try/finally`, the subclass guarantees restore even on exceptions
- Manual calls in tool handlers are redundant and create ordering confusion

### 6. Wrong Initial Context Role
Initial greeting instruction uses `"role": "user"`. Pipecat examples and Gemini docs use `"role": "developer"` for system-level instructions that trigger initial responses.

---

## Design

### Component: `GeminiLiveLLMServiceWithToolPause` (rewrite)

**State added:**
- `_tool_call_in_progress: bool` — True between receiving `tool_call` and tool completing or being cancelled
- `_interrupted_tool_name: str | None` — name of the tool that was in-flight when interrupted

**`_handle_msg_tool_call` — close both audio gates, use `try/finally`:**
```
set _tool_call_in_progress = True
capture _interrupted_tool_name from message
set _ready_for_realtime_input = False   ← double gate
set_audio_input_paused(True)
try:
    await super()._handle_msg_tool_call()   ← runs tool, sends result
    clear _tool_call_in_progress and _interrupted_tool_name  ← success path
except:
    keep _tool_call_in_progress = True  ← interrupted path, _reconnect will check it
    raise
finally:
    _ready_for_realtime_input = True    ← always restore (overridden by _disconnect if reconnecting)
    set_audio_input_paused(False)
```

**`_reconnect` — context-aware reconnect:**
```
if _tool_call_in_progress:
    set _run_llm_when_session_ready = True  ← triggers _create_initial_response on new session
    inject developer message into self._context:
        "The call experienced a brief technical interruption and has reconnected.
         You were in the middle of calling '{_interrupted_tool_name}'.
         Please continue and complete that action now without asking the caller to repeat themselves."
    clear _tool_call_in_progress and _interrupted_tool_name

await super()._reconnect()   ← keeps session_resumption_handle (already pre-tool-call per docs)
```

Note: We do NOT drop `session_resumption_handle` — Gemini docs confirm it is automatically set to the pre-tool-call checkpoint when `resumable=False` is sent during tool execution.

**`_handle_session_ready` — restore both gates on every reconnect:**
```
await super()._handle_session_ready(session)
_ready_for_realtime_input = True
set_audio_input_paused(False)
```

**`_handle_msg_tool_call_cancellation` — new handler for cancelled tool calls:**
```
if _tool_call_in_progress:
    clear _tool_call_in_progress and _interrupted_tool_name
    _ready_for_realtime_input = True
    set_audio_input_paused(False)
```
This handles the case where Gemini cancels the tool call due to user barge-in, ensuring audio is restored without waiting for a reconnect.

---

### Tool Handlers: Remove manual `set_audio_input_paused(False)` calls

Remove from `create_ticket`, `get_ticket_status`, `update_ticket`. The subclass `try/finally` owns this entirely.

---

### VAD Settings

```python
vad=GeminiVADParams(
    start_sensitivity=StartSensitivity.START_SENSITIVITY_HIGH,
    end_sensitivity=EndSensitivity.END_SENSITIVITY_LOW,   # was HIGH — matches Gemini default
    silence_duration_ms=500,                              # was 200 — less aggressive, balanced latency
),
```

Rationale:
- `END_SENSITIVITY_LOW` = Gemini default, less likely to end speech on short pauses between digits
- `500ms` = tolerates natural pauses when callers speak numbers in fragments, balanced against response latency

---

### Initial Context Role

```python
# before
{"role": "user", "content": initial_instruction}

# after
{"role": "developer", "content": initial_instruction}
```

`"developer"` is the correct role for system-level initial instructions per Pipecat examples and Gemini docs.

---

### `on_client_disconnected` Guard

```python
@transport.event_handler("on_client_disconnected")
async def on_client_disconnected(transport, client):
    logger.info("Caller disconnected")
    if not task.has_finished():
        await task.cancel()
```

Prevents double-cancel when `end_conversation` tool triggers `EndTaskFrame` which closes the WebSocket which fires `on_client_disconnected`.

---

### `requirements.txt` — Pin Pipecat Version

```
pipecat-ai[websocket,google,runner]==0.0.108
```

We access private Pipecat internals (`_ready_for_realtime_input`, `_run_llm_when_session_ready`, `_session_resumption_handle`). A Pipecat upgrade could silently rename these. Pin the version to prevent unexpected breakage.

---

## Data Flow: Reconnect After Mid-Tool-Call 1008

```
Tool call in progress
        ↓
1008 fires → exception propagates through _handle_msg_tool_call
        ↓
finally block: restores audio (temporary — _disconnect overrides)
        ↓
_connection_task_handler catches exception → calls _reconnect()
        ↓
_reconnect():
  - detects _tool_call_in_progress=True
  - sets _run_llm_when_session_ready=True
  - injects developer message into self._context
  - clears _tool_call_in_progress
  - calls super()._reconnect() → _disconnect() → _connect(session_resumption_handle)
        ↓
New Gemini session opens (resumed to pre-tool-call checkpoint)
        ↓
_handle_session_ready():
  - _run_llm_when_session_ready=True → calls _create_initial_response()
  - sends full conversation history + developer message with turn_complete=True
  - sets _ready_for_realtime_input=True, audio unpaused
        ↓
Gemini receives history + "you were calling get_ticket_status, continue"
        ↓
Gemini calls get_ticket_status again automatically
        ↓
Caller hears no silence, does not need to repeat themselves
```

---

## Files Changed

| File | Change |
|---|---|
| `call_service/bot.py` | All fixes above |
| `call_service/requirements.txt` | Pin `pipecat-ai==0.0.108` |

---

## Risks

| Risk | Mitigation |
|---|---|
| Pipecat private internals change | Version pinned to 0.0.108 |
| Multiple reconnections accumulate developer messages in context | Acceptable — developer messages are silent instructions, calls rarely have >2 reconnections |
| `_run_llm_when_session_ready` already True when we set it | Safe — it's always False at reconnect time (only used during initial connect) |
| `ToolCallCancellation` message name in Pipecat 0.0.108 | Verify message field name in Pipecat source before implementing handler |

---

## Out of Scope

- Session length limits (10 min max per Gemini docs) — separate concern
- `telnyx_api.record_start` wrong ID bug — separate PR
- TeXML `<Pause length="40"/>` fallthrough — separate PR
