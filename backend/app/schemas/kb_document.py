from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class KbDocumentResponse(BaseModel):
    id: UUID
    filename: str
    size_bytes: int
    status: str
    uploaded_at: datetime
    model_config = ConfigDict(from_attributes=True)
