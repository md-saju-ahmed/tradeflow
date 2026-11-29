import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthEntry } from "@/components/auth/auth-entry";
import { IdentityForm } from "@/components/auth/identity-form";
import { emailField, passwordField } from "@/lib/identity-fields";
import { invitationToken } from "@/lib/identity";
import { optionalCurrentAccount } from "@/lib/current-account";

export default async function Login({ searchParams }: PageProps<"/login">) {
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
      title="Log in"
      description="Welcome back. Pick up where your team left off."
    >
      <IdentityForm
        fields={[
          { ...emailField, placeholder: "you@example.com" },
          {
            ...passwordField,
            minimum: 1,
            autoComplete: "current-password",
            placeholder: "Enter your password",
          },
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
    </AuthEntry>
  );
}
