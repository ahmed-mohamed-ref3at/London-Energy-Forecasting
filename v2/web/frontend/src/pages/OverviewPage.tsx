import { CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchAnalytics } from "../api/client";
import { AnimatedCounter } from "../components/AnimatedCounter";
import { fmtNum, QuantileChart, QuantilePoint } from "../components/Charts";
import { ErrorBanner, LoadingPanel } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import { EditorialPageHeader } from "../components/WestminsterBrand";
import { useRelease } from "../context/ReleaseContext";
import { SEASON_THEMES } from "../styles/seasons";
import { AnalyticsSummaryItem } from "../types/api";
import { formatFixed, METHOD_LABELS } from "../utils/time";
import { UiIconName } from "../utils/uiAssets";

const SEASON_ICONS: Record<string, UiIconName> = {
  DJF: "snowflake",
  MAM: "leaf",
  JJA: "sun",
  SON: "flower"
};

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
        heroVariant="overview"
        eyebrow="Executive Summary · Verified Trial Panel"
        title={
          <>
            Platform <em>Overview</em>
          </>
        }
        subtitle="Verified study scale, historical trial-panel demand profile, scoped A4.final evaluation summary, and primary data sources across Hindcast London."
        rightSlot={
          <>
            <span className="hero-pill">
              <UiIcon name="calendar" size={15} />
              <span>Nov 2011 – Feb 2014</span>
            </span>
            <span className="hero-pill hero-pill-gold">
              <UiIcon name="clock" size={15} />
              <span>827d / 4,320h test</span>
            </span>
          </>
        }
      />

      <div className="notice notice-with-icon" role="note">
        <div className="notice-with-icon-main">
          <UiIcon name="info" size={20} />
          <div>
            <strong>Panel vs. City Scope:</strong> All energy figures measure{" "}
            <span className="mono">{meta?.target ?? "avg_kwh_per_complete_home"}</span> (
            <strong>{meta?.unit ?? "kWh per complete home-hour"}</strong>) across participating London trial households
            with two valid half-hour readings in the recorded hour. This is a historical trial study,{" "}
            <strong>not</strong> a live or London-wide city grid demand estimate.
          </div>
        </div>
        <Link to="/methods" className="btn btn-sm">
          Read Methodology &amp; Clock Policy →
        </Link>
      </div>

      {metaError && <ErrorBanner error={metaError} onRetry={retryMeta} context="Release metadata" />}
      {metaLoading && !meta && <LoadingPanel label="Loading release metadata…" />}

      {meta && (
        <>
          <section aria-label="Documented trial scale and serving coverage" className="kpi-grid">
            <div className="kpi-card kpi-card-gold kpi-card-with-icon">
              <span className="kpi-icon-badge">
                <UiIcon name="bolt" size={22} tone="gold" />
              </span>
              <div className="kpi-body">
                <div className="kpi-label">Audited Raw Readings (Half-Hour)</div>
                <div className="kpi-value mono">
                  <AnimatedCounter value={meta.evidence_counts.audited_raw_half_hour_rows} />
                </div>
                <div className="kpi-note">
                  Valid Silver readings: {meta.evidence_counts.valid_readings_in_diagnostics.toLocaleString()} (168 raw
                  files)
                </div>
              </div>
            </div>

            <div className="kpi-card kpi-card-emerald kpi-card-with-icon">
              <span className="kpi-icon-badge">
                <UiIcon name="home_energy" size={22} tone="emerald" />
              </span>
              <div className="kpi-body">
                <div className="kpi-label">Valid Participating Households</div>
                <div className="kpi-value mono">
                  <AnimatedCounter value={meta.evidence_counts.valid_households_in_diagnostics} />
                </div>
                <div className="kpi-note">Dynamic panel count varies by hour; distinct grain from hourly labels</div>
              </div>
            </div>

            <div className="kpi-card kpi-card-cyan kpi-card-with-icon">
              <span className="kpi-icon-badge">
                <UiIcon name="clock" size={22} tone="cyan" />
              </span>
              <div className="kpi-body">
                <div className="kpi-label">Canonical Hourly Labels (BASE)</div>
                <div className="kpi-value mono">
                  <AnimatedCounter value={meta.evidence_counts.defined_hourly_labels} />
                </div>
                <div className="kpi-note">
                  Out of {meta.evidence_counts.canonical_hourly_rows.toLocaleString()} grid hours (1 terminal null) ·{" "}
                  {meta.evidence_counts.complete_24h_days ?? "—"} / {meta.evidence_counts.total_calendar_days ?? "—"} full
                  days
                </div>
              </div>
            </div>

            <div className="kpi-card kpi-card-purple kpi-card-with-icon">
              <span className="kpi-icon-badge">
                <UiIcon name="stack" size={22} tone="gold" />
              </span>
              <div className="kpi-body">
                <div className="kpi-label">Verified Forecast &amp; XAI Coverage</div>
                <div className="kpi-value mono">
                  <AnimatedCounter
                    value={meta.evidence_counts.eligible_origins ?? meta.available_origins.length}
                    suffix=" origins"
                  />
                </div>
                <div className="kpi-note">
                  {meta.evidence_counts.primary_prediction_points?.toLocaleString() ?? "—"} primary points ·{" "}
                  {meta.evidence_counts.primary_local_xai_keys?.toLocaleString() ?? "—"} local XAI keys
                </div>
              </div>
            </div>
          </section>

          {/* Wide Horizontal Project at a Glance */}
          <section className="card overview-glance-section" aria-labelledby="overview-glance-heading">
            <div className="overview-glance-grid">
              <div className="overview-glance-intro">
                <div className="section-heading-row" style={{ marginBottom: "0.45rem" }}>
                  <UiIcon name="target" size={20} tone="gold" />
                  <h2 id="overview-glance-heading">Project at a Glance</h2>
                </div>
                <p className="page-subtitle" style={{ margin: 0 }}>
                  A reproducible data engineering and forecasting platform transforming historical London smart-meter
                  readings into verified 24-hour household energy demand forecasts.
                </p>
              </div>
              <ul className="overview-glance-checklist">
                <li>
                  <UiIcon name="check_circle" size={16} tone="cyan" />
                  <span>
                    Audit {meta.evidence_counts.audited_raw_half_hour_rows.toLocaleString()} raw half-hour readings
                    across 168 source blocks.
                  </span>
                </li>
                <li>
                  <UiIcon name="check_circle" size={16} tone="cyan" />
                  <span>Engineer blind-safe temporal, lag, and calendar features at midnight origin.</span>
                </li>
                <li>
                  <UiIcon name="check_circle" size={16} tone="cyan" />
                  <span>Evaluate 7 primary methods (XGBoost, SARIMAX, Ridge, ARIMA + 3 benchmarks).</span>
                </li>
                <li>
                  <UiIcon name="check_circle" size={16} tone="cyan" />
                  <span>Reconcile local and global attributions with Explainable AI.</span>
                </li>
                <li>
                  <UiIcon name="check_circle" size={16} tone="cyan" />
                  <span>Enforce strict blind-reveal, clock alignment, and governance gates.</span>
                </li>
              </ul>
            </div>
          </section>

          {/* Horizontal 4-Stage End-to-End Pipeline with Directional Arrows */}
          <section className="card overview-pipeline-section" aria-labelledby="overview-pipeline-heading">
            <div className="chart-header-row" style={{ marginBottom: "0.35rem" }}>
              <div className="section-heading-row">
                <UiIcon name="pipeline" size={20} tone="cyan" />
                <h2 id="overview-pipeline-heading">The End-to-End Pipeline</h2>
              </div>
              <Link to="/engineering" className="btn btn-sm">
                Inspect Pipeline →
              </Link>
            </div>
            <p className="page-subtitle">
              Every hourly panel target traces deterministically from raw CSV blocks through Bronze, Silver, and
              analysis-ready Gold stages.
            </p>
            <div className="overview-pipeline-connected" aria-label="Medallion pipeline stages">
              <Link to="/engineering?stage=raw" className="overview-pipeline-node" style={{ textDecoration: "none" }}>
                <UiIcon name="database" size={20} tone="cyan" />
                <span className="overview-pipeline-title">Raw Data</span>
                <span className="overview-pipeline-sub">
                  {(meta.evidence_counts.audited_raw_half_hour_rows / 1_000_000).toFixed(1)}M rows · 168 files
                </span>
              </Link>
              <span className="overview-pipeline-arrow" aria-hidden="true">
                <UiIcon name="arrow_right" size={18} tone="muted" />
              </span>
              <Link to="/engineering?stage=bronze" className="overview-pipeline-node overview-pipeline-node-gold" style={{ textDecoration: "none" }}>
                <UiIcon name="bronze" size={20} tone="gold" />
                <span className="overview-pipeline-title">Bronze</span>
                <span className="overview-pipeline-sub">Typed Parquet ingest</span>
              </Link>
              <span className="overview-pipeline-arrow" aria-hidden="true">
                <UiIcon name="arrow_right" size={18} tone="muted" />
              </span>
              <Link to="/engineering?stage=silver" className="overview-pipeline-node" style={{ textDecoration: "none" }}>
                <UiIcon name="shield_check" size={20} tone="turquoise" />
                <span className="overview-pipeline-title">Silver</span>
                <span className="overview-pipeline-sub">Validated &amp; deduplicated</span>
              </Link>
              <span className="overview-pipeline-arrow" aria-hidden="true">
                <UiIcon name="arrow_right" size={18} tone="muted" />
              </span>
              <Link to="/engineering?stage=gold" className="overview-pipeline-node overview-pipeline-node-emerald" style={{ textDecoration: "none" }}>
                <UiIcon name="gold_stage" size={20} tone="emerald" />
                <span className="overview-pipeline-title">Gold</span>
                <span className="overview-pipeline-sub">
                  {meta.evidence_counts.defined_hourly_labels.toLocaleString()} hourly targets
                </span>
              </Link>
            </div>
          </section>
        </>
      )}

      <div className="overview-vertical-stack">
        {/* Scoped Headline Results */}
        {meta?.headline_metrics && (
          <section className="card card-accent-left" aria-labelledby="overview-results-heading">
              <div className="chart-header-row">
                <div className="section-heading-row">
                  <UiIcon name="trophy" size={20} />
                  <h2 id="overview-results-heading">Final Test Evaluation Summary (A4.final · 4,320 Hours)</h2>
                </div>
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
                        <td
                          style={{
                            color:
                              m.skill_vs_weekly === null
                                ? "var(--text-muted)"
                                : m.skill_vs_weekly >= 0
                                ? "var(--accent-mint)"
                                : "var(--accent-coral)",
                            fontWeight: 600
                          }}
                        >
                          {m.skill_vs_weekly !== null ? `${(m.skill_vs_weekly * 100).toFixed(2)}%` : "ref"}
                        </td>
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

      {/* Preserved 24-Hour Trial Panel Diurnal Profile */}
      <section className="card card-elevated card-accent-top" aria-labelledby="overview-profile-heading">
        <div className="chart-header-row">
          <div className="section-heading-row">
            <UiIcon name="trend_up" size={20} />
            <h2 id="overview-profile-heading">24-Hour Trial Panel Demand Profile (All Periods)</h2>
          </div>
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
                <UiIcon name={SEASON_ICONS[code]} size={14} />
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
            className="btn btn-emerald"
          >
            <UiIcon name="flask" size={15} />
            <span>Open Forecast Lab →</span>
          </Link>
        </div>
      </section>
      </div>

      {/* Explore the Platform — Unified 3-Card Feature Section */}
      <section className="hl-section overview-explore-section" aria-labelledby="overview-explore-heading">
        <div className="overview-explore-header">
          <h2 id="overview-explore-heading" className="overview-explore-title">
            Explore the Platform
          </h2>
          <p className="overview-explore-subtitle">
            Go deeper into the data, models, and engineering behind this study.
          </p>
        </div>

        <div className="overview-explore-grid">
          <Link to="/analytics" className="overview-explore-card">
            <div className="overview-explore-card-icon">
              <UiIcon name="analytics_nav" size={24} tone="cyan" />
            </div>
            <h3 className="overview-explore-card-title">Energy Analytics</h3>
            <p className="overview-explore-card-desc">
              Historical trends, 7×24 consumption patterns, seasonal profiles, and weather relationships.
            </p>
            <span className="overview-explore-card-action">
              <span>Explore</span>
              <UiIcon name="arrow_right" size={15} tone="cyan" />
            </span>
          </Link>

          <Link to="/xai" className="overview-explore-card">
            <div className="overview-explore-card-icon">
              <UiIcon name="brain" size={24} tone="cyan" />
            </div>
            <h3 className="overview-explore-card-title">Explainable AI</h3>
            <p className="overview-explore-card-desc">
              Model explanations, feature attributions, and explainability results (TreeSHAP, linear, and state-space).
            </p>
            <span className="overview-explore-card-action">
              <span>Explore</span>
              <UiIcon name="arrow_right" size={15} tone="cyan" />
            </span>
          </Link>

          <Link to="/engineering" className="overview-explore-card">
            <div className="overview-explore-card-icon">
              <UiIcon name="layers" size={24} tone="cyan" />
            </div>
            <h3 className="overview-explore-card-title">Data Engineering</h3>
            <p className="overview-explore-card-desc">
              ETL pipeline, data lineage, and engineering architecture from raw blocks to analysis-ready targets.
            </p>
            <span className="overview-explore-card-action">
              <span>Explore</span>
              <UiIcon name="arrow_right" size={15} tone="cyan" />
            </span>
          </Link>
        </div>
      </section>

      {/* Primary Sources & Project Info */}
      <div className="overview-bottom-grid">
      {meta && meta.sources && meta.sources.length > 0 && (
        <section className="card" aria-labelledby="overview-sources-heading">
          <div className="section-heading-row" style={{ marginBottom: "0.45rem" }}>
            <UiIcon name="database" size={19} />
            <h2 id="overview-sources-heading">Primary Sources</h2>
          </div>
          <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem", display: "grid", gap: "0.42rem" }}>
            {meta.sources.map((src) => (
              <li key={src.url}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                >
                  <span>{src.label}</span>
                  <UiIcon name="external_link" size={13} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
        <section className="card" aria-labelledby="overview-project-info-heading">
          <div className="section-heading-row" style={{ marginBottom: "0.55rem" }}>
            <UiIcon name="info" size={19} />
            <h2 id="overview-project-info-heading">Project Info &amp; Governance</h2>
          </div>
          <div className="kpi-grid" style={{ marginBottom: 0 }}>
            <div>
              <div className="kpi-label">Scope</div>
              <div className="kpi-note" style={{ marginTop: "0.25rem", color: "var(--text-secondary)" }}>
                Participating London trial households only (not London-wide city grid demand).
              </div>
            </div>
            <div>
              <div className="kpi-label">Datasets</div>
              <div className="kpi-note" style={{ marginTop: "0.25rem", color: "var(--text-secondary)" }}>
                London Datastore SmartMeter &amp; Open-Meteo ERA5 (CC-BY-4.0).
              </div>
            </div>
            <div>
              <div className="kpi-label">Protocol</div>
              <div className="kpi-note" style={{ marginTop: "0.25rem", color: "var(--text-secondary)" }}>
                <Link to="/methods">Methodology &amp; Governance →</Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
