import Form from "next/form";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { movementLabels } from "@/lib/inventory";

const field = "min-h-11 w-full bg-white";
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
    <Form
      key={filters.toString()}
      action={path}
      className="transaction-filters inventory-filters"
    >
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
          <Input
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
            <CatalogSelect
              name="movement_type"
              label="Movement type"
              defaultValue={filters.get("movement_type") ?? ""}
              options={[
                { value: "", label: "All movements" },
                ...Object.entries(movementLabels).map(([value, label]) => ({
                  value,
                  label,
                })),
              ]}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Start date (UTC)
            <Input
              type="date"
              name="start"
              className={field}
              defaultValue={filters.get("start") ?? ""}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            End date (UTC)
            <Input
              type="date"
              name="end"
              className={field}
              defaultValue={filters.get("end") ?? ""}
            />
          </label>
        </>
      )}
      <Button type="submit" className="transaction-button">
        Apply filters
      </Button>
      {filters.size > 0 && (
        <Link
          href={path}
          className="self-center text-sm text-primary underline"
        >
          Clear filters
        </Link>
      )}
    </Form>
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
    <nav
      aria-label="Pagination"
      className="inventory-pagination flex flex-wrap items-center gap-4 text-sm"
    >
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
