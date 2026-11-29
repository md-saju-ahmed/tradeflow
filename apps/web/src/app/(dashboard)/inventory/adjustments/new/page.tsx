import Link from "next/link";
import { AdjustmentForm } from "@/components/inventory/adjustment-form";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { currentAccount } from "@/lib/current-account";
import { stockOptions } from "@/lib/stock-options";

export default async function NewAdjustment() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager" && role !== "warehouse_staff") {
    return (
      <PermissionDenied href="/inventory" label="Back to stock movements" />
    );
  }
  const { warehouses, products } = await stockOptions();
  return (
    <section className="transaction-page space-y-7">
      <Link href="/inventory" className="transaction-back">
        Back to stock movements
      </Link>
      <h1 className="transaction-title">New stock adjustment</h1>
      <p className="transaction-description">
        Correct a stock balance with a reason and a permanent ledger entry.
      </p>
      {warehouses.length && products.length ? (
        <AdjustmentForm warehouses={warehouses} products={products} />
      ) : (
        <p>
          An active{" "}
          <Link href="/warehouses" className="transaction-link">
            warehouse
          </Link>{" "}
          and{" "}
          <Link href="/products" className="transaction-link">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
