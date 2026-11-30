from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_tenant
from app.models import Tenant
from app.schemas import CallLogSummary, DashboardStats
from app.services import dashboard_service

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    stats = await dashboard_service.get_stats(tenant.id, db)

    recent_calls = [
        CallLogSummary(
            id=call.id,
            caller_number=call.caller_number,
            caller_name=call.caller_name,
            called_number=call.called_number,
            started_at=call.started_at,
            duration_seconds=call.duration_seconds,
            agent_name=agent_name,
            sentiment=call.sentiment,
        )
        for call, agent_name in stats["recent_calls"]
    ]

    return DashboardStats(
        total_calls_today=stats["total_calls_today"],
        total_calls_this_week=stats["total_calls_this_week"],
        avg_duration_seconds=stats["avg_duration_seconds"],
        total_agents=stats["total_agents"],
        total_numbers=stats["total_numbers"],
        recent_calls=recent_calls,
        call_volume_last_7_days=stats["call_volume_last_7_days"],
        sentiment_breakdown=stats["sentiment_breakdown"],
        csat=stats["csat"],
    )
