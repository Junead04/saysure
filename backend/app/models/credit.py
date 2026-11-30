import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class CreditTransaction(Base):
    __tablename__ = "credit_transactions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tenants.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(20))  # purchase | usage | refund | bonus
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 4))  # positive = added, negative = deducted
    balance_after: Mapped[Decimal] = mapped_column(Numeric(10, 4))
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    call_log_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("call_logs.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    tenant: Mapped["Tenant"] = relationship(back_populates="credit_transactions")
