"""Add email verification fields to tenants

Revision ID: 010
Revises: 009
"""
from alembic import op
import sqlalchemy as sa

revision = "010"
down_revision = "009"


def upgrade() -> None:
    op.add_column("tenants", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default="false"))
    op.add_column("tenants", sa.Column("verification_token", sa.String(255), nullable=True))
    op.add_column("tenants", sa.Column("verification_token_expires_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("tenants", "verification_token_expires_at")
    op.drop_column("tenants", "verification_token")
    op.drop_column("tenants", "email_verified")
