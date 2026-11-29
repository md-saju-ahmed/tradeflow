import Link from "next/link";

export function ClosingSection() {
  return (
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
  );
}
