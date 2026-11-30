"""migrate telnyx columns to exotel

Revision ID: 015
Revises: 014
Create Date: 2026-07-12

Renames provider-specific columns for the Telnyx -> Exotel swap:
- phone_numbers.telnyx_number_id  -> exotel_number_sid (String(255), unchanged)
- phone_numbers.monthly_cost_usd  -> monthly_cost_inr (Numeric(10, 5), unchanged)
- call_logs.telnyx_recording_id   -> recording_url (widened String(255) -> Text),
  then NULLs out old non-URL values (Telnyx recording IDs are useless to Exotel)
- drops tenants.telnyx_texml_app_id (one shared Exotel App Bazaar flow serves
  all tenants; per-tenant TeXML apps have no equivalent)

WARNING: downgrade is LOSSY, not a true reversal — old Telnyx recording IDs
are NULLed on upgrade and cannot be recovered, and the Text -> String(255)
narrowing on downgrade must NULL any recording URL longer than 255 chars.
"""
from alembic import op
import sqlalchemy as sa

revision = '015'
down_revision = '014'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        'phone_numbers', 'telnyx_number_id',
        new_column_name='exotel_number_sid',
        existing_type=sa.String(255),
        existing_nullable=True,
    )
    op.alter_column(
        'phone_numbers', 'monthly_cost_usd',
        new_column_name='monthly_cost_inr',
        existing_type=sa.Numeric(10, 5),
        existing_nullable=True,
    )
    op.alter_column(
        'call_logs', 'telnyx_recording_id',
        new_column_name='recording_url',
        existing_type=sa.String(255),
        type_=sa.Text(),
        existing_nullable=True,
    )
    # Old Telnyx recording IDs are not URLs — NULL them (lossy, see docstring)
    op.execute(
        "UPDATE call_logs SET recording_url = NULL "
        "WHERE recording_url IS NOT NULL AND recording_url NOT LIKE 'http%'"
    )
    op.drop_column('tenants', 'telnyx_texml_app_id')


def downgrade() -> None:
    op.add_column('tenants', sa.Column('telnyx_texml_app_id', sa.String(255), nullable=True))
    # Text -> String(255) narrowing: NULL values that would not fit (lossy)
    op.execute(
        "UPDATE call_logs SET recording_url = NULL WHERE length(recording_url) > 255"
    )
    op.alter_column(
        'call_logs', 'recording_url',
        new_column_name='telnyx_recording_id',
        existing_type=sa.Text(),
        type_=sa.String(255),
        existing_nullable=True,
    )
    op.alter_column(
        'phone_numbers', 'monthly_cost_inr',
        new_column_name='monthly_cost_usd',
        existing_type=sa.Numeric(10, 5),
        existing_nullable=True,
    )
    op.alter_column(
        'phone_numbers', 'exotel_number_sid',
        new_column_name='telnyx_number_id',
        existing_type=sa.String(255),
        existing_nullable=True,
    )
