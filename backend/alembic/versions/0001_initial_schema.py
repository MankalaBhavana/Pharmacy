"""initial pharmacy schema

Idempotent: only creates objects that do not exist yet (checkfirst), so it is safe to run against a
database that already holds live data. It never drops, truncates or deletes anything.

Revision ID: 0001
Revises:
"""
from alembic import op

from app.models import Base

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    # Intentionally a no-op: downgrades must never destroy live pharmacy records.
    pass
