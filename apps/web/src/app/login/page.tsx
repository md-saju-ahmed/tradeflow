import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { emailField, passwordField } from "@/lib/identity-fields";
import { invitationToken } from "@/lib/identity";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const token = invitationToken((await searchParams).invite);
  return (
    <AuthPanel title="Log in">
      <IdentityForm
        fields={[
          emailField,
          { ...passwordField, minimum: 1, autoComplete: "current-password" },
        ]}
        endpoint="/auth/login"
        submit="Log in"
        next={token ? `/invite/${token}` : "account"}
      />
      <nav className="flex flex-wrap justify-between gap-3 text-sm text-primary">
        <Link href="/forgot-password">Forgot password?</Link>
        <Link href={token ? `/register?invite=${token}` : "/register"}>
          Create an account
        </Link>
      </nav>
    </AuthPanel>
  );
}
