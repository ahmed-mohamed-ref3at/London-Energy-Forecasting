import { CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchMethods } from "../api/client";
import { ErrorBanner, LoadingPanel } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import { EditorialPageHeader } from "../components/WestminsterBrand";
import { MethodsData, TrainedMethodId } from "../types/api";
import { METHOD_LABELS, TRAINED_METHOD_LIST } from "../utils/time";

export function MethodsPage() {
  const [methods, setMethods] = useState<MethodsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchMethods(controller.signal)
      .then((env) => {
        if (!cancelled) setMethods(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [retryCount]);

  return (
    <div>
      <EditorialPageHeader
        compact
        heroVariant="methodology"
        eyebrow="Scientific Monograph · Protocol v2.0 & Governance"
        title={
          <>
            Scientific <em>Methodology</em> &amp; Governance
          </>
        }
        subtitle="Full scientific provenance, clock alignment, weather eligibility, frozen F1 cutpoints, governance gates, selection rules, accepted limitations, and saved model bundle integrity governing Hindcast London V2."
        rightSlot={
          <span className="hero-pill hero-pill-gold">
            <UiIcon name="book" size={14} />
            <span>Protocol v2.0 · a4-final</span>
          </span>
        }
      />

      {error && <ErrorBanner error={error} onRetry={() => setRetryCount((n) => n + 1)} />}
      {loading && <LoadingPanel label="Loading scientific methodology and governance metadata..." />}

      {methods && (
        <div className="methods-layout">
          <nav className="methods-toc" aria-label="Methodology sections">
            <div className="methods-toc-title">
              <UiIcon name="book" size={14} />
              <span>Protocol Contents</span>
            </div>
            <ul className="methods-toc-list">
              <li>
                <a href="#sec-target" className="methods-toc-link">
                  <UiIcon name="target" size={14} />
                  <span>1. Target &amp; Panel Scope</span>
                </a>
              </li>
              <li>
                <a href="#sec-clock" className="methods-toc-link">
                  <UiIcon name="clock" size={14} />
                  <span>2. Clock &amp; Weather Alignment</span>
                </a>
              </li>
              <li>
                <a href="#sec-weather" className="methods-toc-link">
                  <UiIcon name="shield_check" size={14} />
                  <span>3. Weather &amp; Exclusions</span>
                </a>
              </li>
              {methods.frozen_f1_cutpoints && (
                <li>
                  <a href="#sec-cutpoints" className="methods-toc-link">
                    <UiIcon name="sliders" size={14} />
                    <span>4. Frozen F1 Cutpoints</span>
                  </a>
                </li>
              )}
              {methods.windows && (
                <li>
                  <a href="#sec-windows" className="methods-toc-link">
                    <UiIcon name="calendar" size={14} />
                    <span>5. Windows &amp; Selection</span>
                  </a>
                </li>
              )}
              <li>
                <a href="#sec-gates" className="methods-toc-link">
                  <UiIcon name="check_circle" size={14} />
                  <span>6. Governance &amp; Limits</span>
                </a>
              </li>
            </ul>
          </nav>

          <div className="methods-content">
          {/* 1 & 2. Target & Clock Alignment */}
          <div className="two-col-grid">
            <section id="sec-target" className="card card-accent-left" style={{ "--card-accent": "var(--accent-blue)" } as CSSProperties}>
              <div className="section-heading-row" style={{ marginBottom: "0.55rem" }}>
                <UiIcon name="target" size={19} />
                <h2>1. Target Definition &amp; Panel Scope</h2>
              </div>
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
              <p className="field-hint">
                <strong>Reveal Policy:</strong> {methods.reveal_policy}
              </p>
            </section>

            <section id="sec-clock" className="card card-accent-left" style={{ "--card-accent": "var(--accent-mint)" } as CSSProperties}>
              <div className="section-heading-row" style={{ marginBottom: "0.55rem" }}>
                <UiIcon name="clock" size={19} />
                <h2>2. Meter Clock &amp; Weather Alignment</h2>
              </div>
              <p>
                <strong>Recorded Clock:</strong> {methods.clock.recorded_clock} (
                <span className="mono">{methods.clock.clock_status}</span>)
              </p>
              <p>{methods.clock.physical_utc_note}</p>
              {methods.weather_alignment && (
                <>
                  <p>
                    <strong>
                      Instantaneous Weather ({methods.weather_alignment.instantaneous_fields.join(", ")}):
                    </strong>{" "}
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

          {/* 3. Predictive Weather Eligibility & Feature Exclusions */}
          <section id="sec-weather" className="card card-accent-left" style={{ "--card-accent": "var(--accent-coral)" } as CSSProperties}>
            <div className="section-heading-row" style={{ marginBottom: "0.55rem" }}>
              <UiIcon name="shield_check" size={19} />
              <h2>3. Predictive Weather Eligibility &amp; Feature Exclusions</h2>
            </div>
            <p>
              <strong>Provider &amp; Attribution:</strong> {methods.weather.provider} — {methods.weather.attribution}
            </p>
            <p>
              <strong>Predictive Weather Verdict:</strong>{" "}
              <span className="badge badge-blocked">{methods.weather.predictive_status}</span>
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

          {/* 4. Frozen F1-Train Cutpoints */}
          {methods.frozen_f1_cutpoints && (
            <section id="sec-cutpoints" className="card card-accent-left" style={{ "--card-accent": "var(--accent-lavender)" } as CSSProperties}>
              <div className="section-heading-row" style={{ marginBottom: "0.55rem" }}>
                <UiIcon name="sliders" size={19} />
                <h2>4. Frozen F1-Train Cutpoints &amp; Binning Rules</h2>
              </div>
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

          {/* 5. Evaluation Windows, Selection Rules & Paired Bootstrap */}
          {methods.windows && (
            <section id="sec-windows" className="card">
              <h2>5. Evaluation Windows, Selection Rules &amp; XAI Tolerances</h2>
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

              {methods.selection_rules && (
                <div style={{ marginTop: "0.85rem" }}>
                  <h3>Frozen Selection &amp; Tie-Breaking Rules</h3>
                  <dl className="kv-list">
                    {methods.selection_rules.rule && (
                      <>
                        <dt>Selection Rule</dt>
                        <dd>{methods.selection_rules.rule}</dd>
                      </>
                    )}
                    <dt>Best Trained Finalist</dt>
                    <dd className="mono">{METHOD_LABELS[methods.selection_rules.best_trained]}</dd>
                    <dt>Best Benchmark Reference</dt>
                    <dd className="mono">{METHOD_LABELS[methods.selection_rules.best_benchmark]}</dd>
                    {methods.selection_rules.tie_handling && (
                      <>
                        <dt>Tie-Handling</dt>
                        <dd className="mono">{JSON.stringify(methods.selection_rules.tie_handling)}</dd>
                      </>
                    )}
                    <dt>Frozen Selection SHA-256</dt>
                    <dd className="mono" style={{ wordBreak: "break-all" }}>
                      {methods.selection_rules.frozen_selection_sha256}
                    </dd>
                  </dl>
                </div>
              )}

              {methods.paired_bootstrap && (
                <div style={{ marginTop: "0.75rem" }}>
                  <h3>Paired Moving-Block Bootstrap</h3>
                  <p className="mono" style={{ fontSize: "0.82rem", whiteSpace: "pre-wrap" }}>
                    {JSON.stringify(methods.paired_bootstrap, null, 2)}
                  </p>
                </div>
              )}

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

          {/* 6. Governance Gates & Accepted Limitations (Full-Width Vertical Stack) */}
          <div id="sec-gates" className="methods-vertical-stack">
            {methods.governance_gates && methods.governance_gates.length > 0 && (
              <section className="card">
                <h2>6. Governance Approval Gates</h2>
                <p className="field-hint" style={{ marginBottom: "0.65rem" }}>
                  Live milestone status sourced from <span className="mono">v2/docs/acceptance.md</span>. Website
                  gates (<span className="mono">A5.slice</span>, <span className="mono">A5.candidate</span>,{" "}
                  <span className="mono">A6</span>) remain pending until explicit owner sign-off.
                </p>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Checkpoint</th>
                        <th>Status</th>
                        <th>Responsibility</th>
                      </tr>
                    </thead>
                    <tbody>
                      {methods.governance_gates.map((g) => (
                        <tr key={g.checkpoint}>
                          <td className="mono">
                            <strong>{g.checkpoint}</strong>
                          </td>
                          <td>
                            <span
                              className={
                                g.status.toLowerCase().includes("approved") ? "badge badge-ok" : "badge badge-warn"
                              }
                            >
                              {g.status}
                            </span>
                          </td>
                          <td style={{ whiteSpace: "normal", minWidth: "180px" }}>{g.responsibility}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {methods.accepted_limitations && methods.accepted_limitations.length > 0 && (
              <section className="card">
                <h2>7. Accepted Scientific &amp; Operational Limitations</h2>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Severity</th>
                        <th>Status</th>
                        <th>Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {methods.accepted_limitations.map((lim) => (
                        <tr key={lim.id}>
                          <td className="mono">{lim.id}</td>
                          <td>
                            <span className="badge badge-neutral">{lim.severity}</span>
                          </td>
                          <td>
                            <span className="badge badge-warn">{lim.status}</span>
                          </td>
                          <td style={{ whiteSpace: "normal", minWidth: "200px" }}>{lim.summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>

          {/* 8. Reproducibility & Saved Model Bundles */}
          {methods.reproducibility && (
            <section className="card">
              <h2>8. Reproducibility &amp; Saved Model Bundles</h2>
              <dl className="kv-list">
                <dt>Operational Mode</dt>
                <dd>{methods.reproducibility.operational_mode}</dd>
                <dt>Verified Artifacts</dt>
                <dd className="mono">{methods.reproducibility.verified_artifacts_count} SHA-256 verified files</dd>
                <dt>Consumer Manifest</dt>
                <dd className="mono">{methods.reproducibility.manifest_path}</dd>
                <dt>Manifest SHA-256</dt>
                <dd className="mono" style={{ wordBreak: "break-all" }}>
                  {methods.reproducibility.manifest_sha256}
                </dd>
              </dl>

              {methods.reproducibility.model_bundles && (
                <div className="table-wrap" style={{ marginTop: "0.75rem" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Model Family</th>
                        <th>Config ID</th>
                        <th>Fit ID</th>
                        <th>Train Rows</th>
                        <th>Bundle Members</th>
                        <th>Phase</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TRAINED_METHOD_LIST.map((m: TrainedMethodId) => {
                        const b = methods.reproducibility?.model_bundles?.[m];
                        if (!b) return null;
                        return (
                          <tr key={m}>
                            <td>
                              <strong>{METHOD_LABELS[m]}</strong>
                            </td>
                            <td className="mono">{b.config_id}</td>
                            <td className="mono">{b.fit_id}</td>
                            <td className="mono">{b.n_train.toLocaleString()}</td>
                            <td className="mono">{b.bundle_members.join(", ")}</td>
                            <td>
                              <span className="badge badge-ok">{b.phase}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 9. Sources & Navigation */}
          <section className="card">
            <h2>9. Sources, Artifact Traceability &amp; Platform Navigation</h2>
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
              <Link to="/overview" className="btn">
                Overview
              </Link>
              <Link to="/analytics" className="btn">
                Energy Analytics
              </Link>
              <Link to="/forecast" className="btn btn-primary">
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
              <Link to="/contributors" className="btn">
                Contributors
              </Link>
            </div>
          </section>
          </div>
        </div>
      )}
    </div>
  );
}
