# Gemini Live 1008 Reconnect & Audio Gate Fix — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix two types of Gemini Live 1008 WebSocket disconnections and the resulting ~10-second caller silence by hardening the audio gate, smart reconnect with context replay, and correcting VAD/context settings.

**Architecture:** All changes are isolated to `call_service/bot.py` and `call_service/requirements.txt`. The `GeminiLiveLLMServiceWithToolPause` subclass is rewritten to own the full pause/resume lifecycle via `try/finally`, track interrupted tool calls, and inject a developer message into context on reconnect so Gemini resumes the pending tool action automatically.

**Tech Stack:** Python 3.12, pipecat-ai 0.0.108, google-genai, Gemini Live API (WebSocket), Telnyx, aiohttp

---

## File Map

| File | Change |
|---|---|
| `call_service/bot.py` | Rewrite `GeminiLiveLLMServiceWithToolPause`; remove manual audio unpause from tool handlers; fix VAD settings, context role, and disconnect guard |
| `call_service/requirements.txt` | Pin `pipecat-ai[websocket,google,runner]==0.0.108` |

---

## Task 1: Pin pipecat-ai version in requirements.txt

We access Pipecat private internals (`_ready_for_realtime_input`, `_run_llm_when_session_ready`, `_session_resumption_handle`). An uncontrolled upgrade silently breaks everything.

**Files:**
- Modify: `call_service/requirements.txt`

- [ ] **Step 1: Open requirements.txt and pin the version**

Replace:
```
pipecat-ai[websocket,google,runner]
```
With:
```
pipecat-ai[websocket,google,runner]==0.0.108
```

- [ ] **Step 2: Verify the pin is correct**

```bash
cd call_service && myenv/Scripts/pip show pipecat-ai | grep Version
```
Expected output:
```
Version: 0.0.108
```

- [ ] **Step 3: Commit**

```bash
git add call_service/requirements.txt
git commit -m "chore: pin pipecat-ai to 0.0.108 (we use private internals)"
```

---

## Task 2: Rewrite `GeminiLiveLLMServiceWithToolPause`

The current class has two methods and no state. Rewrite it with full lifecycle management.

**Files:**
- Modify: `call_service/bot.py` lines 80–97

**Background on internals used:**
- `_ready_for_realtime_input` (bool): Pipecat gate checked in `_send_user_audio`. If False, no audio reaches Gemini.
- `_run_llm_when_session_ready` (bool): If True when `_handle_session_ready` runs, triggers `_create_initial_response()` which replays full `self._context` to the new session via `send_client_content(turns=..., turn_complete=True)`.
- `_session_resumption_handle` (str): Per Gemini Live docs, set to `None`/not updated when `resumable=False` (during tool calls). So it is already the pre-tool-call checkpoint — we keep it as-is.

- [ ] **Step 1: Replace the class entirely**

Replace the existing class (lines 80–97 in bot.py):

```python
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

    async def _handle_msg_tool_call(self, message):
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
        if self._tool_call_in_progress and self._context:
            # Session resumption handle is already the pre-tool-call checkpoint
            # (Gemini sends resumable=False during tool calls per the Live API docs).
            # We keep the handle and replay context with a developer hint so Gemini
            # resumes the pending action without asking the caller to repeat themselves.
            self._run_llm_when_session_ready = True
            tool_hint = (
                f" You were in the middle of calling '{self._interrupted_tool_name}'."
                " Please continue and complete that action now without asking the"
                " caller to repeat themselves."
            ) if self._interrupted_tool_name else ""
            self._context.add_message({
                "role": "developer",
                "content": (
                    "The call experienced a brief technical interruption and has"
                    f" reconnected.{tool_hint}"
                ),
            })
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
```

- [ ] **Step 2: Verify the class looks correct — no syntax errors**

```bash
cd call_service && myenv/Scripts/python -c "import bot; print('OK')"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add call_service/bot.py
git commit -m "fix: rewrite GeminiLiveLLMServiceWithToolPause with full audio gate lifecycle"
```

---

## Task 3: Remove manual `set_audio_input_paused(False)` from tool handlers

The `try/finally` in `_handle_msg_tool_call` now owns the audio restore. Manual calls in tool handlers are redundant and caused wrong ordering (unpausing before the tool response was sent).

**Files:**
- Modify: `call_service/bot.py` — `create_ticket`, `get_ticket_status`, `update_ticket` functions

- [ ] **Step 1: Remove from `create_ticket`**

Find and remove these two lines in `create_ticket`:
```python
        await params.result_callback({...})
        params.llm.set_audio_input_paused(False)   # ← remove this line
```
And in the early-return error path:
```python
        await params.result_callback({"error": "ServiceNow not configured for this tenant"})
        params.llm.set_audio_input_paused(False)   # ← remove this line
        return
```

After edit, `create_ticket` error path looks like:
```python
    async def create_ticket(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return
        ...
        await params.result_callback({
            "ticket_number": result.get("number", "unknown"),
            "state": "New",
            "sys_id": result.get("sys_id", ""),
        })
```

- [ ] **Step 2: Remove from `get_ticket_status`**

Remove all three `params.llm.set_audio_input_paused(False)` lines in `get_ticket_status`:
```python
    async def get_ticket_status(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return                                  # ← no unpause here
        ...
        results = ticket_data.get("result", [])
        if not results:
            await params.result_callback({"error": f"No ticket found with number {number}"})
            return                                  # ← no unpause here
        ...
        await params.result_callback({
            "ticket_number": ticket.get("number"),
            "short_description": ticket.get("short_description"),
            "state": SNOW_STATE_MAP.get(str(ticket.get("state", "")), "Unknown"),
            "priority": SNOW_PRIORITY_MAP.get(str(ticket.get("priority", "")), "Unknown"),
        })
        # ← no unpause here
```

- [ ] **Step 3: Remove from `update_ticket`**

Remove all three `params.llm.set_audio_input_paused(False)` lines in `update_ticket`:
```python
    async def update_ticket(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return                                  # ← no unpause here
        ...
        if not results:
            await params.result_callback({"error": f"No ticket found with number {number}"})
            return                                  # ← no unpause here
        ...
        await params.result_callback({
            "success": True,
            "ticket_number": number,
            "message": "Notes added successfully",
        })
        # ← no unpause here
```

- [ ] **Step 4: Verify no remaining set_audio_input_paused calls in tool handlers**

```bash
grep -n "set_audio_input_paused" call_service/bot.py
```

Expected output — only lines inside the class, none inside the tool handler functions:
```
87:        self._ready_for_realtime_input = False
...
        self.set_audio_input_paused(True)
...
        self.set_audio_input_paused(False)
...
        self.set_audio_input_paused(False)
```
(Zero occurrences inside `create_ticket`, `get_ticket_status`, `update_ticket`)

- [ ] **Step 5: Verify no syntax errors**

```bash
cd call_service && myenv/Scripts/python -c "import bot; print('OK')"
```
Expected: `OK`

- [ ] **Step 6: Commit**

```bash
git add call_service/bot.py
git commit -m "fix: remove manual set_audio_input_paused from tool handlers — subclass owns it"
```

---

## Task 4: Fix VAD settings

`END_SENSITIVITY_HIGH` + `silence_duration_ms=200` is doubly aggressive. Per Gemini Live docs, the default `EndSensitivity` is `END_SENSITIVITY_LOW`. Callers speaking digits in fragments (e.g. "HR", "000", "6576") need at least 500ms of pause tolerance.

**Files:**
- Modify: `call_service/bot.py` — `GeminiVADParams` in `run_bot`

- [ ] **Step 1: Find and update the VAD settings**

Find this block in `run_bot`:
```python
            vad=GeminiVADParams(
                start_sensitivity=StartSensitivity.START_SENSITIVITY_HIGH,
                end_sensitivity=EndSensitivity.END_SENSITIVITY_HIGH,
                silence_duration_ms=200,
            ),
```

Replace with:
```python
            vad=GeminiVADParams(
                start_sensitivity=StartSensitivity.START_SENSITIVITY_HIGH,
                end_sensitivity=EndSensitivity.END_SENSITIVITY_LOW,
                silence_duration_ms=500,
            ),
```

- [ ] **Step 2: Verify no syntax errors**

```bash
cd call_service && myenv/Scripts/python -c "import bot; print('OK')"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add call_service/bot.py
git commit -m "fix: VAD END_SENSITIVITY_LOW + 500ms — reduce 1008s during digit barge-in"
```

---

## Task 5: Fix initial context message role

Pipecat examples and Gemini docs use `"developer"` role for system-level instructions that trigger the initial bot response. Using `"user"` treats the greeting instruction as user input — wrong semantics.

**Files:**
- Modify: `call_service/bot.py` — `context = LLMContext(...)` in `run_bot`

- [ ] **Step 1: Find and fix the role**

Find:
```python
    context = LLMContext(
        [{"role": "user", "content": initial_instruction}],
    )
```

Replace with:
```python
    context = LLMContext(
        [{"role": "developer", "content": initial_instruction}],
    )
```

- [ ] **Step 2: Verify no syntax errors**

```bash
cd call_service && myenv/Scripts/python -c "import bot; print('OK')"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add call_service/bot.py
git commit -m "fix: use developer role for initial context message (not user)"
```

---

## Task 6: Add `has_finished()` guard in `on_client_disconnected`

When `end_conversation` pushes `EndTaskFrame`, the pipeline shuts down and closes the WebSocket, which fires `on_client_disconnected`. Without the guard this calls `task.cancel()` on an already-finished task (double cancel). `PipelineTask.has_finished()` exists in Pipecat 0.0.108 specifically for this guard.

**Files:**
- Modify: `call_service/bot.py` — `on_client_disconnected` handler in `run_bot`

- [ ] **Step 1: Add the guard**

Find:
```python
    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("Caller disconnected")
        await task.cancel()
```

Replace with:
```python
    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("Caller disconnected")
        if not task.has_finished():
            await task.cancel()
```

- [ ] **Step 2: Verify no syntax errors**

```bash
cd call_service && myenv/Scripts/python -c "import bot; print('OK')"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add call_service/bot.py
git commit -m "fix: guard on_client_disconnected with has_finished() to prevent double cancel"
```

---

## Task 7: Final verification

- [ ] **Step 1: Confirm no remaining manual set_audio_input_paused calls in tool handlers**

```bash
grep -n "set_audio_input_paused" call_service/bot.py
```

All occurrences must be inside `GeminiLiveLLMServiceWithToolPause` only.

- [ ] **Step 2: Confirm role fix**

```bash
grep -n '"role"' call_service/bot.py
```

Expected: one line with `"developer"`, none with `"user"` in the context initialisation block.

- [ ] **Step 3: Confirm VAD settings**

```bash
grep -n "END_SENSITIVITY\|silence_duration" call_service/bot.py
```

Expected:
```
    end_sensitivity=EndSensitivity.END_SENSITIVITY_LOW,
    silence_duration_ms=500,
```

- [ ] **Step 4: Confirm requirements pin**

```bash
grep pipecat call_service/requirements.txt
```

Expected:
```
pipecat-ai[websocket,google,runner]==0.0.108
```

- [ ] **Step 5: Full import check**

```bash
cd call_service && myenv/Scripts/python -c "import bot; import server; print('All imports OK')"
```

Expected: `All imports OK`

- [ ] **Step 6: Final commit if any loose changes**

```bash
git status
```

If clean: done. If dirty:
```bash
git add call_service/bot.py call_service/requirements.txt
create new brancj=h and commit

git commit -m "fix: gemini live 1008 reconnect and audio gate — final cleanup"
```

---

## Summary of Changes

| # | What | Why |
|---|---|---|
| 1 | Pin pipecat-ai==0.0.108 | We use private internals |
| 2 | Rewrite `GeminiLiveLLMServiceWithToolPause` | Full audio gate lifecycle, context replay on reconnect, cancellation handling |
| 3 | Remove manual unpause from tool handlers | Subclass owns it via try/finally |
| 4 | `END_SENSITIVITY_LOW` + `silence_duration_ms=500` | Reduce 1008s from aggressive VAD on digit input |
| 5 | `"role": "developer"` for initial context | Correct semantics per Pipecat examples and Gemini docs |
| 6 | `has_finished()` guard in disconnect handler | Prevent double cancel on graceful end_conversation |
