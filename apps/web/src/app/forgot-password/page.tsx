import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { emailField } from "@/lib/identity-fields";

export default function ForgotPassword() {
  return (
    <AuthPanel title="Reset your password">
      <p className="text-sm text-muted-foreground">
        Enter your sign-in email to request a reset link.
      </p>
      <IdentityForm
        fields={[emailField]}
        endpoint="/auth/forgot-password"
        submit="Send reset link"
      />
      <Link href="/login" className="text-sm text-primary">
        Back to log in
      </Link>
    </AuthPanel>
  );
}
