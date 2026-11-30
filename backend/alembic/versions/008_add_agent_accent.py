"""Add accent column to agents table

Revision ID: 008
Revises: 007
"""
from alembic import op
import sqlalchemy as sa

revision = "008"
down_revision = "007"


def upgrade() -> None:
    op.add_column("agents", sa.Column("accent", sa.String(100), server_default="", nullable=False))


def downgrade() -> None:
    op.drop_column("agents", "accent")
