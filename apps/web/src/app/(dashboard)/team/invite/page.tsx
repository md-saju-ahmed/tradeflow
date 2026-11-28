import Link from "next/link";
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

export default async function InviteTeam({
  searchParams,
}: PageProps<"/team/invite">) {
  const page = teamPage((await searchParams).page);
  const account = await currentAccount();
  const response = await authenticatedGet(
    `/invitations?offset=${(page - 1) * 25}`,
  );
  if (response.status === 403)
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Permission denied</h1>
        <Link className="text-primary underline" href="/dashboard">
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
    <section className="max-w-3xl space-y-6">
      <Link href="/team" className="text-sm text-primary underline">
        Back to team
      </Link>
      <h1 className="text-3xl font-semibold">Invite a team member</h1>
      <div className="max-w-md rounded-lg border bg-card p-5">
        <IdentityForm
          fields={[emailField, { name: "role", label: "Role", options }]}
          endpoint="/invitations"
          submit="Send invitation"
          success="Invitation queued."
        />
      </div>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Pending invitations</h2>
        {result.items.length ? (
          <ul className="divide-y rounded-lg border bg-card px-4">
            {result.items.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="break-words font-medium">{invitation.email}</p>
                  <p className="text-sm text-muted-foreground">
                    {roleLabels[invitation.role]}. Expires{" "}
                    <time dateTime={invitation.expires_at}>
                      {new Intl.DateTimeFormat("en", {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      }).format(new Date(invitation.expires_at))}{" "}
                      UTC
                    </time>
                  </p>
                </div>
                <RevokeInvitation id={invitation.id} email={invitation.email} />
              </li>
            ))}
          </ul>
        ) : (
          <p>No pending invitations on this page.</p>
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
