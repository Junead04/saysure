"""Add summary column to call_logs

Revision ID: 006
Revises: 005
"""
from alembic import op
import sqlalchemy as sa

revision = "006"
down_revision = "005"


def upgrade() -> None:
    op.add_column("call_logs", sa.Column("summary", sa.Text, nullable=True))


def downgrade() -> None:
    op.drop_column("call_logs", "summary")
