import Link from "next/link";

export function CatalogDenied({
  href = "/products",
  label = "Back to products",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Permission denied</h1>
      <Link href={href} className="text-primary underline">
        {label}
      </Link>
    </section>
  );
}
