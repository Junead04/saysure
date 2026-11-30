from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AgentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    system_prompt: str = ""
    voice: str = "Kore"
    accent: str = ""
    greeting: str = ""
    language: str = "en-US"
    silence_timeout_seconds: int = 60
    check_in_interval_seconds: int = 15
    max_call_duration_seconds: int = 300
    servicenow_credential_id: UUID | None = None


class AgentUpdate(BaseModel):
    name: str | None = None
    system_prompt: str | None = None
    voice: str | None = None
    accent: str | None = None
    greeting: str | None = None
    language: str | None = None
    silence_timeout_seconds: int | None = None
    check_in_interval_seconds: int | None = None
    max_call_duration_seconds: int | None = None
    servicenow_credential_id: UUID | None = None


class AgentResponse(BaseModel):
    id: UUID
    name: str
    system_prompt: str
    voice: str
    accent: str
    greeting: str
    language: str
    silence_timeout_seconds: int
    check_in_interval_seconds: int
    max_call_duration_seconds: int
    servicenow_credential_id: UUID | None = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)
