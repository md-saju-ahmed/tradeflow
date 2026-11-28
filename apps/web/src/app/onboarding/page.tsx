import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { OrganizationSwitcher } from "@/components/organization-switcher";
import { currentAccount, organizationChoices } from "@/lib/current-account";
import { SignOut } from "@/components/sign-out";

export default async function Onboarding() {
  const account = await currentAccount();
  if (account.organization_name) redirect("/dashboard");
  const choices = await organizationChoices();
  if (choices.length) {
    return (
      <AuthPanel title="Choose your organization">
        <OrganizationSwitcher choices={choices} />
        <SignOut />
      </AuthPanel>
    );
  }
  return (
    <AuthPanel title="Create your organization">
      <IdentityForm
        fields={[
          { name: "name", label: "Organization name", maximum: 120 },
          {
            name: "currency",
            label: "Currency code (for example, USD)",
            minimum: 3,
            maximum: 3,
          },
        ]}
        endpoint="/organizations"
        submit="Create organization"
        next="/dashboard"
      />
      <SignOut />
    </AuthPanel>
  );
}
