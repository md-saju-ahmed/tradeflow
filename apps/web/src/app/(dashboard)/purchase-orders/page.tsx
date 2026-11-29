import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CatalogSelect } from "@/components/shared/catalog-select";
import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import {
  purchaseAmount,
  purchaseDate,
  purchaseNumber,
  purchaseStatuses,
  type Purchase,
} from "@/lib/purchases";

export default async function PurchaseOrders(
  props: PageProps<"/purchase-orders">,
) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <PurchaseOrdersContent {...props} />
    </Suspense>
  );
}

async function PurchaseOrdersContent({
  searchParams,
}: PageProps<"/purchase-orders">) {
  const params = await searchParams;
  const status =
    typeof params.status === "string" &&
    Object.hasOwn(purchaseStatuses, params.status)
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
    authenticatedGet("/purchase-orders?" + filters),
    currentAccount(),
  ]);
  if (response.status === 403)
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  if (!response.ok) throw new Error("Unable to load purchase orders.");
  const { items, has_more }: { items: Purchase[]; has_more: boolean } =
    await response.json();
  const management = role === "owner" || role === "manager";
  const pageLink = (number: number) =>
    "/purchase-orders?" + new URLSearchParams({ status, page: String(number) });
  return (
    <section className="transaction-page space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">Supplier operations</p>
          <h1 className="transaction-title">Purchase orders</h1>
          <p className="transaction-description">
            Track purchasing from draft approval to the final receipt.
          </p>
        </div>
        {management && (
          <Button
            className="transaction-button"
            render={<Link href="/purchase-orders/new" />}
            nativeButton={false}
            role="link"
          >
            New purchase order
          </Button>
        )}
      </header>
      <Form
        key={status}
        action="/purchase-orders"
        className="transaction-filters"
      >
        <div className="grid gap-1">
          <label
            htmlFor="purchase-status-filter"
            className="text-sm font-medium"
          >
            Status
          </label>
          <CatalogSelect
            id="purchase-status-filter"
            name="status"
            label="Status"
            defaultValue={status}
            options={[
              { value: "", label: "All statuses" },
              ...Object.entries(purchaseStatuses).map(([value, label]) => ({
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
            render={<Link href="/purchase-orders" />}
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
          aria-label="Purchase orders table"
          tabIndex={0}
        >
          <table className="transaction-table">
            <thead className="bg-muted">
              <tr>
                {[
                  "Order",
                  "Warehouse",
                  ...(management ? ["Supplier", "Total"] : []),
                  "Status",
                  "Created (UTC)",
                ].map((label) => (
                  <th scope="col" key={label} className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((order) => (
                <tr key={order.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    <Link
                      href={"/purchase-orders/" + order.id}
                      className="transaction-link"
                    >
                      {purchaseNumber(order.order_number)}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{order.warehouse}</td>
                  {management && (
                    <>
                      <td className="px-4 py-3">{order.supplier}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {order.total && order.currency
                          ? purchaseAmount(order.total, order.currency)
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3">
                    <Badge
                      variant="outline"
                      className="transaction-status"
                      data-state={order.status}
                    >
                      {purchaseStatuses[order.status]}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={order.created_at}>
                      {purchaseDate.format(new Date(order.created_at))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="transaction-empty">
          <h2>No purchase orders match these filters.</h2>
          <p>Choose another status, or create an order when you are ready.</p>
        </div>
      )}
      {(page > 1 || has_more) && (
        <nav className="transaction-pagination" aria-label="Pagination">
          {page > 1 && (
            <Button
              variant="outline"
              className="transaction-button"
              render={<Link href={pageLink(page - 1)} />}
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
              render={<Link href={pageLink(page + 1)} />}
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
