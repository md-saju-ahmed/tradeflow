import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CatalogSelect } from "@/components/shared/catalog-select";
import Link from "next/link";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";
import { salesNumber, salesStatuses, type Sale } from "@/lib/sales";

export default async function SalesOrders(props: PageProps<"/sales-orders">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <SalesOrdersContent {...props} />
    </Suspense>
  );
}

async function SalesOrdersContent({
  searchParams,
}: PageProps<"/sales-orders">) {
  const params = await searchParams;
  const status =
    typeof params.status === "string" &&
    (Object.hasOwn(salesStatuses, params.status) ||
      params.status === "awaiting_fulfillment")
      ? params.status
      : "";
  const requested = typeof params.page === "string" ? Number(params.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const filters = new URLSearchParams({ offset: String((page - 1) * 25) });
  if (status) filters.set("status", status);
  const [response, { role }] = await Promise.all([
    authenticatedGet("/sales-orders?" + filters),
    currentAccount(),
  ]);
  if (!response.ok) throw new Error("Unable to load sales orders.");
  const { items, has_more }: { items: Sale[]; has_more: boolean } =
    await response.json();
  const financial = role !== "warehouse_staff";
  const link = (n: number) =>
    "/sales-orders?" + new URLSearchParams({ status, page: String(n) });
  return (
    <section className="transaction-page space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">Customer operations</p>
          <h1 className="transaction-title">Sales orders</h1>
          <p className="transaction-description">
            Manage customer orders, reservations, and fulfillment.
          </p>
        </div>
        {financial && (
          <Button
            className="transaction-button"
            render={<Link href="/sales-orders/new" />}
            nativeButton={false}
            role="link"
          >
            New sales order
          </Button>
        )}
      </header>
      <Form key={status} action="/sales-orders" className="transaction-filters">
        <div className="grid gap-1">
          <label htmlFor="sales-status" className="text-sm font-medium">
            Status
          </label>
          <CatalogSelect
            id="sales-status"
            name="status"
            label="Status"
            defaultValue={status}
            options={[
              { value: "", label: "All statuses" },
              { value: "awaiting_fulfillment", label: "Awaiting fulfillment" },
              ...Object.entries(salesStatuses).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
        </div>
        <Button type="submit" className="transaction-button">
          Apply filters
        </Button>
        {status && (
          <Button
            variant="ghost"
            className="transaction-button"
            render={<Link href="/sales-orders" />}
            nativeButton={false}
            role="link"
          >
            Clear filters
          </Button>
        )}
      </Form>
      {items.length ? (
        <div
          className="transaction-table-scroll"
          role="region"
          aria-label="Sales orders table"
          tabIndex={0}
        >
          <table className="transaction-table">
            <thead className="bg-muted">
              <tr>
                {[
                  "Order",
                  "Warehouse",
                  ...(financial ? ["Customer", "Total"] : []),
                  "Status",
                  "Created (UTC)",
                ].map((name) => (
                  <th key={name} scope="col" className="px-4 py-3">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className="px-4 py-3">
                    <Link
                      href={"/sales-orders/" + item.id}
                      className="transaction-link"
                    >
                      {salesNumber(item.order_number)}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{item.warehouse}</td>
                  {financial && (
                    <>
                      <td className="px-4 py-3">{item.customer}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {item.total && item.currency
                          ? purchaseAmount(item.total, item.currency)
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3">
                    <Badge
                      variant="outline"
                      className="transaction-status"
                      data-state={item.status}
                    >
                      {salesStatuses[item.status]}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={item.created_at}>
                      {purchaseDate.format(new Date(item.created_at))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="transaction-empty">
          <h2>No sales orders match these filters.</h2>
          <p>Choose another status, or create an order when you are ready.</p>
        </div>
      )}
      {(page > 1 || has_more) && (
        <nav aria-label="Pagination" className="transaction-pagination">
          {page > 1 && (
            <Button
              variant="outline"
              className="transaction-button"
              render={<Link href={link(page - 1)} />}
              nativeButton={false}
              role="link"
            >
              Previous page
            </Button>
          )}
          <span>Page {page}</span>
          {has_more && (
            <Button
              variant="outline"
              className="transaction-button"
              render={<Link href={link(page + 1)} />}
              nativeButton={false}
              role="link"
            >
              Next page
            </Button>
          )}
        </nav>
      )}
    </section>
  );
}
