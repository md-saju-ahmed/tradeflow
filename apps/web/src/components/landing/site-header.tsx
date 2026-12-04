"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { sessionChannel } from "@/lib/session-events";

export function SiteHeader({
  workspaceHref,
}: {
  workspaceHref: "/dashboard" | "/onboarding" | null;
}) {
  const router = useRouter();
  const primaryLabel = workspaceHref
    ? workspaceHref === "/dashboard"
      ? "Dashboard"
      : "Continue setup"
    : "Get started";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const refresh = () => router.refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(sessionChannel);
    channel?.addEventListener("message", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      channel?.close();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  useEffect(() => {
    const query = window.matchMedia("(max-width:800px)");
    const update = () => {
      if (!query.matches) setMenuOpen(false);
    };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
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
          <Link
            className="preview-link"
            href={workspaceHref ? "/settings/account" : "/login"}
          >
            {workspaceHref ? "Account settings" : "Log in"}
          </Link>
          <Link
            className="button button-dark"
            href={workspaceHref ?? "/register"}
          >
            {primaryLabel}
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
        <Link href={workspaceHref ? "/settings/account" : "/login"}>
          {workspaceHref ? "Account settings" : "Log in"}
        </Link>
        <Link
          className="button button-dark"
          href={workspaceHref ?? "/register"}
        >
          {primaryLabel}
        </Link>
      </nav>
    </header>
  );
}
