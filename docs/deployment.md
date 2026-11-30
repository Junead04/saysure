# UtterNow Deployment Plan

## Architecture Overview

EC2 runs zero inference — all AI processing is remote (Gemini Live API). The instance workload is purely:
- FastAPI/Uvicorn async event loop
- Exotel WebSocket ↔ Gemini WebSocket audio bridging
- Audio resampling (8 kHz PCM ↔ 24 kHz PCM) in memory
- Redis/Postgres connections

**Workload is I/O-bound, not CPU-bound.** asyncio is single-threaded — extra vCPUs only help when running multiple gunicorn workers.

---

## Instance Upgrade Path

| Stage | Instance | vCPU | RAM | INR/mo (on-demand) | Trigger |
|---|---|---|---|---|---|
| Dev / Test | t2.medium | 2 | 4 GB | ₹2,845 | Current |
| 0–30 calls | m7g.medium | 1 | 4 GB | ₹2,450 | Move off t2 burstable |
| 30–80 calls | m6i.large | 2 | 8 GB | ₹5,885 | >25 concurrent calls |
| 80–150 calls | m6i.xlarge | 4 | 16 GB | ₹11,770 | >70 concurrent calls |
| 150–300 calls | m6i.xlarge + 4 workers | 4 | 16 GB | ₹11,770 | Redis on same box still fine |
| 300+ calls | ALB + ASG + ElastiCache | — | — | Variable | Redis must move to ElastiCache |

**Why M-series over T-series for production:**
- Dedicated CPU — no burst credits, no throttling
- T2/T4g can silently throttle under sustained load, causing audio stuttering on live calls
- m7g (Graviton ARM) is ~20% cheaper than x86 equivalent

**Why not C-series (compute optimised):**
- C-series optimises for CPU-heavy workloads — not this use case
- M-series balanced RAM/CPU is the right fit for async I/O

---

## Per-Call Resource Usage

| Resource | Per Call | Notes |
|---|---|---|
| RAM | ~20–35 MB | Pipecat pipeline + audio buffers + LLMContext |
| CPU | ~3–5% of 1 core | Spikes to ~10% during tool calls |
| Network | ~300–500 kbps | Exotel in + Gemini in/out |

### Concurrent call capacity by instance

| Instance | Single worker | 2 workers (with Redis) |
|---|---|---|
| t2.medium | 10–20 calls | 20–40 calls |
| m7g.medium | 15–25 calls | 25–40 calls |
| m6i.large | 30–50 calls | 50–80 calls |
| m6i.xlarge | 60–100 calls | 100–150 calls |

---

## Step 1: Immediate (t2.medium, before next release)

### 1.1 Enable swap

Prevents OOM when Redis runs on the same box alongside the call service.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Verify:
```bash
free -h
# Swap line should show 2.0G total
```

### 1.2 Monitor CPU credit balance

T2 instances throttle silently when credits run out. Set a CloudWatch alarm:
- Metric: `CPUCreditBalance`
- Threshold: < 20
- Action: notify (email/SNS)

---

## Step 2: Before 0–30 Calls (m7g.medium)

### 2.1 Move shared call state to Redis

**Current problem:** call_service assumes a single process. With the Exotel flow each call lives entirely inside one WebSocket connection (session state is a local dict in the `/ws` handler — there is no webhook→WS handoff anymore), but cross-call state such as active-call counts for capacity limiting is still in-process and invisible to other workers.

**Fix:** Move any state that must be visible across workers (active-call counter, per-tenant concurrency, operational visibility into live calls) to Redis.

Install Redis on the same box (no ElastiCache needed yet):
```bash
sudo apt install redis-server -y
sudo systemctl enable redis-server
```

Use a 10-minute TTL on per-call keys (calls never last longer).

### 2.2 Run gunicorn with 2 workers

```python
# gunicorn.conf.py
workers = 2                              # 1 per vCPU
worker_class = "uvicorn.workers.UvicornWorker"
bind = "0.0.0.0:7860"
keepalive = 65                           # longer than ALB idle timeout (60s)
timeout = 0                              # disable — WebSocket calls are long-lived
```

```bash
gunicorn -c gunicorn.conf.py server:app
```

### 2.3 Add `/health` endpoint

Required for load balancer health checks later.

```python
@app.get("/health")
async def health():
    return {"status": "ok"}
```

---

## Step 3: 30–80 Calls (m6i.large)

### 3.1 Upgrade instance

- Stop instance → change instance type to `m6i.large` → start
- No data loss, same EBS volume, same IP if Elastic IP attached
- 1-year reserved saves ~30%: ~₹4,200/mo vs ₹5,885/mo on-demand

### 3.2 Increase gunicorn workers to 4

```python
# gunicorn.conf.py
workers = 4   # 2 per vCPU on m6i.large
```

### 3.3 Add concurrency cap per worker

Prevent a single worker from accepting unlimited calls and OOMing.

```python
# server.py — reject calls when at capacity
MAX_CONCURRENT_CALLS = 20  # per worker

@app.websocket("/ws")
async def ws_endpoint(websocket: WebSocket):
    await websocket.accept()
    if active_call_count >= MAX_CONCURRENT_CALLS:
        logger.warning("At capacity — rejecting call")
        # Closing the WS makes the Exotel flow fall through to the Hangup applet
        await websocket.close()
        return
    ...
```

---

## Step 4: 150–300 Calls (ALB + ASG)

At this scale, the single-box model ends. Switch to:

- **ALB** (Application Load Balancer) with sticky sessions on WebSocket connections
- **ASG** (Auto Scaling Group) — scale out EC2 instances based on active call count
- **ElastiCache (Redis)** — shared session store across all instances
- **RDS** (if not already) — shared Postgres

ALB sticky sessions are critical: the Exotel WebSocket must stay connected to the same instance for the call lifetime. Use `lb_cookie` stickiness with a 1-hour duration.

---

## Cost Summary

| Stage | Monthly infra cost (INR) | Handles |
|---|---|---|
| Dev (t2.medium) | ₹2,845 | <20 calls |
| Early prod (m7g.medium) | ₹2,450 | <40 calls |
| Growth (m6i.large, reserved) | ₹4,200 | <80 calls |
| Scale (m6i.xlarge, reserved) | ₹7,800 | <150 calls |
| Enterprise (ALB + ASG) | ₹15,000–40,000+ | 300+ calls |

Server cost per call is negligible (~₹0.03–0.10). Real costs at scale are Gemini Live API and Exotel per-minute charges.

---

## Immediate Action Items

- [ ] Add 2GB swap to current t2.medium
- [ ] Set CloudWatch alarm on CPUCreditBalance < 20
- [ ] Move shared call state (active-call counts) to Redis (unblocks multi-worker)
- [ ] Add `/health` endpoint
- [ ] Add `gunicorn.conf.py`
- [ ] Plan migration to m7g.medium before going live with customers
