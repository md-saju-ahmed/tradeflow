import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthEntry } from "@/components/auth/auth-entry";
import { IdentityForm } from "@/components/auth/identity-form";
import { invitationToken } from "@/lib/identity";
import { optionalCurrentAccount } from "@/lib/current-account";
import {
  confirmationField,
  emailField,
  nameField,
  passwordField,
} from "@/lib/identity-fields";

export default async function Register({
  searchParams,
}: PageProps<"/register">) {
  const token = invitationToken((await searchParams).invite);
  const account = await optionalCurrentAccount();
  if (account) {
    redirect(
      token
        ? `/invite/${token}`
        : account.organization_id && account.role
          ? "/dashboard"
          : "/onboarding",
    );
  }
  return (
    <AuthEntry
      title="Create an account"
      description="A shared home for your stock, orders, and team. Start with your account."
    >
      <IdentityForm
        fields={[
          { ...nameField, placeholder: "Enter your full name" },
          { ...emailField, placeholder: "you@example.com" },
          { ...passwordField, placeholder: "At least 12 characters" },
          { ...confirmationField, placeholder: "Re-enter your password" },
        ]}
        endpoint="/auth/register"
        submit="Create account"
        next={token ? `/invite/${token}` : "/onboarding"}
      />
      <Link
        href={token ? `/login?invite=${token}` : "/login"}
        className="text-sm text-primary"
      >
        Already registered? Log in
      </Link>
    </AuthEntry>
  );
}
