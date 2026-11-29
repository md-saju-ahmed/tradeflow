export function ChallengeSection() {
  return (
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
              Yesterday’s count isn’t today’s availability. See what’s on hand,
              what’s reserved, and what’s actually ready to sell.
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
              A purchase here. A receipt there. Keep the full story connected,
              from supplier order to customer fulfillment.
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
              Give your team a shared view of what’s happening, so the next step
              doesn’t depend on another follow-up.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
