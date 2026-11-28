"""Add expiring organization invitations."""

from alembic import op

revision = "0004_invitations"
down_revision = "0003_password_reset"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE invitations (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            email text NOT NULL CHECK (email <> '' AND email = lower(btrim(email))),
            role text NOT NULL CHECK (role IN ('owner', 'manager', 'sales_staff', 'warehouse_staff')),
            token_hash text NOT NULL UNIQUE,
            expires_at timestamptz NOT NULL,
            accepted_at timestamptz,
            revoked_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now(),
            CHECK (accepted_at IS NULL OR revoked_at IS NULL)
        )
    """)
    op.execute(
        "CREATE INDEX ix_invitations_org_created ON invitations (organization_id, created_at DESC, id)"
    )


def downgrade() -> None:
    op.drop_table("invitations")
