import Link from "next/link";
import { DeactivateWarehouse } from "@/components/deactivate-warehouse";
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
      <Link href="/warehouses" className="text-sm text-primary underline">
        Back to warehouses
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 break-words text-3xl font-semibold">
          {warehouse.name}
        </h1>
        {(role === "owner" || role === "manager") && (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={"/warehouses/" + warehouse.id + "/edit"}
              className="text-primary underline"
            >
              Edit warehouse
            </Link>
            {warehouse.status === "active" && (
              <DeactivateWarehouse id={warehouse.id} name={warehouse.name} />
            )}
          </div>
        )}
      </header>
      <dl className="max-w-2xl divide-y rounded-lg border bg-card px-5">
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
          className="underline"
        >
          Stock balances
        </Link>
        <Link
          href={`/inventory?warehouse_id=${warehouse.id}`}
          className="underline"
        >
          Stock movements
        </Link>
      </nav>
    </section>
  );
}
