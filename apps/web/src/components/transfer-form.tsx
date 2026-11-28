"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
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
const field =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-primary";
const button =
  "min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60";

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
    handleSubmit,
    formState: { errors },
  } = useForm<Draft>({
    resolver: zodResolver(schema),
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
      <section className="max-w-xl space-y-4 rounded-lg border bg-card p-5">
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
          <button
            type="button"
            className={button}
            disabled={pending}
            onClick={submit}
          >
            {pending ? "Transferring…" : "Confirm transfer"}
          </button>
          <button
            type="button"
            disabled={pending}
            className="min-h-11 rounded px-3 text-sm text-primary underline focus-visible:outline-2"
            onClick={() => setReviewing(false)}
          >
            Edit transfer
          </button>
        </div>
      </section>
    );

  return (
    <form
      noValidate
      onSubmit={handleSubmit(review)}
      className="max-w-xl space-y-4 rounded-lg border bg-card p-5"
    >
      {fields.map(([name, label, choices]) => (
        <div key={name} className="grid gap-1.5">
          <label htmlFor={name} className="text-sm font-medium">
            {label}
          </label>
          <select
            id={name}
            {...register(name)}
            className={field}
            aria-invalid={Boolean(errors[name])}
            aria-describedby={errors[name] ? name + "-error" : undefined}
          >
            <option value="">Select {label.toLowerCase()}</option>
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.label}
              </option>
            ))}
          </select>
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
        <input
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
      <button type="submit" className={button}>
        Review transfer
      </button>
    </form>
  );
}
