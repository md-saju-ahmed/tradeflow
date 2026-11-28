export const purchaseStatuses = {
  draft: "Draft",
  pending_approval: "Pending approval",
  approved: "Approved",
  partially_received: "Partially received",
  received: "Received",
  cancelled: "Cancelled",
} as const;

export type PurchaseStatus = keyof typeof purchaseStatuses;
export type Purchase = {
  id: string;
  order_number: number;
  status: PurchaseStatus;
  created_at: string;
  warehouse: string;
  supplier?: string;
  currency?: string;
  total?: string;
};
export type PurchaseDetail = Purchase & {
  lines: {
    id: string;
    product: string;
    sku: string;
    ordered_quantity: string;
    received_quantity: string;
    remaining_quantity: string;
    unit_cost?: string;
    line_total?: string;
  }[];
  history: {
    id: string;
    status: PurchaseStatus;
    actor: string;
    created_at: string;
  }[];
  receipts: {
    id: string;
    created_at: string;
    actor: string;
    lines: {
      line_id: string;
      product: string;
      sku: string;
      accepted_quantity: string;
    }[];
  }[];
};

export function purchaseNumber(number: number) {
  return "PO-" + String(number).padStart(4, "0");
}

export function purchaseAmount(value: string, currency: string) {
  const [whole, fraction = ""] = value.split(".");
  const decimals = fraction.replace(/0+$/, "").padEnd(2, "0");
  return currency + " " + whole + "." + decimals;
}

export const purchaseDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
