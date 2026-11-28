import Link from "next/link";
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

export default async function Team({ searchParams }: PageProps<"/team">) {
  const page = teamPage((await searchParams).page);
  const account = await currentAccount();
  const response = await authenticatedGet(`/members?offset=${(page - 1) * 25}`);
  if (response.status === 403)
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Permission denied</h1>
        <Link className="text-primary underline" href="/dashboard">
          Back to dashboard
        </Link>
      </section>
    );
  if (!response.ok) throw new Error("Unable to load the team.");
  const result: { items: Member[]; has_more: boolean } = await response.json();
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Team</h1>
        <Link
          className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground"
          href="/team/invite"
        >
          Invite member
        </Link>
      </header>
      {result.items.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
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
                  <td className="px-4 py-3">{member.email}</td>
                  <td className="px-4 py-3">{roleLabels[member.role]}</td>
                  <td className="px-4 py-3 capitalize">{member.status}</td>
                  {account.role === "owner" && (
                    <td className="px-4 py-3">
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
        <p>No members on this page.</p>
      )}
      <TeamPagination path="/team" page={page} hasMore={result.has_more} />
    </section>
  );
}
