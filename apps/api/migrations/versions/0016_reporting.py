"""Add per-warehouse stock thresholds and reporting indexes."""

from alembic import op

revision = "0016_reporting"
down_revision = "0015_payment_entries"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE stock_thresholds (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            warehouse_id uuid NOT NULL,
            product_id uuid NOT NULL,
            threshold numeric(18,4) NOT NULL CHECK (threshold BETWEEN 0 AND 99999999999999.9999),
            UNIQUE (organization_id, warehouse_id, product_id),
            FOREIGN KEY (organization_id, warehouse_id) REFERENCES warehouses (organization_id, id),
            FOREIGN KEY (organization_id, product_id) REFERENCES products (organization_id, id)
        )
    """)
    op.execute("""
        CREATE INDEX ix_invoices_org_report_date ON invoices (organization_id, issued_at DESC, id)
        WHERE voided_at IS NULL
    """)
    op.execute("""
        CREATE INDEX ix_receipts_org_report_date ON purchase_receipts (organization_id, created_at DESC, id)
    """)


def downgrade() -> None:
    op.drop_index("ix_receipts_org_report_date", table_name="purchase_receipts")
    op.drop_index("ix_invoices_org_report_date", table_name="invoices")
    op.drop_table("stock_thresholds")
