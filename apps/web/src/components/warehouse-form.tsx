import { IdentityForm } from "@/components/identity-form";
import type { Warehouse } from "@/lib/warehouses";

export function WarehouseForm({ warehouse }: { warehouse?: Warehouse }) {
  const path = warehouse ? "/warehouses/" + warehouse.id : "/warehouses";
  return (
    <div className="max-w-lg rounded-lg border bg-card p-5">
      <IdentityForm
        fields={[
          {
            name: "name",
            label: "Warehouse name",
            maximum: 120,
            value: warehouse?.name,
          },
          {
            name: "code",
            label: "Warehouse code",
            maximum: 64,
            value: warehouse?.code,
          },
          {
            name: "address",
            label: "Address",
            minimum: 0,
            maximum: 2000,
            value: warehouse?.address,
          },
        ]}
        endpoint={path}
        method={warehouse ? "PUT" : "POST"}
        submit="Save warehouse"
        next={path}
      />
    </div>
  );
}
