"""Persist report export jobs and their private CSV artifacts."""

from alembic import op

revision = "0017_report_exports"
down_revision = "0016_reporting"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE report_exports (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            requester_id uuid NOT NULL REFERENCES users(id),
            kind text NOT NULL CHECK (kind IN ('sales', 'purchases', 'inventory-valuation', 'low-stock')),
            filters jsonb NOT NULL,
            status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
            content bytea,
            error text,
            attempts integer NOT NULL DEFAULT 0,
            created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            next_attempt_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            expires_at timestamptz NOT NULL DEFAULT (statement_timestamp() + interval '7 days'),
            CHECK ((status = 'ready') = (content IS NOT NULL)),
            CHECK ((status = 'failed') = (error IS NOT NULL))
        )
    """)
    op.execute("""
        CREATE INDEX ix_report_exports_requester
        ON report_exports (organization_id, requester_id, kind, created_at DESC, id DESC)
    """)
    op.execute("""
        CREATE INDEX ix_report_exports_pending ON report_exports (next_attempt_at, id)
        WHERE status = 'processing'
    """)
    op.execute("CREATE INDEX ix_report_exports_expiry ON report_exports (expires_at)")


def downgrade() -> None:
    op.drop_table("report_exports")
