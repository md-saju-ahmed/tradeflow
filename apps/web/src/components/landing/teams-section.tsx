export function TeamsSection() {
  return (
    <section className="teams" id="teams" aria-labelledby="teams-title">
      <div className="container team-layout">
        <div className="team-intro">
          <p className="eyebrow">Built around your people</p>
          <h2 className="section-title" id="teams-title">
            For the people
            <br />
            behind every order.
          </h2>
          <p className="section-copy">
            From the owner looking at the big picture to the team on the
            warehouse floor, everyone works from the same story.
          </p>
          <p className="section-copy">
            Role-based access gives each person the right tools for their part
            of the operation.
          </p>
          <a className="button button-green" href="#workspace">
            Take a look inside
          </a>
        </div>
        <div className="role-list">
          <article className="role">
            <span className="role-icon">
              <svg className="icon" aria-hidden="true">
                <use href="#i-chart"></use>
              </svg>
            </span>
            <div>
              <h3>Owners &amp; managers</h3>
              <p>
                See the big picture, approve purchases, and keep an eye on the
                work that needs attention.
              </p>
            </div>
          </article>
          <article className="role">
            <span className="role-icon">
              <svg className="icon" aria-hidden="true">
                <use href="#i-orders"></use>
              </svg>
            </span>
            <div>
              <h3>Sales teams</h3>
              <p>
                Check availability, create customer orders, and follow each
                order through fulfillment.
              </p>
            </div>
          </article>
          <article className="role">
            <span className="role-icon">
              <svg className="icon" aria-hidden="true">
                <use href="#i-warehouse"></use>
              </svg>
            </span>
            <div>
              <h3>Warehouse teams</h3>
              <p>
                Receive goods, move stock, and fulfill orders with a clear
                record of every change.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
