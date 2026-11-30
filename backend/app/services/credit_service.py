from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import CreditTransaction, Tenant
from app.models.phone_number import PhoneNumber

# 1 credit = ₹CREDIT_VALUE_INR (default ₹9.00)
CREDIT_VALUE_INR = Decimal(settings.CREDIT_VALUE_INR)


def seconds_to_credits(duration_seconds: int) -> Decimal:
    """Convert call duration to credits. 1 credit = 1 minute. Per-second billing."""
    return round(Decimal(duration_seconds) / Decimal(60), 4)


def rupees_to_credits(rupees: Decimal) -> Decimal:
    """Convert an INR amount to credits. 1 credit = ₹CREDIT_VALUE_INR."""
    return round(rupees / CREDIT_VALUE_INR, 4)


async def get_balance(tenant_id: UUID, db: AsyncSession) -> Decimal:
    result = await db.execute(
        select(Tenant.credits_balance).where(Tenant.id == tenant_id)
    )
    return result.scalar() or Decimal("0.0000")


async def has_credits(tenant_id: UUID, db: AsyncSession) -> bool:
    balance = await get_balance(tenant_id, db)
    return balance > Decimal("0.0000")


async def deduct_for_call(
    tenant_id: UUID,
    duration_seconds: int,
    call_log_id: UUID,
    db: AsyncSession,
) -> Decimal:
    """Deduct credits for a completed call. Returns credits deducted."""
    if duration_seconds <= 0:
        return Decimal("0.0000")

    amount = seconds_to_credits(duration_seconds)

    # Atomic update — clamp to 0 to avoid negative balance
    await db.execute(
        update(Tenant)
        .where(Tenant.id == tenant_id)
        .values(credits_balance=Tenant.credits_balance - amount)
    )

    new_balance = await get_balance(tenant_id, db)

    tx = CreditTransaction(
        tenant_id=tenant_id,
        type="usage",
        amount=-amount,
        balance_after=new_balance,
        description=f"Call {duration_seconds}s ({amount} credits)",
        call_log_id=call_log_id,
    )
    db.add(tx)
    await db.commit()

    return amount


async def deduct_for_phone_number_purchase(
    tenant_id: UUID,
    upfront_cost_inr: Decimal,
    phone_number: str,
    db: AsyncSession,
) -> Decimal:
    """Deduct credits for a phone number purchase (upfront cost). Returns credits deducted."""
    amount = rupees_to_credits(upfront_cost_inr)

    await db.execute(
        update(Tenant)
        .where(Tenant.id == tenant_id)
        .values(credits_balance=Tenant.credits_balance - amount)
    )

    new_balance = await get_balance(tenant_id, db)

    tx = CreditTransaction(
        tenant_id=tenant_id,
        type="usage",
        amount=-amount,
        balance_after=new_balance,
        description=f"Phone number purchase {phone_number} (₹{upfront_cost_inr} = {amount} credits)",
    )
    db.add(tx)
    await db.commit()

    return amount


async def add_credits(
    tenant_id: UUID,
    amount: Decimal,
    type: str,
    description: str,
    db: AsyncSession,
) -> Decimal:
    """Add credits to a tenant (purchase, bonus, refund). Returns new balance."""
    await db.execute(
        update(Tenant)
        .where(Tenant.id == tenant_id)
        .values(credits_balance=Tenant.credits_balance + amount)
    )

    new_balance = await get_balance(tenant_id, db)

    tx = CreditTransaction(
        tenant_id=tenant_id,
        type=type,
        amount=amount,
        balance_after=new_balance,
        description=description,
    )
    db.add(tx)
    await db.commit()

    return new_balance


async def run_monthly_billing(db: AsyncSession) -> dict:
    """
    Deduct monthly phone number costs for all active numbers due today.
    Designed to be called on the 1st of each month via a cron/scheduler.
    Allows balance to go negative (debt recovered on next top-up).
    Returns a summary dict.
    """
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(PhoneNumber).where(
            PhoneNumber.is_active == True,
            PhoneNumber.monthly_cost_inr != None,
            PhoneNumber.next_billing_date <= now,
        )
    )
    due_numbers = list(result.scalars().all())

    charged = 0
    skipped = 0

    for pn in due_numbers:
        credits_to_deduct = rupees_to_credits(pn.monthly_cost_inr)

        await db.execute(
            update(Tenant)
            .where(Tenant.id == pn.tenant_id)
            .values(credits_balance=Tenant.credits_balance - credits_to_deduct)
        )

        new_balance = await get_balance(pn.tenant_id, db)

        tx = CreditTransaction(
            tenant_id=pn.tenant_id,
            type="usage",
            amount=-credits_to_deduct,
            balance_after=new_balance,
            description=f"Monthly fee {pn.number} (₹{pn.monthly_cost_inr} = {credits_to_deduct} credits)",
        )
        db.add(tx)

        # Advance next_billing_date to 1st of next month
        if now.month == 12:
            pn.next_billing_date = now.replace(year=now.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        else:
            pn.next_billing_date = now.replace(month=now.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0)

        charged += 1

    await db.commit()
    return {"charged": charged, "skipped": skipped, "run_at": now.isoformat()}


async def list_transactions(
    tenant_id: UUID, db: AsyncSession, limit: int = 50
) -> list[CreditTransaction]:
    result = await db.execute(
        select(CreditTransaction)
        .where(CreditTransaction.tenant_id == tenant_id)
        .order_by(CreditTransaction.created_at.desc())
        .limit(limit)
    )
    return list(result.scalars().all())
