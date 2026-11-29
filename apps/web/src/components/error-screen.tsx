"use client";

import Image from "next/image";
import Link from "next/link";
import localFont from "next/font/local";
import { useContext } from "react";
import { Boxes, RotateCcw } from "lucide-react";
import { WorkspaceContext } from "./workspace-frame";
import "./error-screen.css";

const generalSans = localFont({
  src: [
    { path: "../../public/fonts/general-sans-400.woff2", weight: "400" },
    { path: "../../public/fonts/general-sans-500.woff2", weight: "500" },
    { path: "../../public/fonts/general-sans-600.woff2", weight: "600" },
  ],
  display: "swap",
});

export function ErrorScreen({
  notFound = false,
  retry,
}: {
  notFound?: boolean;
  retry?: () => void;
}) {
  const Content = useContext(WorkspaceContext) ? "section" : "main";
  return (
    <div className={`error-screen ${generalSans.className}`}>
      <header className="error-screen-header">
        <Link href="/" className="error-screen-brand">
          <Image src="/TradeFlow.svg" alt="" width={36} height={36} />
          TradeFlow
        </Link>
        <span>Inventory &amp; operations</span>
      </header>
      <Content className="error-screen-content">
        <div className="error-screen-visual" aria-hidden="true">
          <span>{notFound ? "404" : "Oops"}</span>
          <div className="error-screen-parcel">
            <Boxes size={42} strokeWidth={1.4} />
          </div>
        </div>
        <p className="error-screen-eyebrow">Let’s get you back on track</p>
        <h1>
          {notFound
            ? "This page is off the shelf."
            : "A small pause in the flow."}
        </h1>
        <p
          className="error-screen-description"
          role={notFound ? undefined : "alert"}
        >
          {notFound
            ? "We couldn’t find the page you’re looking for. The link may have changed, or the address may be incorrect."
            : "We couldn’t load this page right now. Try again, or head home and pick up from there."}
        </p>
        <div className="error-screen-actions">
          {retry && (
            <button type="button" onClick={retry}>
              <RotateCcw size={17} aria-hidden="true" />
              Try again
            </button>
          )}
          <Link
            href="/"
            className={retry ? "error-screen-secondary" : undefined}
          >
            Back to home
          </Link>
        </div>
        {notFound && (
          <p className="error-screen-help">
            Already part of a team?{" "}
            <Link href="/login">Log in to your workspace</Link>
          </p>
        )}
      </Content>
      <footer className="error-screen-footer">
        Every item. Every order. Working together.
      </footer>
    </div>
  );
}
