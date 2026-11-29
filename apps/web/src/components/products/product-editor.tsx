"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CatalogSelect } from "@/components/shared/catalog-select";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { identityRequest } from "@/lib/identity";
import type { Definition, Product } from "@/lib/catalog";

const field = "catalog-control min-h-11 w-full";
const button = "products-button";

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
    <form onSubmit={save} className="catalog-editor space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Product name
          <Input
            className={field}
            name="name"
            defaultValue={product?.name}
            required
            maxLength={120}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          SKU
          <Input
            className={field}
            name="sku"
            defaultValue={product?.sku}
            required
            maxLength={64}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Category
          <CatalogSelect
            name="category_id"
            label="Category"
            defaultValue={product?.category_id ?? ""}
            options={[
              { value: "", label: "Uncategorized" },
              ...categories.map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ]}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Unit of measure
          <CatalogSelect
            name="unit_id"
            label="Unit of measure"
            defaultValue={product?.unit_id ?? ""}
            required
            options={[
              { value: "", label: "Select a unit" },
              ...units.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Cost price
          <Input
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
          <Input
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
        <Textarea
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
      <Button type="submit" disabled={pending} className={button}>
        {pending ? "Saving…" : "Save product"}
      </Button>
    </form>
  );
}

export function ArchiveProduct({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const [open, setOpen] = useState(false);

  async function archive() {
    setPending(true);
    setError("");
    try {
      await identityRequest("/products/" + id + "/archive", "POST");
      setOpen(false);
      setPending(false);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to archive product.",
      );
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={
          <Button
            variant="outline"
            className="products-button products-button-secondary"
          />
        }
      >
        Archive product
      </AlertDialogTrigger>
      <AlertDialogContent className="catalog-workspace">
        <AlertDialogHeader>
          <AlertDialogTitle>Archive {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            The product will remain available to view in your catalog and
            history.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            className="catalog-archive-confirm"
            disabled={pending}
            onClick={archive}
          >
            {pending ? "Archiving..." : "Archive product"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
