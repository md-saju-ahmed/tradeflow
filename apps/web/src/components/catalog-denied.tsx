import Link from "next/link";

export function CatalogDenied() {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Permission denied</h1>
      <Link href="/products" className="text-primary underline">
        Back to products
      </Link>
    </section>
  );
}
