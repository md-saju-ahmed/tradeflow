"""Add tenant-scoped warehouse records."""

from alembic import op

revision = "0007_warehouses"
down_revision = "0006_contacts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE warehouses (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            name text NOT NULL CHECK (btrim(name) <> ''),
            code text NOT NULL CHECK (btrim(code) <> ''),
            address text NOT NULL DEFAULT '',
            status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            UNIQUE (organization_id, id)
        )
    """)
    op.execute(
        "CREATE UNIQUE INDEX uq_warehouses_code ON warehouses (organization_id, upper(btrim(code)))"
    )
    op.execute(
        "CREATE INDEX ix_warehouses_org_name ON warehouses (organization_id, lower(name), id)"
    )


def downgrade() -> None:
    op.drop_table("warehouses")
