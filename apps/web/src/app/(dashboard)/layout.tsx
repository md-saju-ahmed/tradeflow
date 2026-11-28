import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { NotificationPreview } from "@/components/notification-preview";
import { OrganizationSwitcher } from "@/components/organization-switcher";
import { SignOut } from "@/components/sign-out";
import {
  authenticatedGet,
  currentAccount,
  organizationChoices,
} from "@/lib/current-account";
import { roleLabels } from "@/lib/identity";
import type { Inbox } from "@/lib/notifications";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const account = await currentAccount();
  if (!account.organization_id || !account.role) redirect("/onboarding");
  const [choices, response] = await Promise.all([
    organizationChoices(),
    authenticatedGet("/notifications?limit=3"),
  ]);
  const inbox: Inbox | null = response.ok ? await response.json() : null;
  return (
    <div className="mx-auto min-h-screen max-w-7xl md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="border-b bg-card px-6 py-5 md:border-r md:border-b-0">
        <Link href="/dashboard" className="font-semibold text-primary">
          TradeFlow
        </Link>
        <nav
          aria-label="Workspace"
          className="mt-5 flex flex-wrap gap-4 text-sm md:flex-col"
        >
          <Link href="/dashboard">Overview</Link>
          <Link href="/products">Products</Link>
          <Link href="/warehouses">Warehouses</Link>
          <Link href="/sales-orders">Sales orders</Link>
          {account.role !== "warehouse_staff" && (
            <Link href="/invoices">Invoices</Link>
          )}
          {account.role !== "sales_staff" && (
            <Link href="/purchase-orders">Purchase orders</Link>
          )}
          <Link href="/inventory/balances">Inventory</Link>
          {(account.role === "owner" || account.role === "manager") && (
            <Link href="/reports">Reports</Link>
          )}
          {account.role === "warehouse_staff" && (
            <Link href="/reports/low-stock">Low-stock report</Link>
          )}
          {account.role !== "warehouse_staff" && (
            <Link href="/customers">Customers</Link>
          )}
          {(account.role === "owner" || account.role === "manager") && (
            <Link href="/suppliers">Suppliers</Link>
          )}
          <Link href="/settings/account">Account settings</Link>
          {(account.role === "owner" || account.role === "manager") && (
            <Link href="/team">Team</Link>
          )}
          {account.role === "owner" && (
            <>
              <Link href="/audit-log">Audit log</Link>
              <Link href="/settings/organization">Organization settings</Link>
            </>
          )}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
          <div className="min-w-0">
            <p className="font-medium break-words">
              {account.organization_name}
            </p>
            <p className="text-sm text-muted-foreground">
              Your role: {roleLabels[account.role]}
            </p>
          </div>
          {choices.length > 1 && (
            <OrganizationSwitcher
              key={account.organization_id}
              choices={choices}
              active={account.organization_id}
            />
          )}
          <NotificationPreview inbox={inbox} />
          <SignOut />
        </header>
        <main className="px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
