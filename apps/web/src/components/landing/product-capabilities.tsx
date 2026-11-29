"use client";

import { useState } from "react";
import { features } from "./preview-data";
import { TableHead, TableBody } from "./preview-table";
import { navigateTabs } from "./navigate-tabs";

export function ProductCapabilities() {
  const [capability, setCapability] = useState("procurement");
  const feature = features[capability];
  return (
    <section className="product" id="product" aria-labelledby="product-title">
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
                    <TableBody rows={feature.rows} numeric={feature.numeric} />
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
  );
}
