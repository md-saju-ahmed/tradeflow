import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { TransferForm } from "@/components/inventory/transfer-form";
import { currentAccount } from "@/lib/current-account";
import { stockOptions } from "@/lib/stock-options";

export default async function NewTransfer() {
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
      <h1 className="transaction-title">New warehouse transfer</h1>
      <p className="transaction-description">
        Move available stock between your warehouse locations.
      </p>
      {warehouses.length >= 2 && products.length ? (
        <TransferForm warehouses={warehouses} products={products} />
      ) : (
        <p>
          Two active{" "}
          <Link href="/warehouses" className="transaction-link">
            warehouses
          </Link>{" "}
          and an active{" "}
          <Link href="/products" className="transaction-link">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
