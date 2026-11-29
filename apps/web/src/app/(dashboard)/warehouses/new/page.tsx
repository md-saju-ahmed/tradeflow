import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { WarehouseForm } from "@/components/warehouses/warehouse-form";
import { currentAccount } from "@/lib/current-account";

export default async function NewWarehouse() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager")
    return <PermissionDenied href="/warehouses" label="Back to warehouses" />;
  return (
    <section className="space-y-5">
      <Link
        href="/warehouses"
        className="inline-flex min-h-11 items-center text-sm font-medium"
      >
        Back to warehouses
      </Link>
      <h1 className="font-medium">New warehouse</h1>
      <p className="warehouse-description">
        Add a storage location for receiving and fulfilling orders.
      </p>
      <WarehouseForm />
    </section>
  );
}
