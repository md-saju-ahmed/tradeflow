"""Add supplier and customer records."""

from alembic import op

revision = "0006_contacts"
down_revision = "0005_product_catalog"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("suppliers", "customers"):
        op.execute(f"""
            CREATE TABLE {table} (
                id uuid PRIMARY KEY,
                organization_id uuid NOT NULL REFERENCES organizations(id),
                name text NOT NULL CHECK (btrim(name) <> ''),
                contact_person text NOT NULL DEFAULT '',
                email text,
                phone text NOT NULL DEFAULT '',
                address text NOT NULL DEFAULT '',
                notes text NOT NULL DEFAULT '',
                status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
                created_at timestamptz NOT NULL DEFAULT now(),
                updated_at timestamptz NOT NULL DEFAULT now(),
                UNIQUE (organization_id, id)
            )
        """)
        op.execute(
            f"CREATE INDEX ix_{table}_org_name ON {table} (organization_id, lower(name), id)"
        )


def downgrade() -> None:
    op.drop_table("customers")
    op.drop_table("suppliers")
