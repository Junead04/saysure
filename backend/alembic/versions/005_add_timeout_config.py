"""Add timeout configuration to agents

Revision ID: 005
Revises: 004
"""
from alembic import op
import sqlalchemy as sa

revision = "005"
down_revision = "004"


def upgrade() -> None:
    # Add timeout configuration columns with sensible defaults
    op.add_column("agents", sa.Column("silence_timeout_seconds", sa.Integer, nullable=False, server_default="60"))
    op.add_column("agents", sa.Column("check_in_interval_seconds", sa.Integer, nullable=False, server_default="15"))
    op.add_column("agents", sa.Column("max_call_duration_seconds", sa.Integer, nullable=False, server_default="300"))


def downgrade() -> None:
    op.drop_column("agents", "max_call_duration_seconds")
    op.drop_column("agents", "check_in_interval_seconds")
    op.drop_column("agents", "silence_timeout_seconds")
