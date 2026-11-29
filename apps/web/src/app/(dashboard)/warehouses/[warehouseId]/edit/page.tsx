import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { WarehouseForm } from "@/components/warehouses/warehouse-form";
import { currentAccount } from "@/lib/current-account";
import { warehouseDetails } from "@/lib/warehouses";

export default async function EditWarehouse({
  params,
}: PageProps<"/warehouses/[warehouseId]/edit">) {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager")
    return <PermissionDenied href="/warehouses" label="Back to warehouses" />;
  const warehouse = await warehouseDetails((await params).warehouseId);
  return (
    <section className="space-y-5">
      <Link
        href={"/warehouses/" + warehouse.id}
        className="inline-flex min-h-11 items-center text-sm font-medium"
      >
        Back to warehouse
      </Link>
      <h1 className="font-medium">Edit warehouse</h1>
      <p className="warehouse-description">
        Update the name, code, and address for this location.
      </p>
      <WarehouseForm warehouse={warehouse} />
    </section>
  );
}
