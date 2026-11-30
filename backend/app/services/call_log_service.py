import json
from datetime import datetime
from uuid import UUID

from google import genai as google_genai
from google.genai import types as genai_types
from sqlalchemy import select, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Agent, CallLog
from app.services import exotel_service
from app.services.exotel_service import ExotelError

ALLOWED_SENTIMENTS = {"positive", "neutral", "negative"}


async def list_call_logs(
    tenant_id: UUID,
    db: AsyncSession,
    limit: int = 50,
    offset: int = 0,
    search: str | None = None,
    sentiment: str | None = None,
    started_after: datetime | None = None,
    agent_id: str | None = None,
) -> list[tuple[CallLog, str | None]]:
    query = (
        select(CallLog, Agent.name.label("agent_name"))
        .outerjoin(Agent, CallLog.agent_id == Agent.id)
        .where(CallLog.tenant_id == tenant_id)
    )

    if search:
        pattern = f"%{search}%"
        query = query.where(
            or_(
                CallLog.caller_number.ilike(pattern),
                CallLog.called_number.ilike(pattern),
                CallLog.caller_name.ilike(pattern),
            )
        )

    if sentiment:
        bucket = sentiment.lower()
        if bucket == "unclassified":
            query = query.where(CallLog.sentiment.is_(None))
        elif bucket in ALLOWED_SENTIMENTS:
            query = query.where(CallLog.sentiment == bucket)

    if started_after is not None:
        query = query.where(CallLog.started_at >= started_after)

    if agent_id:
        query = query.where(CallLog.agent_id == agent_id)

    query = query.order_by(CallLog.started_at.desc()).offset(offset).limit(limit)
    result = await db.execute(query)
    return list(result.all())


async def get_call_log(
    call_id: str, tenant_id: UUID, db: AsyncSession
) -> tuple[CallLog, str | None] | None:
    result = await db.execute(
        select(CallLog, Agent.name.label("agent_name"))
        .outerjoin(Agent, CallLog.agent_id == Agent.id)
        .where(CallLog.id == call_id, CallLog.tenant_id == tenant_id)
    )
    return result.one_or_none()


async def get_recording_urls(
    call_id: str, tenant_id: UUID, db: AsyncSession
) -> dict | None:
    """Return recording URLs for a call.

    Serves the stored recording_url when present; otherwise lazily fetches it
    from the Exotel Call details API and caches it on the row. Returns None if
    the call log is not found, raises RecordingNotFoundError if no recording
    exists, ExotelRecordingError if the Exotel API call fails.
    """
    result = await db.execute(
        select(CallLog).where(CallLog.id == call_id, CallLog.tenant_id == tenant_id)
    )
    call = result.scalar_one_or_none()
    if not call:
        return None

    if call.recording_url:
        return {"mp3_url": call.recording_url, "wav_url": None}

    if not call.call_sid:
        raise RecordingNotFoundError()

    # Lazy fallback: Exotel populates RecordingUrl with some delay after call end
    try:
        details = await exotel_service.get_call_details(call.call_sid)
    except ExotelError as e:
        raise ExotelRecordingError(e.status_code, e.detail)

    recording_url = details.get("RecordingUrl")
    if not recording_url or not str(recording_url).startswith("http"):
        raise RecordingNotFoundError()

    call.recording_url = str(recording_url)
    await db.commit()
    return {"mp3_url": call.recording_url, "wav_url": None}


async def generate_and_store_summary(
    call_id: str, tenant_id: UUID, db: AsyncSession
) -> str:
    """Generate a summary + sentiment classification using Gemini, persist both, return the summary."""
    result = await db.execute(
        select(CallLog).where(CallLog.id == call_id, CallLog.tenant_id == tenant_id)
    )
    call = result.scalar_one_or_none()
    if not call:
        raise ValueError("Call log not found")
    if not call.transcript:
        raise ValueError("No transcript available for this call")

    transcript_text = "\n".join(
        f"{entry['role'].upper()}: {entry['content']}"
        for entry in call.transcript
    )

    client = google_genai.Client(api_key=settings.GOOGLE_API_KEY)
    response = await client.aio.models.generate_content(
        model="gemini-2.5-flash",
        contents=(
            "Analyze this phone call between an AI agent and a customer. Return JSON with two fields:\n"
            "- summary: 3-5 sentence factual summary covering what the caller needed, what the agent did, and the outcome.\n"
            "- sentiment: the caller's overall sentiment — exactly one of: positive, neutral, negative.\n\n"
            f"Transcript:\n{transcript_text}"
        ),
        config=genai_types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema={
                "type": "OBJECT",
                "properties": {
                    "summary": {"type": "STRING"},
                    "sentiment": {"type": "STRING", "enum": ["positive", "neutral", "negative"]},
                },
                "required": ["summary", "sentiment"],
            },
        ),
    )

    parsed = json.loads(response.text)
    summary = (parsed.get("summary") or "").strip()
    sentiment = (parsed.get("sentiment") or "").strip().lower()
    if sentiment not in ALLOWED_SENTIMENTS:
        sentiment = None

    call.summary = summary
    call.sentiment = sentiment
    await db.commit()
    return summary


class RecordingNotFoundError(Exception):
    pass


class ExotelRecordingError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
