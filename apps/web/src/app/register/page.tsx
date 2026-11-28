import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import {
  confirmationField,
  emailField,
  nameField,
  passwordField,
} from "@/lib/identity-fields";

export default function Register() {
  return (
    <AuthPanel title="Create an account">
      <IdentityForm
        fields={[nameField, emailField, passwordField, confirmationField]}
        endpoint="/auth/register"
        submit="Create account"
        next="/onboarding"
      />
      <Link href="/login" className="text-sm text-primary">
        Already registered? Log in
      </Link>
    </AuthPanel>
  );
}
