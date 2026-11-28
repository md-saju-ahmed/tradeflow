import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { OrderForm } from "@/components/order-form";
import { currentAccount } from "@/lib/current-account";
import { activeEntries, stockOptions } from "@/lib/stock-options";

export default async function NewSalesOrder() {
  const { role, organization_currency: currency } = await currentAccount();
  if (!currency || role === "warehouse_staff")
    return <CatalogDenied href="/sales-orders" label="Back to sales orders" />;
  const [{ warehouses, products }, customers] = await Promise.all([
    stockOptions(),
    activeEntries("/customers"),
  ]);
  return (
    <section className="space-y-5">
      <Link href="/sales-orders" className="text-sm text-primary underline">
        Back to sales orders
      </Link>
      <h1 className="text-3xl font-semibold">New sales order</h1>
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
          <Link href="/customers" className="text-primary underline">
            customer
          </Link>
          ,{" "}
          <Link href="/warehouses" className="text-primary underline">
            warehouse
          </Link>
          , and{" "}
          <Link href="/products" className="text-primary underline">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
