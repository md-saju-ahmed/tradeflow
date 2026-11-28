import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SignOut } from "@/components/sign-out";
import { currentAccount } from "@/lib/current-account";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const account = await currentAccount();
  if (!account.organization_name) redirect("/onboarding");
  return (
    <div className="mx-auto min-h-screen max-w-7xl md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="border-b bg-card px-6 py-5 md:border-r md:border-b-0">
        <Link href="/dashboard" className="font-semibold text-primary">
          TradeFlow
        </Link>
        <nav
          aria-label="Workspace"
          className="mt-5 flex gap-4 text-sm md:flex-col"
        >
          <Link href="/dashboard">Overview</Link>
          <Link href="/settings/account">Account settings</Link>
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
          <p className="font-medium break-words">{account.organization_name}</p>
          <SignOut />
        </header>
        <main className="px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
