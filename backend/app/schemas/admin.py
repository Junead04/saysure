from decimal import Decimal
from uuid import UUID
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TenantAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    email: str
    credits_balance: Decimal
    is_admin: bool
    created_at: datetime
    total_calls: int


class AddCreditsRequest(BaseModel):
    amount: Decimal
    description: str = "Admin credit grant"


class AddCreditsResponse(BaseModel):
    tenant_id: UUID
    new_balance: Decimal
