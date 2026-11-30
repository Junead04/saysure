"""Add basic auth support to ServiceNow

Revision ID: 004
Revises: 003
"""
from alembic import op
import sqlalchemy as sa

revision = "004"
down_revision = "003"


def upgrade() -> None:
    # Make api_key_encrypted nullable and add username/password fields
    op.alter_column("servicenow_credentials", "api_key_encrypted", nullable=True)
    op.add_column("servicenow_credentials", sa.Column("username_encrypted", sa.LargeBinary, nullable=True))
    op.add_column("servicenow_credentials", sa.Column("password_encrypted", sa.LargeBinary, nullable=True))


def downgrade() -> None:
    op.drop_column("servicenow_credentials", "password_encrypted")
    op.drop_column("servicenow_credentials", "username_encrypted")
    op.alter_column("servicenow_credentials", "api_key_encrypted", nullable=False)
