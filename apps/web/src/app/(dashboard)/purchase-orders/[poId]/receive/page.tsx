import Link from "next/link";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { StockBatchForm } from "@/components/orders/stock-batch-form";
import { authenticatedGet } from "@/lib/current-account";
import {
  purchaseDate,
  purchaseNumber,
  type PurchaseDetail,
} from "@/lib/purchases";

export default async function ReceivePurchase({
  params,
}: PageProps<"/purchase-orders/[poId]/receive">) {
  const { poId } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(poId)) notFound();
  const response = await authenticatedGet("/purchase-orders/" + poId);
  if (response.status === 403)
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load purchase order.");
  const order: PurchaseDetail = await response.json();
  return (
    <section className="transaction-page space-y-7">
      <Link href={"/purchase-orders/" + order.id} className="transaction-back">
        Back to purchase order
      </Link>
      <div className="space-y-2">
        <h1 className="transaction-title">
          Receive goods for {purchaseNumber(order.order_number)}
        </h1>
        <p>
          Receiving warehouse: <strong>{order.warehouse}</strong>
        </p>
        {order.supplier && <p>Supplier: {order.supplier}</p>}
        <p className="text-sm text-muted-foreground">
          Ordered on{" "}
          <time dateTime={order.created_at}>
            {purchaseDate.format(new Date(order.created_at))} UTC
          </time>
        </p>
      </div>
      {order.status === "approved" || order.status === "partially_received" ? (
        <StockBatchForm
          id={order.id}
          warehouse={order.warehouse}
          lines={order.lines}
        />
      ) : (
        <p>
          This purchase order is closed to receiving. Stock can be received
          after approval and before the order is closed.
        </p>
      )}
    </section>
  );
}
