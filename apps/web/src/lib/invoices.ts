type InvoiceSummary = {
  id: string;
  invoice_number: number;
  issued_at: string;
  currency: string;
  total: string;
  payment_status: keyof typeof paymentStatuses;
  voided_at: string | null;
};

export type InvoiceListItem = InvoiceSummary & { customer: string };

export type InvoiceParty = {
  name: string;
  contact_person?: string;
  address: string | null;
  email: string | null;
  phone: string | null;
};

export type InvoiceDetail = InvoiceSummary & {
  sales_order_id: string;
  paid_amount: string;
  outstanding_amount: string;
  replacement_invoice_id: string | null;
  payments: {
    id: string;
    amount: string;
    payment_date: string;
    method: string;
    reference: string;
    notes: string;
    recorded_by: string;
  }[];
  snapshot: {
    order_number: number;
    organization: InvoiceParty;
    customer: InvoiceParty;
    lines: {
      id: string;
      product: string;
      sku: string;
      quantity: string;
      unit_price: string;
      line_total: string;
    }[];
  };
};

const paymentStatuses = {
  unpaid: "Unpaid",
  partially_paid: "Partially paid",
  paid: "Paid",
} as const;

export function invoiceStatus(invoice: InvoiceSummary) {
  return invoice.voided_at ? "Voided" : paymentStatuses[invoice.payment_status];
}

export function invoiceNumber(number: number) {
  return "INV-" + String(number).padStart(6, "0");
}
