"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { identityRequest } from "@/lib/identity";
import type { Definition, Product } from "@/lib/catalog";

const field =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-primary";
const button =
  "min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60";

export function ProductEditor({
  product,
  categories,
  units,
}: {
  product?: Product;
  categories: Definition[];
  units: Definition[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const body = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;
    if (!body.category_id) delete body.category_id;
    try {
      const result = await identityRequest(
        product ? "/products/" + product.id : "/products",
        product ? "PUT" : "POST",
        body,
      );
      router.push("/products/" + (product?.id ?? result.id));
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save product.",
      );
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={save}
      className="max-w-xl space-y-5 rounded-lg border bg-card p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Product name
          <input
            className={field}
            name="name"
            defaultValue={product?.name}
            required
            maxLength={120}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          SKU
          <input
            className={field}
            name="sku"
            defaultValue={product?.sku}
            required
            maxLength={64}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Category
          <select
            className={field}
            name="category_id"
            aria-label="Category"
            defaultValue={product?.category_id ?? ""}
          >
            <option value="">Uncategorized</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Unit of measure
          <select
            className={field}
            name="unit_id"
            aria-label="Unit of measure"
            defaultValue={product?.unit_id ?? ""}
            required
          >
            <option value="">Select a unit</option>
            {units.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Cost price
          <input
            className={field}
            type="number"
            name="cost_price"
            defaultValue={product?.cost_price}
            min="0"
            max="9999999999.9999"
            step="0.0001"
            required
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Selling price
          <input
            className={field}
            type="number"
            name="selling_price"
            defaultValue={product?.selling_price}
            min="0"
            max="9999999999.9999"
            step="0.0001"
            required
          />
        </label>
      </div>
      <label className="grid gap-1.5 text-sm font-medium">
        Description
        <textarea
          className={field + " py-2"}
          name="description"
          defaultValue={product?.description}
          maxLength={2000}
          rows={4}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className={button}>
        {pending ? "Saving…" : "Save product"}
      </button>
    </form>
  );
}

export function ArchiveProduct({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function archive() {
    if (
      !window.confirm(
        "Archive " + name + "? The product will remain available to view.",
      )
    )
      return;
    setPending(true);
    setError("");
    try {
      await identityRequest("/products/" + id + "/archive", "POST");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to archive product.",
      );
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={archive}
        className="min-h-11 rounded-md px-3 text-sm text-destructive underline focus-visible:outline-2 disabled:opacity-60"
      >
        Archive product
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
