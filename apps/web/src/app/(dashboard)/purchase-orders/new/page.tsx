import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { OrderForm } from "@/components/orders/order-form";
import { currentAccount } from "@/lib/current-account";
import { activeEntries, stockOptions } from "@/lib/stock-options";

export default async function NewPurchaseOrder() {
  const { role, organization_currency: currency } = await currentAccount();
  if ((role !== "owner" && role !== "manager") || !currency)
    return (
      <PermissionDenied
        href="/purchase-orders"
        label="Back to purchase orders"
      />
    );
  const [{ warehouses, products }, supplierEntries] = await Promise.all([
    stockOptions(),
    activeEntries("/suppliers"),
  ]);
  const suppliers = supplierEntries.map(({ id, name }) => ({
    id,
    label: name,
  }));
  return (
    <section className="transaction-page space-y-7">
      <Link href="/purchase-orders" className="transaction-back">
        Back to purchase orders
      </Link>
      <h1 className="transaction-title">New purchase order</h1>
      <p className="transaction-description">
        Choose a contact and warehouse, then add the products for this order.
      </p>
      {warehouses.length && products.length && suppliers.length ? (
        <OrderForm
          kind="purchase"
          contacts={suppliers}
          warehouses={warehouses}
          products={products}
          currency={currency}
        />
      ) : (
        <p>
          An active{" "}
          <Link className="transaction-link" href="/suppliers">
            supplier
          </Link>
          ,{" "}
          <Link className="transaction-link" href="/warehouses">
            warehouse
          </Link>
          , and{" "}
          <Link className="transaction-link" href="/products">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
