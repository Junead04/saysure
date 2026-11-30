from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Agent, CallLog, PhoneNumber


async def get_stats(tenant_id: UUID, db: AsyncSession) -> dict:
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=6)  # 7-day window inclusive of today

    result = await db.execute(
        select(func.count())
        .select_from(CallLog)
        .where(CallLog.tenant_id == tenant_id, CallLog.started_at >= today_start)
    )
    total_calls_today = result.scalar() or 0

    result = await db.execute(
        select(func.count())
        .select_from(CallLog)
        .where(CallLog.tenant_id == tenant_id, CallLog.started_at >= week_start)
    )
    total_calls_this_week = result.scalar() or 0

    result = await db.execute(
        select(func.avg(CallLog.duration_seconds)).where(CallLog.tenant_id == tenant_id)
    )
    avg_duration_seconds = result.scalar() or 0.0

    result = await db.execute(
        select(func.count()).select_from(Agent).where(Agent.tenant_id == tenant_id)
    )
    total_agents = result.scalar() or 0

    result = await db.execute(
        select(func.count()).select_from(PhoneNumber).where(PhoneNumber.tenant_id == tenant_id)
    )
    total_numbers = result.scalar() or 0

    result = await db.execute(
        select(CallLog, Agent.name.label("agent_name"))
        .outerjoin(Agent, CallLog.agent_id == Agent.id)
        .where(CallLog.tenant_id == tenant_id)
        .order_by(CallLog.started_at.desc())
        .limit(5)
    )
    recent_calls = result.all()

    # Call volume per day, last 7 days (UTC). Fill missing days with 0.
    day_col = cast(CallLog.started_at, Date).label("day")
    result = await db.execute(
        select(day_col, func.count().label("cnt"))
        .where(CallLog.tenant_id == tenant_id, CallLog.started_at >= week_start)
        .group_by(day_col)
    )
    counts_by_day = {row.day.isoformat(): row.cnt for row in result.all()}
    call_volume_last_7_days = []
    for i in range(7):
        d = (week_start + timedelta(days=i)).date()
        call_volume_last_7_days.append({"date": d.isoformat(), "count": counts_by_day.get(d.isoformat(), 0)})

    # Sentiment breakdown, last 7 days.
    result = await db.execute(
        select(CallLog.sentiment, func.count().label("cnt"))
        .where(CallLog.tenant_id == tenant_id, CallLog.started_at >= week_start)
        .group_by(CallLog.sentiment)
    )
    sentiment_counts = {"positive": 0, "neutral": 0, "negative": 0, "unclassified": 0}
    for row in result.all():
        bucket = (row.sentiment or "").lower()
        if bucket in ("positive", "neutral", "negative"):
            sentiment_counts[bucket] = row.cnt
        else:
            sentiment_counts["unclassified"] += row.cnt

    # CSAT stats, last 7 days.
    result = await db.execute(
        select(func.avg(CallLog.csat_score), func.count(CallLog.csat_score))
        .where(
            CallLog.tenant_id == tenant_id,
            CallLog.started_at >= week_start,
            CallLog.csat_score.isnot(None),
        )
    )
    csat_row = result.one()
    csat_avg = float(csat_row[0]) if csat_row[0] is not None else None
    csat_total = csat_row[1] or 0

    result = await db.execute(
        select(CallLog.csat_score, func.count().label("cnt"))
        .where(
            CallLog.tenant_id == tenant_id,
            CallLog.started_at >= week_start,
            CallLog.csat_score.isnot(None),
        )
        .group_by(CallLog.csat_score)
    )
    csat_distribution = {str(row.csat_score): row.cnt for row in result.all()}

    return {
        "total_calls_today": total_calls_today,
        "total_calls_this_week": total_calls_this_week,
        "avg_duration_seconds": float(avg_duration_seconds),
        "total_agents": total_agents,
        "total_numbers": total_numbers,
        "recent_calls": recent_calls,
        "call_volume_last_7_days": call_volume_last_7_days,
        "sentiment_breakdown": sentiment_counts,
        "csat": {
            "avg_score": csat_avg,
            "total_rated": csat_total,
            "distribution": csat_distribution,
        },
    }
