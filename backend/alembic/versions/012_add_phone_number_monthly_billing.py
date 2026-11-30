"""add monthly billing fields to phone_numbers

Revision ID: 012
Revises: 011
Create Date: 2026-04-29
"""
from alembic import op
import sqlalchemy as sa

revision = '012'
down_revision = '011'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('phone_numbers', sa.Column('monthly_cost_usd', sa.Numeric(10, 5), nullable=True))
    op.add_column('phone_numbers', sa.Column('next_billing_date', sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column('phone_numbers', 'next_billing_date')
    op.drop_column('phone_numbers', 'monthly_cost_usd')
