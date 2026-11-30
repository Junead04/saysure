"""Add credit system

Revision ID: 003
Revises: 002
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "003"
down_revision = "002"


def upgrade() -> None:
    # Add credits_balance to tenants
    op.add_column("tenants", sa.Column("credits_balance", sa.Numeric(10, 4), server_default="0.0000", nullable=False))

    # Create credit_transactions table
    op.create_table(
        "credit_transactions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("type", sa.String(20), nullable=False),  # purchase | usage | refund | bonus
        sa.Column("amount", sa.Numeric(10, 4), nullable=False),  # positive = added, negative = deducted
        sa.Column("balance_after", sa.Numeric(10, 4), nullable=False),
        sa.Column("description", sa.String(255), nullable=True),
        sa.Column("call_log_id", UUID(as_uuid=True), sa.ForeignKey("call_logs.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("credit_transactions")
    op.drop_column("tenants", "credits_balance")
