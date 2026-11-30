from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class CallLogSummary(BaseModel):
    id: UUID
    caller_number: str
    caller_name: str | None = None
    called_number: str
    started_at: datetime
    duration_seconds: int | None
    agent_name: str | None = None
    sentiment: str | None = None
    model_config = ConfigDict(from_attributes=True)


class CallLogDetail(BaseModel):
    id: UUID
    caller_number: str
    caller_name: str | None = None
    called_number: str
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: int | None
    transcript: list[dict] | None
    recording_url: str | None = None
    summary: str | None = None
    sentiment: str | None = None
    agent_name: str | None = None
    model_config = ConfigDict(from_attributes=True)
