import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchForecast } from "../api/client";
import { AnimatedCounter } from "../components/AnimatedCounter";
import { ForecastReplayChart } from "../components/ForecastReplayChart";
import { PageHero } from "../components/PageHero";
import { Reveal } from "../components/Reveal";
import { ErrorBanner } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import { useRelease } from "../context/ReleaseContext";
import { BlindForecastData } from "../types/api";
import { formatFixed, formatRecordedDate, METHOD_LABELS } from "../utils/time";
import { UiIconName } from "../utils/uiAssets";

type PreviewTab = "forecast" | "analytics" | "xai";

const WORKSPACE_CARDS: ReadonlyArray<{
  index: string;
  to: string;
  title: string;
  icon: UiIconName;
  desc: string;
}> = [
  {
    index: "01",
    to: "/overview",
    title: "Overview",
    icon: "home_nav",
    desc: "Verify trial scale, diurnal panel shape, scoped final metrics, and primary data sources."
  },
  {
    index: "02",
    to: "/analytics",
    title: "Energy Analytics",
    icon: "analytics_nav",
    desc: "Explore 5 real Y4 EDA tabs: monthly/daily trends, 7×24 heatmaps, weather bins, coverage, and ACF."
  },
  {
    index: "03",
    to: "/forecast",
    title: "Forecast Lab",
    icon: "flask",
    desc: "Replay all 392 historical midnight origins across 7 primary methods with voluntary outcome reveal."
  },
  {
    index: "04",
    to: "/models",
    title: "Model Performance",
    icon: "trophy",
    desc: "Compare primary models across interactive multi-metric bars, export full CSVs, and trace representative cases."
  },
  {
    index: "05",
    to: "/xai",
    title: "Explainable AI",
    icon: "brain",
    desc: "Decompose any forecast hour with model-specific attribution (TreeSHAP, Ridge, SARIMAX, ARIMA) or lag rules."
  },
  {
    index: "06",
    to: "/engineering",
    title: "Data Engineering",
    icon: "database",
    desc: "Inspect Raw → Bronze → Silver → Gold lineage, deduplication, quarantine rules, and feature availability."
  },
  {
    index: "07",
    to: "/methods",
    title: "Methodology",
    icon: "book",
    desc: "Review protocol v2.0, assumed_gmt clock alignment, blocked weather fallback, and governance gates."
  },
  {
    index: "08",
    to: "/contributors",
    title: "Contributors",
    icon: "users",
    desc: "Meet the academic mentor, team leader, and contributors behind Hindcast London."
  }
];

export function LandingPage() {
  const { meta, loading: metaLoading, error: metaError, retry: retryMeta } = useRelease();
  const [preview, setPreview] = useState<BlindForecastData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<ApiClientError | null>(null);
  const [previewRetry, setPreviewRetry] = useState(0);
  const [activePreviewTab, setActivePreviewTab] = useState<PreviewTab>("forecast");

  const defaultOrigin = meta?.default_origin ?? meta?.available_origins?.[0] ?? null;

  useEffect(() => {
    if (!defaultOrigin) return;
    const controller = new AbortController();
    let cancelled = false;
    setPreviewLoading(true);
    setPreviewError(null);

    // Strictly blind (reveal=false) and NO benchmark auto-selected in introductory experience
    fetchForecast(
      {
        origin: defaultOrigin,
        method_id: "xgboost",
        reveal: false
      },
      controller.signal
    )
      .then((env) => {
        if (cancelled) return;
        if (env.data.revealed === false) {
          setPreview(env.data);
        }
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setPreview(null);
        setPreviewError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [defaultOrigin, previewRetry]);

  const labHref = defaultOrigin
    ? `/forecast?origin=${encodeURIComponent(defaultOrigin)}&method_id=xgboost`
    : "/forecast";

  const headline = meta?.headline_metrics;
  const xgbHeadline = headline?.methods.find((m) => m.method_id === "xgboost");
  const weeklyHeadline = headline?.methods.find((m) => m.method_id === "weekly");

  return (
    <div>
      {/* Opening Scene: Unified PageHero (exact 280px desktop height) */}
      <PageHero
        titleId="landing-hero-title"
        eyebrow="London Energy Forecasting Platform"
        title={
          <>
            London <em>at Midnight.</em>
          </>
        }
        subtitle="A day predicted before it began. Stand at midnight on a real historical London trial date with seven days of measured household electricity behind you and twenty-four hours ahead."
        heroVariant="landing"
        actions={
          <>
            <Link to={labHref} className="btn btn-brass">
              <UiIcon name="play" size={14} />
              <span>Begin the Replay →</span>
            </Link>
            <Link to="/engineering" className="btn">
              Explore Data Pipeline
            </Link>
            <a href="#explore-platform" className="btn">
              Explore Workspaces
            </a>
            <Link to="/methods" className="btn">
              Read Methodology
            </Link>
          </>
        }
      />

      <div className="midnight-scale-pill" aria-label="Documented trial scale" style={{ marginBottom: "1.5rem" }}>
        <UiIcon name="bolt" size={20} tone="gold" />
        <span className="midnight-scale-number">
          {meta ? <AnimatedCounter value={meta.evidence_counts.audited_raw_half_hour_rows} /> : "—"}
        </span>
        <span>
          audited raw half-hour readings across{" "}
          <strong>{meta ? meta.evidence_counts.valid_households_in_diagnostics.toLocaleString() : "—"}</strong>{" "}
          participating London trial households →{" "}
          <strong>{meta ? meta.evidence_counts.defined_hourly_labels.toLocaleString() : "—"}</strong> hourly panel
          labels
        </span>
      </div>

      {/* Live Synchronized Blind Replay Preview */}
      <Reveal>
        <section className="card midnight-preview-box" style={{ marginBottom: "1.5rem" }}>
          <div className="chart-header-row">
            <div className="section-heading-row">
              <UiIcon name="chart_bars" size={18} />
              <strong>
                Historical Midnight Replay · {defaultOrigin ? formatRecordedDate(defaultOrigin) : "Loading origin…"}
              </strong>{" "}
              <span className="badge badge-gold">Blind · Actuals Hidden</span>
            </div>
            <span className="field-hint mono">
              origin={defaultOrigin ?? "…"} · method=xgboost · clock=assumed_gmt
            </span>
          </div>

          {metaError && <ErrorBanner error={metaError} onRetry={retryMeta} context="Release catalog" />}
          {previewError && (
            <ErrorBanner
              error={previewError}
              onRetry={() => setPreviewRetry((n) => n + 1)}
              context="Default replay preview"
            />
          )}

          {(metaLoading || previewLoading) && !preview && (
            <div className="skeleton-chart" aria-label="Loading default midnight replay preview" />
          )}

          {preview && (
            <>
              <ForecastReplayChart
                origin={preview.origin}
                unit={preview.unit}
                history={preview.history}
                series={[
                  {
                    method_id: preview.method_id,
                    isPrimary: true,
                    points: preview.points
                  }
                ]}
                revealed={false}
                compact
              />
              <p className="field-hint" style={{ margin: "0.35rem 0 0" }}>
                Default origin selected strictly by data completeness (earliest eligible origin with complete 168h
                history, primary XGBoost forecast, and verified local XAI — independent of error). Unit:{" "}
                <strong>{preview.unit}</strong>. Participating trial households only; not total London city grid demand.
              </p>
            </>
          )}
        </section>
      </Reveal>

      {/* Direct Explore Platform Grid (Unbordered section wrapper — zero nested cards) */}
      <section id="explore-platform" className="hl-section" aria-labelledby="explore-platform-heading">
        <div className="chart-header-row">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <div className="editorial-eyebrow-row" style={{ marginBottom: "0.25rem" }}>
              <span className="editorial-eyebrow-rule" aria-hidden="true" />
              <span className="editorial-eyebrow">Eight Analytical Workspaces</span>
            </div>
            <div className="section-heading-row">
              <UiIcon name="layers" size={20} />
              <h2 id="explore-platform-heading">Explore the Platform</h2>
            </div>
          </div>
          <span className="badge badge-ok">
            {meta ? `${meta.available_origins.length} origins · 7 primary methods · synthetic=false` : "Release mode"}
          </span>
        </div>
        <p className="page-subtitle">
          Move freely into any workspace without mandatory onboarding. URL parameters preserve exact dates, filters,
          and scientific identities.
        </p>
        <div className="workspace-grid">
          {WORKSPACE_CARDS.map((card) => (
            <Link key={card.to} to={card.to} className="workspace-card">
              <div className="workspace-card-head">
                <UiIcon name={card.icon} size={22} />
                <span className="workspace-card-index">{card.index}</span>
              </div>
              <div className="workspace-card-title">{card.title} →</div>
              <p className="workspace-card-desc">{card.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Pipeline Transformation Story */}
      <section className="card card-accent-left" aria-labelledby="pipeline-story-heading">
        <div className="chart-header-row">
          <div className="section-heading-row">
            <UiIcon name="pipeline" size={20} />
            <h2 id="pipeline-story-heading">From Half-Hour Meter Readings to Hourly Panel Demand</h2>
          </div>
          <span className="badge badge-gold">Target: avg_kwh_per_complete_home</span>
        </div>
        <p className="page-subtitle">
          A participating household contributes in a recorded hour if and only if both half-hour readings are valid.
          Incomplete hours stay out of both numerator and denominator, and zero qualifying homes yields{" "}
          <span className="mono">null</span> rather than an imputed label.
        </p>
        <div className="two-col-grid" style={{ marginTop: "0.9rem" }}>
          <div className="notice" style={{ marginBottom: 0 }}>
            <strong>Illustrative Teaching Example (not raw household telemetry):</strong>
            <br />
            Home A logs <span className="mono">0.20 + 0.30 = 0.50 kWh</span> (both half-hours valid → included). Home B
            logs only one reading <span className="mono">0.25 kWh</span> (incomplete → excluded from numerator and
            denominator). Resulting hour target: <span className="mono">0.50 / 1 = 0.50 kWh per complete home-hour</span>.
          </div>
          <div className="notice" style={{ marginBottom: 0 }}>
            <strong>Verified Pipeline Lineage:</strong>
            <br />
            168 raw CSV blocks → Bronze → Silver (115,453 exact intra-file duplicates removed; 0 conflicting keys) →
            Gold <span className="mono">BASE</span> (19,864 contiguous hours; 1 terminal null preserved) → Retrospective
            ERA5 weather <span className="mono">ENRICH</span> (blocked from predictive models).
            <div style={{ marginTop: "0.55rem" }}>
              <Link to="/engineering" className="link-inline">
                Inspect all 6 pipeline stages &amp; feature dictionary →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Platform Preview Selector */}
      <section className="card" aria-labelledby="preview-selector-heading">
        <h2 id="preview-selector-heading">Inside the Platform</h2>
        <div className="tabs-row" role="tablist" aria-label="Platform capability preview">
          {(
            [
              ["forecast", "Forecast Replay"],
              ["analytics", "Energy Analytics"],
              ["xai", "Explainable AI"]
            ] as Array<[PreviewTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activePreviewTab === id}
              className="tab-btn"
              onClick={() => setActivePreviewTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {activePreviewTab === "forecast" && (
          <div>
            <p>
              Replay any of the <strong>392 eligible midnight origins</strong> (150 CV F1–F5, 62 validation, 180 test)
              across all <strong>4 trained families</strong> (XGBoost, SARIMAX, Ridge, ARIMA) and{" "}
              <strong>3 optional deterministic benchmarks</strong> (Weekly, Yesterday, Four-Week). Reveal observed usage
              only when you choose.
            </p>
            <div className="cta-row">
              <Link to={labHref} className="btn btn-brass">
                Launch Forecast Lab →
              </Link>
            </div>
          </div>
        )}

        {activePreviewTab === "analytics" && (
          <div>
            <p>
              Explore the complete 5-tab historical EDA suite built on verified <span className="mono">Y4</span> tables:
              monthly/daily demand trends, seasonal and weekday × hour heatmaps with side inspection, five observational
              ERA5 weather fields (raw vs. calendar-residual), household coverage stability, and autocorrelation
              diagnostics.
            </p>
            <div className="cta-row">
              <Link to="/analytics" className="btn btn-primary">
                Open Energy Analytics →
              </Link>
            </div>
          </div>
        )}

        {activePreviewTab === "xai" && (
          <div>
            <p>
              Every one of the <strong>37,632 primary trained forecast points</strong> is backed by a verified,
              blind-safe local explanation reconciled within strict protocol tolerances (≤ 1e−6 ARIMA/SARIMAX/Ridge; ≤
              1e−5 XGBoost), alongside deterministic lag-rule breakdowns for benchmarks and model-specific global
              summaries.
            </p>
            <div className="cta-row">
              <Link
                to={
                  defaultOrigin
                    ? `/xai?scope=local&method_id=xgboost&origin=${encodeURIComponent(defaultOrigin)}&h=20`
                    : "/xai"
                }
                className="btn btn-primary"
              >
                Open Explainable AI →
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Scoped Scientific Evidence & Final Actions (Unbordered section wrapper — zero nested cards) */}
      {headline && (
        <section className="hl-section" aria-labelledby="scoped-evidence-heading">
          <div className="chart-header-row">
            <div className="section-heading-row">
              <UiIcon name="trophy" size={20} />
              <h2 id="scoped-evidence-heading">Scoped Historical Evaluation Evidence (A4.final)</h2>
            </div>
            <span className="badge badge-warn">V1-Exposed Historical Test Window</span>
          </div>

          <div className="notice notice-warn" role="note">
            <strong>Mandatory Scope Disclosure:</strong> {meta?.exposure_note} Results measure historical trial-panel
            performance on 4,320 hours (<span className="mono">[2013-09-01, 2014-02-28)</span>) and do not generalize
            automatically to unseen future years or citywide grid demand.
          </div>

          <div className="kpi-grid">
            <div className="kpi-card" style={{ borderTopColor: "var(--accent-blue)" }}>
              <div className="kpi-label">Validation-Selected Trained Model</div>
              <div className="kpi-value mono">
                {xgbHeadline ? `${formatFixed(xgbHeadline.mae, 6)} MAE` : "—"}
              </div>
              <div className="kpi-note">
                {METHOD_LABELS[headline.best_trained]} ({xgbHeadline?.config_id}) · 4,320 test hours
              </div>
            </div>

            <div className="kpi-card" style={{ borderTopColor: "var(--benchmark-neutral)" }}>
              <div className="kpi-label">Validation-Selected Benchmark</div>
              <div className="kpi-value mono">
                {weeklyHeadline ? `${formatFixed(weeklyHeadline.mae, 6)} MAE` : "—"}
              </div>
              <div className="kpi-note">
                {METHOD_LABELS[headline.best_benchmark]} · {headline.xgboost_vs_weekly_mae_reduction_pct.toFixed(2)}%
                lower MAE for XGBoost
              </div>
            </div>

            {headline.paired_bootstrap_7d && (
              <div className="kpi-card" style={{ borderTopColor: "var(--accent-mint)" }}>
                <div className="kpi-label">Paired Daily MAE Delta (7d Block Bootstrap)</div>
                <div className="kpi-value mono">
                  [{formatFixed(headline.paired_bootstrap_7d.interval_low, 6)},{" "}
                  {formatFixed(headline.paired_bootstrap_7d.interval_high, 6)}]
                </div>
                <div className="kpi-note">
                  XGBoost minus Weekly across 180 paired days (2,000 replicates; not an hourly forecast band)
                </div>
              </div>
            )}
          </div>

          <div className="cta-row">
            <Link to="/models" className="btn btn-brass">
              Inspect Model Performance &amp; Export CSV →
            </Link>
            <Link to="/methods" className="btn">
              Read Methodology &amp; Governance
            </Link>
            <a
              href="https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting"
              target="_blank"
              rel="noreferrer"
              className="btn"
            >
              View GitHub Repository ↗
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
