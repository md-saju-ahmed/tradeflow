"""Add tenant-scoped product catalog tables."""

from alembic import op

revision = "0005_product_catalog"
down_revision = "0004_invitations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("categories", "units_of_measure"):
        op.execute(f"""
            CREATE TABLE {table} (
                id uuid PRIMARY KEY,
                organization_id uuid NOT NULL REFERENCES organizations(id),
                name text NOT NULL CHECK (btrim(name) <> ''),
                UNIQUE (organization_id, id)
            )
        """)
        op.execute(
            f"CREATE UNIQUE INDEX uq_{table}_name ON {table} (organization_id, lower(btrim(name)))"
        )
    op.execute("""
        CREATE TABLE products (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            sku text NOT NULL CHECK (btrim(sku) <> ''),
            name text NOT NULL CHECK (btrim(name) <> ''),
            category_id uuid,
            unit_id uuid NOT NULL,
            description text NOT NULL DEFAULT '',
            cost_price numeric(14,4) NOT NULL CHECK (cost_price >= 0),
            selling_price numeric(14,4) NOT NULL CHECK (selling_price >= 0),
            status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            UNIQUE (organization_id, id),
            FOREIGN KEY (organization_id, category_id) REFERENCES categories (organization_id, id),
            FOREIGN KEY (organization_id, unit_id) REFERENCES units_of_measure (organization_id, id)
        )
    """)
    op.execute(
        "CREATE UNIQUE INDEX uq_products_sku ON products (organization_id, upper(btrim(sku)))"
    )
    op.execute(
        "CREATE INDEX ix_products_org_name ON products (organization_id, lower(name), id)"
    )


def downgrade() -> None:
    op.drop_table("products")
    op.drop_table("units_of_measure")
    op.drop_table("categories")
