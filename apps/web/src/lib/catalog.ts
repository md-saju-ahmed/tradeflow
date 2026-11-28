export type Definition = { id: string; name: string };

export type Product = {
  id: string;
  sku: string;
  name: string;
  category_id: string | null;
  category: string | null;
  unit_id: string;
  unit: string;
  description: string;
  selling_price: string;
  cost_price?: string;
  currency: string;
  status: "active" | "archived";
};

export type ProductPage = { items: Product[]; has_more: boolean };

export function price(amount: string, currency: string) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 4,
  }).format(Number(amount));
}
