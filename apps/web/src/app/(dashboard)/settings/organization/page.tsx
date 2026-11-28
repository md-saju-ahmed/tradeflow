import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { authenticatedGet, currentAccount } from "@/lib/current-account";

type Profile = {
  name: string;
  currency: string;
  address: string | null;
  email: string | null;
  phone: string | null;
};

export default async function OrganizationSettings() {
  const account = await currentAccount();
  if (!account.organization_id) redirect("/onboarding");

  const result = await authenticatedGet(
    `/organizations/${encodeURIComponent(account.organization_id)}`,
  );
  if (result.status === 403) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Permission denied</h1>
        <p>Your role does not have access to organization settings.</p>
        <Link href="/dashboard" className="text-primary underline">
          Back to dashboard
        </Link>
      </section>
    );
  }
  if (result.status === 404) notFound();
  if (!result.ok) throw new Error("Unable to load organization settings.");
  const profile: Profile = await result.json();
  const fields = [
    ["Name", profile.name],
    ["Currency", profile.currency],
    ["Address", profile.address],
    ["Email", profile.email],
    ["Phone", profile.phone],
  ];
  return (
    <section className="max-w-lg space-y-5">
      <h1 className="text-3xl font-semibold">Organization settings</h1>
      <dl className="divide-y rounded-lg border bg-card px-5">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="break-words">{value ?? "Not set"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
