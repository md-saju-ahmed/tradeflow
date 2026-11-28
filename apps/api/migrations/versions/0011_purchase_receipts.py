"""Record receipt batches and their accepted purchase order lines."""

from alembic import op

revision = "0011_purchase_receipts"
down_revision = "0010_purchase_orders"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_unique_constraint(
        "uq_purchase_items_order_identity",
        "purchase_order_items",
        ["organization_id", "purchase_order_id", "id"],
    )
    op.execute("""
        CREATE TABLE purchase_receipts (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            purchase_order_id uuid NOT NULL,
            received_by uuid NOT NULL REFERENCES users(id),
            created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
            UNIQUE (organization_id, purchase_order_id, id),
            FOREIGN KEY (organization_id, purchase_order_id) REFERENCES purchase_orders (organization_id, id)
        )
    """)
    op.execute("""
        CREATE TABLE purchase_receipt_items (
            organization_id uuid NOT NULL,
            purchase_order_id uuid NOT NULL,
            receipt_id uuid NOT NULL,
            purchase_order_item_id uuid NOT NULL,
            accepted_quantity numeric(18,4) NOT NULL CHECK (accepted_quantity > 0),
            unit_cost numeric(14,4) NOT NULL CHECK (unit_cost >= 0),
            PRIMARY KEY (organization_id, purchase_order_id, receipt_id, purchase_order_item_id),
            CONSTRAINT fk_receipt_items_receipt FOREIGN KEY (organization_id, purchase_order_id, receipt_id)
                REFERENCES purchase_receipts (organization_id, purchase_order_id, id),
            CONSTRAINT fk_receipt_items_line FOREIGN KEY (organization_id, purchase_order_id, purchase_order_item_id)
                REFERENCES purchase_order_items (organization_id, purchase_order_id, id)
        )
    """)


def downgrade() -> None:
    op.drop_table("purchase_receipt_items")
    op.drop_table("purchase_receipts")
    op.drop_constraint(
        "uq_purchase_items_order_identity", "purchase_order_items", type_="unique"
    )
