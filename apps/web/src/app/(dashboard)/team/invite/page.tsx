import { Suspense } from "react";
import { FormLoading } from "@/components/page-skeleton";
import Link from "next/link";
import { ArrowLeft, Mail, Send, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { IdentityForm } from "@/components/identity-form";
import { RevokeInvitation } from "@/components/revoke-invitation";
import { TeamPagination, teamPage } from "@/components/team-pagination";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { roleLabels } from "@/lib/identity";
import { emailField } from "@/lib/identity-fields";

type Invitation = {
  id: string;
  email: string;
  role: keyof typeof roleLabels;
  expires_at: string;
};

export default async function InviteTeam(props: PageProps<"/team/invite">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<FormLoading />}>
      <InviteTeamContent {...props} />
    </Suspense>
  );
}

async function InviteTeamContent({ searchParams }: PageProps<"/team/invite">) {
  const page = teamPage((await searchParams).page);
  const account = await currentAccount();
  const response = await authenticatedGet(
    `/invitations?offset=${(page - 1) * 25}`,
  );
  if (response.status === 403)
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Permission denied</h1>
        <Link className="transaction-back" href="/dashboard">
          Back to dashboard
        </Link>
      </section>
    );
  if (!response.ok) throw new Error("Unable to load invitations.");
  const result: { items: Invitation[]; has_more: boolean } =
    await response.json();
  const options = Object.entries(roleLabels)
    .filter(
      ([role]) =>
        account.role === "owner" ||
        role === "sales_staff" ||
        role === "warehouse_staff",
    )
    .map(([value, label]) => ({ value, label }));
  return (
    <section className="team-page space-y-7">
      <Link href="/team" className="transaction-back gap-2">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to team
      </Link>
      <header>
        <p className="transaction-eyebrow">Grow your team</p>
        <h1 className="transaction-title">Invite a team member</h1>
        <p className="transaction-description">
          Give the right people access to your workspace.
        </p>
      </header>
      <Card className="team-invite-panel">
        <div>
          <span className="team-section-icon">
            <Send size={20} aria-hidden="true" />
          </span>
          <h2>Send an invitation</h2>
          <p className="transaction-description">
            An email invitation lets your teammate join this organization with
            the role you choose.
          </p>
          <p className="team-permission-note">
            <ShieldCheck size={18} aria-hidden="true" />
            {account.role === "owner"
              ? "Owners can invite members with any role."
              : "Managers can invite Sales Staff and Warehouse Staff."}
          </p>
        </div>
        <IdentityForm
          appearance="team"
          fields={[emailField, { name: "role", label: "Role", options }]}
          endpoint="/invitations"
          submit="Send invitation"
          success="Invitation queued."
        />
      </Card>
      <section className="space-y-5">
        <div className="team-section-heading">
          <Mail size={18} aria-hidden="true" />
          <h2>Pending invitations</h2>
        </div>
        {result.items.length ? (
          <ul className="team-invitations">
            {result.items.map((invitation) => (
              <li key={invitation.id} className="team-invitation">
                <div className="min-w-0">
                  <p className="wrap-anywhere font-medium">
                    {invitation.email}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <Badge variant="outline" className="team-role">
                      {roleLabels[invitation.role]}
                    </Badge>
                    <span>
                      Expires{" "}
                      <time dateTime={invitation.expires_at}>
                        {new Intl.DateTimeFormat("en", {
                          dateStyle: "medium",
                          timeZone: "UTC",
                        }).format(new Date(invitation.expires_at))}{" "}
                        UTC
                      </time>
                    </span>
                  </div>
                </div>
                <RevokeInvitation id={invitation.id} email={invitation.email} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="transaction-empty">
            <h3>No pending invitations on this page.</h3>
            <p>
              New invitations will appear here until they are accepted or
              expire.
            </p>
          </div>
        )}
        <TeamPagination
          path="/team/invite"
          page={page}
          hasMore={result.has_more}
        />
      </section>
    </section>
  );
}
