export const salesStatuses = {
  draft: "Draft",
  confirmed: "Confirmed",
  partially_fulfilled: "Partially fulfilled",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
} as const;
export type SalesStatus = keyof typeof salesStatuses;
export type Sale = {
  id: string;
  order_number: number;
  status: SalesStatus;
  created_at: string;
  warehouse: string;
  customer?: string;
  currency?: string;
  total?: string;
};
export type SaleDetail = Sale & {
  active_invoice_id?: string;
  fulfillments: {
    id: string;
    created_at: string;
    actor: string;
    lines: {
      line_id: string;
      product: string;
      sku: string;
      fulfilled_quantity: string;
    }[];
  }[];
  lines: {
    id: string;
    product: string;
    sku: string;
    ordered_quantity: string;
    reserved_quantity: string;
    fulfilled_quantity: string;
    unit_price?: string;
    line_total?: string;
  }[];
  history: {
    id: string;
    status: SalesStatus;
    actor: string;
    created_at: string;
  }[];
};

export function salesNumber(number: number) {
  return "SO-" + String(number).padStart(4, "0");
}
