from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class TenantResponse(BaseModel):
    id: UUID
    name: str
    email: str
    timezone: str
    is_admin: bool = False
    email_verified: bool = False
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class TenantUpdate(BaseModel):
    name: str | None = None
    timezone: str | None = None
