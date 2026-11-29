import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { OrderForm } from "@/components/orders/order-form";
import { currentAccount } from "@/lib/current-account";
import { activeEntries, stockOptions } from "@/lib/stock-options";

export default async function NewSalesOrder() {
  const { role, organization_currency: currency } = await currentAccount();
  if (!currency || role === "warehouse_staff")
    return (
      <PermissionDenied href="/sales-orders" label="Back to sales orders" />
    );
  const [{ warehouses, products }, customers] = await Promise.all([
    stockOptions(),
    activeEntries("/customers"),
  ]);
  return (
    <section className="transaction-page space-y-7">
      <Link href="/sales-orders" className="transaction-back">
        Back to sales orders
      </Link>
      <h1 className="transaction-title">New sales order</h1>
      <p className="transaction-description">
        Choose a contact and warehouse, then add the products for this order.
      </p>
      {warehouses.length && products.length && customers.length ? (
        <OrderForm
          kind="sale"
          contacts={customers.map((item) => ({
            id: item.id,
            label: item.name,
          }))}
          warehouses={warehouses}
          products={products}
          currency={currency}
        />
      ) : (
        <p>
          An active{" "}
          <Link href="/customers" className="transaction-link">
            customer
          </Link>
          ,{" "}
          <Link href="/warehouses" className="transaction-link">
            warehouse
          </Link>
          , and{" "}
          <Link href="/products" className="transaction-link">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
