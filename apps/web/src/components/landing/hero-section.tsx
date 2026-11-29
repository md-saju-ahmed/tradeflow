import Link from "next/link";
import { WorkspacePreview } from "./workspace-preview";

export function HeroSection() {
  return (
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
        <WorkspacePreview />
      </div>
    </section>
  );
}
