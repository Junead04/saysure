"""add scheduled_callbacks table

Revision ID: 016
Revises: 015
Create Date: 2026-11-26

Stores callbacks scheduled mid-call by the voice bot. The call_service
background dispatcher polls this table every 30 s and fires pending
callbacks via Exotel's Connect API.
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '016'
down_revision = '015'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'scheduled_callbacks',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('agent_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('agents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('caller_number', sa.Text, nullable=False),
        sa.Column('called_number', sa.Text, nullable=False),
        sa.Column('scheduled_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('notes', sa.Text, nullable=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='pending'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text('now()')),
        sa.Column('fired_at', sa.DateTime(timezone=True), nullable=True),
    )
    # Dispatcher query: WHERE status='pending' AND scheduled_at <= now()
    op.create_index(
        'ix_scheduled_callbacks_status_scheduled_at',
        'scheduled_callbacks',
        ['status', 'scheduled_at'],
    )


def downgrade() -> None:
    op.drop_index('ix_scheduled_callbacks_status_scheduled_at', table_name='scheduled_callbacks')
    op.drop_table('scheduled_callbacks')
