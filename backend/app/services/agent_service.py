from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Agent


async def list_agents(tenant_id: UUID, db: AsyncSession) -> list[Agent]:
    result = await db.execute(select(Agent).where(Agent.tenant_id == tenant_id))
    return list(result.scalars().all())


async def create_agent(tenant_id: UUID, data: dict, db: AsyncSession) -> Agent:
    agent = Agent(tenant_id=tenant_id, **data)
    db.add(agent)
    await db.commit()
    await db.refresh(agent)
    return agent


async def get_agent(agent_id: UUID, tenant_id: UUID, db: AsyncSession) -> Agent | None:
    result = await db.execute(
        select(Agent).where(Agent.id == agent_id, Agent.tenant_id == tenant_id)
    )
    return result.scalars().first()


async def update_agent(agent_id: UUID, tenant_id: UUID, update_data: dict, db: AsyncSession) -> Agent | None:
    agent = await get_agent(agent_id, tenant_id, db)
    if not agent:
        return None

    for field, value in update_data.items():
        setattr(agent, field, value)

    await db.commit()
    await db.refresh(agent)
    return agent


async def delete_agent(agent_id: UUID, tenant_id: UUID, db: AsyncSession) -> bool:
    agent = await get_agent(agent_id, tenant_id, db)
    if not agent:
        return False

    await db.delete(agent)
    await db.commit()
    return True
