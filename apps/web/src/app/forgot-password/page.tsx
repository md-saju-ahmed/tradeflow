import Link from "next/link";
import { AuthEntry } from "@/components/auth/auth-entry";
import { IdentityForm } from "@/components/auth/identity-form";
import { emailField } from "@/lib/identity-fields";

export default function ForgotPassword() {
  return (
    <AuthEntry
      title="Reset your password"
      description="Enter your sign-in email and we’ll help you get back to your workspace."
    >
      <IdentityForm
        fields={[{ ...emailField, placeholder: "you@example.com" }]}
        endpoint="/auth/forgot-password"
        submit="Send reset link"
      />
      <Link href="/login" className="text-sm text-primary">
        Back to log in
      </Link>
    </AuthEntry>
  );
}
