import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { WarehouseForm } from "@/components/warehouse-form";
import { currentAccount } from "@/lib/current-account";
import { warehouseDetails } from "@/lib/warehouses";

export default async function EditWarehouse({
  params,
}: PageProps<"/warehouses/[warehouseId]/edit">) {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager")
    return <CatalogDenied href="/warehouses" label="Back to warehouses" />;
  const warehouse = await warehouseDetails((await params).warehouseId);
  return (
    <section className="space-y-5">
      <Link
        href={"/warehouses/" + warehouse.id}
        className="text-sm text-primary underline"
      >
        Back to warehouse
      </Link>
      <h1 className="text-3xl font-semibold">Edit warehouse</h1>
      <WarehouseForm warehouse={warehouse} />
    </section>
  );
}
