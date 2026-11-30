from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.call_log import CallLog
from app.models.tenant import Tenant


async def list_tenants_with_stats(db: AsyncSession) -> list[dict]:
    """Return all tenants with their total call count."""
    result = await db.execute(
        select(
            Tenant,
            func.count(CallLog.id).label("total_calls"),
        )
        .outerjoin(CallLog, CallLog.tenant_id == Tenant.id)
        .group_by(Tenant.id)
        .order_by(Tenant.created_at.desc())
    )
    rows = result.all()

    tenants = []
    for tenant, total_calls in rows:
        tenants.append({
            "id": tenant.id,
            "name": tenant.name,
            "email": tenant.email,
            "credits_balance": tenant.credits_balance,
            "is_admin": tenant.is_admin,
            "created_at": tenant.created_at,
            "total_calls": total_calls,
        })
    return tenants


async def get_platform_stats(db: AsyncSession) -> dict:
    """Aggregate stats across all tenants for the admin dashboard."""
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=6)

    total_tenants = (await db.execute(select(func.count()).select_from(Tenant))).scalar() or 0

    total_calls_today = (
        await db.execute(
            select(func.count()).select_from(CallLog).where(CallLog.started_at >= today_start)
        )
    ).scalar() or 0

    total_calls_this_week = (
        await db.execute(
            select(func.count()).select_from(CallLog).where(CallLog.started_at >= week_start)
        )
    ).scalar() or 0

    total_calls_all_time = (
        await db.execute(select(func.count()).select_from(CallLog))
    ).scalar() or 0

    total_credits = (
        await db.execute(select(func.sum(Tenant.credits_balance)))
    ).scalar() or 0

    # Call volume last 7 days (all tenants)
    day_col = cast(CallLog.started_at, Date).label("day")
    volume_rows = (
        await db.execute(
            select(day_col, func.count().label("cnt"))
            .where(CallLog.started_at >= week_start)
            .group_by(day_col)
        )
    ).all()
    counts_by_day = {row.day.isoformat(): row.cnt for row in volume_rows}
    call_volume_last_7_days = []
    for i in range(7):
        d = (week_start + timedelta(days=i)).date()
        call_volume_last_7_days.append({"date": d.isoformat(), "count": counts_by_day.get(d.isoformat(), 0)})

    # Top 5 tenants by total calls
    top_rows = (
        await db.execute(
            select(Tenant.id, Tenant.name, Tenant.email, Tenant.credits_balance, func.count(CallLog.id).label("total_calls"))
            .outerjoin(CallLog, CallLog.tenant_id == Tenant.id)
            .group_by(Tenant.id)
            .order_by(func.count(CallLog.id).desc())
            .limit(5)
        )
    ).all()
    top_tenants = [
        {"id": str(r.id), "name": r.name, "email": r.email, "credits_balance": float(r.credits_balance), "total_calls": r.total_calls}
        for r in top_rows
    ]

    return {
        "total_tenants": total_tenants,
        "total_calls_today": total_calls_today,
        "total_calls_this_week": total_calls_this_week,
        "total_calls_all_time": total_calls_all_time,
        "total_credits_in_system": float(total_credits),
        "call_volume_last_7_days": call_volume_last_7_days,
        "top_tenants_by_calls": top_tenants,
    }


async def get_tenant_by_id(tenant_id: UUID, db: AsyncSession) -> Tenant | None:
    return await db.get(Tenant, tenant_id)
