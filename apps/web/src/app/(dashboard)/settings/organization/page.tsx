import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  OrganizationProfileForm,
  type OrganizationProfile,
} from "@/components/organization-profile-form";
import { authenticatedGet, currentAccount } from "@/lib/current-account";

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
        <Link href="/dashboard" className="transaction-back">
          Back to dashboard
        </Link>
      </section>
    );
  }
  if (result.status === 404) notFound();
  if (!result.ok) throw new Error("Unable to load organization settings.");
  const profile: OrganizationProfile = await result.json();
  return (
    <section className="settings-page transaction-page space-y-7">
      <header>
        <p className="transaction-eyebrow">Your organization</p>
        <h1 className="transaction-title">Organization settings</h1>
        <p className="transaction-description">
          Keep your business profile and billing details up to date.
        </p>
      </header>
      <OrganizationProfileForm
        key={account.organization_id}
        id={account.organization_id}
        profile={profile}
      />
    </section>
  );
}
