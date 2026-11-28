import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { OrderForm } from "@/components/order-form";
import { currentAccount } from "@/lib/current-account";
import { activeEntries, stockOptions } from "@/lib/stock-options";

export default async function NewPurchaseOrder() {
  const { role, organization_currency: currency } = await currentAccount();
  if ((role !== "owner" && role !== "manager") || !currency)
    return (
      <CatalogDenied href="/purchase-orders" label="Back to purchase orders" />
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
    <section className="space-y-5">
      <Link href="/purchase-orders" className="text-sm text-primary underline">
        Back to purchase orders
      </Link>
      <h1 className="text-3xl font-semibold">New purchase order</h1>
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
          <Link className="text-primary underline" href="/suppliers">
            supplier
          </Link>
          ,{" "}
          <Link className="text-primary underline" href="/warehouses">
            warehouse
          </Link>
          , and{" "}
          <Link className="text-primary underline" href="/products">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
