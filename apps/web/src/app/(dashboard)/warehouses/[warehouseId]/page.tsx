import Link from "next/link";
import { DeactivateWarehouse } from "@/components/warehouses/deactivate-warehouse";
import { currentAccount } from "@/lib/current-account";
import { warehouseDetails } from "@/lib/warehouses";

export default async function WarehouseDetails({
  params,
}: PageProps<"/warehouses/[warehouseId]">) {
  const warehouseId = (await params).warehouseId;
  const [warehouse, { role }] = await Promise.all([
    warehouseDetails(warehouseId),
    currentAccount(),
  ]);
  return (
    <section className="space-y-5">
      <Link
        href="/warehouses"
        className="inline-flex min-h-11 items-center text-sm font-medium"
      >
        Back to warehouses
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 break-words font-medium">{warehouse.name}</h1>
        {(role === "owner" || role === "manager") && (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={"/warehouses/" + warehouse.id + "/edit"}
              className="inline-flex min-h-11 items-center rounded-full border bg-white px-5 text-sm font-medium"
            >
              Edit warehouse
            </Link>
            {warehouse.status === "active" && (
              <DeactivateWarehouse id={warehouse.id} name={warehouse.name} />
            )}
          </div>
        )}
      </header>
      <dl className="warehouse-panel warehouse-attributes divide-y">
        {[
          ["Code", warehouse.code],
          ["Status", warehouse.status === "active" ? "Active" : "Inactive"],
          ["Address", warehouse.address || "Not set"],
        ].map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <nav
        aria-label="Warehouse inventory"
        className="flex flex-wrap gap-4 text-sm text-primary"
      >
        <Link
          href={`/inventory/balances?warehouse_id=${warehouse.id}`}
          className="inline-flex min-h-11 items-center rounded-full border bg-white px-5 text-sm font-medium"
        >
          Stock balances
        </Link>
        <Link
          href={`/inventory?warehouse_id=${warehouse.id}`}
          className="inline-flex min-h-11 items-center rounded-full border bg-white px-5 text-sm font-medium"
        >
          Stock movements
        </Link>
      </nav>
    </section>
  );
}
