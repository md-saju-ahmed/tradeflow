export function WorkflowSection() {
  return (
    <section
      className="workflow"
      id="how-it-works"
      aria-labelledby="workflow-title"
    >
      <div className="container">
        <div className="center-heading">
          <p className="eyebrow">A connected process</p>
          <h2 className="section-title" id="workflow-title">
            One clear flow,
            <br />
            from supplier to customer.
          </h2>
          <p className="section-copy">
            Built around how goods actually move through your business.
            <br />
            With a record of what happened at every step.
          </p>
        </div>
        <div className="process-grid">
          <article className="process-card">
            <span className="process-icon">
              <svg className="icon" aria-hidden="true">
                <use href="#i-orders"></use>
              </svg>
            </span>
            <h3>Purchase with a plan.</h3>
            <p>
              Create a supplier order, get approval, and keep a clear record of
              what’s expected.
            </p>
            <div className="process-visual">
              <div className="mini-document">
                <div className="mini-document-header">
                  PO-0042
                  <span className="status status-green">Approved</span>
                </div>
                <div className="doc-line">
                  <span>Supplier</span>
                  <strong>Northline Packaging</strong>
                </div>
                <div className="doc-line">
                  <span>Kraft shipping box</span>
                  <strong>100 units</strong>
                </div>
                <div className="doc-total">
                  <span>Receiving at</span>
                  <strong>Main warehouse</strong>
                </div>
              </div>
            </div>
          </article>
          <article className="process-card">
            <span className="process-icon">
              <svg className="icon" aria-hidden="true">
                <use href="#i-receive"></use>
              </svg>
            </span>
            <h3>Receive what arrives.</h3>
            <p>
              Log full or partial receipts. Stock increases only when the goods
              are accepted.
            </p>
            <div className="process-visual">
              <div className="receipt">
                <div className="receipt-label">
                  <span>Goods received · PO-0042</span>
                  <svg
                    className="icon"
                    style={{ width: "13px", height: "13px" }}
                    aria-hidden="true"
                  >
                    <use href="#i-receive"></use>
                  </svg>
                </div>
                <strong>
                  60 <small>/ 100 units</small>
                </strong>
                <div className="progress">
                  <span></span>
                </div>
                <div className="receipt-foot">
                  <span>Partially received</span>
                  <span>40 remaining</span>
                </div>
              </div>
            </div>
          </article>
          <article className="process-card">
            <span className="process-icon">
              <svg className="icon" aria-hidden="true">
                <use href="#i-box"></use>
              </svg>
            </span>
            <h3>Reserve with confidence.</h3>
            <p>
              Confirm sales orders against available stock. Keep committed
              quantities visible.
            </p>
            <div className="process-visual">
              <div className="allocation">
                <div>
                  <span>On hand</span>
                  <strong>100</strong>
                </div>
                <div>
                  <span>Reserved</span>
                  <strong>24</strong>
                </div>
                <div>
                  <span>Available</span>
                  <strong>76</strong>
                </div>
              </div>
            </div>
          </article>
          <article className="process-card process-wide">
            <div>
              <span className="process-icon">
                <svg className="icon" aria-hidden="true">
                  <use href="#i-truck"></use>
                </svg>
              </span>
              <h3>
                Fulfill in full.
                <br />
                Or in parts.
              </h3>
              <p>
                Record what leaves the warehouse and keep the remaining
                quantities clear.
              </p>
            </div>
            <div className="process-visual">
              <div className="mini-document">
                <div className="mini-document-header">
                  SO-0090
                  <span className="status status-orange">
                    Partially fulfilled
                  </span>
                </div>
                <div className="doc-line">
                  <span>Ordered</span>
                  <strong>40 units</strong>
                </div>
                <div className="doc-line">
                  <span>Fulfilled</span>
                  <strong>24 units</strong>
                </div>
                <div className="doc-total">
                  <span>Still reserved</span>
                  <strong>16 units</strong>
                </div>
              </div>
            </div>
          </article>
          <article className="process-card process-wide">
            <div>
              <span className="process-icon">
                <svg className="icon" aria-hidden="true">
                  <use href="#i-check-circle"></use>
                </svg>
              </span>
              <h3>
                Finish with
                <br />a proper invoice.
              </h3>
              <p>
                Invoice fulfilled quantities from closed orders and track
                payment status manually.
              </p>
            </div>
            <div className="process-visual">
              <div className="mini-document">
                <div className="mini-document-header">
                  INV-000086
                  <span className="status status-orange">Unpaid</span>
                </div>
                <div className="invoice-total">$720.00</div>
                <p className="invoice-label">Oak Supply · USD</p>
                <div className="doc-total">
                  <span>Order SO-0086</span>
                  <strong>Fulfilled</strong>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
