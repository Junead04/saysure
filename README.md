# UtterNow

Multi-tenant AI voice assistant platform that handles inbound phone calls with AI agents powered by Google Gemini Live, integrates with ServiceNow for ticket management, and stores knowledge base documents in Azure Blob Storage.

## Services

| Service | Tech | Port | Role |
|---------|------|------|------|
| **Backend** | FastAPI (Python 3.12) | 8000 | REST API, auth, business logic |
| **Call Service** | Pipecat + FastAPI | 7860 | Real-time voice bot, Exotel Voicebot WebSocket |
| **Frontend** | React 19 + Vite + Tailwind CSS | 8080 (nginx) | SPA dashboard |
| **PostgreSQL** | pgvector:pg16 | 5432 | Primary database |
| **Azurite** | Azure Storage emulator | 10000-10002 | Local blob storage for dev |

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 20+ (for local frontend dev)
- Python 3.12+ (for local backend dev)

### 1. Configure Environment

```bash
cp backend/.env.example backend/.env
cp call_service/.env.example call_service/.env
cp frontend/.env.example frontend/.env
```

Edit each `.env` with your actual keys.

### 2. Start Infrastructure

```bash
docker compose up -d postgres azurite
```

### 3. Run Migrations

```bash
cd backend
alembic upgrade head
```

### 4. Start Services

**With Docker (all services):**

```bash
docker compose up -d
```

**Or run locally:**

```bash
# Backend
cd backend
uvicorn app.main:app --reload --port 8000

# Call Service
cd call_service
uv run server.py

# Frontend
cd frontend
npm install
npm run dev
```

### Access

| Service | URL |
|---------|-----|
| Frontend | http://localhost:8080 |
| Backend API | http://localhost:8000 |
| API Docs (Swagger) | http://localhost:8000/docs |

## Architecture

```
                         +-------------------+
                         |    Frontend        |
                         |  React + Nginx     |
                         |  :8080             |
                         +--------+----------+
                                  |
                          /api/* proxy
                                  |
                         +--------v----------+
                         |    Backend         |
                         |  FastAPI           |
                         |  :8000             |
                         +--+------+------+--+
                            |      |      |
              +-------------+      |      +-------------+
              |                    |                     |
     +--------v------+   +--------v------+   +----------v----+
     |  PostgreSQL    |   |   Azurite     |   |   Exotel API  |
     |  :5432         |   |   :10000      |   |   (external)  |
     +--------^------+   +---------------+   +---------------+
              |
     +--------+------+
     |  Call Service  |   <--- Exotel Voicebot WebSocket (audio)
     |  Pipecat       |   <--- Google Gemini Live (LLM)
     |  :7860         |   <--- ServiceNow API (tools)
     +----------------+
```

## Call Flow

```
Inbound Call (Exotel)
  |
  v
Exotel App Bazaar flow: [Play greeting] -> Voicebot applet -> Hangup applet
  |-- No HTTP webhook: the Voicebot applet opens wss://{PUBLIC_HOST}/ws directly
  |
  v
WebSocket /ws
  |-- parse_telephony_websocket() reads the `start` event
  |     (stream_sid, call_sid, from/to — normalized to E.164 +91)
  |-- Lookup agent config by called phone number
  |-- Check tenant credits
  |-- Decrypt ServiceNow credentials (if configured)
  |-- Rejection (no agent / no credits) = close WS -> Hangup applet drops call
  |-- Pipecat pipeline starts:
  |     Audio In -> Gemini Live LLM -> Audio Out
  |     Tools: create_ticket, get_ticket_status, update_ticket
  |-- Transcript captured per turn
  |
  v
On Disconnect
  |-- Save call log with JSONB transcript, deduct credits
  |
  v
Recording poll (background task)
  |-- Poll Exotel v1 Call API until RecordingUrl appears
  |-- Update call log with recording_url
```

## Exotel Dashboard Setup (one-time)

1. Copy the API key, API token, and account SID from the Exotel dashboard into
   `EXOTEL_API_KEY` / `EXOTEL_API_TOKEN` / `EXOTEL_ACCOUNT_SID`. Confirm your cluster
   subdomain (`api.in.exotel.com` for Mumbai) → `EXOTEL_SUBDOMAIN`.
2. Create an App Bazaar flow: **[Play applet: short greeting/beep to cover warmup] →
   Voicebot applet → Hangup applet**.
3. Configure the Voicebot applet: URL `wss://{PUBLIC_HOST}/ws`, 8 kHz audio,
   **recording ON**. Basic auth on the WS is optional
   (`EXOTEL_WS_AUTH_USER` / `EXOTEL_WS_AUTH_PASSWORD`).
4. Copy the flow's App ID into `EXOTEL_APP_ID` — the backend auto-assigns purchased
   numbers to this flow.
5. Assign your existing ExoPhone to the flow for the first test; numbers bought through
   the app are auto-assigned via the API.

**Local dev:** expose call_service with ngrok (`ngrok http 7860`), set the Voicebot
applet URL to `wss://<ngrok-host>/ws` and `PUBLIC_HOST=<ngrok-host>`. Free-tier ngrok
URLs rotate on each restart — update both the applet URL and `PUBLIC_HOST` every time,
or claim ngrok's free static domain (one per account) to avoid the churn.

## Database Schema

```
tenants
  |-- id (UUID, PK)
  |-- name, email (unique), password_hash, timezone
  |
  |--< agents
  |     |-- id (UUID, PK), tenant_id (FK)
  |     |-- name, system_prompt, voice, greeting, language
  |     |
  |     |--< kb_documents
  |           |-- id (UUID, PK), agent_id (FK), tenant_id (FK)
  |           |-- filename, blob_url, size_bytes, status
  |
  |--< phone_numbers
  |     |-- number (PK, E.164), tenant_id (FK), agent_id (FK, nullable)
  |     |-- exotel_number_sid, monthly_cost_inr, is_active
  |
  |--< call_logs
  |     |-- id (UUID, PK), tenant_id (FK), agent_id (FK, nullable)
  |     |-- caller_number, called_number, call_sid
  |     |-- started_at, ended_at, duration_seconds
  |     |-- transcript (JSONB), recording_url
  |
  |--< servicenow_credentials
        |-- tenant_id (UUID, PK/FK)
        |-- instance_url, api_key_encrypted (AES-256-GCM)
```

## API Endpoints

### Auth

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/signup` | Create tenant account |
| POST | `/api/auth/login` | Authenticate, returns JWT |

### Tenants

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/tenants/me` | Yes | Get current tenant profile |
| PUT | `/api/tenants/me` | Yes | Update profile (name, timezone) |

### Agents

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/agents` | Yes | List all agents |
| POST | `/api/agents` | Yes | Create agent |
| GET | `/api/agents/{id}` | Yes | Get agent details |
| PUT | `/api/agents/{id}` | Yes | Update agent config |
| DELETE | `/api/agents/{id}` | Yes | Delete agent |

### Knowledge Base

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/agents/{id}/kb` | Yes | Upload document (multipart) |
| GET | `/api/agents/{id}/kb` | Yes | List documents |
| DELETE | `/api/agents/{id}/kb/{doc_id}` | Yes | Delete document |

### Phone Numbers

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/phone-numbers` | Yes | List tenant's numbers |
| GET | `/api/phone-numbers/available` | Yes | Search available numbers (Exotel ExoPhones) |
| POST | `/api/phone-numbers/purchase` | Yes | Purchase number |
| PUT | `/api/phone-numbers/{num}/assign` | Yes | Assign agent to number |
| PUT | `/api/phone-numbers/{num}/toggle` | Yes | Enable/disable number |
| DELETE | `/api/phone-numbers/{num}` | Yes | Release number |

### Call Logs

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/call-logs` | Yes | List calls (with search, pagination) |
| GET | `/api/call-logs/{id}` | Yes | Get call detail with transcript |
| GET | `/api/call-logs/{id}/recording` | Yes | Get recording URL (Exotel-hosted) |

### Dashboard

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/dashboard/stats` | Yes | Aggregated KPIs |

### Integrations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/integrations/servicenow` | Yes | Check connection status |
| POST | `/api/integrations/servicenow` | Yes | Connect ServiceNow instance |
| POST | `/api/integrations/servicenow/test` | Yes | Test connectivity |
| DELETE | `/api/integrations/servicenow` | Yes | Disconnect |

## Project Structure

```
utternow/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, router registration
│   │   ├── config.py            # Pydantic settings from .env
│   │   ├── database.py          # SQLAlchemy async engine & session
│   │   ├── security.py          # JWT, bcrypt, AES-256-GCM
│   │   ├── dependencies.py      # OAuth2 token extraction
│   │   ├── models/              # SQLAlchemy ORM models
│   │   ├── schemas/             # Pydantic request/response models
│   │   ├── routers/             # Route handlers (thin, delegates to services)
│   │   └── services/            # Business logic layer
│   ├── alembic/                 # Database migrations
│   ├── Dockerfile
│   └── pyproject.toml
│
├── call_service/
│   ├── server.py                # Exotel Voicebot WebSocket handler
│   ├── bot.py                   # Pipecat pipeline + Gemini Live + ServiceNow tools
│   ├── db.py                    # asyncpg pool, agent config lookup
│   ├── encryption.py            # AES decryption for ServiceNow creds
│   ├── exotel_api.py            # Post-call recording poll (Exotel v1 Call API)
│   ├── Dockerfile
│   └── pyproject.toml
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # React Router setup
│   │   ├── lib/
│   │   │   ├── api.js           # Fetch-based API client
│   │   │   └── auth.jsx         # AuthContext, JWT management
│   │   ├── components/layout/   # AppShell, Sidebar, TopBar
│   │   └── pages/               # Dashboard, PhoneNumbers, AIConfig, etc.
│   ├── nginx.conf               # API proxy + SPA fallback
│   ├── Dockerfile
│   └── package.json
│
├── docker-compose.yml
└── .env.example
```

## Security

- **Authentication:** JWT (HS256) with 24-hour expiry
- **Passwords:** bcrypt hashing
- **Secrets:** AES-256-GCM encryption for ServiceNow API keys (shared key between backend & call service)
- **Multi-tenancy:** All database queries scoped by `tenant_id`
- **CORS:** Configured in FastAPI middleware

## External Integrations

| Service | Purpose | Auth |
|---------|---------|------|
| **Exotel** | Phone number purchase (ExoPhones), inbound call flow, recordings | HTTP Basic auth (API key:token) |
| **Google Gemini Live** | Streaming voice LLM (via Pipecat) | API key |
| **ServiceNow** | Create/query/update tickets during calls | Encrypted API key per tenant |
| **Azure Blob Storage** | Knowledge base document storage | Connection string |

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL async connection string |
| `SECRET_KEY` | JWT signing key |
| `SERVER_ENCRYPTION_KEY` | 64 hex chars (32 bytes) for AES-256-GCM |
| `EXOTEL_API_KEY` | Exotel API key (basic auth username) |
| `EXOTEL_API_TOKEN` | Exotel API token (basic auth password) |
| `EXOTEL_ACCOUNT_SID` | Exotel account SID |
| `EXOTEL_SUBDOMAIN` | Exotel cluster (default: `api.in.exotel.com`) |
| `EXOTEL_APP_ID` | App Bazaar flow ID — purchased numbers are assigned to it |
| `CREDIT_VALUE_INR` | Rupees per credit (default: `9.00`) |
| `CALL_SERVICE_PUBLIC_HOST` | Public host for call service WebSocket |
| `AZURE_STORAGE_CONNECTION_STRING` | Azure/Azurite blob storage connection |
| `AZURE_STORAGE_CONTAINER_NAME` | Blob container name (default: `kb-documents`) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT expiry (default: 1440) |

### Call Service (`call_service/.env`)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL async connection string |
| `SERVER_ENCRYPTION_KEY` | Must match backend's key |
| `GOOGLE_API_KEY` | Google Gemini Live API key |
| `EXOTEL_API_KEY` | Exotel API key (basic auth username) |
| `EXOTEL_API_TOKEN` | Exotel API token (basic auth password) |
| `EXOTEL_ACCOUNT_SID` | Exotel account SID |
| `EXOTEL_SUBDOMAIN` | Exotel cluster (default: `api.in.exotel.com`) |
| `EXOTEL_WS_AUTH_USER` | Optional basic auth user for the Voicebot WS |
| `EXOTEL_WS_AUTH_PASSWORD` | Optional basic auth password for the Voicebot WS |
| `PUBLIC_HOST` | Public hostname the Voicebot applet connects to (`wss://{PUBLIC_HOST}/ws`) |

### Frontend (`frontend/.env`)

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | Backend API base URL (default: `http://localhost:8000`) |

## Database Migrations

```bash
cd backend

# Apply all migrations
alembic upgrade head

# Create new migration
alembic revision --autogenerate -m "description"

# Rollback one step
alembic downgrade -1
```

## Production Considerations

- call_service assumes a single process (per-call state lives in local dicts inside the WebSocket handler) — move any cross-worker state to Redis before horizontal scaling
- Use a secrets manager (Azure Key Vault, HashiCorp Vault) instead of `.env` files
- Add rate limiting on public API endpoints
- Configure TLS termination (reverse proxy or load balancer)
- Increase PostgreSQL connection pool size or add PgBouncer
- Set up monitoring: structured logging (loguru), metrics (Prometheus), tracing
- Use a CDN for frontend static assets
