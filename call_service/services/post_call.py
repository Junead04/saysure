"""Post-call processing: generate summary + sentiment + CSAT via Gemini,
then UPDATE the call_logs row. Fire-and-forget; failures only log."""
import json

from google import genai as google_genai
from google.genai import types as genai_types
from loguru import logger

from config import settings
from services import db

_SENTIMENTS = {"positive", "neutral", "negative"}


async def classify_and_store(call_log_id: str, transcript: list[dict] | None) -> None:
    """Run Gemini summary+sentiment+CSAT on transcript and write to the row. Idempotent / best-effort."""
    if not transcript:
        return
    if not db.pool:
        logger.warning("post_call.classify_and_store skipped: db pool not initialized")
        return

    try:
        transcript_text = "\n".join(
            f"{entry.get('role', '').upper()}: {entry.get('content', '')}"
            for entry in transcript
            if entry.get("content")
        )
        if not transcript_text.strip():
            return

        client = google_genai.Client(api_key=settings.GOOGLE_API_KEY)
        response = await client.aio.models.generate_content(
            model="gemini-2.5-flash",
            contents=(
                "Analyze this phone call between an AI agent and a customer. Return JSON with three fields:\n"
                "- summary: 3-5 sentence factual summary covering what the caller needed, what the agent did, and the outcome.\n"
                "- sentiment: the caller's overall sentiment — exactly one of: positive, neutral, negative.\n"
                "- csat_score: if the agent asked the caller to rate the service on a scale of 1 to 10 and the caller gave a numeric rating, extract that integer (1-10). "
                "The caller may say it as a word (e.g. 'seven', 'eight out of ten') — convert to integer. "
                "If no rating was given or it was unclear, return null.\n\n"
                f"Transcript:\n{transcript_text}"
            ),
            config=genai_types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema={
                    "type": "OBJECT",
                    "properties": {
                        "summary": {"type": "STRING"},
                        "sentiment": {"type": "STRING", "enum": ["positive", "neutral", "negative"]},
                        "csat_score": {"type": "INTEGER", "nullable": True},
                    },
                    "required": ["summary", "sentiment"],
                },
            ),
        )
        parsed = json.loads(response.text)
        summary = (parsed.get("summary") or "").strip() or None
        sentiment = (parsed.get("sentiment") or "").strip().lower()
        sentiment = sentiment if sentiment in _SENTIMENTS else None

        raw_csat = parsed.get("csat_score")
        csat_score = None
        if isinstance(raw_csat, int) and 1 <= raw_csat <= 10:
            csat_score = raw_csat

        await db.pool.execute(
            "UPDATE call_logs SET summary = $1, sentiment = $2, csat_score = $3 WHERE id = $4",
            summary, sentiment, csat_score, call_log_id,
        )
        logger.info(f"post-call: classified {call_log_id[:8]}... sentiment={sentiment} csat={csat_score}")
    except Exception as e:
        logger.warning(f"post-call classify failed for {call_log_id}: {type(e).__name__}: {e}")
