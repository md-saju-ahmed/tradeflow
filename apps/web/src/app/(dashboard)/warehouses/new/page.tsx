import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { WarehouseForm } from "@/components/warehouse-form";
import { currentAccount } from "@/lib/current-account";

export default async function NewWarehouse() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager")
    return <CatalogDenied href="/warehouses" label="Back to warehouses" />;
  return (
    <section className="space-y-5">
      <Link href="/warehouses" className="text-sm text-primary underline">
        Back to warehouses
      </Link>
      <h1 className="text-3xl font-semibold">New warehouse</h1>
      <WarehouseForm />
    </section>
  );
}
