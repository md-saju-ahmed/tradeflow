"""Add the stock ledger and its balance projection."""

from alembic import op

revision = "0008_inventory"
down_revision = "0007_warehouses"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE inventory_balances (
            organization_id uuid NOT NULL,
            warehouse_id uuid NOT NULL,
            product_id uuid NOT NULL,
            on_hand_quantity numeric(18,4) NOT NULL DEFAULT 0,
            reserved_quantity numeric(18,4) NOT NULL DEFAULT 0,
            available_quantity numeric(18,4)
                GENERATED ALWAYS AS (on_hand_quantity - reserved_quantity) STORED,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (organization_id, warehouse_id, product_id),
            FOREIGN KEY (organization_id, warehouse_id) REFERENCES warehouses (organization_id, id),
            FOREIGN KEY (organization_id, product_id) REFERENCES products (organization_id, id),
            CONSTRAINT ck_inventory_balances_quantities CHECK (
                on_hand_quantity BETWEEN 0 AND 99999999999999.9999
                AND reserved_quantity BETWEEN 0 AND on_hand_quantity
            )
        )
    """)
    op.execute("""
        CREATE TABLE inventory_movements (
            id uuid PRIMARY KEY,
            organization_id uuid NOT NULL,
            warehouse_id uuid NOT NULL,
            product_id uuid NOT NULL,
            actor_id uuid NOT NULL REFERENCES users(id),
            movement_type text NOT NULL,
            on_hand_delta numeric(18,4) NOT NULL,
            reserved_delta numeric(18,4) NOT NULL,
            source_type text NOT NULL CHECK (btrim(source_type) <> ''),
            source_id uuid NOT NULL,
            reason text NOT NULL DEFAULT '',
            created_at timestamptz NOT NULL DEFAULT now(),
            FOREIGN KEY (organization_id, warehouse_id) REFERENCES warehouses (organization_id, id),
            FOREIGN KEY (organization_id, product_id) REFERENCES products (organization_id, id),
            CONSTRAINT ck_inventory_movement_deltas CHECK (
                abs(on_hand_delta) <= 99999999999999.9999
                AND abs(reserved_delta) <= 99999999999999.9999
                AND (CASE movement_type
                    WHEN 'receipt' THEN on_hand_delta > 0 AND reserved_delta = 0
                    WHEN 'reservation' THEN on_hand_delta = 0 AND reserved_delta > 0
                    WHEN 'release' THEN on_hand_delta = 0 AND reserved_delta < 0
                    WHEN 'fulfillment' THEN on_hand_delta < 0 AND reserved_delta = on_hand_delta
                    WHEN 'adjustment' THEN on_hand_delta <> 0 AND reserved_delta = 0
                    WHEN 'transfer_out' THEN on_hand_delta < 0 AND reserved_delta = 0
                    WHEN 'transfer_in' THEN on_hand_delta > 0 AND reserved_delta = 0
                    ELSE false
                END)
            )
        )
    """)
    op.execute(
        "CREATE INDEX ix_inventory_movements_org_recent ON inventory_movements (organization_id, created_at DESC, id DESC)"
    )
    op.execute("""
        CREATE FUNCTION project_inventory_movement() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE warehouse_status text;
        BEGIN
            SELECT status INTO warehouse_status FROM warehouses
                WHERE organization_id = NEW.organization_id AND id = NEW.warehouse_id
                FOR SHARE;
            IF warehouse_status IS DISTINCT FROM 'active' THEN
                RAISE EXCEPTION 'An active warehouse is required' USING ERRCODE = '23514';
            END IF;
            INSERT INTO inventory_balances (organization_id, warehouse_id, product_id)
                VALUES (NEW.organization_id, NEW.warehouse_id, NEW.product_id)
                ON CONFLICT DO NOTHING;
            UPDATE inventory_balances
                SET on_hand_quantity = on_hand_quantity + NEW.on_hand_delta,
                    reserved_quantity = reserved_quantity + NEW.reserved_delta,
                    updated_at = now()
                WHERE organization_id = NEW.organization_id
                    AND warehouse_id = NEW.warehouse_id AND product_id = NEW.product_id;
            RETURN NEW;
        END
        $$;
    """)
    op.execute("""
        CREATE TRIGGER inventory_movement_projection AFTER INSERT ON inventory_movements
            FOR EACH ROW EXECUTE FUNCTION project_inventory_movement()
    """)
    op.execute("""
        CREATE FUNCTION reject_inventory_movement_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'Inventory movements are append-only' USING ERRCODE = '23514';
        END
        $$;
    """)
    op.execute("""
        CREATE TRIGGER inventory_movements_append_only BEFORE UPDATE OR DELETE OR TRUNCATE
            ON inventory_movements FOR EACH STATEMENT
            EXECUTE FUNCTION reject_inventory_movement_mutation()
    """)


def downgrade() -> None:
    op.drop_table("inventory_movements")
    op.drop_table("inventory_balances")
    op.execute("DROP FUNCTION project_inventory_movement()")
    op.execute("DROP FUNCTION reject_inventory_movement_mutation()")
