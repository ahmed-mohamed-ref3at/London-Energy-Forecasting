import { Link, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";

import { AnalyticsPage } from "./pages/AnalyticsPage";
import { ContributorsPage } from "./pages/ContributorsPage";
import { EngineeringPage } from "./pages/EngineeringPage";
import { ForecastPage } from "./pages/ForecastPage";
import { LandingPage } from "./pages/LandingPage";
import { MethodsPage } from "./pages/MethodsPage";
import { ModelsPage } from "./pages/ModelsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { XaiPage } from "./pages/XaiPage";

function NotFoundPage() {
  return (
    <section className="card">
      <h1>Page Not Found</h1>
      <p className="page-subtitle">
        That route does not exist in Hindcast London. Choose any section below to continue.
      </p>
      <div className="cta-row" style={{ marginTop: "0.75rem" }}>
        <Link to="/" className="btn btn-primary">
          Return to Campaign Planner
        </Link>
        <Link to="/overview" className="btn">
          Overview
        </Link>
        <Link to="/analytics" className="btn">
          Energy Analytics
        </Link>
        <Link to="/forecast" className="btn">
          Forecast Lab
        </Link>
        <Link to="/models" className="btn">
          Model Performance
        </Link>
        <Link to="/xai" className="btn">
          Explainable AI
        </Link>
        <Link to="/engineering" className="btn">
          Data Engineering
        </Link>
        <Link to="/methods" className="btn">
          Methodology
        </Link>
        <Link to="/contributors" className="btn">
          Contributors
        </Link>
      </div>
    </section>
  );
}

export default function Advanced() {
  return (<Layout>
          <Routes>
            <Route path="/advanced" element={<LandingPage />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/forecast" element={<ForecastPage />} />
            <Route path="/models" element={<ModelsPage />} />
            <Route path="/xai" element={<XaiPage />} />
            <Route path="/engineering" element={<EngineeringPage />} />
            <Route path="/methods" element={<MethodsPage />} />
            <Route path="/contributors" element={<ContributorsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Layout>);
}