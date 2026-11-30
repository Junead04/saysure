from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Tenant
from app.schemas import TenantResponse, TenantUpdate
from app.dependencies import get_current_tenant
from app.services import tenant_service

router = APIRouter(prefix="/api/tenants", tags=["tenants"])


@router.get("/me", response_model=TenantResponse)
async def get_me(tenant: Tenant = Depends(get_current_tenant)):
    return tenant


@router.put("/me", response_model=TenantResponse)
async def update_me(
    data: TenantUpdate,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    return await tenant_service.update_tenant(tenant, data.model_dump(exclude_unset=True), db)
