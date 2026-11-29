"use client";

import Image from "next/image";
import Link from "next/link";
import localFont from "next/font/local";
import { usePathname } from "next/navigation";
import {
  createContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  ChevronDown,
  ClipboardList,
  Contact,
  LayoutDashboard,
  Menu,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import "./workspace-frame.css";
import { SignOut } from "@/components/auth/sign-out";

export const WorkspaceContext = createContext(false);

const icons = {
  overview: LayoutDashboard,
  products: Boxes,
  warehouses: Warehouse,
  sales: PackageCheck,
  invoices: Receipt,
  purchases: ClipboardList,
  inventory: Truck,
  reports: BarChart3,
  customers: Contact,
  suppliers: Building2,
  account: Settings,
  team: Users,
  audit: Activity,
  organization: ShieldCheck,
};
export type WorkspaceNavigationItem = {
  href: string;
  label: string;
  icon: keyof typeof icons;
  group: "Operations" | "Workspace";
};
const generalSans = localFont({
  src: [
    { path: "../../../public/fonts/general-sans-400.woff2", weight: "400" },
    { path: "../../../public/fonts/general-sans-500.woff2", weight: "500" },
    { path: "../../../public/fonts/general-sans-600.woff2", weight: "600" },
  ],
  display: "swap",
});

export function WorkspaceFrame({
  children,
  navigation,
  organizationName,
  accountName,
  roleLabel,
  organizationSwitcher,
  controls,
}: {
  children: ReactNode;
  navigation: WorkspaceNavigationItem[];
  organizationName: string;
  accountName: string;
  roleLabel: string;
  organizationSwitcher: ReactNode;
  controls: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const headerTools = useRef<HTMLDivElement>(null);
  const isActive = (href: string) =>
    href === "/inventory/balances"
      ? pathname.startsWith("/inventory")
      : pathname === href ||
        (href !== "/dashboard" && pathname.startsWith(href + "/"));
  const current =
    navigation
      .filter((item) => isActive(item.href))
      .sort((a, b) => b.href.length - a.href.length)[0]?.label ?? "Workspace";
  const initials = accountName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  useEffect(() => {
    const tools = headerTools.current;
    const menus = () =>
      Array.from(tools?.querySelectorAll<HTMLDetailsElement>("details") ?? []);
    menus().forEach((menu) => {
      menu.open = false;
    });
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('[data-slot="select-content"]')) return;
      menus().forEach((menu) => {
        if (menu.open && !menu.contains(event.target as Node))
          menu.open = false;
      });
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector('[data-slot="select-content"][data-open]')
      )
        return;
      const menu = menus().find((item) => item.open);
      if (menu) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    const closeSiblings = (event: Event) => {
      const opened = event.target;
      if (!(opened instanceof HTMLDetailsElement) || !opened.open) return;
      menus().forEach((menu) => {
        if (menu !== opened) menu.open = false;
      });
    };
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeWithEscape, true);
    tools?.addEventListener("toggle", closeSiblings, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeWithEscape, true);
      tools?.removeEventListener("toggle", closeSiblings, true);
    };
  }, [pathname]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 800px)");
    const update = () => {
      setMobile(query.matches);
      setOpen(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!mobile || !open) return;
    const previousOverflow = document.body.style.overflow;
    const toggleButton = toggle.current;
    document.body.style.overflow = "hidden";
    sidebar.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const targets = sidebar.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      if (!targets?.length) return;
      const first = targets[0],
        last = targets[targets.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
      toggleButton?.focus();
    };
  }, [mobile, open]);

  return (
    <WorkspaceContext value={true}>
      <div
        className={`workspace-shell ${generalSans.className} ${collapsed ? "workspace-collapsed" : ""} ${open ? "workspace-mobile-open" : ""}`}
      >
        <a className="workspace-skip" href="#workspace-content">
          Skip to content
        </a>
        {mobile && open && (
          <button
            type="button"
            className="workspace-backdrop"
            tabIndex={-1}
            aria-label="Close sidebar"
            onClick={() => setOpen(false)}
          />
        )}
        <aside
          id="workspace-sidebar"
          ref={sidebar}
          className="workspace-sidebar"
          role={mobile && open ? "dialog" : undefined}
          aria-modal={mobile && open ? true : undefined}
          aria-label="Workspace navigation"
          inert={mobile && !open ? true : undefined}
        >
          <div className="workspace-brand-row">
            <Link
              href="/dashboard"
              className="workspace-brand"
              aria-label="TradeFlow dashboard"
              onClick={() => setOpen(false)}
            >
              <Image src="/TradeFlow.svg" alt="" width={34} height={34} />
              <span>TradeFlow</span>
            </Link>
            <button
              className="workspace-mobile-close"
              type="button"
              aria-label="Close sidebar"
              onClick={() => setOpen(false)}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Workspace" className="workspace-navigation">
            {(["Operations", "Workspace"] as const).map((group) => (
              <div className="workspace-nav-group" key={group}>
                <p className="workspace-group-label">{group}</p>
                {navigation
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const Icon = icons[item.icon];
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="workspace-nav-link"
                        aria-current={isActive(item.href) ? "page" : undefined}
                        title={collapsed && !mobile ? item.label : undefined}
                        onClick={() => setOpen(false)}
                      >
                        <Icon size={19} aria-hidden="true" />
                        <span className="workspace-nav-label">
                          {item.label}
                        </span>
                      </Link>
                    );
                  })}
              </div>
            ))}
          </nav>
          <div
            className="workspace-profile"
            title={
              collapsed && !mobile ? `${accountName} · ${roleLabel}` : undefined
            }
          >
            <span className="workspace-avatar" aria-hidden="true">
              {initials}
            </span>
            <div className="workspace-profile-details">
              <p>{accountName}</p>
              <span>{roleLabel}</span>
            </div>
            <div className="workspace-profile-signout">
              <SignOut />
            </div>
          </div>
        </aside>
        <div
          className="workspace-body"
          inert={mobile && open ? true : undefined}
        >
          <header className="workspace-header">
            <div className="workspace-header-start">
              <button
                ref={toggle}
                type="button"
                className="workspace-sidebar-toggle"
                aria-controls="workspace-sidebar"
                aria-expanded={mobile ? open : !collapsed}
                aria-label={
                  mobile
                    ? "Open sidebar"
                    : collapsed
                      ? "Expand sidebar"
                      : "Collapse sidebar"
                }
                onClick={() =>
                  mobile ? setOpen(!open) : setCollapsed(!collapsed)
                }
              >
                {mobile ? (
                  <Menu size={21} aria-hidden="true" />
                ) : collapsed ? (
                  <PanelLeftOpen size={21} aria-hidden="true" />
                ) : (
                  <PanelLeftClose size={21} aria-hidden="true" />
                )}
              </button>
              <div className="workspace-location">
                <span title={organizationName}>
                  {mobile ? organizationName : "Workspace"}
                </span>
                <p>{current}</p>
              </div>
            </div>
            <div className="workspace-header-tools" ref={headerTools}>
              {organizationSwitcher ? (
                <details className="workspace-organization-menu">
                  <summary>
                    <Building2 size={18} aria-hidden="true" />
                    <span>{organizationName}</span>
                    <ChevronDown size={15} aria-hidden="true" />
                  </summary>
                  <div className="workspace-organization-popover">
                    {organizationSwitcher}
                  </div>
                </details>
              ) : (
                <div className="workspace-organization-name">
                  <Building2 size={18} aria-hidden="true" />
                  <span>{organizationName}</span>
                </div>
              )}
              {controls}
              <details className="workspace-account-menu" ref={accountMenu}>
                <summary
                  aria-label={`Account menu for ${accountName}`}
                  title="Account menu"
                >
                  <span className="workspace-avatar" aria-hidden="true">
                    {initials}
                  </span>
                </summary>
                <div className="workspace-account-popover">
                  <div className="workspace-account-identity">
                    <p>{accountName}</p>
                    <span>{roleLabel}</span>
                  </div>
                  <nav aria-label="Account">
                    <Link
                      href="/settings/account"
                      onClick={() => {
                        if (accountMenu.current)
                          accountMenu.current.open = false;
                      }}
                    >
                      <Settings size={17} aria-hidden="true" />
                      Account settings
                    </Link>
                    <SignOut />
                  </nav>
                </div>
              </details>
            </div>
          </header>
          <main
            id="workspace-content"
            className="workspace-content"
            tabIndex={-1}
          >
            {children}
          </main>
        </div>
      </div>
    </WorkspaceContext>
  );
}
