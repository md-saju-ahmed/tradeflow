import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { confirmationField, passwordField } from "@/lib/identity-fields";

export default async function ResetPassword({
  params,
}: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  return (
    <AuthPanel title="Set a new password">
      {/^[A-Za-z0-9_-]{43}$/.test(token) ? (
        <IdentityForm
          fields={[
            { ...passwordField, label: "New password" },
            confirmationField,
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
    </AuthPanel>
  );
}
