"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { quantity } from "@/lib/inventory";
type BatchLine = {
  id: string;
  product: string;
  sku: string;
  ordered_quantity: string;
  received_quantity: string;
  remaining_quantity: string;
};
type BatchQuantity = { line_id: string; quantity: string };
const primary =
  "min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60";

function scaled(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(4, "0"));
}

export function StockBatchForm({
  id,
  warehouse,
  lines,
  kind = "receipt",
}: {
  id: string;
  warehouse: string;
  lines: BatchLine[];
  kind?: "receipt" | "fulfillment";
}) {
  const router = useRouter();
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [request, setRequest] = useState<{
    lines: BatchQuantity[];
    key: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const receipt = kind === "receipt";
  const verb = receipt ? "accepted" : "fulfilled";
  const capitalized = receipt ? "Accepted" : "Fulfilled";
  const orderPath = (receipt ? "/purchase-orders/" : "/sales-orders/") + id;

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const accepted: BatchQuantity[] = [];
    for (const line of lines) {
      const value = inputs[line.id]?.trim();
      if (!value) continue;
      if (!/^\d{1,14}(?:\.\d{1,4})?$/.test(value)) {
        setError(
          `Enter a quantity with up to four decimal places for ${line.product}.`,
        );
        return;
      }
      const units = scaled(value);
      if (units > scaled(line.remaining_quantity)) {
        setError(
          `${capitalized} quantity exceeds the ${receipt ? "remaining quantity" : "outstanding reservation"} for ${line.product}.`,
        );
        return;
      }
      if (units > BigInt(0))
        accepted.push({ line_id: line.id, quantity: quantity(value) });
    }
    if (!accepted.length) {
      setError(`Enter at least one ${verb} quantity.`);
      return;
    }
    if (JSON.stringify(request?.lines) !== JSON.stringify(accepted))
      setRequest({ lines: accepted, key: crypto.randomUUID() });
    setError("");
    setReviewing(true);
  }

  async function submit() {
    if (!request) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(
        "/api/v1" + orderPath + (receipt ? "/receipts" : "/fulfillments"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": request.key,
          },
          body: JSON.stringify({
            lines: request.lines.map((line) => ({
              line_id: line.line_id,
              [verb + "_quantity"]: line.quantity,
            })),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error?.message ?? `Unable to record the ${kind}.`,
        );
      router.replace(orderPath);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : `Unable to record the ${kind}.`,
      );
      setPending(false);
    }
  }

  if (reviewing && request)
    return (
      <section className="max-w-xl space-y-4 rounded-lg border bg-card p-5">
        <h2 className="text-xl font-semibold">Review {kind}</h2>
        <p>
          {receipt
            ? "Accepted quantities will be added to "
            : "Fulfilled quantities will be removed from stock and reservations at "}
          <strong>{warehouse}</strong>.
        </p>
        <ul className="space-y-2">
          {request.lines.map((entry) => (
            <li key={entry.line_id}>
              {lines.find((line) => line.id === entry.line_id)?.product}:{" "}
              {entry.quantity} {verb}
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={primary}
            disabled={pending}
            onClick={submit}
          >
            {pending ? "Recording…" : "Confirm " + kind}
          </button>
          <button
            type="button"
            disabled={pending}
            className="min-h-11 rounded px-3 text-sm text-primary underline focus-visible:outline-2"
            onClick={() => {
              setReviewing(false);
              setError("");
            }}
          >
            Edit {kind}
          </button>
        </div>
      </section>
    );

  return (
    <form onSubmit={review} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Enter the quantities {verb} in this batch. Leave the other lines blank.
      </p>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted">
            <tr>
              {[
                "Product",
                "Ordered",
                receipt ? "Received" : "Fulfilled",
                receipt ? "Remaining" : "Reserved",
                capitalized + " now",
              ].map((label) => (
                <th key={label} scope="col" className="px-4 py-3">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {lines.map((line) => (
              <tr key={line.id}>
                <th scope="row" className="px-4 py-3">
                  {line.product}
                  <div className="text-muted-foreground">{line.sku}</div>
                </th>
                {[
                  line.ordered_quantity,
                  line.received_quantity,
                  line.remaining_quantity,
                ].map((value, i) => (
                  <td key={i} className="px-4 py-3 tabular-nums">
                    {quantity(value)}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <input
                    aria-label={`${capitalized} quantity for ${line.product} (${line.sku})`}
                    inputMode="decimal"
                    disabled={scaled(line.remaining_quantity) === BigInt(0)}
                    value={inputs[line.id] ?? ""}
                    onChange={(event) =>
                      setInputs((current) => ({
                        ...current,
                        [line.id]: event.target.value,
                      }))
                    }
                    className="min-h-11 w-28 rounded-md border border-input bg-background px-3 tabular-nums focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button type="submit" className={primary}>
        Review {kind}
      </button>
    </form>
  );
}
