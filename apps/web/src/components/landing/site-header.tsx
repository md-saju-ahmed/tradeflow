"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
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
  );
}
