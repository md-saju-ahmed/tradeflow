"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { purchaseAmount } from "@/lib/purchases";

type Choice = { id: string; label: string };
type Line = {
  id: number;
  product_id: string;
  quantity: string;
  unit_cost: string;
};
const blank = (id: number): Line => ({
  id,
  product_id: "",
  quantity: "",
  unit_cost: "",
});
const field =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-primary";
function scaled(value: string): bigint {
  if (!/^\d{1,14}(?:\.\d{1,4})?$/.test(value)) return BigInt(0);
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(4, "0"));
}
export function PurchaseForm({
  suppliers,
  warehouses,
  products,
  currency,
}: {
  suppliers: Choice[];
  warehouses: Choice[];
  products: Choice[];
  currency: string;
}) {
  const router = useRouter();
  const [lines, setLines] = useState([blank(0)]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ payload: string; key: string } | null>(null);
  const total = lines.reduce(
    (sum, line) => sum + scaled(line.quantity) * scaled(line.unit_cost),
    BigInt(0),
  );
  const full = total.toString().padStart(9, "0");

  function update(
    id: number,
    key: "product_id" | "quantity" | "unit_cost",
    value: string,
  ) {
    setLines((current) =>
      current.map((line) =>
        line.id === id ? { ...line, [key]: value } : line,
      ),
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload = {
      supplier_id: data.get("supplier_id"),
      warehouse_id: data.get("warehouse_id"),
      lines: lines.map(({ product_id, quantity, unit_cost }) => ({
        product_id,
        quantity,
        unit_cost,
      })),
    };
    if (
      new Set(payload.lines.map((line) => line.product_id)).size !==
      payload.lines.length
    ) {
      setError("Add each product once.");
      return;
    }
    const encoded = JSON.stringify(payload);
    if (request.current?.payload !== encoded)
      request.current = { payload: encoded, key: crypto.randomUUID() };
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/purchase-orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": request.current.key,
        },
        body: encoded,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Unable to save the draft.");
      router.replace("/purchase-orders/" + result.id);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save the draft.",
      );
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={save}
      className="max-w-3xl space-y-5 rounded-lg border bg-card p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { key: "supplier_id", label: "Supplier", choices: suppliers },
          {
            key: "warehouse_id",
            label: "Receiving warehouse",
            choices: warehouses,
          },
        ].map(({ key, label, choices }) => (
          <div key={key} className="grid gap-1.5">
            <label htmlFor={key} className="text-sm font-medium">
              {label}
            </label>
            <select
              id={key}
              name={key}
              required
              className={field}
              defaultValue=""
            >
              <option value="">Select {label.toLowerCase()}</option>
              {choices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Order lines</h2>
        {lines.map((line, index) => (
          <fieldset key={line.id} className="space-y-2 border-t pt-3">
            <legend className="text-sm font-medium">Line {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr]">
              <div className="grid gap-1.5">
                <label htmlFor={"product-" + line.id} className="text-sm">
                  Product
                </label>
                <select
                  id={"product-" + line.id}
                  className={field}
                  required
                  value={line.product_id}
                  onChange={(e) =>
                    update(line.id, "product_id", e.target.value)
                  }
                >
                  <option value="">Select a product</option>
                  {products.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className="grid gap-1.5 text-sm">
                Quantity
                <input
                  required
                  className={field}
                  inputMode="decimal"
                  pattern="[0-9]{1,14}([.][0-9]{1,4})?"
                  value={line.quantity}
                  onChange={(e) => update(line.id, "quantity", e.target.value)}
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                Unit cost
                <input
                  required
                  className={field}
                  inputMode="decimal"
                  pattern="[0-9]{1,10}([.][0-9]{1,4})?"
                  value={line.unit_cost}
                  onChange={(e) => update(line.id, "unit_cost", e.target.value)}
                />
              </label>
            </div>
            {lines.length > 1 && (
              <button
                type="button"
                className="min-h-11 text-sm text-destructive underline"
                aria-label={"Remove line " + (index + 1)}
                onClick={() =>
                  setLines((current) =>
                    current.filter((item) => item.id !== line.id),
                  )
                }
              >
                Remove line
              </button>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          disabled={lines.length >= 100}
          className="min-h-11 text-sm text-primary underline disabled:opacity-60"
          onClick={() =>
            setLines((current) => [
              ...current,
              blank(Math.max(...current.map((line) => line.id)) + 1),
            ])
          }
        >
          Add line
        </button>
      </div>
      <p className="font-semibold tabular-nums">
        Order total{" "}
        {purchaseAmount(full.slice(0, -8) + "." + full.slice(-8), currency)}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button
        disabled={pending}
        type="submit"
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save draft"}
      </button>
    </form>
  );
}
