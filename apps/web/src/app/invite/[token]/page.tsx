import Link from "next/link";
import { cookies } from "next/headers";
import { AuthPanel } from "@/components/auth-panel";
import { IdentityForm } from "@/components/identity-form";
import { invitationToken, roleLabels } from "@/lib/identity";

export default async function Invitation({
  params,
}: PageProps<"/invite/[token]">) {
  const token = invitationToken((await params).token);
  const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";
  const result = token
    ? await fetch(`${api}/api/v1/invitations/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      })
    : null;
  if (!token || result?.status === 404) {
    return (
      <AuthPanel title="Invitation unavailable">
        <p>
          This invitation is invalid, expired, revoked, or already used. Ask
          your team for a new link.
        </p>
        <Link href="/login" className="text-primary underline">
          Go to log in
        </Link>
      </AuthPanel>
    );
  }
  if (!result?.ok) throw new Error("Unable to load this invitation.");
  const invitation: {
    organization_name: string;
    role: keyof typeof roleLabels;
  } = await result.json();
  const signedIn = (await cookies()).has("tradeflow_session");
  return (
    <AuthPanel title="Join your team">
      <p>
        Join <strong>{invitation.organization_name}</strong> as{" "}
        {roleLabels[invitation.role]}.
      </p>
      <p className="text-sm text-muted-foreground">
        Use the email address that received the invitation.
      </p>
      {signedIn && (
        <IdentityForm
          fields={[]}
          endpoint="/invitations/accept"
          token={token}
          submit="Accept invitation"
          next="/dashboard"
        />
      )}
      <nav className="flex flex-wrap gap-4 text-sm text-primary">
        <Link href={`/login?invite=${token}`}>Log in</Link>
        <Link href={`/register?invite=${token}`}>Create an account</Link>
      </nav>
    </AuthPanel>
  );
}
