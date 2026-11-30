import asyncpg
from loguru import logger

from config import settings

pool: asyncpg.Pool | None = None


async def init_pool():
    """Create the asyncpg connection pool. Call on startup."""
    global pool
    pool = await asyncpg.create_pool(settings.dsn, min_size=2, max_size=10)
    logger.info("Database pool created")


async def close_pool():
    """Close the pool. Call on shutdown."""
    global pool
    if pool:
        await pool.close()
        logger.info("Database pool closed")


async def get_agent_config(called_number: str) -> dict | None:
    """Look up agent config by phone number.
    Single JOIN: phone_numbers → agents → servicenow_credentials.
    Returns dict with all config needed to run a call, or None if number not found.
    """
    query = """
        SELECT
            a.id as agent_id,
            a.tenant_id,
            a.name as agent_name,
            a.system_prompt,
            a.voice,
            a.accent,
            a.greeting,
            a.language,
            a.silence_timeout_seconds,
            a.check_in_interval_seconds,
            a.max_call_duration_seconds,
            t.timezone,
            sc.instance_url,
            sc.api_key_encrypted,
            sc.username_encrypted,
            sc.password_encrypted
        FROM phone_numbers pn
        JOIN agents a ON pn.agent_id = a.id
        JOIN tenants t ON a.tenant_id = t.id
        LEFT JOIN servicenow_credentials sc ON a.servicenow_credential_id = sc.id
        WHERE pn.number = $1 AND pn.is_active = true
    """
    row = await pool.fetchrow(query, called_number)
    if not row:
        return None
    return dict(row)


async def save_call_log(
    tenant_id: str,
    agent_id: str,
    call_sid: str,
    caller_number: str,
    called_number: str,
    started_at,
    ended_at,
    duration_seconds: int,
    transcript: list[dict] | None,
    summary: str | None = None,
    caller_name: str | None = None,
) -> str:
    """Insert a call log and return its ID."""
    import json

    query = """
        INSERT INTO call_logs
            (id, tenant_id, agent_id, call_sid, caller_number, called_number,
             started_at, ended_at, duration_seconds, transcript, summary, caller_name)
        VALUES
            (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
        RETURNING id
    """
    transcript_json = json.dumps(transcript) if transcript else None
    row = await pool.fetchrow(
        query,
        tenant_id,
        agent_id,
        call_sid,
        caller_number,
        called_number,
        started_at,
        ended_at,
        duration_seconds,
        transcript_json,
        summary,
        caller_name or None,
    )
    call_log_id = str(row["id"])

    # Deduct credits per-second (1 credit = 1 minute)
    if duration_seconds and duration_seconds > 0:
        credits_used = round(duration_seconds / 60, 4)
        await pool.execute(
            """
            UPDATE tenants
            SET credits_balance = credits_balance - $1
            WHERE id = $2
            """,
            credits_used,
            tenant_id,
        )
        new_balance = await pool.fetchval(
            "SELECT credits_balance FROM tenants WHERE id = $1", tenant_id
        )
        await pool.execute(
            """
            INSERT INTO credit_transactions
                (id, tenant_id, type, amount, balance_after, description, call_log_id, created_at)
            VALUES
                (gen_random_uuid(), $1, 'usage', $2, $3, $4, $5, now())
            """,
            tenant_id,
            -credits_used,
            new_balance,
            f"Call {duration_seconds}s ({credits_used} credits)",
            call_log_id,
        )
        logger.info(f"Deducted {credits_used} credits for tenant {tenant_id[:8]}... (balance: {new_balance})")

    return call_log_id


async def check_credits(tenant_id: str) -> bool:
    """Return True if tenant has credits remaining."""
    balance = await pool.fetchval(
        "SELECT credits_balance FROM tenants WHERE id = $1", tenant_id
    )
    return balance is not None and float(balance) > 0


async def get_call_history(caller_number: str, limit: int = 10) -> list[dict]:
    """Return the last N calls from this phone number across all tenants."""
    rows = await pool.fetch(
        """
        SELECT started_at, duration_seconds, transcript
        FROM call_logs
        WHERE caller_number = $1
        ORDER BY started_at DESC
        LIMIT $2
        """,
        caller_number,
        limit,
    )
    history = []
    for row in rows:
        transcript = row["transcript"] or []
        if isinstance(transcript, str):
            import json
            transcript = json.loads(transcript)
        # Pull first caller turn and last agent turn as a brief summary
        caller_turns = [t["content"] for t in transcript if t.get("role") == "caller" and t.get("content")]
        agent_turns = [t["content"] for t in transcript if t.get("role") == "agent" and t.get("content")]
        history.append({
            "started_at": row["started_at"],
            "duration_seconds": row["duration_seconds"] or 0,
            "first_caller_message": caller_turns[0] if caller_turns else None,
            "last_agent_message": agent_turns[-1] if agent_turns else None,
        })
    return history


async def get_all_voices() -> list[str]:
    """Return all distinct voice names configured across agents."""
    rows = await pool.fetch(
        "SELECT DISTINCT voice FROM agents WHERE voice IS NOT NULL AND voice != ''"
    )
    return [r["voice"] for r in rows]


async def update_call_recording(call_sid: str, recording_url: str):
    """Update a call log with the Exotel recording URL."""
    query = """
        UPDATE call_logs
        SET recording_url = $1
        WHERE call_sid = $2
    """
    await pool.execute(query, recording_url, call_sid)


async def save_scheduled_callback(
    tenant_id: str,
    agent_id: str,
    caller_number: str,
    called_number: str,
    scheduled_at,
    notes: str = "",
) -> str:
    """Insert a scheduled callback and return its UUID."""
    row = await pool.fetchrow(
        """
        INSERT INTO scheduled_callbacks
            (id, tenant_id, agent_id, caller_number, called_number, scheduled_at, notes, status, created_at)
        VALUES
            (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 'pending', now())
        RETURNING id
        """,
        tenant_id,
        agent_id,
        caller_number,
        called_number,
        scheduled_at,
        notes or None,
    )
    return str(row["id"])


async def get_pending_callbacks() -> list[dict]:
    """Return callbacks due now that are still pending, oldest first."""
    rows = await pool.fetch(
        """
        SELECT id, caller_number, called_number
        FROM scheduled_callbacks
        WHERE status = 'pending' AND scheduled_at <= now()
        ORDER BY scheduled_at ASC
        LIMIT 50
        """
    )
    return [dict(r) for r in rows]


async def mark_callback_fired(callback_id: str, success: bool) -> None:
    """Mark a callback as fired or failed."""
    status = "fired" if success else "failed"
    await pool.execute(
        """
        UPDATE scheduled_callbacks
        SET status = $1, fired_at = now()
        WHERE id = $2
        """,
        status,
        callback_id,
    )
