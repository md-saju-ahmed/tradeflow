import Link from "next/link";
import {
  InventoryFilters,
  InventoryPagination,
  inventoryFilters,
} from "@/components/inventory-filters";
import { authenticatedGet } from "@/lib/current-account";
import { quantity, type Balance, type InventoryPage } from "@/lib/inventory";

export default async function InventoryBalances({
  searchParams,
}: PageProps<"/inventory/balances">) {
  const { filters, page } = inventoryFilters(await searchParams);
  const response = await authenticatedGet(
    `/inventory/balances?${filters}&offset=${(page - 1) * 25}`,
  );
  if (!response.ok) throw new Error("Unable to load stock balances.");
  const { items, has_more }: InventoryPage<Balance> = await response.json();
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Stock balances</h1>
        <Link href="/inventory" className="text-primary underline">
          Stock movements
        </Link>
      </header>
      <InventoryFilters filters={filters} />
      {items.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {[
                  "Product",
                  "Warehouse",
                  "Unit",
                  "On hand",
                  "Reserved",
                  "Available",
                ].map((label, i) => (
                  <th
                    key={label}
                    scope="col"
                    className={"px-4 py-3" + (i >= 3 ? " text-right" : "")}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.warehouse_id + item.product_id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    <Link
                      href={"/products/" + item.product_id}
                      className="text-primary underline"
                    >
                      {item.product}
                    </Link>
                    <div className="text-muted-foreground">{item.sku}</div>
                    {item.low_stock && (
                      <span className="inline-block rounded bg-muted px-2 py-1 text-xs">
                        Low stock
                      </span>
                    )}
                  </th>
                  <td className="px-4 py-3">
                    <Link
                      href={"/warehouses/" + item.warehouse_id}
                      className="text-primary underline"
                    >
                      {item.warehouse}
                    </Link>
                    <div className="text-muted-foreground">
                      {item.warehouse_code}
                    </div>
                  </td>
                  <td className="px-4 py-3">{item.unit}</td>
                  {[
                    item.on_hand_quantity,
                    item.reserved_quantity,
                    item.available_quantity,
                  ].map((value, i) => (
                    <td key={i} className="px-4 py-3 text-right tabular-nums">
                      {quantity(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No stock balances match these filters.</p>
      )}
      <InventoryPagination
        path="/inventory/balances"
        filters={filters}
        page={page}
        hasMore={has_more}
      />
    </section>
  );
}
