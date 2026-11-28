"""Add manual invoice payment entries."""

from alembic import op

revision = "0015_payment_entries"
down_revision = "0014_invoices"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE payment_entries (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            invoice_id uuid NOT NULL,
            amount numeric(34,8) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
            payment_date date NOT NULL,
            method text NOT NULL CHECK (btrim(method) <> ''),
            reference text NOT NULL CHECK (btrim(reference) <> ''),
            notes text NOT NULL DEFAULT '',
            recorded_by uuid NOT NULL REFERENCES users(id),
            recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            FOREIGN KEY (organization_id, invoice_id) REFERENCES invoices (organization_id, id)
        )
    """)
    op.execute("""
        CREATE INDEX ix_payment_entries_invoice
        ON payment_entries (organization_id, invoice_id, payment_date DESC, recorded_at DESC, id)
    """)
    op.execute("""
        ALTER TABLE invoices ADD CONSTRAINT ck_voided_invoice_unpaid
        CHECK (voided_at IS NULL OR payment_status = 'unpaid')
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE invoices DROP CONSTRAINT ck_voided_invoice_unpaid")
    op.drop_table("payment_entries")
