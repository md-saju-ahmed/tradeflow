import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSale } from "@/components/confirm-sale";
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
  return (
    <section className="space-y-5">
      <Link href="/sales-orders" className="text-sm text-primary underline">
        Back to sales orders
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold">
            {salesNumber(order.order_number)}
          </h1>
          <span className="inline-block rounded bg-muted px-2 py-1 text-sm font-medium">
            {salesStatuses[order.status]}
          </span>
        </div>
        {order.status === "draft" && role !== "warehouse_staff" && (
          <ConfirmSale id={order.id} />
        )}
      </header>
      <dl className="max-w-xl divide-y rounded-lg border bg-card px-4">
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
        <h2 className="text-xl font-semibold">Order lines</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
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
        <h2 className="text-xl font-semibold">Status history</h2>
        <ol className="max-w-xl divide-y rounded-lg border bg-card px-4">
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
