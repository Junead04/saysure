from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_tenant
from app.models import Tenant
from app.schemas import CallLogDetail, CallLogSummary
from app.services import call_log_service
from app.services.call_log_service import ExotelRecordingError, RecordingNotFoundError

router = APIRouter(prefix="/api/call-logs", tags=["call-logs"])


@router.get("", response_model=list[CallLogSummary])
async def list_call_logs(
    limit: int = 50,
    offset: int = 0,
    search: str | None = None,
    sentiment: str | None = None,
    started_after: datetime | None = None,
    agent_id: str | None = None,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    rows = await call_log_service.list_call_logs(
        tenant.id, db, limit, offset, search, sentiment, started_after, agent_id
    )
    return [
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
        for call, agent_name in rows
    ]


@router.get("/{call_id}", response_model=CallLogDetail)
async def get_call_log(
    call_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    row = await call_log_service.get_call_log(call_id, tenant.id, db)
    if not row:
        raise HTTPException(status_code=404, detail="Call log not found")

    call, agent_name = row
    return CallLogDetail(
        id=call.id,
        caller_number=call.caller_number,
        caller_name=call.caller_name,
        called_number=call.called_number,
        started_at=call.started_at,
        ended_at=call.ended_at,
        duration_seconds=call.duration_seconds,
        transcript=call.transcript,
        recording_url=call.recording_url,
        summary=call.summary,
        sentiment=call.sentiment,
        agent_name=agent_name,
    )


@router.post("/{call_id}/summary")
async def generate_summary(
    call_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    try:
        summary = await call_log_service.generate_and_store_summary(call_id, tenant.id, db)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"summary": summary}


@router.get("/{call_id}/recording")
async def get_recording(
    call_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await call_log_service.get_recording_urls(call_id, tenant.id, db)
    except RecordingNotFoundError:
        raise HTTPException(status_code=404, detail="No recording available for this call")
    except ExotelRecordingError as e:
        raise HTTPException(status_code=e.status_code, detail=e.detail)

    if result is None:
        raise HTTPException(status_code=404, detail="Call log not found")
    return result
