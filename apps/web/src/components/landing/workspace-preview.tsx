"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { appViews } from "./preview-data";
import { TableHead, TableBody } from "./preview-table";
import { navigateTabs } from "./navigate-tabs";

export function WorkspacePreview() {
  const [app, setApp] = useState("overview");
  const [compact, setCompact] = useState(false);
  const view = appViews[app];
  useEffect(() => {
    const query = window.matchMedia("(max-width:580px)");
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return (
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
          <aside className="app-sidebar" aria-label="Preview navigation">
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
                <span style={{ color: "#bdcbbf", margin: "0 9px" }}>/</span>{" "}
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
                      <TableBody rows={view.rows} numeric={view.numeric} />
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
  );
}
