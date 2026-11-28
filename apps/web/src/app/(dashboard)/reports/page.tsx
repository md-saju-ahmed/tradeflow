import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { currentAccount } from "@/lib/current-account";
import { reportNames } from "@/lib/reports";

export default async function Reports() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager")
    return <CatalogDenied href="/dashboard" label="Back to dashboard" />;
  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-semibold">Reports</h1>
      <ul className="grid gap-3 sm:grid-cols-2">
        {Object.entries(reportNames).map(([key, name]) => (
          <li key={key}>
            <Link
              href={`/reports/${key}`}
              className="block rounded-lg border bg-card p-4 font-medium text-primary hover:underline"
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
