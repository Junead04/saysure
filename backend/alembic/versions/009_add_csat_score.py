"""Add csat_score column to call_logs

Revision ID: 009
Revises: 008
"""
from alembic import op
import sqlalchemy as sa

revision = "009"
down_revision = "008"


def upgrade() -> None:
    op.add_column("call_logs", sa.Column("csat_score", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("call_logs", "csat_score")
