import Image from "next/image";

export function SiteFooter() {
  return (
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
  );
}
