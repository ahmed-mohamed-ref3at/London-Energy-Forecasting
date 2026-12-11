import { Link } from "react-router-dom";

interface PlaceholderPageProps {
  title: string;
  milestone: string;
  description: string;
}

export function PlaceholderPage({ title, milestone, description }: PlaceholderPageProps) {
  return (
    <div>
      <div className="page-header">
        <h1>{title}</h1>
        <p className="page-subtitle">{description}</p>
      </div>

      <section className="card">
        <span className="badge badge-warn">Scheduled for {milestone}</span>
        <h2 style={{ marginTop: "0.6rem" }}>Awaiting Model Producer Artifacts</h2>
        <p>
          In <strong>J3</strong>, the platform serves authentic descriptive analytics (`Y3`/`Y4`) and full methodology
          traceability. Forecast replay and seven-method comparison views activate once Noura and Bishoy deliver their
          contracted prediction and explanation ledgers ({milestone}).
        </p>
        <div className="cta-row">
          <Link to="/analytics" className="btn btn-primary">
            Explore Energy Analytics
          </Link>
          <Link to="/methods" className="btn">
            View Data &amp; Methodology
          </Link>
        </div>
      </section>
    </div>
  );
}
