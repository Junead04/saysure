from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_tenant
from app.models import Tenant
from decimal import Decimal

from app.schemas import (
    AssignAgentRequest,
    AvailableNumberResponse,
    PhoneNumberResponse,
    PurchaseNumberRequest,
)
from app.services import exotel_service, phone_number_service
from app.services.credit_service import rupees_to_credits
from app.services.exotel_service import ExotelError
from app.services.phone_number_service import AgentNotFoundError, InsufficientCreditsError

router = APIRouter(prefix="/api/phone-numbers", tags=["phone-numbers"])


def _phone_to_response(pn) -> PhoneNumberResponse:
    return PhoneNumberResponse(
        number=pn.number,
        agent_id=pn.agent_id,
        agent_name=pn.agent.name if pn.agent else None,
        is_active=pn.is_active,
        created_at=pn.created_at,
    )


@router.get("", response_model=list[PhoneNumberResponse])
async def list_phone_numbers(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    numbers = await phone_number_service.list_numbers(tenant.id, db)
    return [_phone_to_response(n) for n in numbers]


@router.get("/available", response_model=list[AvailableNumberResponse])
async def list_available_numbers(
    number_type: str = "Landline",
    region: str | None = None,
    tenant: Tenant = Depends(get_current_tenant),
):
    try:
        results = await phone_number_service.search_available(number_type, region)
    except ExotelError as e:
        raise HTTPException(status_code=e.status_code, detail=e.detail)

    return [
        AvailableNumberResponse(
            phone_number=item["phone_number"],
            region=item["region"],
            upfront_cost=item["upfront_cost"],
            monthly_cost=item["monthly_cost"],
            upfront_credits=int(rupees_to_credits(Decimal(item["upfront_cost"]))) if item["upfront_cost"] else None,
            monthly_credits=int(rupees_to_credits(Decimal(item["monthly_cost"]))) if item["monthly_cost"] else None,
        )
        for item in results
    ]


@router.post("/purchase", response_model=PhoneNumberResponse, status_code=status.HTTP_201_CREATED)
async def purchase_number(
    data: PurchaseNumberRequest,
    background_tasks: BackgroundTasks,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    try:
        pn = await phone_number_service.purchase_number(
            data.phone_number, tenant, db, data.upfront_cost, data.monthly_cost
        )
    except InsufficientCreditsError as e:
        raise HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail=e.detail)
    except ExotelError as e:
        raise HTTPException(status_code=e.status_code, detail=e.detail)

    # Point the ExoPhone at the shared App Bazaar flow in background so user gets instant response
    background_tasks.add_task(
        exotel_service.assign_app_in_background,
        pn.exotel_number_sid,
    )

    return PhoneNumberResponse(
        number=pn.number,
        agent_id=pn.agent_id,
        agent_name=None,
        is_active=pn.is_active,
        created_at=pn.created_at,
    )


@router.put("/{number}/assign", response_model=PhoneNumberResponse)
async def assign_agent(
    number: str,
    data: AssignAgentRequest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    try:
        pn = await phone_number_service.assign_agent(number, data.agent_id, tenant.id, db)
    except AgentNotFoundError:
        raise HTTPException(status_code=404, detail="Agent not found")

    if not pn:
        raise HTTPException(status_code=404, detail="Phone number not found")
    return _phone_to_response(pn)


@router.put("/{number}/toggle", response_model=PhoneNumberResponse)
async def toggle_number(
    number: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    pn = await phone_number_service.toggle_number(number, tenant.id, db)
    if not pn:
        raise HTTPException(status_code=404, detail="Phone number not found")
    return _phone_to_response(pn)


@router.delete("/{number}")
async def delete_number(
    number: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    if not await phone_number_service.delete_number(number, tenant.id, db):
        raise HTTPException(status_code=404, detail="Phone number not found")
    return {"ok": True}
