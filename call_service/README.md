# Call Service

Real-time voice bot service powering inbound phone calls via Exotel + Google Gemini Live. Handles the Exotel Voicebot WebSocket audio stream, ServiceNow integrations, and per-tenant agent configuration.

**Port:** 7860

---

## Project Structure

```
call_service/
├── server.py                  # FastAPI app — Exotel Voicebot WebSocket handler
├── bot.py                     # Pipecat pipeline orchestration, watchdog timers
├── config.py                  # Pydantic settings (loaded from .env)
│
├── tools/
│   └── servicenow.py          # make_snow_tools() — create/get/update ticket + search_kb closures
│                              # get_tool_schemas() — FunctionSchema definitions for LLM
│
├── llm/
│   └── gemini.py              # GeminiLiveLLMServiceWithToolPause — audio gate hardening
│
├── prompt/
│   └── builder.py             # DEFAULT_PLATFORM_PROMPT, build_system_prompt()
│                              # inject_caller_context(), resolve_greeting()
│
├── helpers/
│   ├── encryption.py          # decrypt_value() — AES-256-GCM decryption
│   └── snow_lookup.py         # snow_caller_lookup() — ServiceNow sys_user phone lookup
│
└── services/
    ├── db.py                  # asyncpg pool, agent config lookup, call log + credits
    └── exotel_api.py          # fetch_and_store_recording() — post-call poll of Exotel v1 Call API
```

---

## Call Flow

```
Inbound Call (Exotel)
  │
  ▼
Exotel App Bazaar flow: [Play greeting] → Voicebot applet → Hangup applet
  └── no HTTP webhook — the Voicebot applet opens wss://{PUBLIC_HOST}/ws directly
  │
  ▼
WebSocket /ws
  ├── parse_telephony_websocket(): read call metadata from the `start` event
  │     (stream_sid, call_sid, from/to — normalized to E.164 +91)
  ├── db: look up agent config by called number
  ├── db: check tenant credits
  ├── helpers/encryption: decrypt ServiceNow credentials
  ├── rejection (no agent / no credits) = close WS → Hangup applet drops the call
  ├── helpers/snow_lookup: caller identity lookup (warmup, ~5s cap;
  │     incoming audio frames are drained meanwhile)
  ├── bot.py → run_bot():
  │     ├── prompt/builder: inject caller context + resolve greeting
  │     ├── tools/servicenow: build tool closures bound to tenant creds
  │     ├── llm/gemini: create GeminiLiveLLMServiceWithToolPause
  │     ├── Pipecat pipeline: Transport → UserAggregator → LLM → Output → AssistantAggregator
  │     └── watchdogs: silence timeout + max call duration
  └── on disconnect:
        ├── services/db: save call log + deduct credits
        └── services/exotel_api: background poll of Exotel v1 Call API
              until RecordingUrl appears → update call_logs.recording_url
```

---

## Key Modules

### `tools/servicenow.py`
Factory pattern for ServiceNow tools. `make_snow_tools(snow_creds, caller_sys_id, caller_name)` returns four async closures — `create_ticket`, `get_ticket_status`, `update_ticket`, `search_kb` — all bound to the tenant's credentials. `get_tool_schemas(has_snow_creds)` returns the matching `FunctionSchema` list for the LLM.

### `llm/gemini.py`
`GeminiLiveLLMServiceWithToolPause` subclasses Pipecat's `GeminiLiveLLMService` to harden the audio gate during tool calls (prevents Gemini 1008 errors) and sends a minimal reconnect nudge after network interruptions rather than replaying full context.

### `prompt/builder.py`
Pure functions with no external dependencies. `inject_caller_context` prepends a `## Caller Context` block to the system prompt when the caller was identified via ServiceNow. `resolve_greeting` substitutes the `[caller name]` placeholder in greeting templates.

### `services/db.py`
All PostgreSQL access via asyncpg. `save_call_log` also deducts credits (1 credit = 1 minute) and records the transaction in `credit_transactions`.

### `services/exotel_api.py`
`fetch_and_store_recording(call_sid)` runs as a background task after the call ends: polls Exotel's v1 Call details API with backoff until `RecordingUrl` appears, then writes it to `call_logs.recording_url`.

Per-call session state is a local dict inside the WebSocket handler — there is no shared session store. The service assumes a single process; move any cross-worker state to Redis before horizontal scaling.

---

## Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL async connection string |
| `SERVER_ENCRYPTION_KEY` | 64 hex chars (32 bytes) — must match backend |
| `GOOGLE_API_KEY` | Gemini Live API key |
| `EXOTEL_API_KEY` | Exotel API key (basic auth username) |
| `EXOTEL_API_TOKEN` | Exotel API token (basic auth password) |
| `EXOTEL_ACCOUNT_SID` | Exotel account SID |
| `EXOTEL_SUBDOMAIN` | Exotel cluster (default: `api.in.exotel.com`) |
| `EXOTEL_WS_AUTH_USER` | Optional basic auth user for the Voicebot WS (empty = disabled) |
| `EXOTEL_WS_AUTH_PASSWORD` | Optional basic auth password for the Voicebot WS |
| `PUBLIC_HOST` | Public hostname the Voicebot applet connects to (`wss://{PUBLIC_HOST}/ws`) |

---

## Running Locally

```bash
# Install dependencies
uv sync

# Start the service
uv run server.py
```

Service listens on `0.0.0.0:7860`.
