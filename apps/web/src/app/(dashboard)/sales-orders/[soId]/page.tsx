import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SalesAction } from "@/components/sales/sales-action";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { quantity } from "@/lib/inventory";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";
import { salesNumber, salesStatuses, type SaleDetail } from "@/lib/sales";

export default async function SalesOrder({
  params,
}: PageProps<"/sales-orders/[soId]">) {
  const { soId } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(soId)) notFound();
  const [response, { role }] = await Promise.all([
    authenticatedGet("/sales-orders/" + soId),
    currentAccount(),
  ]);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load sales order.");
  const order: SaleDetail = await response.json();
  const currency = order.currency;
  const canIssueInvoice =
    role !== "warehouse_staff" &&
    (order.status === "fulfilled" || order.status === "cancelled") &&
    order.lines.some((line) => Number(line.fulfilled_quantity) > 0);
  return (
    <section className="transaction-page space-y-7">
      <Link href="/sales-orders" className="transaction-back">
        Back to sales orders
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="transaction-title">
            {salesNumber(order.order_number)}
          </h1>
          <Badge
            variant="outline"
            className="transaction-status"
            data-state={order.status}
          >
            {salesStatuses[order.status]}
          </Badge>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          {order.active_invoice_id ? (
            <Button
              className="transaction-button"
              render={<Link href={`/invoices/${order.active_invoice_id}`} />}
              nativeButton={false}
              role="link"
            >
              View invoice
            </Button>
          ) : (
            canIssueInvoice && (
              <SalesAction id={order.id} action="issue-invoice" />
            )
          )}
          {order.status === "draft" && role !== "warehouse_staff" && (
            <SalesAction id={order.id} action="confirm" />
          )}
          {(order.status === "confirmed" ||
            order.status === "partially_fulfilled") &&
            role !== "sales_staff" && (
              <Button
                className="transaction-button"
                render={<Link href={`/sales-orders/${order.id}/fulfill`} />}
                nativeButton={false}
                role="link"
              >
                Fulfill order
              </Button>
            )}
          {(order.status === "draft" ||
            order.status === "confirmed" ||
            order.status === "partially_fulfilled") &&
            role !== "warehouse_staff" && (
              <SalesAction id={order.id} action="cancel" />
            )}
        </div>
      </header>
      <dl className="transaction-summary">
        {[
          ["Fulfillment warehouse", order.warehouse],
          ...(order.customer ? [["Customer", order.customer]] : []),
          ...(currency && order.total
            ? [["Order total", purchaseAmount(order.total, currency)]]
            : []),
        ].map(([label, value]) => (
          <div key={label} className="grid gap-1 py-3 sm:grid-cols-2">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Order lines</h2>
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
                  "Product",
                  "Ordered",
                  "Reserved",
                  "Fulfilled",
                  ...(currency ? ["Unit price", "Line total"] : []),
                ].map((label) => (
                  <th scope="col" key={label} className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {order.lines.map((line) => (
                <tr key={line.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {line.product}
                    <div className="text-muted-foreground">{line.sku}</div>
                  </th>
                  {[
                    line.ordered_quantity,
                    line.reserved_quantity,
                    line.fulfilled_quantity,
                  ].map((value, i) => (
                    <td key={i} className="px-4 py-3 tabular-nums">
                      {quantity(value)}
                    </td>
                  ))}
                  {currency && (
                    <>
                      <td className="px-4 py-3 tabular-nums">
                        {purchaseAmount(line.unit_price ?? "0", currency)}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {purchaseAmount(line.line_total ?? "0", currency)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Fulfillment history</h2>
        {order.fulfillments.length ? (
          <ol className="transaction-history">
            {order.fulfillments.map((batch, index) => (
              <li key={batch.id} className="space-y-2 py-3">
                <h3 className="font-medium">Fulfillment {index + 1}</h3>
                <p className="text-sm text-muted-foreground">
                  Recorded by {batch.actor} on{" "}
                  <time dateTime={batch.created_at}>
                    {purchaseDate.format(new Date(batch.created_at))} UTC
                  </time>
                </p>
                <ul className="space-y-1 text-sm">
                  {batch.lines.map((line) => (
                    <li key={line.line_id}>
                      {line.product} ({line.sku}):{" "}
                      {quantity(line.fulfilled_quantity)} fulfilled
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            No fulfillments recorded.
          </p>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Status history</h2>
        <ol className="transaction-history">
          {order.history.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap justify-between gap-2 py-3"
            >
              <span>
                {salesStatuses[item.status]}{" "}
                <span className="text-muted-foreground">by {item.actor}</span>
              </span>
              <time
                className="text-sm text-muted-foreground"
                dateTime={item.created_at}
              >
                {purchaseDate.format(new Date(item.created_at))} UTC
              </time>
            </li>
          ))}
        </ol>
      </section>
    </section>
  );
}
