import { CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchAnalytics } from "../api/client";
import { fmtNum, QuantileChart, QuantilePoint } from "../components/Charts";
import { ErrorBanner, LoadingPanel } from "../components/States";
import { EditorialPageHeader } from "../components/WestminsterBrand";
import { useRelease } from "../context/ReleaseContext";
import { SEASON_THEMES } from "../styles/seasons";
import { AnalyticsSummaryItem } from "../types/api";
import { formatFixed, METHOD_LABELS } from "../utils/time";

export function OverviewPage() {
  const { meta, loading: metaLoading, error: metaError, retry: retryMeta } = useRelease();
  const [profile, setProfile] = useState<AnalyticsSummaryItem[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<ApiClientError | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoadingProfile(true);
    setProfileError(null);

    fetchAnalytics(
      {
        view: "profile",
        period: "all",
        season: "all",
        day_type: "all",
        weekday: "all",
        measure: "hourly_panel_energy"
      },
      controller.signal
    )
      .then((profEnv) => {
        if (cancelled) return;
        const hourly = (profEnv.data.summary ?? [])
          .filter((s) => s.key.hour_bin !== "all")
          .sort((a, b) => String(a.key.hour_bin).localeCompare(String(b.key.hour_bin)));
        setProfile(hourly);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setProfile([]);
        setProfileError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [retryCount]);

  const chartPoints: QuantilePoint[] = profile.map((item) => ({
    label: `${String(item.key.hour_bin)}:00`,
    median: item.median,
    q25: item.q25,
    q75: item.q75,
    iqr: item.iqr,
    n_hours: item.n_hours,
    n_days: item.n_days,
    sparse_cell: item.sparse_cell
  }));

  const defaultOrigin = meta?.default_origin;

  return (
    <div>
      <EditorialPageHeader
        compact
        eyebrow="Executive Summary · Verified Trial Panel"
        title="Platform Overview"
        subtitle="Verified study scale, historical trial-panel demand profile, scoped A4.final evaluation summary, and primary data sources across Hindcast London."
      />

      <div className="notice" role="note">
        <strong>Panel vs. City Scope:</strong> All energy figures measure{" "}
        <span className="mono">{meta?.target ?? "avg_kwh_per_complete_home"}</span> (
        <strong>{meta?.unit ?? "kWh per complete home-hour"}</strong>) across participating London trial households
        with two valid half-hour readings in the recorded hour. This is a historical trial study, <strong>not</strong> a
        live or London-wide city grid demand estimate.{" "}
        <Link to="/methods">Read methodology &amp; clock policy →</Link>
      </div>

      {metaError && <ErrorBanner error={metaError} onRetry={retryMeta} context="Release metadata" />}
      {metaLoading && !meta && <LoadingPanel label="Loading release metadata…" />}

      {meta && (
        <>
          <section aria-label="Documented trial scale and serving coverage" className="kpi-grid">
            <div className="kpi-card" style={{ "--kpi-accent": "var(--accent-gold)" } as CSSProperties}>
              <div className="kpi-label">Audited Raw Readings (Half-Hour)</div>
              <div className="kpi-value mono">{meta.evidence_counts.audited_raw_half_hour_rows.toLocaleString()}</div>
              <div className="kpi-note">
                Valid Silver readings: {meta.evidence_counts.valid_readings_in_diagnostics.toLocaleString()} (168 raw
                files)
              </div>
            </div>

            <div className="kpi-card" style={{ "--kpi-accent": "var(--accent-mint)" } as CSSProperties}>
              <div className="kpi-label">Valid Participating Households</div>
              <div className="kpi-value mono">{meta.evidence_counts.valid_households_in_diagnostics.toLocaleString()}</div>
              <div className="kpi-note">Dynamic panel count varies by hour; distinct grain from hourly labels</div>
            </div>

            <div className="kpi-card" style={{ "--kpi-accent": "var(--accent-blue)" } as CSSProperties}>
              <div className="kpi-label">Canonical Hourly Labels (BASE)</div>
              <div className="kpi-value mono">{meta.evidence_counts.defined_hourly_labels.toLocaleString()}</div>
              <div className="kpi-note">
                Out of {meta.evidence_counts.canonical_hourly_rows.toLocaleString()} grid hours (1 terminal null) ·{" "}
                {meta.evidence_counts.complete_24h_days ?? "—"} / {meta.evidence_counts.total_calendar_days ?? "—"} full
                days
              </div>
            </div>

            <div className="kpi-card" style={{ "--kpi-accent": "var(--accent-lavender)" } as CSSProperties}>
              <div className="kpi-label">Verified Forecast &amp; XAI Coverage</div>
              <div className="kpi-value mono">
                {(meta.evidence_counts.eligible_origins ?? meta.available_origins.length).toLocaleString()} origins
              </div>
              <div className="kpi-note">
                {meta.evidence_counts.primary_prediction_points?.toLocaleString() ?? "—"} primary points ·{" "}
                {meta.evidence_counts.primary_local_xai_keys?.toLocaleString() ?? "—"} local XAI keys
              </div>
            </div>
          </section>

          {/* Scoped Headline Results */}
          {meta.headline_metrics && (
            <section className="card card-accent-left" aria-labelledby="overview-results-heading">
              <div className="chart-header-row">
                <h2 id="overview-results-heading">Final Test Evaluation Summary (A4.final · 4,320 Hours)</h2>
                <Link to="/models" className="btn btn-sm">
                  Full Performance Explorer →
                </Link>
              </div>
              <div className="notice notice-warn">
                <strong>Historical Exposure:</strong> {meta.exposure_note}
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Method</th>
                      <th>Frozen Config</th>
                      <th>Role</th>
                      <th>Test MAE</th>
                      <th>Test RMSE</th>
                      <th>Skill vs. Weekly</th>
                      <th>Support</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meta.headline_metrics.methods.map((m) => (
                      <tr key={m.method_id}>
                        <td>
                          <strong>{METHOD_LABELS[m.method_id]}</strong>
                        </td>
                        <td className="mono">{m.config_id}</td>
                        <td>
                          <span className={m.role === "finalist" ? "badge badge-ok" : "badge"}>{m.role}</span>
                        </td>
                        <td>{formatFixed(m.mae, 6)}</td>
                        <td>{formatFixed(m.rmse, 6)}</td>
                        <td>{m.skill_vs_weekly !== null ? `${(m.skill_vs_weekly * 100).toFixed(2)}%` : "ref"}</td>
                        <td>
                          {m.n_days}d / {m.n_hours.toLocaleString()}h
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {meta.headline_metrics.paired_bootstrap_7d && (
                <p className="field-hint" style={{ marginTop: "0.6rem" }}>
                  Paired 7-day moving-block bootstrap ({meta.headline_metrics.paired_bootstrap_7d.method_id} minus{" "}
                  {meta.headline_metrics.paired_bootstrap_7d.ref_id}, 180 paired days, 2,000 replicates):{" "}
                  <strong className="mono">
                    {formatFixed(meta.headline_metrics.paired_bootstrap_7d.value, 6)} [
                    {formatFixed(meta.headline_metrics.paired_bootstrap_7d.interval_low, 6)},{" "}
                    {formatFixed(meta.headline_metrics.paired_bootstrap_7d.interval_high, 6)}]
                  </strong>{" "}
                  {meta.headline_metrics.paired_bootstrap_7d.unit} (daily MAE difference CI, not an hourly uncertainty
                  interval).
                </p>
              )}
            </section>
          )}
        </>
      )}

      {/* Preserved 24-Hour Trial Panel Diurnal Profile */}
      <section className="card card-elevated card-accent-top" aria-labelledby="overview-profile-heading">
        <div className="chart-header-row">
          <h2 id="overview-profile-heading">24-Hour Trial Panel Demand Profile (All Periods)</h2>
          <span className="badge badge-ok">
            {meta
              ? `${meta.evidence_counts.complete_24h_days ?? "—"} complete days · ${meta.evidence_counts.defined_hourly_labels.toLocaleString()} valid hours`
              : "Loading…"}
          </span>
        </div>
        <p className="page-subtitle">
          Panel consumption peaks in the evening (19:00) and troughs overnight (04:00). Deep-link into seasonal profiles:
        </p>

        <div className="season-pill-row" aria-label="Explore by season" style={{ marginBottom: "0.75rem" }}>
          {(["DJF", "MAM", "JJA", "SON"] as const).map((code) => {
            const theme = SEASON_THEMES[code];
            return (
              <Link
                key={code}
                to={`/analytics?view=profile&period=all&season=${code}`}
                className="season-pill"
                style={
                  {
                    "--pill-bg": theme.soft,
                    "--pill-border": theme.border,
                    "--pill-ink": theme.ink
                  } as CSSProperties
                }
              >
                <span className="season-dot" style={{ background: theme.accent }} aria-hidden="true" />
                {theme.shortLabel} · {theme.name}
              </Link>
            );
          })}
        </div>

        {profileError && (
          <ErrorBanner
            error={profileError}
            onRetry={() => setRetryCount((n) => n + 1)}
            context="Diurnal profile"
          />
        )}

        {loadingProfile ? (
          <div className="skeleton-chart" aria-label="Loading diurnal profile chart" />
        ) : (
          chartPoints.length > 0 && (
            <>
              <QuantileChart
                title="24-Hour Panel Demand Profile"
                yLabel={meta?.unit ?? "kWh / complete home-hour"}
                points={chartPoints}
                mode="line"
              />
              <details>
                <summary className="btn btn-sm" style={{ marginTop: "0.5rem" }}>
                  View tabular data ({chartPoints.length} hours)
                </summary>
                <div className="table-wrap" style={{ marginTop: "0.6rem" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Hour</th>
                        <th>Median</th>
                        <th>Q25</th>
                        <th>Q75</th>
                        <th>IQR</th>
                        <th>n_hours</th>
                        <th>n_days</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chartPoints.map((pt) => (
                        <tr key={pt.label}>
                          <td>{pt.label}</td>
                          <td>{fmtNum(pt.median, 4)}</td>
                          <td>{fmtNum(pt.q25, 4)}</td>
                          <td>{fmtNum(pt.q75, 4)}</td>
                          <td>{fmtNum(pt.iqr, 4)}</td>
                          <td>{pt.n_hours.toLocaleString()}</td>
                          <td>{pt.n_days.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )
        )}

        <div className="cta-row">
          <Link
            to={defaultOrigin ? `/forecast?origin=${encodeURIComponent(defaultOrigin)}&method_id=xgboost` : "/forecast"}
            className="btn btn-primary"
          >
            Open Forecast Lab →
          </Link>
          <Link to="/analytics" className="btn">
            Explore Energy Analytics →
          </Link>
          <Link to="/engineering" className="btn">
            Inspect Data Engineering →
          </Link>
          <Link to="/xai" className="btn">
            Explainable AI →
          </Link>
        </div>
      </section>

      {/* Primary Sources */}
      {meta && meta.sources && meta.sources.length > 0 && (
        <section className="card" aria-labelledby="overview-sources-heading">
          <h2 id="overview-sources-heading">Primary Sources</h2>
          <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem", display: "grid", gap: "0.35rem" }}>
            {meta.sources.map((src) => (
              <li key={src.url}>
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
