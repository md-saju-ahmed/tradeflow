import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import {
  InventoryFilters,
  InventoryPagination,
  inventoryFilters,
} from "@/components/inventory/inventory-filters";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import {
  movementLabels,
  quantity,
  type Movement,
  type InventoryPage,
} from "@/lib/inventory";

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export default async function InventoryMovements(
  props: PageProps<"/inventory">,
) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <InventoryMovementsContent {...props} />
    </Suspense>
  );
}

async function InventoryMovementsContent({
  searchParams,
}: PageProps<"/inventory">) {
  const { filters, page } = inventoryFilters(await searchParams, true);
  const [response, { role }] = await Promise.all([
    authenticatedGet(
      `/inventory/movements?${filters}&offset=${(page - 1) * 25}`,
    ),
    currentAccount(),
  ]);
  if (!(response.ok || response.status === 422))
    throw new Error("Unable to load stock movements.");
  const data: InventoryPage<Movement> | null = response.ok
    ? await response.json()
    : null;
  return (
    <section className="transaction-page space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">Inventory ledger</p>
          <h1 className="transaction-title">Stock movements</h1>
          <p className="transaction-description">
            Follow every stock change, from receiving to fulfillment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/inventory/balances"
            className="transaction-button border bg-white"
          >
            Stock balances
          </Link>
          {(role === "owner" ||
            role === "manager" ||
            role === "warehouse_staff") && (
            <>
              <Link
                href="/inventory/adjustments/new"
                className="transaction-button border bg-white"
              >
                New adjustment
              </Link>
              <Link
                href="/inventory/transfers/new"
                className="transaction-button transaction-primary"
              >
                New transfer
              </Link>
            </>
          )}
        </div>
      </header>
      <InventoryFilters filters={filters} ledger />
      {!data ? (
        <p role="alert" className="text-destructive">
          Check that the date range is valid.
        </p>
      ) : data.items.length ? (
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
                  "Time (UTC)",
                  "Movement",
                  "Product",
                  "Warehouse",
                  "On-hand change",
                  "Reserved change",
                  "Actor",
                  "Source",
                ].map((label, i) => (
                  <th
                    key={label}
                    scope="col"
                    className={
                      "px-4 py-3" + (i === 4 || i === 5 ? " text-right" : "")
                    }
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={item.created_at}>
                      {date.format(new Date(item.created_at))}
                    </time>
                  </td>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {movementLabels[item.movement_type]}
                  </th>
                  <td className="px-4 py-3">
                    <Link
                      href={"/products/" + item.product_id}
                      className="transaction-link"
                    >
                      {item.product}
                    </Link>
                    <div className="text-muted-foreground">{item.sku}</div>
                  </td>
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
                  <td className="px-4 py-3 text-right tabular-nums">
                    {quantity(item.on_hand_delta)} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {quantity(item.reserved_delta)} {item.unit}
                  </td>
                  <td className="px-4 py-3">{item.actor}</td>
                  <td className="px-4 py-3">
                    <div>{item.source_type.replaceAll("_", " ")}</div>
                    <div className="break-all font-mono text-xs text-muted-foreground">
                      {item.source_id}
                    </div>
                    {item.reason && (
                      <p className="mt-1 break-words">{item.reason}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="transaction-empty">
          <h2>No stock movements match these filters.</h2>
          <p>Try another product, warehouse, movement type, or date range.</p>
        </div>
      )}
      {data && (
        <InventoryPagination
          path="/inventory"
          filters={filters}
          page={page}
          hasMore={data.has_more}
        />
      )}
    </section>
  );
}
