"""Add issued invoice snapshots and organization-scoped numbering."""

from alembic import op

revision = "0014_invoices"
down_revision = "0013_fulfillments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE invoices (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            sales_order_id uuid NOT NULL,
            invoice_number bigint NOT NULL CHECK (invoice_number > 0),
            issued_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            issued_by uuid NOT NULL REFERENCES users(id),
            currency varchar(3) NOT NULL,
            total numeric(34,8) NOT NULL CHECK (total >= 0),
            payment_status text NOT NULL DEFAULT 'unpaid'
                CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid')),
            voided_at timestamptz,
            snapshot jsonb NOT NULL,
            UNIQUE (organization_id, id),
            UNIQUE (organization_id, invoice_number),
            FOREIGN KEY (organization_id, sales_order_id) REFERENCES sales_orders (organization_id, id)
        )
    """)
    op.execute("""
        CREATE UNIQUE INDEX uq_invoices_active_order
        ON invoices (organization_id, sales_order_id) WHERE voided_at IS NULL
    """)


def downgrade() -> None:
    op.drop_table("invoices")
