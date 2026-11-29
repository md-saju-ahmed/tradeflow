import Link from "next/link";
import { AuthEntry } from "@/components/auth/auth-entry";
import { IdentityForm } from "@/components/auth/identity-form";
import { confirmationField, passwordField } from "@/lib/identity-fields";

export default async function ResetPassword({
  params,
}: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  return (
    <AuthEntry
      title="Set a new password"
      description="Choose a strong password to get back to your workspace."
    >
      {/^[A-Za-z0-9_-]{43}$/.test(token) ? (
        <IdentityForm
          appearance="auth"
          fields={[
            {
              ...passwordField,
              label: "New password",
              placeholder: "At least 12 characters",
            },
            { ...confirmationField, placeholder: "Re-enter your new password" },
          ]}
          endpoint="/auth/reset-password"
          submit="Reset password"
          next="/login"
          token={token}
        />
      ) : (
        <p role="alert">This reset link is invalid.</p>
      )}
      <Link href="/forgot-password" className="text-sm text-primary">
        Request a new link
      </Link>
    </AuthEntry>
  );
}
