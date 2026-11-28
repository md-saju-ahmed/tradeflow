"""Add warehouse fulfillment batches for sales orders."""

from alembic import op

revision = "0013_fulfillments"
down_revision = "0012_sales_orders"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE fulfillments (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            sales_order_id uuid NOT NULL,
            fulfilled_by uuid NOT NULL REFERENCES users(id),
            created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
            UNIQUE (organization_id, sales_order_id, id),
            FOREIGN KEY (organization_id, sales_order_id) REFERENCES sales_orders (organization_id, id)
        )
    """)
    op.execute("""
        CREATE TABLE fulfillment_items (
            organization_id uuid NOT NULL,
            sales_order_id uuid NOT NULL,
            fulfillment_id uuid NOT NULL,
            sales_order_item_id uuid NOT NULL,
            fulfilled_quantity numeric(18,4) NOT NULL CHECK (fulfilled_quantity > 0),
            PRIMARY KEY (organization_id, sales_order_id, fulfillment_id, sales_order_item_id),
            FOREIGN KEY (organization_id, sales_order_id, fulfillment_id)
                REFERENCES fulfillments (organization_id, sales_order_id, id),
            FOREIGN KEY (organization_id, sales_order_id, sales_order_item_id)
                REFERENCES sales_order_items (organization_id, sales_order_id, id)
        )
    """)


def downgrade() -> None:
    op.drop_table("fulfillment_items")
    op.drop_table("fulfillments")
