from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AvailableNumberResponse(BaseModel):
    phone_number: str
    region: str | None = None
    upfront_cost: str | None = None   # INR string e.g. "199.00000"
    monthly_cost: str | None = None   # INR string e.g. "199.00000"
    upfront_credits: int | None = None
    monthly_credits: int | None = None


class PurchaseNumberRequest(BaseModel):
    phone_number: str
    upfront_cost: str | None = None   # INR string e.g. "199.00000"
    monthly_cost: str | None = None   # INR string e.g. "199.00000"


class AssignAgentRequest(BaseModel):
    agent_id: UUID


class PhoneNumberResponse(BaseModel):
    number: str
    agent_id: UUID | None
    agent_name: str | None = None
    is_active: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)
