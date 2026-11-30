from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_admin
from app.models.tenant import Tenant
from app.schemas.admin import AddCreditsRequest, AddCreditsResponse, TenantAdminResponse
from app.services import admin_service, credit_service, dashboard_service

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/dashboard")
async def get_admin_dashboard(
    _admin: Tenant = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    return await admin_service.get_platform_stats(db)


@router.get("/tenants/{tenant_id}/dashboard")
async def get_tenant_dashboard(
    tenant_id: UUID,
    _admin: Tenant = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await admin_service.get_tenant_by_id(tenant_id, db)
    if not tenant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
    stats = await dashboard_service.get_stats(tenant_id, db)
    # Serialize recent_calls (SQLAlchemy Row objects)
    recent_calls = []
    for row in stats.get("recent_calls", []):
        call = row[0]
        agent_name = row[1] if len(row) > 1 else None
        recent_calls.append({
            "id": str(call.id),
            "caller_number": call.caller_number,
            "caller_name": call.caller_name,
            "called_number": call.called_number,
            "duration_seconds": call.duration_seconds,
            "started_at": call.started_at.isoformat() if call.started_at else None,
            "sentiment": call.sentiment,
            "agent_name": agent_name,
        })
    stats["recent_calls"] = recent_calls
    stats["tenant"] = {
        "id": str(tenant.id),
        "name": tenant.name,
        "email": tenant.email,
        "credits_balance": float(tenant.credits_balance),
    }
    return stats


@router.get("/tenants", response_model=list[TenantAdminResponse])
async def list_tenants(
    _admin: Tenant = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    return await admin_service.list_tenants_with_stats(db)


@router.post("/tenants/{tenant_id}/credits", response_model=AddCreditsResponse)
async def add_credits_to_tenant(
    tenant_id: UUID,
    body: AddCreditsRequest,
    _admin: Tenant = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    tenant = await admin_service.get_tenant_by_id(tenant_id, db)
    if not tenant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

    new_balance = await credit_service.add_credits(
        tenant_id=tenant_id,
        amount=body.amount,
        type="bonus",
        description=body.description,
        db=db,
    )
    return AddCreditsResponse(tenant_id=tenant_id, new_balance=new_balance)
