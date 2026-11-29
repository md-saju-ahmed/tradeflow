import { Suspense } from "react";
import { ListLoading } from "@/components/page-skeleton";
import Link from "next/link";
import { UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MemberControls } from "@/components/member-controls";
import { TeamPagination, teamPage } from "@/components/team-pagination";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { roleLabels } from "@/lib/identity";

type Member = {
  id: string;
  name: string;
  email: string;
  role: keyof typeof roleLabels;
  status: string;
};

export default async function Team(props: PageProps<"/team">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <TeamContent {...props} />
    </Suspense>
  );
}

async function TeamContent({ searchParams }: PageProps<"/team">) {
  const page = teamPage((await searchParams).page);
  const account = await currentAccount();
  const response = await authenticatedGet(`/members?offset=${(page - 1) * 25}`);
  if (response.status === 403)
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Permission denied</h1>
        <Link className="transaction-back" href="/dashboard">
          Back to dashboard
        </Link>
      </section>
    );
  if (!response.ok) throw new Error("Unable to load the team.");
  const result: { items: Member[]; has_more: boolean } = await response.json();
  return (
    <section className="team-page space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">People & access</p>
          <h1 className="transaction-title">Team</h1>
          <p className="transaction-description">
            The people who keep your operations moving.
          </p>
        </div>
        <Button
          render={<Link href="/team/invite" />}
          nativeButton={false}
          className="transaction-button transaction-primary"
        >
          <UserPlus size={16} aria-hidden="true" />
          Invite member
        </Button>
      </header>
      <div className="team-section-heading">
        <Users size={18} aria-hidden="true" />
        <h2>Organization members</h2>
      </div>
      {result.items.length ? (
        <div
          className="transaction-table-scroll"
          role="region"
          aria-label="Organization members"
          tabIndex={0}
        >
          <table className="transaction-table team-table">
            <caption className="sr-only">Organization members</caption>
            <thead>
              <tr>
                {[
                  "Name",
                  "Email",
                  "Role",
                  "Status",
                  ...(account.role === "owner" ? ["Actions"] : []),
                ].map((label) => (
                  <th key={label} scope="col" className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {result.items.map((member) => (
                <tr key={member.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {member.name}
                  </th>
                  <td className="px-4 py-3" data-label="Email">
                    {member.email}
                  </td>
                  <td className="px-4 py-3" data-label="Role">
                    <Badge variant="outline" className="team-role">
                      {roleLabels[member.role]}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 capitalize" data-label="Status">
                    <Badge
                      variant="outline"
                      className="team-status"
                      data-status={member.status}
                    >
                      {member.status}
                    </Badge>
                  </td>
                  {account.role === "owner" && (
                    <td className="px-4 py-3" data-label="Actions">
                      <MemberControls
                        id={member.id}
                        name={member.name}
                        role={member.role}
                        status={member.status}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="transaction-empty">
          <h2>No members on this page.</h2>
          <p>Use the pagination to return to your team.</p>
        </div>
      )}
      <TeamPagination path="/team" page={page} hasMore={result.has_more} />
    </section>
  );
}
