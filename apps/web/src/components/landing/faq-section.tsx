export function FaqSection() {
  return (
    <section className="faq" id="faq" aria-labelledby="faq-title">
      <div className="container faq-layout">
        <div>
          <p className="eyebrow">A little more clarity</p>
          <h2 className="section-title" id="faq-title">
            Good questions.
            <br />
            Straight answers.
          </h2>
          <p className="section-copy">
            A few things to know about where TradeFlow fits into your business.
          </p>
        </div>
        <div className="faqs">
          <details>
            <summary>Who is TradeFlow designed for?</summary>
            <p>
              Small and medium wholesalers, distributors, and retailers who need
              to connect purchasing, inventory, and customer orders across one
              or more warehouses.
            </p>
          </details>
          <details>
            <summary>
              What’s the difference between on-hand and available stock?
            </summary>
            <p>
              On hand is what’s physically in a warehouse. Reserved stock is
              committed to confirmed sales orders. Available is on hand minus
              reserved, so your team can see what’s still available to sell.
            </p>
          </details>
          <details>
            <summary>Does it replace my accounting software?</summary>
            <p>
              TradeFlow focuses on inventory and order operations. It includes
              invoices and manual payment-status tracking. Full accounting,
              banking connections, and payment processing are outside its scope.
            </p>
          </details>
          <details>
            <summary>Can I try the preview without an account?</summary>
            <p>
              Yes. View a screenshot of the TradeFlow dashboard above, or
              explore the product tabs below it. The screenshot uses a demo
              organization, and the product tabs use illustrative records. No
              business data is changed.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
