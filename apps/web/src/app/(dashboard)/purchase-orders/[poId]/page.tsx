import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { PurchaseActions } from "@/components/purchases/purchase-actions";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { quantity } from "@/lib/inventory";
import {
  purchaseAmount,
  purchaseDate,
  purchaseNumber,
  purchaseStatuses,
  type PurchaseDetail,
} from "@/lib/purchases";

export default async function PurchaseOrder({
  params,
}: PageProps<"/purchase-orders/[poId]">) {
  const { poId } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(poId)) notFound();
  const [response, { role }] = await Promise.all([
    authenticatedGet("/purchase-orders/" + poId),
    currentAccount(),
  ]);
  if (response.status === 403)
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load purchase order.");
  const order: PurchaseDetail = await response.json();
  const currency = order.currency;
  return (
    <section className="transaction-page space-y-7">
      <Link href="/purchase-orders" className="transaction-back">
        Back to purchase orders
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="transaction-title">
            {purchaseNumber(order.order_number)}
          </h1>
          <Badge
            variant="outline"
            className="transaction-status"
            data-state={order.status}
          >
            {purchaseStatuses[order.status]}
          </Badge>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          {(order.status === "approved" ||
            order.status === "partially_received") &&
            role !== "sales_staff" && (
              <Button
                className="transaction-button"
                render={<Link href={`/purchase-orders/${order.id}/receive`} />}
                nativeButton={false}
                role="link"
              >
                Receive goods
              </Button>
            )}
          {(role === "owner" || role === "manager") && (
            <PurchaseActions id={order.id} status={order.status} />
          )}
        </div>
      </header>
      <dl className="transaction-summary">
        {[
          ["Receiving warehouse", order.warehouse],
          ...(order.supplier ? [["Supplier", order.supplier]] : []),
          ...(currency && order.total
            ? [["Order total", purchaseAmount(order.total, currency)]]
            : []),
        ].map(([name, value]) => (
          <div key={name} className="grid gap-1 py-3 sm:grid-cols-2">
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Order lines</h2>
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
                  "Product",
                  "Ordered",
                  "Received",
                  "Remaining",
                  ...(currency ? ["Unit cost", "Line total"] : []),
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
                  <td className="px-4 py-3 tabular-nums">
                    {quantity(line.ordered_quantity)}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {quantity(line.received_quantity)}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {quantity(line.remaining_quantity)}
                  </td>
                  {currency && (
                    <>
                      <td className="px-4 py-3 tabular-nums">
                        {purchaseAmount(line.unit_cost ?? "0", currency)}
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
        <h2 className="text-lg font-medium">Receipt history</h2>
        {order.receipts.length ? (
          <ol className="transaction-history">
            {order.receipts.map((receipt, index) => (
              <li key={receipt.id} className="space-y-2 py-3">
                <h3 className="font-medium">Receipt {index + 1}</h3>
                <p className="text-sm text-muted-foreground">
                  Recorded by {receipt.actor} on{" "}
                  <time dateTime={receipt.created_at}>
                    {purchaseDate.format(new Date(receipt.created_at))} UTC
                  </time>
                </p>
                <ul className="space-y-1 text-sm">
                  {receipt.lines.map((line) => (
                    <li key={line.line_id}>
                      {line.product} ({line.sku}):{" "}
                      <span className="tabular-nums">
                        {quantity(line.accepted_quantity)}
                      </span>{" "}
                      accepted
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No receipts recorded.</p>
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
                {purchaseStatuses[item.status]}{" "}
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
