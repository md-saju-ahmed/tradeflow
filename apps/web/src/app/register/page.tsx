import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { invitationToken } from "@/lib/identity";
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
  return (
    <AuthPanel title="Create an account">
      <IdentityForm
        fields={[nameField, emailField, passwordField, confirmationField]}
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
    </AuthPanel>
  );
}
