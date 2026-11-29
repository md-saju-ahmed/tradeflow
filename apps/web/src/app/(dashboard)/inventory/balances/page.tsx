import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  InventoryFilters,
  InventoryPagination,
  inventoryFilters,
} from "@/components/inventory/inventory-filters";
import { authenticatedGet } from "@/lib/current-account";
import { quantity, type Balance, type InventoryPage } from "@/lib/inventory";

export default async function InventoryBalances(
  props: PageProps<"/inventory/balances">,
) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <InventoryBalancesContent {...props} />
    </Suspense>
  );
}

async function InventoryBalancesContent({
  searchParams,
}: PageProps<"/inventory/balances">) {
  const { filters, page } = inventoryFilters(await searchParams);
  const response = await authenticatedGet(
    `/inventory/balances?${filters}&offset=${(page - 1) * 25}`,
  );
  if (!response.ok) throw new Error("Unable to load stock balances.");
  const { items, has_more }: InventoryPage<Balance> = await response.json();
  return (
    <section className="transaction-page space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">Your stock at a glance</p>
          <h1 className="transaction-title">Stock balances</h1>
          <p className="transaction-description">
            Review on-hand, reserved, and available stock by location.
          </p>
        </div>
        <Link href="/inventory" className="transaction-link">
          Stock movements
        </Link>
      </header>
      <InventoryFilters filters={filters} />
      {items.length ? (
        <div
          className="transaction-table-scroll"
          role="region"
          aria-label="Inventory records"
          tabIndex={0}
        >
          <table className="transaction-table">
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
                      className="transaction-link"
                    >
                      {item.product}
                    </Link>
                    <div className="text-muted-foreground">{item.sku}</div>
                    {item.low_stock && (
                      <Badge
                        variant="outline"
                        className="report-low-stock mt-2"
                      >
                        Low stock
                      </Badge>
                    )}
                  </th>
                  <td className="px-4 py-3">
                    <Link
                      href={"/warehouses/" + item.warehouse_id}
                      className="transaction-link"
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
        <div className="transaction-empty">
          <h2>No stock balances match these filters.</h2>
          <p>Try another product or warehouse.</p>
        </div>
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
