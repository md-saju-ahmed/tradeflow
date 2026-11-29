import Link from "next/link";
import { cookies } from "next/headers";
import { AuthEntry } from "@/components/auth/auth-entry";
import { Badge } from "@/components/ui/badge";
import { IdentityForm } from "@/components/auth/identity-form";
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
      <AuthEntry
        title="Invitation unavailable"
        description="This invitation is invalid, expired, revoked, or already used. Ask your team for a new link."
      >
        <Link href="/login" className="text-sm text-primary">
          Go to log in
        </Link>
      </AuthEntry>
    );
  }
  if (!result?.ok) throw new Error("Unable to load this invitation.");
  const invitation: {
    organization_name: string;
    role: keyof typeof roleLabels;
  } = await result.json();
  const signedIn = (await cookies()).has("tradeflow_session");
  return (
    <AuthEntry
      title="Join your team"
      description="Your next workspace is ready. Accept your invitation to get started."
    >
      <p>
        Join <strong>{invitation.organization_name}</strong> as{" "}
        <Badge variant="outline" className="h-auto px-3 py-1">
          {roleLabels[invitation.role]}
        </Badge>
        .
      </p>
      <p className="text-sm text-muted-foreground">
        Use the email address that received the invitation.
      </p>
      {signedIn && (
        <IdentityForm
          appearance="team"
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
    </AuthEntry>
  );
}
