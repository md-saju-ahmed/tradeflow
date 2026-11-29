export function AudienceSection() {
  return (
    <section className="audience" aria-label="Built for your operation">
      <div className="container audience-items">
        <span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-building"></use>
          </svg>
          Made for wholesalers &amp; distributors
        </span>
        <span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-warehouse"></use>
          </svg>
          One warehouse or many
        </span>
        <span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-users"></use>
          </svg>
          A shared view for your team
        </span>
      </div>
    </section>
  );
}
