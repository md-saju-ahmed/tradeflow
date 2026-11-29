"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { identityRequest } from "@/lib/identity";
import type { Warehouse } from "@/lib/warehouses";

const schema = z.object({
  name: z.string().trim().min(1, "This field is required.").max(120),
  code: z.string().trim().min(1, "This field is required.").max(64),
  address: z.string().trim().max(2000),
});

export function WarehouseForm({ warehouse }: { warehouse?: Warehouse }) {
  const router = useRouter();
  const path = warehouse ? "/warehouses/" + warehouse.id : "/warehouses";
  const { register, handleSubmit, formState, setError } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: warehouse?.name ?? "",
      code: warehouse?.code ?? "",
      address: warehouse?.address ?? "",
    },
  });
  async function save(values: z.infer<typeof schema>) {
    try {
      await identityRequest(path, warehouse ? "PUT" : "POST", values);
      router.replace(path);
      router.refresh();
    } catch (error) {
      setError("root", {
        message:
          error instanceof Error ? error.message : "Unable to save warehouse.",
      });
    }
  }
  return (
    <Card className="warehouse-panel warehouse-form">
      <form noValidate onSubmit={handleSubmit(save)} className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-2">
          {(
            [
              { name: "name", label: "Warehouse name", maximum: 120 },
              { name: "code", label: "Warehouse code", maximum: 64 },
            ] as const
          ).map((field) => (
            <div key={field.name} className="grid gap-2">
              <Label htmlFor={`warehouse-${field.name}`}>{field.label}</Label>
              <Input
                {...register(field.name)}
                id={`warehouse-${field.name}`}
                maxLength={field.maximum}
                required
                className="min-h-11"
                aria-invalid={!!formState.errors[field.name]}
                aria-describedby={
                  formState.errors[field.name]
                    ? `warehouse-${field.name}-error`
                    : undefined
                }
              />
              {formState.errors[field.name] && (
                <p
                  id={`warehouse-${field.name}-error`}
                  className="text-sm text-destructive"
                >
                  {formState.errors[field.name]?.message}
                </p>
              )}
            </div>
          ))}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="warehouse-address">
            Address{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </Label>
          <Textarea
            {...register("address")}
            id="warehouse-address"
            rows={4}
            maxLength={2000}
            aria-invalid={!!formState.errors.address}
            aria-describedby={
              formState.errors.address ? "warehouse-address-error" : undefined
            }
          />
          {formState.errors.address && (
            <p
              id="warehouse-address-error"
              className="text-sm text-destructive"
            >
              {formState.errors.address.message}
            </p>
          )}
        </div>
        {formState.errors.root && (
          <p role="alert" className="text-sm text-destructive">
            {formState.errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            disabled={formState.isSubmitting}
            className="warehouse-button"
          >
            {formState.isSubmitting ? "Saving..." : "Save warehouse"}
          </Button>
          <Button
            variant="outline"
            className="warehouse-button"
            render={<Link href={warehouse ? path : "/warehouses"} />}
            nativeButton={false}
            role="link"
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
