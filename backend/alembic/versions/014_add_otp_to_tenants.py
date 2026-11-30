"""add otp fields to tenants

Revision ID: 014
Revises: 013
Create Date: 2026-05-04
"""
from alembic import op
import sqlalchemy as sa

revision = '014'
down_revision = '013'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('tenants', sa.Column('otp_code_hash', sa.String(64), nullable=True))
    op.add_column('tenants', sa.Column('otp_expires_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('tenants', 'otp_code_hash')
    op.drop_column('tenants', 'otp_expires_at')
