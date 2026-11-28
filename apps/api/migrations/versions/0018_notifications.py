"""Add in-app notifications, optional email, and low-stock alert state."""

from alembic import op

revision = "0018_notifications"
down_revision = "0017_report_exports"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE users
            ADD COLUMN low_stock_email boolean NOT NULL DEFAULT false,
            ADD COLUMN order_email boolean NOT NULL DEFAULT false
    """)
    op.execute(
        "ALTER TABLE stock_thresholds ADD COLUMN alerted boolean NOT NULL DEFAULT false"
    )
    op.execute("""
        CREATE TABLE notifications (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            organization_id uuid NOT NULL,
            recipient_id uuid NOT NULL,
            kind text NOT NULL CHECK (kind IN ('low_stock', 'purchase', 'sale', 'team')),
            title text NOT NULL,
            message text NOT NULL,
            target_id uuid,
            created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            read_at timestamptz,
            email_status text NOT NULL CHECK (email_status IN ('pending', 'skipped', 'sent', 'failed')),
            email_attempts smallint NOT NULL DEFAULT 0,
            next_email_attempt_at timestamptz NOT NULL DEFAULT statement_timestamp(),
            FOREIGN KEY (organization_id, recipient_id) REFERENCES memberships (organization_id, user_id)
        )
    """)
    op.execute("""
        CREATE INDEX ix_notifications_inbox
        ON notifications (organization_id, recipient_id, (read_at IS NULL) DESC, created_at DESC, id DESC)
    """)
    op.execute("""
        CREATE INDEX ix_notifications_pending_email
        ON notifications (next_email_attempt_at, id) WHERE email_status = 'pending'
    """)
    op.execute("""
        CREATE FUNCTION rearm_stock_alert_on_recovery() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            UPDATE stock_thresholds SET alerted = false
            WHERE organization_id = NEW.organization_id AND warehouse_id = NEW.warehouse_id
                AND product_id = NEW.product_id AND threshold <= NEW.available_quantity;
            RETURN NEW;
        END;
        $$
    """)
    op.execute("""
        CREATE TRIGGER rearm_stock_alert_on_recovery
        AFTER UPDATE OF on_hand_quantity, reserved_quantity ON inventory_balances
        FOR EACH ROW EXECUTE FUNCTION rearm_stock_alert_on_recovery()
    """)
    op.execute("""
        CREATE FUNCTION rearm_stock_alert_on_threshold_edit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF NEW.alerted AND NEW.threshold <= coalesce((
                SELECT available_quantity FROM inventory_balances
                WHERE organization_id = NEW.organization_id AND warehouse_id = NEW.warehouse_id
                    AND product_id = NEW.product_id
            ), 0) THEN
                NEW.alerted := false;
            END IF;
            RETURN NEW;
        END;
        $$
    """)
    op.execute("""
        CREATE TRIGGER rearm_stock_alert_on_threshold_edit
        BEFORE UPDATE OF threshold ON stock_thresholds
        FOR EACH ROW EXECUTE FUNCTION rearm_stock_alert_on_threshold_edit()
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER rearm_stock_alert_on_threshold_edit ON stock_thresholds")
    op.execute("DROP FUNCTION rearm_stock_alert_on_threshold_edit()")
    op.execute("DROP TRIGGER rearm_stock_alert_on_recovery ON inventory_balances")
    op.execute("DROP FUNCTION rearm_stock_alert_on_recovery()")
    op.drop_table("notifications")
    op.drop_column("stock_thresholds", "alerted")
    op.drop_column("users", "order_email")
    op.drop_column("users", "low_stock_email")
