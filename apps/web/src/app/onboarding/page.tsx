import { redirect } from "next/navigation";
import { AuthEntry } from "@/components/auth/auth-entry";
import { IdentityForm } from "@/components/auth/identity-form";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import { currentAccount, organizationChoices } from "@/lib/current-account";
import { SignOut } from "@/components/auth/sign-out";

export default async function Onboarding() {
  const account = await currentAccount();
  if (account.organization_name) redirect("/dashboard");
  const choices = await organizationChoices();
  if (choices.length) {
    return (
      <AuthEntry
        title="Choose your organization"
        description="Pick a workspace to continue with your team."
      >
        <OrganizationSwitcher choices={choices} />
        <SignOut />
      </AuthEntry>
    );
  }
  return (
    <AuthEntry
      title="Create your organization"
      description="Set up your workspace and bring your inventory, orders, and team together."
    >
      <IdentityForm
        appearance="auth"
        fields={[
          {
            name: "name",
            label: "Organization name",
            maximum: 120,
            placeholder: "Your business name",
          },
          {
            name: "currency",
            label: "Currency code (for example, USD)",
            minimum: 3,
            maximum: 3,
            placeholder: "USD",
          },
        ]}
        endpoint="/organizations"
        submit="Create organization"
        next="/dashboard"
      />
      <SignOut />
    </AuthEntry>
  );
}
