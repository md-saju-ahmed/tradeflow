import Link from "next/link";
import { movementLabels } from "@/lib/inventory";

const field =
  "min-h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary";
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function inventoryFilters(
  search: Record<string, string | string[] | undefined>,
  ledger = false,
) {
  const filters = new URLSearchParams();
  for (const name of ["warehouse", "product"]) {
    const value = search[name];
    if (typeof value === "string" && value.trim())
      filters.set(name, value.trim().slice(0, 120));
  }
  for (const name of ["warehouse_id", "product_id"]) {
    const value = search[name];
    if (typeof value === "string" && uuid.test(value)) filters.set(name, value);
  }
  if (ledger) {
    if (
      typeof search.movement_type === "string" &&
      Object.hasOwn(movementLabels, search.movement_type)
    )
      filters.set("movement_type", search.movement_type);
    for (const name of ["start", "end"]) {
      const value = search[name];
      if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))
        filters.set(name, value);
    }
  }
  const page = Number(search.page);
  return {
    filters,
    page:
      Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1,
  };
}

export function InventoryFilters({
  filters,
  ledger = false,
}: {
  filters: URLSearchParams;
  ledger?: boolean;
}) {
  const path = ledger ? "/inventory" : "/inventory/balances";
  return (
    <form action={path} className="flex flex-wrap items-end gap-3">
      {["warehouse_id", "product_id"].map(
        (name) =>
          filters.has(name) && (
            <input
              key={name}
              type="hidden"
              name={name}
              value={filters.get(name) ?? ""}
            />
          ),
      )}
      {["warehouse", "product"].map((name) => (
        <label key={name} className="grid gap-1 text-sm font-medium">
          {name === "warehouse" ? "Warehouse" : "Product"}
          <input
            name={name}
            className={field}
            defaultValue={filters.get(name) ?? ""}
            maxLength={120}
            placeholder={name === "warehouse" ? "Name or code" : "Name or SKU"}
          />
        </label>
      ))}
      {ledger && (
        <>
          <label className="grid gap-1 text-sm font-medium">
            Movement type
            <select
              name="movement_type"
              aria-label="Movement type"
              className={field}
              defaultValue={filters.get("movement_type") ?? ""}
            >
              <option value="">All movements</option>
              {Object.entries(movementLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Start date (UTC)
            <input
              type="date"
              name="start"
              className={field}
              defaultValue={filters.get("start") ?? ""}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            End date (UTC)
            <input
              type="date"
              name="end"
              className={field}
              defaultValue={filters.get("end") ?? ""}
            />
          </label>
        </>
      )}
      <button
        type="submit"
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Apply filters
      </button>
      {filters.size > 0 && (
        <Link
          href={path}
          className="self-center text-sm text-primary underline"
        >
          Clear filters
        </Link>
      )}
    </form>
  );
}

export function InventoryPagination({
  path,
  filters,
  page,
  hasMore,
}: {
  path: string;
  filters: URLSearchParams;
  page: number;
  hasMore: boolean;
}) {
  if (page === 1 && !hasMore) return null;
  const link = (value: number) => {
    const search = new URLSearchParams(filters);
    search.set("page", String(value));
    return path + "?" + search;
  };
  return (
    <nav aria-label="Pagination" className="flex gap-4 text-sm">
      {page > 1 && (
        <Link href={link(page - 1)} className="text-primary underline">
          Previous page
        </Link>
      )}
      <span>Page {page}</span>
      {hasMore && (
        <Link href={link(page + 1)} className="text-primary underline">
          Next page
        </Link>
      )}
    </nav>
  );
}
