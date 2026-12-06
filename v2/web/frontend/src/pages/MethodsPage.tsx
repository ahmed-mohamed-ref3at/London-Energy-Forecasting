import { CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchMethods } from "../api/client";
import { MethodsData } from "../types/api";

export function MethodsPage() {
  const [methods, setMethods] = useState<MethodsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchMethods(controller.signal)
      .then((env) => setMethods(env.data))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Data &amp; Methodology</h1>
        <p className="page-subtitle">
          Full scientific provenance, clock alignment, weather eligibility, frozen F1 cutpoints, and feature exclusions
          governing Hindcast London V2.
        </p>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <strong>{error.code}:</strong> {error.message}
        </div>
      )}

      {loading && <div className="skeleton-chart" aria-label="Loading methodology details" />}

      {methods && (
        <>
          <div className="two-col-grid">
            <section className="card card-accent-left" style={{ "--card-accent": "#0369a1" } as CSSProperties}>
              <h2>1. Target Definition &amp; Panel Scope</h2>
              <p>
                <strong>Target:</strong> <span className="mono">{methods.target}</span> ({methods.unit})
              </p>
              <p>
                <strong>Formula:</strong> <span className="mono">{methods.target_definition}</span>
              </p>
              <p>{methods.population_note}</p>
              <div className="notice notice-warn">
                <strong>Exposure Disclosure:</strong> {methods.exposure_note}
              </div>
            </section>

            <section className="card card-accent-left" style={{ "--card-accent": "#0f766e" } as CSSProperties}>
              <h2>2. Meter Clock &amp; Weather Alignment</h2>
              <p>
                <strong>Recorded Clock:</strong> {methods.clock.recorded_clock} (
                <span className="mono">{methods.clock.clock_status}</span>)
              </p>
              <p>{methods.clock.physical_utc_note}</p>
              {methods.weather_alignment && (
                <>
                  <p>
                    <strong>Instantaneous Weather ({methods.weather_alignment.instantaneous_fields.join(", ")}):</strong>{" "}
                    {methods.weather_alignment.instantaneous_rule}
                  </p>
                  <p>
                    <strong>Precipitation ({methods.weather_alignment.precipitation_field}):</strong>{" "}
                    {methods.weather_alignment.precipitation_rule}
                  </p>
                  <p>
                    <strong>Summer (JJA) BST Sensitivity:</strong> {methods.weather_alignment.bst_sensitivity_note}
                  </p>
                </>
              )}
            </section>
          </div>

          <section className="card card-accent-left" style={{ "--card-accent": "#c2410c" } as CSSProperties}>
            <h2>3. Predictive Weather Eligibility &amp; Feature Exclusions</h2>
            <p>
              <strong>Provider &amp; Attribution:</strong> {methods.weather.provider} — {methods.weather.attribution}
            </p>
            <p>
              <strong>Predictive Weather Verdict:</strong>{" "}
              <span className="badge badge-warn">{methods.weather.predictive_status}</span>
            </p>
            <p>{methods.weather.predictive_note}</p>

            {methods.feature_exclusions && (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Feature Group</th>
                      <th>Excluded Columns</th>
                      <th>Scientific Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {methods.feature_exclusions.map((ex) => (
                      <tr key={ex.feature_group}>
                        <td className="mono">{ex.feature_group}</td>
                        <td className="mono">{ex.columns.join(", ")}</td>
                        <td style={{ whiteSpace: "normal", minWidth: "240px" }}>{ex.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {methods.frozen_f1_cutpoints && (
            <section className="card card-accent-left" style={{ "--card-accent": "#9d174d" } as CSSProperties}>
              <h2>4. Frozen F1-Train Cutpoints &amp; Binning Rules</h2>
              <p className="page-subtitle">
                Fitted exclusively on the initial F1 training prefix{" "}
                <span className="mono">
                  [{methods.frozen_f1_cutpoints.fit_window[0]}, {methods.frozen_f1_cutpoints.fit_window[1]})
                </span>{" "}
                (n = {methods.frozen_f1_cutpoints.n_hours.toLocaleString()} hours). Sparse-cell warning threshold:{" "}
                <span className="mono">n_hours &lt; {methods.sparse_cell_threshold ?? 30}</span>.
              </p>
              <div className="table-wrap" style={{ marginTop: "0.75rem" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Variable</th>
                      <th>Frozen Cutpoints / Rule</th>
                      <th>Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="mono">homes_complete</td>
                      <td>
                        Q25 = {methods.frozen_f1_cutpoints.homes_complete.q25}, Q50 ={" "}
                        {methods.frozen_f1_cutpoints.homes_complete.q50}, Q75 ={" "}
                        {methods.frozen_f1_cutpoints.homes_complete.q75}
                      </td>
                      <td>{methods.frozen_f1_cutpoints.homes_complete.unit}</td>
                    </tr>
                    <tr>
                      <td className="mono">wx_rh_pct</td>
                      <td>
                        Q25 = {methods.frozen_f1_cutpoints.wx_rh_pct.q25}, Q50 ={" "}
                        {methods.frozen_f1_cutpoints.wx_rh_pct.q50}, Q75 ={" "}
                        {methods.frozen_f1_cutpoints.wx_rh_pct.q75}
                      </td>
                      <td>{methods.frozen_f1_cutpoints.wx_rh_pct.unit}</td>
                    </tr>
                    <tr>
                      <td className="mono">wx_wind_ms</td>
                      <td>
                        Q25 = {methods.frozen_f1_cutpoints.wx_wind_ms.q25}, Q50 ={" "}
                        {methods.frozen_f1_cutpoints.wx_wind_ms.q50}, Q75 ={" "}
                        {methods.frozen_f1_cutpoints.wx_wind_ms.q75}
                      </td>
                      <td>{methods.frozen_f1_cutpoints.wx_wind_ms.unit}</td>
                    </tr>
                    <tr>
                      <td className="mono">wx_temp_c / wx_apparent_c</td>
                      <td>
                        {methods.frozen_f1_cutpoints.wx_temp_c.bin_width}°C bins,{" "}
                        {methods.frozen_f1_cutpoints.wx_temp_c.closure}
                      </td>
                      <td>{methods.frozen_f1_cutpoints.wx_temp_c.unit}</td>
                    </tr>
                    <tr>
                      <td className="mono">wx_precip_mm</td>
                      <td>
                        dry {methods.frozen_f1_cutpoints.wx_precip_mm.dry}, wet{" "}
                        {methods.frozen_f1_cutpoints.wx_precip_mm.wet}, missing:{" "}
                        {methods.frozen_f1_cutpoints.wx_precip_mm.missing}
                      </td>
                      <td>{methods.frozen_f1_cutpoints.wx_precip_mm.unit}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {methods.windows && (
            <section className="card">
              <h2>5. Evaluation Windows &amp; XAI Reconciliation Tolerances</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Phase</th>
                      <th>Window (End Exclusive)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Train</td>
                      <td className="mono">
                        [{methods.windows.train_start}, {methods.windows.train_end_exclusive ?? "2013-07-01T00:00:00"})
                      </td>
                    </tr>
                    <tr>
                      <td>CV (5 Folds, 30 days each)</td>
                      <td className="mono">
                        {methods.windows.cv_windows[0]?.[0]} →{" "}
                        {methods.windows.cv_windows[methods.windows.cv_windows.length - 1]?.[1]}
                      </td>
                    </tr>
                    <tr>
                      <td>Validation</td>
                      <td className="mono">
                        [{methods.windows.validation_window[0]}, {methods.windows.validation_window[1]})
                      </td>
                    </tr>
                    <tr>
                      <td>Exposed Final Test</td>
                      <td className="mono">
                        [{methods.windows.test_window[0]}, {methods.windows.test_window[1]})
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p style={{ marginTop: "0.75rem" }}>
                <strong>XAI Absolute Reconciliation Tolerances:</strong>{" "}
                <span className="mono">
                  {Object.entries(methods.xai_tolerances)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(" · ")}
                </span>
              </p>
            </section>
          )}

          <section className="card">
            <h2>6. Sources, Artifact Traceability &amp; Navigation</h2>
            <ul>
              {methods.sources.map((src) => (
                <li key={src.url}>
                  <a href={src.url} target="_blank" rel="noreferrer">
                    {src.label}
                  </a>
                </li>
              ))}
            </ul>
            {methods.documentation_paths && (
              <p className="field-hint">
                Repository sources:{" "}
                <span className="mono">{Object.values(methods.documentation_paths).join(" · ")}</span>
              </p>
            )}
            <div className="cta-row">
              <Link to="/analytics" className="btn btn-primary">
                Return to Energy Analytics
              </Link>
              <Link to="/" className="btn">
                Return to Overview
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
