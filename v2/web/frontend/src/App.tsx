import { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { fetchHealth } from "./api/client";
import { Layout } from "./components/Layout";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { MethodsPage } from "./pages/MethodsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";

export function App() {
  const [synthetic, setSynthetic] = useState(false);
  const [release, setRelease] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((env) => {
        setSynthetic(env.synthetic);
        setRelease(env.release);
      })
      .catch(() => {
        setRelease("unavailable");
      });
    return () => controller.abort();
  }, []);

  return (
    <BrowserRouter>
      <Layout synthetic={synthetic} release={release}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route
            path="/forecast"
            element={
              <PlaceholderPage
                title="Energy Forecasting"
                milestone="J4.slice / J4.final"
                description="Historical midnight forecast replay with 7-day context, reveal boundary, and model-specific local XAI."
              />
            }
          />
          <Route
            path="/models"
            element={
              <PlaceholderPage
                title="Model Intelligence"
                milestone="J5.dev / J5.pack & J8"
                description="Fair seven-method comparison, global XAI, error heatmaps, deterministic case links, and filtered CSV export."
              />
            }
          />
          <Route path="/methods" element={<MethodsPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
