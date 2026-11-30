import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Agent(Base):
    __tablename__ = "agents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tenants.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    system_prompt: Mapped[str] = mapped_column(Text, default="")
    voice: Mapped[str] = mapped_column(String(50), default="Kore")
    accent: Mapped[str] = mapped_column(String(100), default="")
    greeting: Mapped[str] = mapped_column(Text, default="")
    language: Mapped[str] = mapped_column(String(10), default="en-US")
    silence_timeout_seconds: Mapped[int] = mapped_column(default=60)
    check_in_interval_seconds: Mapped[int] = mapped_column(default=15)
    max_call_duration_seconds: Mapped[int] = mapped_column(default=300)
    servicenow_credential_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("servicenow_credentials.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    tenant: Mapped["Tenant"] = relationship(back_populates="agents")
    phone_numbers: Mapped[list["PhoneNumber"]] = relationship(back_populates="agent")
    servicenow_credential: Mapped["ServiceNowCredential | None"] = relationship()
