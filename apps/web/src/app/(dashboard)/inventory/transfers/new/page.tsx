import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { TransferForm } from "@/components/transfer-form";
import { currentAccount } from "@/lib/current-account";
import { stockOptions } from "@/lib/stock-options";

export default async function NewTransfer() {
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
      <h1 className="text-3xl font-semibold">New warehouse transfer</h1>
      {warehouses.length >= 2 && products.length ? (
        <TransferForm warehouses={warehouses} products={products} />
      ) : (
        <p>
          Two active{" "}
          <Link href="/warehouses" className="text-primary underline">
            warehouses
          </Link>{" "}
          and an active{" "}
          <Link href="/products" className="text-primary underline">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
