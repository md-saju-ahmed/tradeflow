import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { StockBatchForm } from "@/components/orders/stock-batch-form";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { salesNumber, type SaleDetail } from "@/lib/sales";

export default async function FulfillOrder({
  params,
}: PageProps<"/sales-orders/[soId]/fulfill">) {
  const { soId } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(soId)) notFound();
  const { role } = await currentAccount();
  if (role === "sales_staff" || !role)
    return (
      <PermissionDenied href="/sales-orders" label="Back to sales orders" />
    );
  const response = await authenticatedGet("/sales-orders/" + soId);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load sales order.");
  const order: SaleDetail = await response.json();
  return (
    <section className="transaction-page space-y-7">
      <Link href={"/sales-orders/" + order.id} className="transaction-back">
        Back to sales order
      </Link>
      <div className="space-y-2">
        <h1 className="transaction-title">
          Fulfill {salesNumber(order.order_number)}
        </h1>
        <p>
          Fulfillment warehouse: <strong>{order.warehouse}</strong>
        </p>
      </div>
      {order.status === "confirmed" ||
      order.status === "partially_fulfilled" ? (
        <StockBatchForm
          kind="fulfillment"
          id={order.id}
          warehouse={order.warehouse}
          lines={order.lines.map((line) => ({
            ...line,
            received_quantity: line.fulfilled_quantity,
            remaining_quantity: line.reserved_quantity,
          }))}
        />
      ) : (
        <p>Only confirmed or partially fulfilled orders can ship stock.</p>
      )}
    </section>
  );
}
