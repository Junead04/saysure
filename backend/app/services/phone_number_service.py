import re
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Agent, PhoneNumber, Tenant
from app.services import credit_service, exotel_service


def normalize_msisdn(raw: str) -> str:
    """Normalize a phone number to canonical E.164 form (+91 for India).

    Exotel may return numbers as "0XXXXXXXXXX", bare 10 digits, "91XXXXXXXXXX"
    or "+91XXXXXXXXXX" — call routing does an exact string match on
    phone_numbers.number, so DB writes and lookups must agree on this form.
    Duplicated in call_service (same pattern as the shared encryption helper).
    """
    stripped = re.sub(r"[\s\-()]", "", raw or "")
    if stripped.startswith("+"):
        return stripped
    if stripped.startswith("00"):
        return "+" + stripped[2:]
    if stripped.startswith("0") and len(stripped) == 11 and stripped.isdigit():
        return "+91" + stripped[-10:]
    if len(stripped) == 10 and stripped.isdigit():
        return "+91" + stripped
    if len(stripped) == 12 and stripped.isdigit() and stripped.startswith("91"):
        return "+" + stripped
    return stripped


async def list_numbers(tenant_id: UUID, db: AsyncSession) -> list[PhoneNumber]:
    result = await db.execute(
        select(PhoneNumber)
        .options(selectinload(PhoneNumber.agent))
        .where(PhoneNumber.tenant_id == tenant_id)
        .order_by(PhoneNumber.created_at.desc())
    )
    return list(result.scalars().all())


async def search_available(
    number_type: str = "Landline", region: str | None = None
) -> list[dict]:
    """Search Exotel for available Indian ExoPhones."""
    return await exotel_service.search_available(number_type, region)


def _first_of_next_month() -> datetime:
    now = datetime.now(timezone.utc)
    if now.month == 12:
        return now.replace(year=now.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    return now.replace(month=now.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0)


async def purchase_number(
    phone_number: str, tenant: Tenant, db: AsyncSession,
    upfront_cost_inr: str | None = None, monthly_cost_inr: str | None = None
) -> PhoneNumber:
    """Purchase a number via Exotel and save it. Raises ExotelError or InsufficientCreditsError on failure."""
    # Check and deduct credits for upfront cost before purchasing
    if upfront_cost_inr:
        cost = Decimal(upfront_cost_inr)
        credits_required = credit_service.rupees_to_credits(cost)
        balance = await credit_service.get_balance(tenant.id, db)
        if balance < credits_required:
            raise InsufficientCreditsError(
                f"Insufficient credits. Required: {credits_required}, available: {balance}"
            )

    exotel_number_sid = await exotel_service.purchase_number(phone_number)

    number = normalize_msisdn(phone_number)
    pn = PhoneNumber(
        number=number,
        tenant_id=tenant.id,
        exotel_number_sid=exotel_number_sid,
        is_active=True,
        monthly_cost_inr=Decimal(monthly_cost_inr) if monthly_cost_inr else None,
        next_billing_date=_first_of_next_month() if monthly_cost_inr else None,
    )
    db.add(pn)
    await db.commit()
    await db.refresh(pn)

    # Deduct upfront cost credits after successful purchase
    if upfront_cost_inr:
        await credit_service.deduct_for_phone_number_purchase(
            tenant.id, Decimal(upfront_cost_inr), number, db
        )

    return pn


async def assign_agent(
    number: str, agent_id: UUID, tenant_id: UUID, db: AsyncSession
) -> PhoneNumber | None:
    """Assign an agent to a phone number. Returns None if number or agent not found."""
    result = await db.execute(
        select(PhoneNumber)
        .options(selectinload(PhoneNumber.agent))
        .where(PhoneNumber.number == number, PhoneNumber.tenant_id == tenant_id)
    )
    pn = result.scalar_one_or_none()
    if not pn:
        return None

    agent = await db.get(Agent, agent_id)
    if not agent or agent.tenant_id != tenant_id:
        raise AgentNotFoundError()

    pn.agent_id = agent_id
    await db.commit()
    await db.refresh(pn, attribute_names=["agent"])
    return pn


async def toggle_number(number: str, tenant_id: UUID, db: AsyncSession) -> PhoneNumber | None:
    result = await db.execute(
        select(PhoneNumber)
        .options(selectinload(PhoneNumber.agent))
        .where(PhoneNumber.number == number, PhoneNumber.tenant_id == tenant_id)
    )
    pn = result.scalar_one_or_none()
    if not pn:
        return None

    pn.is_active = not pn.is_active
    await db.commit()
    await db.refresh(pn)
    return pn


async def delete_number(number: str, tenant_id: UUID, db: AsyncSession) -> bool:
    result = await db.execute(
        select(PhoneNumber).where(
            PhoneNumber.number == number, PhoneNumber.tenant_id == tenant_id
        )
    )
    pn = result.scalar_one_or_none()
    if not pn:
        return False

    # Legacy / NULL-SID rows still delete locally without a provider call
    if pn.exotel_number_sid:
        await exotel_service.release_number(pn.exotel_number_sid)

    await db.delete(pn)
    await db.commit()
    return True


class InsufficientCreditsError(Exception):
    def __init__(self, detail: str = "Insufficient credits to purchase this number"):
        self.detail = detail


class AgentNotFoundError(Exception):
    pass
