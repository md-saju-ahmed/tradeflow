export const movementLabels = {
  receipt: "Receipt",
  reservation: "Reservation",
  release: "Reservation release",
  fulfillment: "Fulfillment",
  adjustment: "Adjustment",
  transfer_out: "Transfer out",
  transfer_in: "Transfer in",
};

type InventoryItem = {
  warehouse_id: string;
  warehouse: string;
  warehouse_code: string;
  product_id: string;
  product: string;
  sku: string;
  unit: string;
};

export type Balance = InventoryItem & {
  on_hand_quantity: string;
  reserved_quantity: string;
  available_quantity: string;
  low_stock: boolean | null;
};

export type Movement = InventoryItem & {
  id: string;
  created_at: string;
  movement_type: keyof typeof movementLabels;
  on_hand_delta: string;
  reserved_delta: string;
  source_type: string;
  source_id: string;
  reason: string;
  actor: string;
};

export type InventoryPage<T> = { items: T[]; has_more: boolean };

export function quantity(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const decimals = fraction.replace(/0+$/, "");
  return decimals ? whole + "." + decimals : whole;
}
