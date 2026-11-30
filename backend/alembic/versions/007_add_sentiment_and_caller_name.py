"""Add sentiment and caller_name columns to call_logs

Revision ID: 007
Revises: 006
"""
from alembic import op
import sqlalchemy as sa

revision = "007"
down_revision = "006"


def upgrade() -> None:
    op.add_column("call_logs", sa.Column("sentiment", sa.String(20), nullable=True))
    op.add_column("call_logs", sa.Column("caller_name", sa.String(255), nullable=True))


def downgrade() -> None:
    op.drop_column("call_logs", "caller_name")
    op.drop_column("call_logs", "sentiment")
