"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

type Cell = string | [string, string];
type TableView = { headers: string[]; numeric: number[]; rows: Cell[][] };
type AppView = TableView & {
  title: string;
  subtitle: string;
  stats: string[][];
  tableTitle: string;
  note: string;
  insight: string;
};
type Feature = TableView & {
  label: string;
  title: string;
  description: string;
  checks: string[];
  detail: string;
  stats: string[][];
  note: string;
  sub: string;
};
const orderRows: Cell[][] = [
  ["SO-0089", "Cedar Retail", "$1,240.00", ["Confirmed", "neutral"]],
  ["SO-0088", "West & Co.", "$860.00", ["Partially fulfilled", "orange"]],
  ["SO-0087", "Fieldwork Goods", "$390.00", ["Confirmed", "neutral"]],
  ["SO-0086", "Oak Supply", "$720.00", ["Fulfilled", "green"]],
];
const stockRows: Cell[][] = [
  ["Kraft shipping box", "480", "120", "360", ["In stock", "green"]],
  ["Packing tape · 48 mm", "64", "48", "16", ["Low stock", "orange"]],
  ["Paper mailer · Medium", "320", "36", "284", ["In stock", "green"]],
  ["Stretch wrap · 500 mm", "140", "20", "120", ["In stock", "green"]],
];
const appViews: Record<string, AppView> = {
  overview: {
    title: "Your operation, at a glance.",
    subtitle: "A little more visibility. A lot less guesswork.",
    stats: [
      ["Fulfilled sales", "$24,580", "This month · USD"],
      ["Open sales orders", "18", "Awaiting fulfillment"],
      ["Low-stock products", "4", "Need a closer look"],
    ],
    tableTitle: "Recent sales orders",
    note: "Sample organization",
    headers: ["Order", "Customer", "Total", "Status"],
    numeric: [2],
    rows: orderRows,
    insight: "A shared view of your stock, orders, and what needs attention.",
  },
  inventory: {
    title: "Every unit, accounted for.",
    subtitle: "On hand, reserved, and available. Clearly separated.",
    stats: [
      ["On-hand units", "1,004", "Physically in the warehouse"],
      ["Reserved units", "224", "Committed to sales orders"],
      ["Available units", "780", "Ready for the next order"],
    ],
    tableTitle: "Inventory balances",
    note: "Main warehouse · Units",
    headers: ["Product", "On hand", "Reserved", "Available", "Status"],
    numeric: [1, 2, 3],
    rows: stockRows,
    insight:
      "Available = on hand − reserved. Each stock change has a movement record.",
  },
  orders: {
    title: "Keep every order moving.",
    subtitle: "A clear view of commitments, progress, and what’s next.",
    stats: [
      ["Confirmed", "12", "Stock reserved"],
      ["Partially fulfilled", "6", "Outstanding quantities visible"],
      ["Fulfilled this month", "42", "Ready for invoicing"],
    ],
    tableTitle: "Recent sales orders",
    note: "Sample customers · USD",
    headers: ["Order", "Customer", "Total", "Status"],
    numeric: [2],
    rows: orderRows,
    insight:
      "Confirmation reserves stock. Fulfillment reduces on hand and consumes reservations.",
  },
};
const features: Record<string, Feature> = {
  inventory: {
    label: "Inventory management",
    title: "Know exactly where your stock stands.",
    description:
      "Track stock across warehouses, see what’s available, and keep a clear history of every movement. No mental math required.",
    checks: [
      "Multi-warehouse stock visibility",
      "On-hand, reserved & available quantities",
      "A traceable stock movement history",
    ],
    detail: "Inventory · Main warehouse",
    stats: [
      ["1,004", "On hand"],
      ["224", "Reserved"],
      ["780", "Available"],
    ],
    headers: ["Product", "Available", "Status"],
    numeric: [1],
    rows: stockRows.map((row) => [row[0], row[3], row[4]]),
    note: "Every unit, accounted for.",
    sub: "Sample data · Main warehouse",
  },
  procurement: {
    label: "Purchasing & receiving",
    title: "Keep the whole purchase in view.",
    description:
      "From a supplier order to its final receipt, see what’s approved, what has arrived, and what you’re still waiting on.",
    checks: [
      "Purchase approval before receiving",
      "Full and partial goods receipts",
      "Accepted receipts update stock",
    ],
    detail: "Purchase order · PO-0042",
    stats: [
      ["100", "Ordered"],
      ["60", "Received"],
      ["40", "Remaining"],
    ],
    headers: ["Purchase order", "Supplier", "Status"],
    numeric: [],
    rows: [
      ["PO-0042", "Northline Packaging", ["Partially received", "orange"]],
      ["PO-0041", "Cedar Materials", ["Approved", "neutral"]],
      ["PO-0040", "Oak Packaging", ["Received", "green"]],
      ["PO-0039", "Fieldwork Goods", ["Received", "green"]],
    ],
    note: "Know what’s still on the way.",
    sub: "Sample data · Supplier purchase orders",
  },
  sales: {
    label: "Sales orders & fulfillment",
    title: "A clear next step for every order.",
    description:
      "See available stock before you commit. Reserve it when an order is confirmed, then fulfill in full or in parts.",
    checks: [
      "Availability checked on confirmation",
      "Partial fulfillment, clearly tracked",
      "Invoice closed orders for fulfilled units",
    ],
    detail: "Sales orders · Sample organization",
    stats: [
      ["12", "Confirmed"],
      ["6", "Partially fulfilled"],
      ["42", "Fulfilled this month"],
    ],
    headers: ["Order", "Customer", "Status"],
    numeric: [],
    rows: orderRows.map((row) => [row[0], row[1], row[3]]),
    note: "From commitment to completion.",
    sub: "Sample data · Customer sales orders",
  },
};

function TableHead({ view }: { view: TableView }) {
  return (
    <tr>
      {view.headers.map((label, index) => (
        <th
          key={label}
          scope="col"
          className={view.numeric.includes(index) ? "numeric" : undefined}
        >
          {label}
        </th>
      ))}
    </tr>
  );
}
function TableBody({ rows, numeric }: { rows: Cell[][]; numeric: number[] }) {
  return rows.map((row, index) => (
    <tr key={index}>
      {row.map((value, column) => (
        <td
          key={column}
          className={numeric.includes(column) ? "numeric" : undefined}
        >
          {Array.isArray(value) ? (
            <span className={"status status-" + value[1]}>{value[0]}</span>
          ) : (
            value
          )}
        </td>
      ))}
    </tr>
  ));
}
function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
  const tabs = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  );
  let index = tabs.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  if (["ArrowRight", "ArrowDown"].includes(event.key))
    index = (index + 1) % tabs.length;
  else if (["ArrowLeft", "ArrowUp"].includes(event.key))
    index = (index - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") index = 0;
  else if (event.key === "End") index = tabs.length - 1;
  else return;
  event.preventDefault();
  tabs[index].focus();
  tabs[index].click();
}
export function LandingPage() {
  const [app, setApp] = useState("overview");
  const [capability, setCapability] = useState("procurement");
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const view = appViews[app];
  const feature = features[capability];
  useEffect(() => {
    const mobile = window.matchMedia("(max-width:580px)");
    const navigation = window.matchMedia("(max-width:800px)");
    const update = () => {
      setCompact(mobile.matches);
      if (!navigation.matches) setMenuOpen(false);
    };
    update();
    mobile.addEventListener("change", update);
    navigation.addEventListener("change", update);
    return () => {
      mobile.removeEventListener("change", update);
      navigation.removeEventListener("change", update);
    };
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);
  return (
    <div className="tradeflow-landing">
      <svg
        className="svg-library"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <symbol id="i-grid" viewBox="0 0 24 24">
            <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
            <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
            <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
            <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
          </symbol>
          <symbol id="i-box" viewBox="0 0 24 24">
            <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"></path>
          </symbol>
          <symbol id="i-orders" viewBox="0 0 24 24">
            <path d="M8 4H5v17h14V4h-3"></path>
            <rect x="8" y="2" width="8" height="4" rx="1"></rect>
            <path d="M9 11h6m-6 5h6"></path>
          </symbol>
          <symbol id="i-check" viewBox="0 0 24 24">
            <path d="m5 12 4 4L19 6"></path>
          </symbol>
          <symbol id="i-check-circle" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="m8 12 3 3 5-6"></path>
          </symbol>
          <symbol id="i-clock" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M12 7v5l3 2"></path>
          </symbol>
          <symbol id="i-shield" viewBox="0 0 24 24">
            <path d="m12 3 8 3v6c0 5-8 10-8 10S4 17 4 12V6l8-3Z"></path>
            <path d="m8 12 3 3 5-6"></path>
          </symbol>
          <symbol id="i-lock" viewBox="0 0 24 24">
            <rect x="5" y="10" width="14" height="11" rx="2"></rect>
            <path d="M8 10V7a4 4 0 0 1 8 0v3"></path>
          </symbol>
          <symbol id="i-calendar" viewBox="0 0 24 24">
            <rect x="3" y="5" width="18" height="16" rx="2"></rect>
            <path d="M7 3v4m10-4v4M3 11h18"></path>
          </symbol>
          <symbol id="i-warehouse" viewBox="0 0 24 24">
            <path d="M3 21V8l9-5 9 5v13H3Zm4 0V11h10v10M7 15h10M7 18h10"></path>
          </symbol>
          <symbol id="i-truck" viewBox="0 0 24 24">
            <path d="M3 17V5h12v12M15 9h4l3 4v4h-2m-5 0h1M6 17h6"></path>
            <circle cx="5" cy="18" r="2"></circle>
            <circle cx="18" cy="18" r="2"></circle>
          </symbol>
          <symbol id="i-building" viewBox="0 0 24 24">
            <path d="M4 21V3h12v18M16 9h5v12H2m6-14h4m-4 4h4m-4 4h4m-4 4h4"></path>
          </symbol>
          <symbol id="i-users" viewBox="0 0 24 24">
            <circle cx="9" cy="8" r="3"></circle>
            <path d="M3 21v-2a6 6 0 0 1 12 0v2m1-16a3 3 0 0 1 0 6m3 10v-2a6 6 0 0 0-2-4"></path>
          </symbol>
          <symbol id="i-chart" viewBox="0 0 24 24">
            <path d="M4 3v17h17M8 15v-4m5 4V7m5 8V4"></path>
          </symbol>
          <symbol id="i-receive" viewBox="0 0 24 24">
            <path d="M12 3v11m-4-4 4 4 4-4M5 10H3v11h18V10h-2M3 16h5l2 3h4l2-3h5"></path>
          </symbol>
          <symbol id="i-play" viewBox="0 0 24 24">
            <path d="m9 5 11 7-11 7V5Z"></path>
          </symbol>
          <symbol id="i-info" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M12 11v6m0-10v.01"></path>
          </symbol>
          <symbol id="i-menu" viewBox="0 0 24 24">
            <path d="M4 6h16M4 12h16M4 18h16"></path>
          </symbol>
          <symbol id="i-close" viewBox="0 0 24 24">
            <path d="m6 6 12 12M6 18 18 6"></path>
          </symbol>
        </defs>
      </svg>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#top" aria-label="TradeFlow home">
            <Image
              className="brand-mark"
              src="/TradeFlow.svg"
              alt=""
              width={31}
              height={31}
            />
            TradeFlow
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#teams">Who it’s for</a>
            <a href="#faq">FAQs</a>
          </nav>
          <div className="header-actions">
            <Link className="preview-link" href="/login">
              Log in
            </Link>
            <Link className="button button-dark" href="/register">
              Get started
            </Link>
            <button
              className="menu-button"
              type="button"
              aria-controls="mobile-nav"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setMenuOpen(!menuOpen)}
              ref={menuButton}
            >
              <svg className="icon" aria-hidden="true">
                <use href={menuOpen ? "#i-close" : "#i-menu"} />
              </svg>
            </button>
          </div>
        </div>
        <nav
          className="mobile-nav"
          id="mobile-nav"
          aria-label="Mobile navigation"
          hidden={!menuOpen}
          onClick={() => setMenuOpen(false)}
        >
          <a href="#product">Product</a>
          <a href="#how-it-works">How it works</a>
          <a href="#teams">Who it’s for</a>
          <a href="#faq">FAQs</a>
          <Link href="/login">Log in</Link>
          <Link className="button button-dark" href="/register">
            Get started
          </Link>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="container">
            <div className="hero-copy">
              <div className="hero-badge">
                <span>
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-box"></use>
                  </svg>
                </span>
                Built for the business of moving goods
              </div>
              <h1 id="hero-title">
                Making inventory &amp; orders
                <br />
                fast, flexible, and frictionless.
              </h1>
              <p className="hero-description">
                Bring purchasing, warehouse stock, and customer orders into one
                connected workspace. Less chasing updates. More moving forward.
              </p>
              <div className="hero-actions">
                <Link className="button button-dark" href="/register">
                  Get started
                </Link>
                <a className="button button-light" href="#workspace">
                  Explore the preview
                </a>
              </div>
            </div>
            <div className="hero-frame" id="workspace">
              <svg
                className="frame-landscape"
                viewBox="0 0 1100 600"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M-100 250C160 50 230 200 430 170S850-20 1200 120V600H-100Z"
                  fill="#d0b18b"
                ></path>
                <path
                  d="M-100 380C70 320 140 180 340 270S680 260 790 180 1000 130 1200 180V600H-100Z"
                  fill="#647768"
                ></path>
                <path
                  d="M-100 490C130 290 270 350 430 370S830 260 1200 370V600H-100Z"
                  fill="#2f5744"
                ></path>
                <path
                  d="M-100 600C120 440 340 460 500 475S850 360 1200 420V650H-100Z"
                  fill="#193e2d"
                ></path>
              </svg>
              <div className="workspace">
                <div className="browser-bar">
                  <div className="browser-dots" aria-hidden="true">
                    <i></i>
                    <i></i>
                    <i></i>
                  </div>
                  <span className="browser-address">
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-lock"></use>
                    </svg>
                    TradeFlow / sample workspace
                  </span>
                  <span className="browser-caption">ILLUSTRATIVE DATA</span>
                </div>
                <div className="app-layout">
                  <aside
                    className="app-sidebar"
                    aria-label="Preview navigation"
                  >
                    <div className="brand">
                      <Image
                        className="brand-mark"
                        src="/TradeFlow.svg"
                        alt=""
                        width={31}
                        height={31}
                      />
                      TradeFlow
                    </div>
                    <div className="organization">
                      <span>N</span>Northstar Supply
                    </div>
                    <div
                      className="app-tabs"
                      role="tablist"
                      aria-label="Sample workspace views"
                      aria-orientation={compact ? "horizontal" : "vertical"}
                      onKeyDown={navigateTabs}
                    >
                      <button
                        className="app-tab"
                        id="app-overview"
                        role="tab"
                        aria-controls="app-panel"
                        data-app="overview"
                        aria-selected={app === "overview"}
                        tabIndex={app === "overview" ? 0 : -1}
                        onClick={() => setApp("overview")}
                      >
                        <svg className="icon" aria-hidden="true">
                          <use href="#i-grid"></use>
                        </svg>
                        Overview
                      </button>
                      <button
                        className="app-tab"
                        id="app-inventory"
                        role="tab"
                        aria-controls="app-panel"
                        data-app="inventory"
                        aria-selected={app === "inventory"}
                        tabIndex={app === "inventory" ? 0 : -1}
                        onClick={() => setApp("inventory")}
                      >
                        <svg className="icon" aria-hidden="true">
                          <use href="#i-box"></use>
                        </svg>
                        Inventory
                      </button>
                      <button
                        className="app-tab"
                        id="app-orders"
                        role="tab"
                        aria-controls="app-panel"
                        data-app="orders"
                        aria-selected={app === "orders"}
                        tabIndex={app === "orders" ? 0 : -1}
                        onClick={() => setApp("orders")}
                      >
                        <svg className="icon" aria-hidden="true">
                          <use href="#i-orders"></use>
                        </svg>
                        Sales orders
                      </button>
                    </div>
                    <p className="app-sidebar-note">
                      Your operation.
                      <br />
                      One shared workspace.
                    </p>
                  </aside>
                  <div className="app-main">
                    <div className="app-topbar">
                      <span>
                        Northstar Supply{" "}
                        <span style={{ color: "#bdcbbf", margin: "0 9px" }}>
                          /
                        </span>{" "}
                        <span id="app-breadcrumb">
                          {app === "orders"
                            ? "Sales orders"
                            : app === "inventory"
                              ? "Inventory"
                              : "Overview"}
                        </span>
                      </span>
                      <span className="app-avatar">JD</span>
                    </div>
                    <div
                      className="app-content"
                      id="app-panel"
                      role="tabpanel"
                      tabIndex={0}
                      aria-labelledby={"app-" + app}
                    >
                      <div className="app-heading">
                        <div>
                          <h2 id="app-title">{view.title}</h2>
                          <p id="app-subtitle">{view.subtitle}</p>
                        </div>
                        <span className="app-date">
                          <svg className="icon" aria-hidden="true">
                            <use href="#i-calendar"></use>
                          </svg>
                          November 2026
                        </span>
                      </div>
                      <div className="app-stats" id="app-stats">
                        {view.stats.map(([label, value, note]) => (
                          <div className="app-stat" key={label}>
                            <span>{label}</span>
                            <strong>{value}</strong>
                            <small>{note}</small>
                          </div>
                        ))}
                      </div>
                      <div className="app-table-card">
                        <div className="app-table-heading">
                          <span id="app-table-title">{view.tableTitle}</span>
                          <small id="app-table-note">{view.note}</small>
                        </div>
                        <div
                          className="table-scroll"
                          role="region"
                          aria-label="Sample workspace records"
                          tabIndex={0}
                        >
                          <table>
                            <thead id="app-table-head">
                              <TableHead view={view} />
                            </thead>
                            <tbody id="app-table-body">
                              <TableBody
                                rows={view.rows}
                                numeric={view.numeric}
                              />
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div className="app-insight">
                        <svg className="icon" aria-hidden="true">
                          <use href="#i-info"></use>
                        </svg>
                        <span id="app-insight">{view.insight}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="audience" aria-label="Built for your operation">
          <div className="container audience-items">
            <span>
              <svg className="icon" aria-hidden="true">
                <use href="#i-building"></use>
              </svg>
              Made for wholesalers &amp; distributors
            </span>
            <span>
              <svg className="icon" aria-hidden="true">
                <use href="#i-warehouse"></use>
              </svg>
              One warehouse or many
            </span>
            <span>
              <svg className="icon" aria-hidden="true">
                <use href="#i-users"></use>
              </svg>
              A shared view for your team
            </span>
          </div>
        </section>
        <section className="challenge" aria-labelledby="challenge-title">
          <div className="container">
            <div className="challenge-heading">
              <div>
                <p className="eyebrow">Sound familiar?</p>
                <h2 className="section-title" id="challenge-title">
                  Your operations shouldn’t live across five spreadsheets.
                </h2>
              </div>
              <p className="section-copy">
                When purchasing, stock, and sales live in separate places, small
                gaps turn into daily friction.
              </p>
            </div>
            <div className="pain-grid">
              <article className="pain">
                <span className="pain-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-box"></use>
                  </svg>
                </span>
                <h3>Stock that doesn’t add up.</h3>
                <p>
                  Yesterday’s count isn’t today’s availability. See what’s on
                  hand, what’s reserved, and what’s actually ready to sell.
                </p>
              </article>
              <article className="pain">
                <span className="pain-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-orders"></use>
                  </svg>
                </span>
                <h3>Workflows that lose the thread.</h3>
                <p>
                  A purchase here. A receipt there. Keep the full story
                  connected, from supplier order to customer fulfillment.
                </p>
              </article>
              <article className="pain">
                <span className="pain-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-clock"></use>
                  </svg>
                </span>
                <h3>One more “any update?”</h3>
                <p>
                  Give your team a shared view of what’s happening, so the next
                  step doesn’t depend on another follow-up.
                </p>
              </article>
            </div>
          </div>
        </section>
        <section
          className="product"
          id="product"
          aria-labelledby="product-title"
        >
          <div className="container">
            <div className="center-heading">
              <p className="eyebrow">Explore TradeFlow</p>
              <h2 className="section-title" id="product-title">
                One workspace.
                <br />
                Complete operational control.
              </h2>
              <p className="section-copy">
                From purchasing and receiving to inventory and sales,
                <br />
                every moving part stays connected.
              </p>
            </div>
            <div
              className="product-tabs"
              role="tablist"
              aria-label="Explore product capabilities"
              onKeyDown={navigateTabs}
            >
              <button
                className="product-tab"
                id="feature-inventory"
                role="tab"
                aria-controls="product-panel"
                data-feature="inventory"
                aria-selected={capability === "inventory"}
                tabIndex={capability === "inventory" ? 0 : -1}
                onClick={() => setCapability("inventory")}
              >
                <svg className="icon" aria-hidden="true">
                  <use href="#i-box"></use>
                </svg>
                Inventory
              </button>
              <button
                className="product-tab"
                id="feature-procurement"
                role="tab"
                aria-controls="product-panel"
                data-feature="procurement"
                aria-selected={capability === "procurement"}
                tabIndex={capability === "procurement" ? 0 : -1}
                onClick={() => setCapability("procurement")}
              >
                <svg className="icon" aria-hidden="true">
                  <use href="#i-receive"></use>
                </svg>
                Procurement
              </button>
              <button
                className="product-tab"
                id="feature-sales"
                role="tab"
                aria-controls="product-panel"
                data-feature="sales"
                aria-selected={capability === "sales"}
                tabIndex={capability === "sales" ? 0 : -1}
                onClick={() => setCapability("sales")}
              >
                <svg className="icon" aria-hidden="true">
                  <use href="#i-orders"></use>
                </svg>
                Sales orders
              </button>
            </div>
            <div
              className="product-detail"
              id="product-panel"
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={"feature-" + capability}
            >
              <div className="product-copy">
                <p className="eyebrow" id="feature-label">
                  {feature.label}
                </p>
                <h3 id="feature-title">{feature.title}</h3>
                <p id="feature-description">{feature.description}</p>
                <ul className="checklist" id="feature-list">
                  {feature.checks.map((text) => (
                    <li key={text}>
                      <svg className="icon" aria-hidden="true">
                        <use href="#i-check" />
                      </svg>
                      {text}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="product-art">
                <div className="detail-window">
                  <div className="detail-top">
                    <span id="detail-title">{feature.detail}</span>
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-box"></use>
                    </svg>
                  </div>
                  <div className="detail-stats" id="detail-stats">
                    {feature.stats.map(([value, label]) => (
                      <div key={label}>
                        <strong>{value}</strong>
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                  <div
                    className="table-scroll"
                    role="region"
                    aria-label="Sample feature records"
                    tabIndex={0}
                  >
                    <table className="detail-table">
                      <thead id="detail-head">
                        <TableHead view={feature} />
                      </thead>
                      <tbody id="detail-body">
                        <TableBody
                          rows={feature.rows}
                          numeric={feature.numeric}
                        />
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="floating-note">
                  <span>
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-check"></use>
                    </svg>
                  </span>
                  <div>
                    <span id="detail-note">{feature.note}</span>
                    <small id="detail-note-sub">{feature.sub}</small>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section
          className="workflow"
          id="how-it-works"
          aria-labelledby="workflow-title"
        >
          <div className="container">
            <div className="center-heading">
              <p className="eyebrow">A connected process</p>
              <h2 className="section-title" id="workflow-title">
                One clear flow,
                <br />
                from supplier to customer.
              </h2>
              <p className="section-copy">
                Built around how goods actually move through your business.
                <br />
                With a record of what happened at every step.
              </p>
            </div>
            <div className="process-grid">
              <article className="process-card">
                <span className="process-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-orders"></use>
                  </svg>
                </span>
                <h3>Purchase with a plan.</h3>
                <p>
                  Create a supplier order, get approval, and keep a clear record
                  of what’s expected.
                </p>
                <div className="process-visual">
                  <div className="mini-document">
                    <div className="mini-document-header">
                      PO-0042
                      <span className="status status-green">Approved</span>
                    </div>
                    <div className="doc-line">
                      <span>Supplier</span>
                      <strong>Northline Packaging</strong>
                    </div>
                    <div className="doc-line">
                      <span>Kraft shipping box</span>
                      <strong>100 units</strong>
                    </div>
                    <div className="doc-total">
                      <span>Receiving at</span>
                      <strong>Main warehouse</strong>
                    </div>
                  </div>
                </div>
              </article>
              <article className="process-card">
                <span className="process-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-receive"></use>
                  </svg>
                </span>
                <h3>Receive what arrives.</h3>
                <p>
                  Log full or partial receipts. Stock increases only when the
                  goods are accepted.
                </p>
                <div className="process-visual">
                  <div className="receipt">
                    <div className="receipt-label">
                      <span>Goods received · PO-0042</span>
                      <svg
                        className="icon"
                        style={{ width: "13px", height: "13px" }}
                        aria-hidden="true"
                      >
                        <use href="#i-receive"></use>
                      </svg>
                    </div>
                    <strong>
                      60 <small>/ 100 units</small>
                    </strong>
                    <div className="progress">
                      <span></span>
                    </div>
                    <div className="receipt-foot">
                      <span>Partially received</span>
                      <span>40 remaining</span>
                    </div>
                  </div>
                </div>
              </article>
              <article className="process-card">
                <span className="process-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-box"></use>
                  </svg>
                </span>
                <h3>Reserve with confidence.</h3>
                <p>
                  Confirm sales orders against available stock. Keep committed
                  quantities visible.
                </p>
                <div className="process-visual">
                  <div className="allocation">
                    <div>
                      <span>On hand</span>
                      <strong>100</strong>
                    </div>
                    <div>
                      <span>Reserved</span>
                      <strong>24</strong>
                    </div>
                    <div>
                      <span>Available</span>
                      <strong>76</strong>
                    </div>
                  </div>
                </div>
              </article>
              <article className="process-card process-wide">
                <div>
                  <span className="process-icon">
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-truck"></use>
                    </svg>
                  </span>
                  <h3>
                    Fulfill in full.
                    <br />
                    Or in parts.
                  </h3>
                  <p>
                    Record what leaves the warehouse and keep the remaining
                    quantities clear.
                  </p>
                </div>
                <div className="process-visual">
                  <div className="mini-document">
                    <div className="mini-document-header">
                      SO-0090
                      <span className="status status-orange">
                        Partially fulfilled
                      </span>
                    </div>
                    <div className="doc-line">
                      <span>Ordered</span>
                      <strong>40 units</strong>
                    </div>
                    <div className="doc-line">
                      <span>Fulfilled</span>
                      <strong>24 units</strong>
                    </div>
                    <div className="doc-total">
                      <span>Still reserved</span>
                      <strong>16 units</strong>
                    </div>
                  </div>
                </div>
              </article>
              <article className="process-card process-wide">
                <div>
                  <span className="process-icon">
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-check-circle"></use>
                    </svg>
                  </span>
                  <h3>
                    Finish with
                    <br />a proper invoice.
                  </h3>
                  <p>
                    Invoice fulfilled quantities from closed orders and track
                    payment status manually.
                  </p>
                </div>
                <div className="process-visual">
                  <div className="mini-document">
                    <div className="mini-document-header">
                      INV-000086
                      <span className="status status-orange">Unpaid</span>
                    </div>
                    <div className="invoice-total">$720.00</div>
                    <p className="invoice-label">Oak Supply · USD</p>
                    <div className="doc-total">
                      <span>Order SO-0086</span>
                      <strong>Fulfilled</strong>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>
        <section className="teams" id="teams" aria-labelledby="teams-title">
          <div className="container team-layout">
            <div className="team-intro">
              <p className="eyebrow">Built around your people</p>
              <h2 className="section-title" id="teams-title">
                For the people
                <br />
                behind every order.
              </h2>
              <p className="section-copy">
                From the owner looking at the big picture to the team on the
                warehouse floor, everyone works from the same story.
              </p>
              <p className="section-copy">
                Role-based access gives each person the right tools for their
                part of the operation.
              </p>
              <a className="button button-green" href="#workspace">
                Take a look inside
              </a>
            </div>
            <div className="role-list">
              <article className="role">
                <span className="role-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-chart"></use>
                  </svg>
                </span>
                <div>
                  <h3>Owners &amp; managers</h3>
                  <p>
                    See the big picture, approve purchases, and keep an eye on
                    the work that needs attention.
                  </p>
                </div>
              </article>
              <article className="role">
                <span className="role-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-orders"></use>
                  </svg>
                </span>
                <div>
                  <h3>Sales teams</h3>
                  <p>
                    Check availability, create customer orders, and follow each
                    order through fulfillment.
                  </p>
                </div>
              </article>
              <article className="role">
                <span className="role-icon">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-warehouse"></use>
                  </svg>
                </span>
                <div>
                  <h3>Warehouse teams</h3>
                  <p>
                    Receive goods, move stock, and fulfill orders with a clear
                    record of every change.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>
        <section className="faq" id="faq" aria-labelledby="faq-title">
          <div className="container faq-layout">
            <div>
              <p className="eyebrow">A little more clarity</p>
              <h2 className="section-title" id="faq-title">
                Good questions.
                <br />
                Straight answers.
              </h2>
              <p className="section-copy">
                A few things to know about where TradeFlow fits into your
                business.
              </p>
            </div>
            <div className="faqs">
              <details>
                <summary>Who is TradeFlow designed for?</summary>
                <p>
                  Small and medium wholesalers, distributors, and retailers who
                  need to connect purchasing, inventory, and customer orders
                  across one or more warehouses.
                </p>
              </details>
              <details>
                <summary>
                  What’s the difference between on-hand and available stock?
                </summary>
                <p>
                  On hand is what’s physically in a warehouse. Reserved stock is
                  committed to confirmed sales orders. Available is on hand
                  minus reserved, so your team can see what’s still available to
                  sell.
                </p>
              </details>
              <details>
                <summary>Does it replace my accounting software?</summary>
                <p>
                  TradeFlow focuses on inventory and order operations. It
                  includes invoices and manual payment-status tracking. Full
                  accounting, banking connections, and payment processing are
                  outside its scope.
                </p>
              </details>
              <details>
                <summary>Can I try the preview without an account?</summary>
                <p>
                  Yes. Switch between Overview, Inventory, and Sales orders in
                  the sample workspace, or explore the product tabs below it.
                  All records are illustrative and no business data is changed.
                </p>
              </details>
            </div>
          </div>
        </section>
        <section className="closing" aria-labelledby="closing-title">
          <div className="container">
            <div className="closing-panel">
              <div className="eyebrow">Keep your business moving</div>
              <h2 id="closing-title">
                Less friction behind the scenes.
                <br />
                More flow, every day.
              </h2>
              <p>
                A shared home for your inventory, purchasing, and orders.
                <br />
                Built for the people who keep things moving.
              </p>
              <Link className="button" href="/register">
                Get started with TradeFlow
              </Link>
              <small className="closing-note">
                Create your account and set up your workspace.
              </small>
            </div>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="container">
          <div className="footer-main">
            <div className="footer-brand">
              <a className="brand" href="#top" aria-label="TradeFlow home">
                <Image
                  className="brand-mark"
                  src="/TradeFlow.svg"
                  alt=""
                  width={31}
                  height={31}
                />
                TradeFlow
              </a>
              <p>
                The connected inventory, purchasing, and order workspace for
                wholesale &amp; distribution.
              </p>
              <nav className="footer-socials" aria-label="Social profiles">
                {[
                  {
                    label: "LinkedIn",
                    path: "M20.45 2H3.55C2.69 2 2 2.68 2 3.52v16.96C2 21.32 2.69 22 3.55 22h16.9c.86 0 1.55-.68 1.55-1.52V3.52C22 2.68 21.31 2 20.45 2ZM7.93 18.75H4.98V9.2h2.95v9.55ZM6.45 7.9a1.71 1.71 0 1 1 0-3.42 1.71 1.71 0 0 1 0 3.42Zm12.3 10.85H15.8V14.1c0-1.11-.02-2.54-1.55-2.54-1.55 0-1.79 1.21-1.79 2.46v4.73H9.51V9.2h2.83v1.3h.04c.39-.74 1.36-1.53 2.79-1.53 2.99 0 3.58 1.97 3.58 4.53v5.25Z",
                  },
                  {
                    label: "Facebook",
                    path: "M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.9 3.77-3.9 1.09 0 2.23.2 2.23.2v2.45h-1.26c-1.24 0-1.62.77-1.62 1.56V12h2.77l-.44 2.89h-2.33v6.99A10 10 0 0 0 22 12Z",
                  },
                  {
                    label: "X",
                    path: "M18.9 2H22l-6.77 7.74L23.2 22h-6.24l-4.89-7.4L5.6 22H2.48l7.99-9.13L.8 2h6.4l4.43 6.77L18.9 2Zm-1.1 18h1.73L6.26 3.89H4.4L17.8 20Z",
                  },
                ].map(({ label, path }) => (
                  <a key={label} href="#" aria-label={label}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="currentColor" d={path} />
                    </svg>
                  </a>
                ))}
              </nav>
            </div>
            <div className="footer-group">
              <h3>Product</h3>
              <a href="#product">Inventory &amp; orders</a>
              <a href="#how-it-works">How it works</a>
              <a href="#workspace">Explore the preview</a>
            </div>
            <div className="footer-group">
              <h3>Built for</h3>
              <a href="#teams">Owners &amp; managers</a>
              <a href="#teams">Sales teams</a>
              <a href="#teams">Warehouse teams</a>
            </div>
            <div className="footer-group">
              <h3>Get to know us</h3>
              <a href="#faq">Common questions</a>
              <a href="#product">The workspace</a>
              <a href="#top">Back to the top</a>
              <a
                href="https://github.com/md-saju-ahmed/tradeflow/blob/main/README.md"
                aria-label="Project documentation (README)"
              >
                Documentation
              </a>
            </div>
          </div>
          <div className="footer-bottom">
            <span>
              © <span id="year">2026</span> TradeFlow. All rights reserved.
            </span>
            <span>Every item. Every order. Working together.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
