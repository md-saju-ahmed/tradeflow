"""Add sales orders and warehouse-specific stock reservations."""

from alembic import op

revision = "0012_sales_orders"
down_revision = "0011_purchase_receipts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE sales_orders (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            customer_id uuid NOT NULL,
            warehouse_id uuid NOT NULL,
            created_by uuid NOT NULL REFERENCES users(id),
            order_number bigint NOT NULL,
            currency varchar(3) NOT NULL,
            status text NOT NULL DEFAULT 'draft' CHECK (status IN
                ('draft', 'confirmed', 'partially_fulfilled', 'fulfilled', 'cancelled')),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            UNIQUE (organization_id, id),
            UNIQUE (organization_id, order_number),
            FOREIGN KEY (organization_id, customer_id) REFERENCES customers (organization_id, id),
            FOREIGN KEY (organization_id, warehouse_id) REFERENCES warehouses (organization_id, id)
        )
    """)
    op.execute("""
        CREATE TABLE sales_order_items (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            sales_order_id uuid NOT NULL,
            product_id uuid NOT NULL,
            position integer NOT NULL,
            ordered_quantity numeric(18,4) NOT NULL CHECK (ordered_quantity > 0),
            fulfilled_quantity numeric(18,4) NOT NULL DEFAULT 0
                CHECK (fulfilled_quantity BETWEEN 0 AND ordered_quantity),
            unit_price numeric(14,4) NOT NULL CHECK (unit_price >= 0),
            line_total numeric(32,8) GENERATED ALWAYS AS (ordered_quantity * unit_price) STORED,
            UNIQUE (organization_id, sales_order_id, id),
            UNIQUE (organization_id, sales_order_id, position),
            UNIQUE (organization_id, sales_order_id, product_id),
            FOREIGN KEY (organization_id, sales_order_id) REFERENCES sales_orders (organization_id, id),
            FOREIGN KEY (organization_id, product_id) REFERENCES products (organization_id, id)
        )
    """)
    op.execute("""
        CREATE TABLE stock_reservations (
            organization_id uuid NOT NULL,
            sales_order_id uuid NOT NULL,
            sales_order_item_id uuid NOT NULL,
            reserved_quantity numeric(18,4) NOT NULL CHECK (reserved_quantity > 0),
            consumed_quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (consumed_quantity >= 0),
            released_quantity numeric(18,4) NOT NULL DEFAULT 0 CHECK (released_quantity >= 0),
            outstanding_quantity numeric(18,4) GENERATED ALWAYS AS
                (reserved_quantity - consumed_quantity - released_quantity) STORED,
            CHECK (consumed_quantity + released_quantity <= reserved_quantity),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (organization_id, sales_order_id, sales_order_item_id),
            FOREIGN KEY (organization_id, sales_order_id, sales_order_item_id)
                REFERENCES sales_order_items (organization_id, sales_order_id, id)
        )
    """)
    op.execute("""
        CREATE INDEX ix_sales_orders_org_warehouse_open ON sales_orders (organization_id, warehouse_id)
        WHERE status NOT IN ('fulfilled', 'cancelled')
    """)


def downgrade() -> None:
    op.drop_table("stock_reservations")
    op.drop_table("sales_order_items")
    op.drop_table("sales_orders")
