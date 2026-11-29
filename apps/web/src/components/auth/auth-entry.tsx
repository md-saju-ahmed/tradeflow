import Image from "next/image";
import Link from "next/link";
import localFont from "next/font/local";
import { Boxes, Check, ClipboardList, PackageCheck } from "lucide-react";
import type { ReactNode } from "react";
import "./auth-entry.css";

const generalSans = localFont({
  src: [
    { path: "../../../public/fonts/general-sans-400.woff2", weight: "400" },
    { path: "../../../public/fonts/general-sans-500.woff2", weight: "500" },
    { path: "../../../public/fonts/general-sans-600.woff2", weight: "600" },
    { path: "../../../public/fonts/general-sans-700.woff2", weight: "700" },
  ],
  display: "swap",
});

export function AuthEntry({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className={`auth-entry ${generalSans.className}`}>
      <a href="#account-form" className="auth-entry-skip">
        Skip to form
      </a>
      <aside className="auth-entry-story" aria-label="About TradeFlow">
        <Link href="/" className="auth-entry-brand">
          <Image src="/TradeFlow.svg" alt="" width={36} height={36} />
          TradeFlow
        </Link>
        <div className="auth-entry-storyContent">
          <p className="auth-entry-eyebrow">Keep your business moving</p>
          <h2>
            One workspace.
            <br />
            Every moving part.
          </h2>
          <p className="auth-entry-intro">
            Purchasing, inventory, and orders. Connected from the first receipt
            to the final invoice.
          </p>
          <div className="auth-entry-preview">
            <div className="auth-entry-previewHeading">
              <span className="auth-entry-previewIcon">
                <Boxes size={20} aria-hidden="true" />
              </span>
              <div>
                <p>Stock, with the full picture.</p>
                <span>Illustrative warehouse balance</span>
              </div>
            </div>
            <dl className="auth-entry-balances">
              {[
                ["On hand", "100"],
                ["Reserved", "24"],
                ["Available", "76"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="auth-entry-stockNote">
              <Check size={16} aria-hidden="true" />
              Know what’s ready for the next order.
            </p>
          </div>
          <div className="auth-entry-workflow">
            <span>
              <ClipboardList size={17} aria-hidden="true" />
              Purchase
            </span>
            <span>
              <Boxes size={17} aria-hidden="true" />
              Receive
            </span>
            <span>
              <PackageCheck size={17} aria-hidden="true" />
              Fulfill
            </span>
          </div>
        </div>
        <p className="auth-entry-storyFooter">
          Built for the people behind every order.
        </p>
      </aside>
      <div className="auth-entry-account">
        <header className="auth-entry-accountHeader">
          <Link href="/" className="auth-entry-mobileBrand">
            <Image src="/TradeFlow.svg" alt="" width={32} height={32} />
            TradeFlow
          </Link>
          <Link href="/">Back to home</Link>
        </header>
        <main
          className="auth-entry-formSection"
          id="account-form"
          tabIndex={-1}
        >
          <p className="auth-entry-formEyebrow">Your connected workspace</p>
          <h1>{title}</h1>
          <p className="auth-entry-description">{description}</p>
          {children}
        </main>
        <footer className="auth-entry-accountFooter">
          TradeFlow · Inventory &amp; operations
        </footer>
      </div>
    </div>
  );
}
