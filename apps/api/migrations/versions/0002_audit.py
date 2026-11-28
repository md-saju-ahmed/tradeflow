"""Add append-only organization audit records."""

from alembic import op

revision = "0002_audit"
down_revision = "0001_identity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE audit_logs (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            actor_id uuid NOT NULL REFERENCES users(id),
            action text NOT NULL,
            entity_type text NOT NULL,
            entity_id uuid NOT NULL,
            metadata jsonb NOT NULL DEFAULT '{}',
            created_at timestamptz NOT NULL DEFAULT now()
        )
    """)
    op.execute(
        "CREATE INDEX ix_audit_logs_org_created ON audit_logs (organization_id, created_at)"
    )
    op.execute("""
        CREATE FUNCTION reject_audit_log_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'Audit records are append-only';
        END
        $$;
    """)
    op.execute("""
        CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE OR TRUNCATE
        ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_mutation()
    """)


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.execute("DROP FUNCTION reject_audit_log_mutation()")
