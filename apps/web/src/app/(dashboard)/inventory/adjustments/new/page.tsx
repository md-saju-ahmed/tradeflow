import Link from "next/link";
import { AdjustmentForm } from "@/components/adjustment-form";
import { CatalogDenied } from "@/components/catalog-denied";
import { currentAccount } from "@/lib/current-account";
import { stockOptions } from "@/lib/stock-options";

export default async function NewAdjustment() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager" && role !== "warehouse_staff") {
    return <CatalogDenied href="/inventory" label="Back to stock movements" />;
  }
  const { warehouses, products } = await stockOptions();
  return (
    <section className="space-y-5">
      <Link href="/inventory" className="text-sm text-primary underline">
        Back to stock movements
      </Link>
      <h1 className="text-3xl font-semibold">New stock adjustment</h1>
      {warehouses.length && products.length ? (
        <AdjustmentForm warehouses={warehouses} products={products} />
      ) : (
        <p>
          An active{" "}
          <Link href="/warehouses" className="text-primary underline">
            warehouse
          </Link>{" "}
          and{" "}
          <Link href="/products" className="text-primary underline">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
