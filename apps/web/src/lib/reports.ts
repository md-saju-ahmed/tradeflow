export type ReportSearch = Record<string, string | string[] | undefined>;

export const reportNames = {
  sales: "Sales report",
  purchases: "Purchases report",
  "inventory-valuation": "Inventory valuation",
  "low-stock": "Low-stock report",
} as const;

export type ReportKind = keyof typeof reportNames;

export type CurrencyTotal = { currency: string; total: string };

export function reportDateFilters(search: ReportSearch) {
  const today = new Date().toISOString().slice(0, 10);
  const filters = new URLSearchParams();
  for (const [name, fallback] of [
    ["start", today.slice(0, 7) + "-01"],
    ["end", today],
  ]) {
    const value = search[name];
    if (value === "") continue;
    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      value >= "0001-01-01" &&
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value + "T")
    ) {
      filters.set(name, value);
    } else {
      filters.set(name, fallback);
    }
  }
  return filters;
}

export function reportDateQuery(filters: URLSearchParams) {
  return new URLSearchParams({
    start: filters.get("start") ?? "",
    end: filters.get("end") ?? "",
  });
}

export function reportRangeLabel(filters: URLSearchParams) {
  const start = filters.get("start");
  const end = filters.get("end");
  if (start && end) return `${start} to ${end} (UTC)`;
  if (start) return `From ${start} (UTC)`;
  if (end) return `Through ${end} (UTC)`;
  return "All dates";
}
