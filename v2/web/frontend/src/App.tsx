import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { PlannerSessionProvider } from "./context/PlannerSessionContext";
import { ReleaseProvider } from "./context/ReleaseContext";
import { ThemeProvider } from "./context/ThemeContext";
import { Studio } from "./Studio";

const Advanced = lazy(() => import("./Advanced"));

function LegacyRedirect({
  to,
  extraParams
}: {
  to: string;
  extraParams?: Record<string, string>;
}) {
  const { search } = useLocation();
  const incoming = new URLSearchParams(search);
  const next = new URLSearchParams();
  const day = incoming.get("day");
  if (day) {
    next.set("day", day);
  }
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      next.set(k, v);
    }
  }
  const qs = next.toString();
  return <Navigate replace to={qs ? `${to}?${qs}` : to} />;
}

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ReleaseProvider>
          <PlannerSessionProvider>
            <Routes>
              <Route path="/" element={<Studio />} />
              <Route path="/performance" element={<Studio />} />
              <Route path="/patterns" element={<LegacyRedirect to="/" extraParams={{ week: "1" }} />} />
              <Route path="/log" element={<LegacyRedirect to="/performance" />} />
              <Route
                path="*"
                element={
                  <Suspense fallback={<p role="status">Opening Advanced Mode…</p>}>
                    <Advanced />
                  </Suspense>
                }
              />
            </Routes>
          </PlannerSessionProvider>
        </ReleaseProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
