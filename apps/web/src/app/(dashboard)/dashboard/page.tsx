import { currentAccount } from "@/lib/current-account";

export default async function Dashboard() {
  const account = await currentAccount();
  return (
    <section className="space-y-3">
      <h1 className="text-3xl font-semibold">Dashboard</h1>
      <p>Welcome, {account.name}.</p>
      {account.role === "owner" && (
        <p className="text-sm text-muted-foreground">Your role: Owner</p>
      )}
    </section>
  );
}
