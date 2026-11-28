import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { emailField, passwordField } from "@/lib/identity-fields";

export default function Login() {
  return (
    <AuthPanel title="Log in">
      <IdentityForm
        fields={[
          emailField,
          { ...passwordField, minimum: 1, autoComplete: "current-password" },
        ]}
        endpoint="/auth/login"
        submit="Log in"
        next="account"
      />
      <nav className="flex flex-wrap justify-between gap-3 text-sm text-primary">
        <Link href="/forgot-password">Forgot password?</Link>
        <Link href="/register">Create an account</Link>
      </nav>
    </AuthPanel>
  );
}
