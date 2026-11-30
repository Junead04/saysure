# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

UtterNow is a **multi-tenant AI voice assistant SaaS**. Tenants configure AI agents that answer inbound phone calls via Exotel, run real-time voice conversations through Google Gemini Live (Pipecat), and optionally integrate with ServiceNow for ticket management.

Three independently deployable services communicate through PostgreSQL and a shared `SERVER_ENCRYPTION_KEY`:

| Service | Port | Role |
|---|---|---|
| `backend/` | 8000 | FastAPI REST API — auth, business logic, DB writes |
| `call_service/` | 7860 | Pipecat voice bot — Exotel Voicebot WebSocket audio |
| `frontend/` | 8080 | React 19 SPA served by nginx |

## Development Commands

```bash
# Infrastructure (always start first)
docker compose up -d postgres azurite

# Backend
cd backend
source myenv/bin/activate
alembic upgrade head          # run after every pull
uvicorn app.main:app --reload --port 8000

# Call Service
cd call_service
source myenv/bin/activate     # or: uv run server.py
uvicorn server:app --reload --port 7860

# Frontend
cd frontend
npm install
npm run dev      # Vite dev server
npm run lint     # ESLint (only linter configured)
npm run build    # Production build
```

**Swagger UI:** http://localhost:8000/docs

## Architecture & Data Flow

### Multi-Tenancy
Every DB table has a `tenant_id UUID FK`. The `get_current_tenant` FastAPI dependency extracts the tenant from the JWT and must be injected into every authenticated route. Services always take `tenant_id` as their first argument and scope all queries to it.

### Call Flow (critical path)
```
Exotel inbound call
  → App Bazaar flow: [Play greeting] → Voicebot applet → Hangup applet
      (no HTTP webhook — the Voicebot applet opens wss://{PUBLIC_HOST}/ws directly)

  → WebSocket /ws
      → parse_telephony_websocket() reads call metadata from the WS `start` event
        (stream_sid, call_sid, from/to — numbers normalized to E.164 +91)
      → DB lookup: called number → agent config
      → Credit check; decrypt ServiceNow creds (AES-256-GCM, shared key with backend)
      → Rejection (no agent / no credits) = close the WS → Hangup applet drops the call
      → SNOW warmup (caller lookup) while draining incoming audio, then:
      → Pipecat pipeline: Audio → Gemini Live LLM → Audio
      → ServiceNow tools (create_ticket, etc.) if configured
      → Transcript captured per turn

  → On disconnect: save call_log (JSONB transcript), deduct credits
  → Background task polls Exotel's v1 Call API until RecordingUrl appears,
    then stores it in call_logs.recording_url
```

### Auth Flow
- **Access token:** JWT HS256, 15 min TTL, sent in `Authorization: Bearer` header
- **Refresh token:** stored as `token_hash` in DB, delivered as HttpOnly cookie (`COOKIE_SECURE=True` in prod)
- **Frontend:** `api/client.ts` keeps the access token **in memory only** (never localStorage). On 401, it auto-retries with a deduplicated refresh call. On refresh failure it redirects to `/login`.

### Credential Encryption
ServiceNow API keys are encrypted with AES-256-GCM before DB storage. `SERVER_ENCRYPTION_KEY` (64 hex chars = 32 bytes) must be identical in both `backend/.env` and `call_service/.env`. Both services have a `helpers/encryption.py` (call_service) / `security.py` (backend) with matching encrypt/decrypt logic.

### Credits System
1 credit = 1 minute of call time. Checked before accepting a call, deducted on disconnect. Tracked in `credit_transactions` table. Signup bonus: 100 credits.

## Coding Conventions

### Backend
- **Models:** SQLAlchemy 2.0 style — `Mapped[T]` annotations, `mapped_column()`, UUID PKs, `func.now()` server defaults, `ondelete='CASCADE'` on FK relationships.
- **Services:** Pure `async def` functions, never classes. Signature: `async def op(tenant_id: UUID, ..., db: AsyncSession)`. All business logic lives here; routers are thin.
- **Schemas:** Separate `XCreate`, `XUpdate`, `XResponse` Pydantic models. Use `ConfigDict(from_attributes=True)` on response models.
- **Routers:** Use `Depends(get_current_tenant)` and `Depends(get_db)` on every authenticated endpoint. Return explicit HTTP status codes (201, 404, 409).
- **Logging:** `from loguru import logger` — use `logger.info/warning/error`, never `print`.

### Call Service
- Per-call session state is a local dict inside the `/ws` handler in `server.py` — there is no shared session store. The service still assumes a **single process** (in-process call state, in-process concurrency accounting), which is the scaling blocker before running multiple workers/instances.
- `prompt/builder.py` contains pure functions for building Gemini system prompts. Keep prompt logic here, not in `bot.py`.
- ServiceNow tools are closures created by `make_snow_tools()` — bound to per-tenant credentials at call start.

### Frontend
- **State:** Zustand stores only (`useAuthStore`, `useUiStore`). No Redux, no Context for auth.
- **API calls:** All go through `api/client.ts → request<T>()`. Never call `fetch` directly in components.
- **Access token:** Set via `setAccessToken()` in the api client — in-memory only.
- **New pages:** Add to `src/pages/`, register in `App.tsx` router, wrap with `<ProtectedRoute>` if auth required.

## Production Checklist

These env vars must differ from dev defaults before any production deployment:

| Variable | Requirement |
|---|---|
| `SECRET_KEY` | Random 32+ char string |
| `SERVER_ENCRYPTION_KEY` | 64 unique hex chars, identical in backend & call_service |
| `COOKIE_SECURE` | `True` (HTTPS only) |
| `ALLOWED_ORIGINS` | Exact production domain(s) only |
| `SMTP_HOST` | Use AWS SES (`email-smtp.us-east-1.amazonaws.com`), not GoDaddy SMTP |
| `CALL_SERVICE_PUBLIC_HOST` | Public-facing hostname (no localhost) |
| `EXOTEL_API_KEY` / `EXOTEL_API_TOKEN` / `EXOTEL_ACCOUNT_SID` | Live Exotel account credentials (identical in backend & call_service) |
| `EXOTEL_SUBDOMAIN` | Exotel cluster, e.g. `api.in.exotel.com` (Mumbai) |
| `EXOTEL_APP_ID` | App ID of the production App Bazaar flow (backend only) |
| `CREDIT_VALUE_INR` | Rupees per credit (backend only, default `9.00`) |
| `EXOTEL_WS_AUTH_USER` / `EXOTEL_WS_AUTH_PASSWORD` | Optional basic auth on the Voicebot WS (call_service only) |

The Voicebot applet URL in the Exotel dashboard must point at the production host: `wss://{PUBLIC_HOST}/ws`.

**Before scaling call_service horizontally:** the service assumes a single process — per-call state and concurrency accounting are in-process. Move any cross-worker state (e.g. active-call counts) to Redis before running multiple workers/instances.

**Email deliverability:** Domain uses GoDaddy SMTP (`smtpout.secureserver.net`) currently. Migrate to AWS SES with DKIM verified on `omnitix.ai` for production inbox delivery.

## Database Migrations

```bash
cd backend
alembic upgrade head                              # apply all
alembic revision --autogenerate -m "description" # new migration
alembic downgrade -1                              # rollback one
```

Migrations live in `backend/alembic/versions/`. Always run `alembic upgrade head` after pulling changes.
