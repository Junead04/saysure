from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Tenant


async def update_tenant(tenant: Tenant, update_data: dict, db: AsyncSession) -> Tenant:
    for field, value in update_data.items():
        setattr(tenant, field, value)

    await db.commit()
    await db.refresh(tenant)
    return tenant
