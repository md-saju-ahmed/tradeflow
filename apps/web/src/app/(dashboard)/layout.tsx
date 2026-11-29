import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import ApplicationLoading from "@/components/shared/application-loading";
import { NotificationPreview } from "@/components/notifications/notification-preview";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import {
  WorkspaceFrame,
  type WorkspaceNavigationItem,
} from "@/components/shared/workspace-frame";
import {
  authenticatedGet,
  currentAccount,
  organizationChoices,
} from "@/lib/current-account";
import { roleLabels } from "@/lib/identity";
import type { Inbox } from "@/lib/notifications";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ApplicationLoading />}>
      <AuthorizedWorkspace>{children}</AuthorizedWorkspace>
    </Suspense>
  );
}

async function AuthorizedWorkspace({ children }: { children: ReactNode }) {
  const account = await currentAccount();
  if (!account.organization_id || !account.role) redirect("/onboarding");
  const [choices, response] = await Promise.all([
    organizationChoices(),
    authenticatedGet("/notifications?limit=3"),
  ]);
  const inbox: Inbox | null = response.ok ? await response.json() : null;
  const role = account.role;
  const navigation: (WorkspaceNavigationItem & { roles?: string[] })[] = [
    {
      href: "/dashboard",
      label: "Overview",
      icon: "overview",
      group: "Operations",
    },
    {
      href: "/products",
      label: "Products",
      icon: "products",
      group: "Operations",
    },
    {
      href: "/warehouses",
      label: "Warehouses",
      icon: "warehouses",
      group: "Operations",
    },
    {
      href: "/sales-orders",
      label: "Sales orders",
      icon: "sales",
      group: "Operations",
    },
    {
      href: "/invoices",
      label: "Invoices",
      icon: "invoices",
      group: "Operations",
      roles: ["owner", "manager", "sales_staff"],
    },
    {
      href: "/purchase-orders",
      label: "Purchase orders",
      icon: "purchases",
      group: "Operations",
      roles: ["owner", "manager", "warehouse_staff"],
    },
    {
      href: "/inventory/balances",
      label: "Inventory",
      icon: "inventory",
      group: "Operations",
    },
    {
      href: "/reports",
      label: "Reports",
      icon: "reports",
      group: "Operations",
      roles: ["owner", "manager"],
    },
    {
      href: "/reports/low-stock",
      label: "Low-stock report",
      icon: "reports",
      group: "Operations",
      roles: ["warehouse_staff"],
    },
    {
      href: "/customers",
      label: "Customers",
      icon: "customers",
      group: "Operations",
      roles: ["owner", "manager", "sales_staff"],
    },
    {
      href: "/suppliers",
      label: "Suppliers",
      icon: "suppliers",
      group: "Operations",
      roles: ["owner", "manager"],
    },
    {
      href: "/settings/account",
      label: "Account settings",
      icon: "account",
      group: "Workspace",
    },
    {
      href: "/team",
      label: "Team",
      icon: "team",
      group: "Workspace",
      roles: ["owner", "manager"],
    },
    {
      href: "/audit-log",
      label: "Audit log",
      icon: "audit",
      group: "Workspace",
      roles: ["owner"],
    },
    {
      href: "/settings/organization",
      label: "Organization settings",
      icon: "organization",
      group: "Workspace",
      roles: ["owner"],
    },
  ];
  return (
    <WorkspaceFrame
      navigation={navigation.filter(
        (item) => !item.roles || item.roles.includes(role),
      )}
      organizationName={account.organization_name ?? "Your organization"}
      accountName={account.name}
      roleLabel={roleLabels[role]}
      organizationSwitcher={
        choices.length > 1 ? (
          <OrganizationSwitcher
            key={account.organization_id}
            choices={choices}
            active={account.organization_id}
          />
        ) : null
      }
      controls={<NotificationPreview inbox={inbox} />}
    >
      {children}
    </WorkspaceFrame>
  );
}
