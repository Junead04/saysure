from decimal import Decimal
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_tenant
from app.models import Tenant
from app.services import credit_service

PACKAGES = {
    "starter":  {"credits": Decimal("500"),   "name": "Starter Pack — 500 minutes"},
    "pro":      {"credits": Decimal("2000"),  "name": "Pro Pack — 2,000 minutes"},
    "business": {"credits": Decimal("10000"), "name": "Business Pack — 10,000 minutes"},
}

router = APIRouter(prefix="/api/credits", tags=["credits"])


class CreditBalanceResponse(BaseModel):
    balance: Decimal
    model_config = ConfigDict(from_attributes=True)


class CreditTransactionResponse(BaseModel):
    id: UUID
    type: str
    amount: Decimal
    balance_after: Decimal
    description: str | None
    call_log_id: UUID | None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


@router.get("/balance", response_model=CreditBalanceResponse)
async def get_balance(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    balance = await credit_service.get_balance(tenant.id, db)
    return CreditBalanceResponse(balance=balance)


class PurchaseRequest(BaseModel):
    package: str  # starter | pro | business


@router.post("/purchase", response_model=CreditBalanceResponse)
async def purchase_credits(
    data: PurchaseRequest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    pkg = PACKAGES.get(data.package.lower())
    if not pkg:
        raise HTTPException(status_code=400, detail=f"Invalid package. Choose: {', '.join(PACKAGES.keys())}")

    new_balance = await credit_service.add_credits(
        tenant.id, pkg["credits"], "purchase", pkg["name"], db
    )
    return CreditBalanceResponse(balance=new_balance)


@router.get("/transactions", response_model=list[CreditTransactionResponse])
async def list_transactions(
    limit: int = 50,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    return await credit_service.list_transactions(tenant.id, db, limit)


@router.post("/run-monthly-billing")
async def run_monthly_billing(db: AsyncSession = Depends(get_db)):
    """
    Deduct monthly phone number fees for all active numbers due today.
    Call this on the 1st of each month via a cron job or scheduler.
    No auth required — protect at the infrastructure level (internal network only).
    """
    result = await credit_service.run_monthly_billing(db)
    return result
