"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { identityRequest } from "@/lib/identity";

type Choice = { id: string; label: string };
const schema = z
  .object({
    source_warehouse_id: z.string().min(1, "Select the source warehouse."),
    destination_warehouse_id: z
      .string()
      .min(1, "Select the destination warehouse."),
    product_id: z.string().min(1, "Select a product."),
    quantity: z
      .string()
      .trim()
      .regex(
        /^\d{1,14}(?:\.\d{1,4})?$/,
        "Enter a quantity with up to four decimal places.",
      )
      .refine((value) => Number(value) > 0, "Enter a positive quantity."),
  })
  .refine(
    (values) => values.source_warehouse_id !== values.destination_warehouse_id,
    {
      path: ["destination_warehouse_id"],
      message: "Choose a different destination warehouse.",
    },
  );
type Draft = z.infer<typeof schema>;
const field = "min-h-11 w-full";
const button = "transaction-button";

export function TransferForm({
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
      source_warehouse_id: "",
      destination_warehouse_id: "",
      product_id: "",
      quantity: "",
    },
  });
  const [request, setRequest] = useState<{ draft: Draft; key: string } | null>(
    null,
  );
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const fields = [
    ["source_warehouse_id", "Source warehouse", warehouses],
    ["destination_warehouse_id", "Destination warehouse", warehouses],
    ["product_id", "Product", products],
  ] as const;

  function review(draft: Draft) {
    if (JSON.stringify(request?.draft) !== JSON.stringify(draft))
      setRequest({ draft, key: crypto.randomUUID() });
    setError("");
    setReviewing(true);
  }

  async function submit() {
    if (!request) return;
    setPending(true);
    setError("");
    try {
      await identityRequest("/inventory/transfers", "POST", request.draft, {
        "Idempotency-Key": request.key,
      });
      router.replace("/inventory");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to transfer stock.",
      );
      setPending(false);
    }
  }

  if (reviewing && request)
    return (
      <section className="transaction-panel max-w-3xl space-y-6">
        <h2 className="text-xl font-semibold">Review transfer</h2>
        <p>This transfer records a permanent movement at each warehouse.</p>
        <dl className="grid gap-3">
          {fields.map(([key, label, choices]) => (
            <div key={key}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd>
                {
                  choices.find((choice) => choice.id === request.draft[key])
                    ?.label
                }
              </dd>
            </div>
          ))}
          <div>
            <dt className="text-sm text-muted-foreground">Quantity</dt>
            <dd>{request.draft.quantity}</dd>
          </div>
        </dl>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className={button}
            disabled={pending}
            onClick={submit}
          >
            {pending ? "Transferring…" : "Confirm transfer"}
          </Button>
          <Button
            type="button"
            disabled={pending}
            variant="outline"
            className="transaction-button"
            onClick={() => setReviewing(false)}
          >
            Edit transfer
          </Button>
        </div>
      </section>
    );

  return (
    <form
      noValidate
      onSubmit={handleSubmit(review, (errors) => {
        const first = (
          [
            "source_warehouse_id",
            "destination_warehouse_id",
            "product_id",
            "quantity",
          ] as const
        ).find((name) => errors[name]);
        if (first) setFocus(first);
      })}
      className="transaction-panel max-w-3xl space-y-6"
    >
      {fields.map(([name, label, choices]) => (
        <div key={name} className="grid gap-1.5">
          <label htmlFor={name} className="text-sm font-medium">
            {label}
          </label>
          <Controller
            name={name}
            control={control}
            render={({ field: selection }) => (
              <CatalogSelect
                id={name}
                name={name}
                label={label}
                value={selection.value}
                onValueChange={selection.onChange}
                onBlur={selection.onBlur}
                triggerRef={selection.ref}
                invalid={!!errors[name]}
                describedBy={errors[name] ? name + "-error" : undefined}
                options={[
                  { value: "", label: "Select an option" },
                  ...choices.map((choice) => ({
                    value: choice.id,
                    label: choice.label,
                  })),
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
        <label htmlFor="transfer-quantity" className="text-sm font-medium">
          Quantity
        </label>
        <Input
          id="transfer-quantity"
          inputMode="decimal"
          {...register("quantity")}
          className={field}
          aria-invalid={Boolean(errors.quantity)}
          aria-describedby="transfer-quantity-help"
        />
        <p
          id="transfer-quantity-help"
          className={
            errors.quantity
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {errors.quantity?.message ??
            "Only available stock can be transferred."}
        </p>
      </div>
      <Button type="submit" className={button}>
        Review transfer
      </Button>
    </form>
  );
}
