"""Record successful stock operations for seven-day replay."""

from alembic import op

revision = "0009_idempotency"
down_revision = "0008_inventory"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE idempotency_records (
            organization_id uuid NOT NULL REFERENCES organizations(id),
            actor_id uuid NOT NULL REFERENCES users(id),
            operation text NOT NULL,
            request_key uuid NOT NULL,
            request_hash text NOT NULL,
            result_id uuid NOT NULL,
            expires_at timestamptz NOT NULL,
            PRIMARY KEY (organization_id, actor_id, operation, request_key)
        )
    """)
    op.execute(
        "CREATE INDEX ix_idempotency_records_expiry ON idempotency_records (expires_at)"
    )


def downgrade() -> None:
    op.drop_table("idempotency_records")
