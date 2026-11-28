"""Add purchase orders and their line items."""

from alembic import op

revision = "0010_purchase_orders"
down_revision = "0009_idempotency"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE purchase_orders (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL REFERENCES organizations(id),
            supplier_id uuid NOT NULL,
            warehouse_id uuid NOT NULL,
            created_by uuid NOT NULL REFERENCES users(id),
            order_number bigint NOT NULL,
            currency varchar(3) NOT NULL,
            status text NOT NULL DEFAULT 'draft' CHECK (status IN
                ('draft', 'pending_approval', 'approved', 'partially_received', 'received', 'cancelled')),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            UNIQUE (organization_id, id),
            UNIQUE (organization_id, order_number),
            FOREIGN KEY (organization_id, supplier_id) REFERENCES suppliers (organization_id, id),
            FOREIGN KEY (organization_id, warehouse_id) REFERENCES warehouses (organization_id, id)
        )
    """)
    op.execute("""
        CREATE TABLE purchase_order_items (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            purchase_order_id uuid NOT NULL,
            product_id uuid NOT NULL,
            position integer NOT NULL,
            ordered_quantity numeric(18,4) NOT NULL CHECK (ordered_quantity > 0),
            received_quantity numeric(18,4) NOT NULL DEFAULT 0
                CHECK (received_quantity BETWEEN 0 AND ordered_quantity),
            unit_cost numeric(14,4) NOT NULL CHECK (unit_cost >= 0),
            line_total numeric(32,8) GENERATED ALWAYS AS (ordered_quantity * unit_cost) STORED,
            UNIQUE (organization_id, id),
            UNIQUE (organization_id, purchase_order_id, position),
            UNIQUE (organization_id, purchase_order_id, product_id),
            FOREIGN KEY (organization_id, purchase_order_id) REFERENCES purchase_orders (organization_id, id),
            FOREIGN KEY (organization_id, product_id) REFERENCES products (organization_id, id)
        )
    """)
    op.execute("""
        CREATE INDEX ix_purchase_orders_org_warehouse_open ON purchase_orders (organization_id, warehouse_id)
        WHERE status NOT IN ('received', 'cancelled')
    """)


def downgrade() -> None:
    op.drop_table("purchase_order_items")
    op.drop_table("purchase_orders")
