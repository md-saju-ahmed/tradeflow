"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { identityRequest } from "@/lib/identity";

type Choice = { id: string; label: string };
const schema = z.object({
  warehouse_id: z.string().min(1, "Select a warehouse."),
  product_id: z.string().min(1, "Select a product."),
  quantity_delta: z
    .string()
    .trim()
    .regex(
      /^-?\d{1,14}(?:\.\d{1,4})?$/,
      "Enter a quantity with up to four decimal places.",
    )
    .refine((value) => Number(value) !== 0, "Enter a nonzero change."),
  reason: z.string().trim().min(1, "Enter a reason.").max(1000),
});
type Draft = z.infer<typeof schema>;
const field = "min-h-11 w-full";
const primary = "transaction-button";

export function AdjustmentForm({
  warehouses,
  products,
}: {
  warehouses: Choice[];
  products: Choice[];
}) {
  const router = useRouter();
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<Draft>({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: {
      warehouse_id: "",
      product_id: "",
      quantity_delta: "",
      reason: "",
    },
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [request, setRequest] = useState<{
    payload: string;
    key: string;
  } | null>(null);

  function review(values: Draft) {
    const payload = JSON.stringify(values);
    if (request?.payload !== payload) {
      setRequest({ payload, key: crypto.randomUUID() });
    }
    setError("");
    setDraft(values);
  }

  async function submit() {
    if (!draft || !request) return;
    setPending(true);
    setError("");
    try {
      await identityRequest("/inventory/adjustments", "POST", draft, {
        "Idempotency-Key": request.key,
      });
      router.replace("/inventory?movement_type=adjustment");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save the adjustment.",
      );
      setPending(false);
    }
  }

  if (draft)
    return (
      <section className="transaction-panel max-w-3xl space-y-6">
        <h2 className="text-xl font-semibold">Review adjustment</h2>
        <p>
          This adjustment creates a permanent stock movement. To correct it
          later, record a compensating adjustment.
        </p>
        <dl className="grid gap-3">
          {[
            [
              "Warehouse",
              warehouses.find((choice) => choice.id === draft.warehouse_id)
                ?.label,
            ],
            [
              "Product",
              products.find((choice) => choice.id === draft.product_id)?.label,
            ],
            ["Quantity change", draft.quantity_delta],
            ["Reason", draft.reason],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-wrap break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className={primary}
            disabled={pending}
            onClick={submit}
          >
            {pending ? "Recording…" : "Confirm adjustment"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="transaction-button"
            disabled={pending}
            onClick={() => setDraft(null)}
          >
            Edit adjustment
          </Button>
        </div>
      </section>
    );

  return (
    <form
      noValidate
      onSubmit={handleSubmit(review, (errors) => {
        const first = (
          ["warehouse_id", "product_id", "quantity_delta", "reason"] as const
        ).find((name) => errors[name]);
        if (first) setFocus(first);
      })}
      className="transaction-panel max-w-3xl space-y-6"
    >
      {(["warehouse_id", "product_id"] as const).map((name) => (
        <div key={name} className="grid gap-1.5">
          <label htmlFor={name} className="text-sm font-medium">
            {name === "warehouse_id" ? "Warehouse" : "Product"}
          </label>
          <Controller
            name={name}
            control={control}
            render={({ field: selection }) => (
              <CatalogSelect
                id={name}
                name={name}
                label={name === "warehouse_id" ? "Warehouse" : "Product"}
                value={selection.value}
                onValueChange={selection.onChange}
                onBlur={selection.onBlur}
                triggerRef={selection.ref}
                invalid={!!errors[name]}
                describedBy={errors[name] ? name + "-error" : undefined}
                options={[
                  { value: "", label: "Select an option" },
                  ...(name === "warehouse_id" ? warehouses : products).map(
                    (choice) => ({ value: choice.id, label: choice.label }),
                  ),
                ]}
              />
            )}
          />
          {errors[name] && (
            <p id={name + "-error"} className="text-sm text-destructive">
              {errors[name]?.message}
            </p>
          )}
        </div>
      ))}
      <div className="grid gap-1.5">
        <label htmlFor="quantity-delta" className="text-sm font-medium">
          Quantity change
        </label>
        <Input
          id="quantity-delta"
          inputMode="decimal"
          {...register("quantity_delta")}
          className={field}
          aria-invalid={Boolean(errors.quantity_delta)}
          aria-describedby="adjustment-quantity-help"
        />
        <p
          id="adjustment-quantity-help"
          className={
            errors.quantity_delta
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {errors.quantity_delta?.message ??
            "Use a positive number to add stock or a negative number to remove it."}
        </p>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="adjustment-reason" className="text-sm font-medium">
          Reason
        </label>
        <Textarea
          id="adjustment-reason"
          {...register("reason")}
          className={field + " py-2"}
          rows={3}
          maxLength={1000}
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={
            errors.reason ? "adjustment-reason-error" : undefined
          }
        />
        {errors.reason && (
          <p id="adjustment-reason-error" className="text-sm text-destructive">
            {errors.reason.message}
          </p>
        )}
      </div>
      <Button type="submit" className={primary}>
        Review adjustment
      </Button>
    </form>
  );
}
