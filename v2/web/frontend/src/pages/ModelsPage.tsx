import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ApiClientError,
  buildComparisonExportUrl,
  fetchCases,
  fetchComparison,
  fetchExperiments
} from "../api/client";
import { EmptyState, ErrorBanner, LoadingPanel } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import { EditorialPageHeader } from "../components/WestminsterBrand";
import { useRelease } from "../context/ReleaseContext";
import {
  CasesData,
  ComparisonData,
  ExperimentsData,
  MethodId,
  Phase,
  ScoreRow
} from "../types/api";
import {
  BAR_METRIC_SPECS,
  BarMetricKey,
  computeBarGeometry,
  computeMetricScale,
  PERF_METHOD_LABELS,
  PrimaryMethodMetricsBundle,
  rankBundlesForMetric
} from "../utils/modelPerformanceScale";
import {
  ALL_METHOD_LIST,
  formatFixed,
  formatSigned,
  isBenchmarkMethod,
  METHOD_COLORS,
  PHASE_LABELS
} from "../utils/time";

type PerfTab = "scores" | "cases" | "experiments";

const SLICES = [
  "all",
  "horizon",
  "weekday",
  "month",
  "season",
  "evening",
  "demand_band",
  "coverage_band",
  "weekday_horizon"
];
const METRICS = ["mae", "rmse", "bias", "r2", "skill", "peak_hour_abs_error", "paired_mae_delta"];

const METRIC_LABELS: Record<string, string> = {
  mae: "MAE",
  rmse: "RMSE",
  mse: "MSE",
  r2: "R²",
  bias: "Bias",
  skill: "Skill vs. Ref",
  peak_hour_abs_error: "Peak Hour Abs Error",
  paired_mae_delta: "Paired MAE Delta"
};

function formatMetricLabel(metricKey: string): string {
  return METRIC_LABELS[metricKey.toLowerCase()] ?? metricKey.toUpperCase();
}

function formatTickValue(metric: BarMetricKey, val: number, digits: number): string {
  if (Math.abs(val) < 1e-12) return metric === "r2" ? "0.00" : "0";
  if (metric === "bias" || (metric === "r2" && val < 0)) {
    return formatSigned(val, digits);
  }
  return val.toFixed(digits);
}

export function ModelsPage() {
  const { meta } = useRelease();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get("tab") as PerfTab | null;
  const activeTab: PerfTab =
    rawTab && ["scores", "cases", "experiments"].includes(rawTab) ? rawTab : "scores";

  // --- Hybrid A + C: Interactive Multi-Metric Bars state ---
  const [barPhase, setBarPhase] = useState<Phase>("test");
  const [barMetric, setBarMetric] = useState<BarMetricKey>("mae");
  const [barRows, setBarRows] = useState<ScoreRow[]>([]);
  const [barLoading, setBarLoading] = useState(false);
  const [barError, setBarError] = useState<ApiClientError | null>(null);
  const [barRetry, setBarRetry] = useState(0);
  const [selectedBarMethod, setSelectedBarMethod] = useState<MethodId>("xgboost");

  // --- Tab 1: Detailed Score Table filters & cursor stack ---
  const [phase, setPhase] = useState<Phase | "">((searchParams.get("phase") as Phase) || "test");
  const [foldId, setFoldId] = useState<string>(searchParams.get("fold_id") ?? "none");
  const [role, setRole] = useState<string>(searchParams.get("role") ?? "");
  const [metric, setMetric] = useState<string>(searchParams.get("metric") ?? "mae");
  const [slice, setSlice] = useState<string>(searchParams.get("slice") ?? "all");
  const [sliceValue, setSliceValue] = useState<string>(searchParams.get("slice_value") ?? "");
  const [refId, setRefId] = useState<string>(searchParams.get("ref_id") ?? "none");
  const [selectedMethods, setSelectedMethods] = useState<MethodId[]>([]);

  const [cursorStack, setCursorStack] = useState<Array<string | undefined>>([undefined]);
  const [scoresData, setScoresData] = useState<ComparisonData | null>(null);
  const [scoresLoading, setScoresLoading] = useState(false);
  const [scoresError, setScoresError] = useState<ApiClientError | null>(null);
  const [scoresRetry, setScoresRetry] = useState(0);

  // --- Tab 2: Representative Cases ---
  const [casesData, setCasesData] = useState<CasesData | null>(null);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<ApiClientError | null>(null);
  const [caseReasonFilter, setCaseReasonFilter] = useState<string>("");

  // --- Tab 3: Experiments & Selection ---
  const [expMethod, setExpMethod] = useState<MethodId | "">("");
  const [expPhase, setExpPhase] = useState<Phase | "">("");
  const [expEligible, setExpEligible] = useState<"" | "true" | "false">("");
  const [expCursorStack, setExpCursorStack] = useState<Array<string | undefined>>([undefined]);
  const [expData, setExpData] = useState<ExperimentsData | null>(null);
  const [expLoading, setExpLoading] = useState(false);
  const [expError, setExpError] = useState<ApiClientError | null>(null);

  const currentCursor = cursorStack[cursorStack.length - 1];
  const currentExpCursor = expCursorStack[expCursorStack.length - 1];

  const resetScorePagination = () => setCursorStack([undefined]);
  const resetExpPagination = () => setExpCursorStack([undefined]);

  const setTab = (next: PerfTab) => {
    const p = new URLSearchParams(searchParams);
    p.set("tab", next);
    setSearchParams(p, { replace: true });
  };

  // Fetch all overall metrics for the 7 primary methods in the active comparison phase
  useEffect(() => {
    if (activeTab !== "scores") return;
    const controller = new AbortController();
    let cancelled = false;
    setBarLoading(true);
    setBarError(null);

    fetchComparison(
      {
        phase: barPhase,
        fold_id: barPhase === "cv" ? "all" : "none",
        slice: "all",
        ref_id: "none",
        limit: 200
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setBarRows(env.data.rows);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setBarRows([]);
        setBarError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setBarLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTab, barPhase, barRetry]);

  // Load detailed paginated Score Table
  useEffect(() => {
    if (activeTab !== "scores") return;
    const controller = new AbortController();
    let cancelled = false;
    setScoresLoading(true);
    setScoresError(null);

    fetchComparison(
      {
        phase: phase || undefined,
        fold_id: foldId || undefined,
        role: role || undefined,
        metric: metric || undefined,
        slice: slice || undefined,
        slice_value: sliceValue.trim() || undefined,
        ref_id: refId || undefined,
        methods: selectedMethods.length > 0 ? selectedMethods : undefined,
        cursor: currentCursor,
        limit: 50
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setScoresData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setScoresData(null);
        setScoresError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setScoresLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTab, phase, foldId, role, metric, slice, sliceValue, refId, selectedMethods, currentCursor, scoresRetry]);

  // Load Representative Cases tab
  useEffect(() => {
    if (activeTab !== "cases") return;
    const controller = new AbortController();
    let cancelled = false;
    setCasesLoading(true);
    setCasesError(null);

    fetchCases({ reason: caseReasonFilter || undefined }, controller.signal)
      .then((env) => {
        if (!cancelled) setCasesData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setCasesData(null);
        setCasesError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setCasesLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTab, caseReasonFilter]);

  // Load Experiments tab
  useEffect(() => {
    if (activeTab !== "experiments") return;
    const controller = new AbortController();
    let cancelled = false;
    setExpLoading(true);
    setExpError(null);

    fetchExperiments(
      {
        method_id: expMethod || undefined,
        phase: expPhase || undefined,
        eligible: expEligible === "" ? undefined : expEligible === "true",
        cursor: currentExpCursor,
        limit: 50
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setExpData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setExpData(null);
        setExpError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setExpLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTab, expMethod, expPhase, expEligible, currentExpCursor]);

  const exportUrl = useMemo(
    () =>
      buildComparisonExportUrl({
        phase: phase || undefined,
        fold_id: foldId || undefined,
        role: role || undefined,
        metric: metric || undefined,
        slice: slice || undefined,
        slice_value: sliceValue.trim() || undefined,
        ref_id: refId || undefined,
        methods: selectedMethods.length > 0 ? selectedMethods : undefined
      }),
    [phase, foldId, role, metric, slice, sliceValue, refId, selectedMethods]
  );

  // Assemble clean per-method bundles for all 7 canonical primary methods
  const primaryMethodBundles = useMemo<PrimaryMethodMetricsBundle[]>(() => {
    const primaryConfigs: Partial<Record<MethodId, string>> = meta?.primary_configs ?? {};
    const byMethod = new Map<MethodId, PrimaryMethodMetricsBundle>();

    for (const r of barRows) {
      const expectedCfg = primaryConfigs[r.method_id];
      if (expectedCfg && r.config_id !== expectedCfg) continue;
      if (!expectedCfg && r.role !== "finalist" && r.role !== "benchmark" && r.role !== "candidate") continue;

      let entry = byMethod.get(r.method_id);
      if (!entry) {
        entry = {
          method_id: r.method_id,
          config_id: r.config_id,
          role: r.role,
          mae: null,
          rmse: null,
          mse: null,
          r2: null,
          bias: null
        };
        byMethod.set(r.method_id, entry);
      }

      if (r.metric === "mae" && r.value !== null) entry.mae = r.value;
      else if (r.metric === "rmse" && r.value !== null) {
        entry.rmse = r.value;
        if (entry.mse === null) entry.mse = r.value * r.value;
      } else if (r.metric === "mse" && r.value !== null) entry.mse = r.value;
      else if (r.metric === "r2" && r.value !== null) entry.r2 = r.value;
      else if (r.metric === "bias" && r.value !== null) entry.bias = r.value;
    }

    return Array.from(byMethod.values());
  }, [barRows, meta?.primary_configs]);

  const activeBarSpec = BAR_METRIC_SPECS.find((s) => s.key === barMetric) ?? BAR_METRIC_SPECS[0];

  const rankedBars = useMemo(
    () => rankBundlesForMetric(primaryMethodBundles, barMetric),
    [primaryMethodBundles, barMetric]
  );

  const metricScale = useMemo(
    () => computeMetricScale(barMetric, rankedBars.map((r) => r.value)),
    [barMetric, rankedBars]
  );

  const selectedBundle =
    primaryMethodBundles.find((b) => b.method_id === selectedBarMethod) ?? rankedBars[0]?.bundle ?? null;

  // Authoritative final-test scientific highlights (strictly from live release /api/meta)
  const headline = meta?.headline_metrics;
  const xgbHeadline = headline?.methods.find((m) => m.method_id === "xgboost");
  const weeklyHeadline = headline?.methods.find((m) => m.method_id === "weekly");
  const activeLeader = rankedBars[0] ?? null;

  return (
    <div>
      <EditorialPageHeader
        compact
        heroVariant="models"
        eyebrow="Model Evaluation · Scoped Benchmarks & Selection"
        title={
          <>
            Model <em>Performance</em>
          </>
        }
        subtitle="Compare all seven primary forecasting methods on a shared, truthful scale across MAE, RMSE, MSE, R², and signed Bias, audit representative test cases, and inspect the frozen 160-fit experiment ledger."
        rightSlot={
          <span className="hero-pill hero-pill-gold">
            <UiIcon name="trophy" size={14} />
            <span>7 Primary Methods · {PHASE_LABELS[barPhase] ?? barPhase}</span>
          </span>
        }
      />

      {/* Restrained inline disclosure strip */}
      <div className="perf-disclosure-strip" role="note">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.55rem" }}>
          <UiIcon name="info" size={17} />
          <span>
            <strong>Previously Exposed Final Test (V1):</strong>{" "}
            {meta?.exposure_note ??
              "The final historical test period [2013-09-01T00:00:00, 2014-02-28T00:00:00) was previously exposed in V1 and is not a genuinely unseen test set."}
          </span>
        </span>
        <Link to="/methods" className="link-inline">
          Protocol &amp; selection rules →
        </Link>
      </div>

      {/* Editorial Tabs with SVG Icons */}
      <div className="perf-tablist" role="tablist" aria-label="Model performance views">
        {(
          [
            ["scores", "Multi-Metric Comparison & Scores", "chart_bars"],
            ["cases", "Representative Cases (5)", "layers"],
            ["experiments", "Experiments & Selection (160 Fits)", "flask"]
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className="perf-tab-btn"
            onClick={() => setTab(id)}
            style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}
          >
            <UiIcon name={icon} size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: HYBRID A + C — HIGHLIGHTS + MULTI-METRIC BARS + TABLE      */}
      {/* ================================================================= */}
      {activeTab === "scores" && (
        <>
          {/* Hybrid C: Authoritative Scientific Highlights Band (Explicitly Scoped) */}
          <section className="perf-highlights" aria-label="Scientific evaluation highlights">
            <div className="perf-highlight-item">
              <div className="perf-highlight-kicker">
                <span>XGBoost Final-Test MAE</span>
                <span className="perf-scope-tag">Exposed Final Test · Fixed Ref</span>
              </div>
              <div className="perf-highlight-figure">
                <span className="perf-highlight-num perf-highlight-num-blue">
                  {xgbHeadline ? formatFixed(xgbHeadline.mae, 6) : "—"}
                </span>
                <span className="perf-highlight-unit">kWh / home-hr</span>
              </div>
              <p className="perf-highlight-note">
                Validation-selected finalist (<span className="mono">{xgbHeadline?.config_id ?? "…"}</span>) on{" "}
                {xgbHeadline ? `${xgbHeadline.n_days}d / ${xgbHeadline.n_hours.toLocaleString()}h` : "4,320h"} previously
                exposed final test.
              </p>
            </div>

            <div className="perf-highlight-item">
              <div className="perf-highlight-kicker">
                <span>Gain vs. Weekly Naïve</span>
                <span className="perf-scope-tag">Exposed Final Test · Fixed Ref</span>
              </div>
              <div className="perf-highlight-figure">
                <span className="perf-highlight-num perf-highlight-num-gold">
                  {headline ? `${headline.xgboost_vs_weekly_mae_reduction_pct.toFixed(2)}%` : "—"}
                </span>
                <span className="perf-highlight-unit">lower MAE</span>
              </div>
              <p className="perf-highlight-note">
                {xgbHeadline && weeklyHeadline ? (
                  <>
                    XGBoost <span className="mono">{formatFixed(xgbHeadline.mae, 6)}</span> vs. Weekly Naïve{" "}
                    <span className="mono">{formatFixed(weeklyHeadline.mae, 6)}</span>
                    {headline?.paired_bootstrap_7d
                      ? ` · 7d CI [${formatFixed(headline.paired_bootstrap_7d.interval_low, 6)}, ${formatFixed(
                          headline.paired_bootstrap_7d.interval_high,
                          6
                        )}]`
                      : ""}
                    .
                  </>
                ) : (
                  "Comparing frozen finalist against validation-selected benchmark."
                )}
              </p>
            </div>

            <div className="perf-highlight-item">
              <div className="perf-highlight-kicker">
                <span>Active Chart Leader</span>
                <span className="perf-scope-tag">
                  {PHASE_LABELS[barPhase] ?? barPhase} · {activeBarSpec.label}
                </span>
              </div>
              <div className="perf-highlight-figure">
                <span
                  className="perf-highlight-num"
                  style={{
                    color: activeLeader ? METHOD_COLORS[activeLeader.bundle.method_id] : "var(--text-primary)"
                  }}
                >
                  {activeLeader
                    ? barMetric === "bias"
                      ? formatSigned(activeLeader.value, 6)
                      : formatFixed(activeLeader.value, 6)
                    : "—"}
                </span>
                <span className="perf-highlight-unit">
                  {activeLeader ? PERF_METHOD_LABELS[activeLeader.bundle.method_id] : "Loading…"}
                </span>
              </div>
              <p className="perf-highlight-note">
                {activeBarSpec.directionLabel} ({activeBarSpec.unit}). Fixed final-test highlights left remain scoped to
                the exposed test window.
              </p>
            </div>
          </section>

          {/* Hybrid A: Open Royal Editorial Comparison Stage */}
          <section className="perf-stage" aria-labelledby="mmb-heading">
            <div className="perf-stage-head">
              <div>
                <h2 id="mmb-heading" className="perf-stage-title">
                  Primary Method Comparison · {PHASE_LABELS[barPhase] ?? barPhase} · {activeBarSpec.label}
                </h2>
                <p className="perf-stage-sub">{activeBarSpec.note}</p>
              </div>

              <div className="eda-segmented" role="group" aria-label="Multi-metric chart phase">
                {(
                  [
                    ["test", "Exposed Test"],
                    ["validation", "Validation"],
                    ["cv", "Pooled CV"]
                  ] as Array<[Phase, string]>
                ).map(([p, label]) => (
                  <button
                    key={p}
                    type="button"
                    className="eda-seg-btn"
                    aria-pressed={barPhase === p}
                    onClick={() => {
                      setBarPhase(p);
                      setPhase(p);
                      setFoldId(p === "cv" ? "all" : "none");
                      resetScorePagination();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mmb-metric-bar">
              <div className="mmb-metric-pills" role="group" aria-label="Select comparison metric">
                {BAR_METRIC_SPECS.map((spec) => (
                  <button
                    key={spec.key}
                    type="button"
                    className="mmb-metric-btn"
                    aria-pressed={barMetric === spec.key}
                    onClick={() => {
                      setBarMetric(spec.key);
                      if (spec.key !== "mse") {
                        setMetric(spec.key);
                        setRefId("none");
                        resetScorePagination();
                      }
                    }}
                  >
                    {spec.label}
                  </button>
                ))}
              </div>

              <span className="mmb-direction-note">
                <strong>{activeBarSpec.label}</strong> ({activeBarSpec.unit}) · {activeBarSpec.directionLabel}
              </span>
            </div>

            {barError && (
              <ErrorBanner
                error={barError}
                onRetry={() => setBarRetry((n) => n + 1)}
                context="Primary method multi-metric comparison"
              />
            )}

            {barLoading && <LoadingPanel label={`Loading ${activeBarSpec.label} comparison across primary methods…`} />}

            {!barLoading && rankedBars.length > 0 && (
              <>
                {/* Shared Numerical Scale Header aligned cleanly above the 7 bars */}
                <div className="mmb-scale-header" aria-hidden="true">
                  <span>#</span>
                  <span>Model · Configuration</span>
                  <div className="mmb-scale-ruler">
                    {metricScale.ticks.map((tk, idx) => {
                      const isFirst = idx === 0;
                      const isLast = idx === metricScale.ticks.length - 1;
                      const cls = [
                        "mmb-scale-tick",
                        isFirst ? "mmb-scale-tick-first" : "",
                        isLast ? "mmb-scale-tick-last" : "",
                        tk.isZero && metricScale.mode === "diverging" ? "mmb-scale-tick-zero" : ""
                      ]
                        .filter(Boolean)
                        .join(" ");
                      return (
                        <span key={idx} className={cls} style={{ left: `${tk.pct}%` }}>
                          {formatTickValue(barMetric, tk.value, activeBarSpec.tickDigits)}
                        </span>
                      );
                    })}
                  </div>
                  <span style={{ textAlign: "right" }}>{activeBarSpec.label}</span>
                </div>

                {/* All 7 Primary Method Bars on One Shared, Truthful Numerical Scale */}
                <div
                  className="mmb-list"
                  role="list"
                  aria-label={`Ranked ${activeBarSpec.label} bars for ${rankedBars.length} primary methods`}
                >
                  {rankedBars.map(({ bundle, value }, idx) => {
                    const isSelected = selectedBundle?.method_id === bundle.method_id;
                    const isBest = idx === 0;
                    const isBench = isBenchmarkMethod(bundle.method_id);
                    const color = METHOD_COLORS[bundle.method_id];
                    const geom = computeBarGeometry(value, metricScale);
                    const isDiverging = metricScale.mode === "diverging";
                    const formattedVal =
                      barMetric === "bias" || (barMetric === "r2" && value < 0)
                        ? formatSigned(value, 6)
                        : formatFixed(value, 6);

                    return (
                      <button
                        key={bundle.method_id}
                        type="button"
                        role="listitem"
                        className={`mmb-row${isSelected ? " mmb-row-selected" : ""}${isBest ? " mmb-row-best" : ""}${isBench ? " mmb-row-benchmark" : ""}`}
                        aria-pressed={isSelected}
                        data-method-id={bundle.method_id}
                        onClick={() => setSelectedBarMethod(bundle.method_id)}
                      >
                        <span className="mmb-rank">{idx + 1}</span>

                        <span className="mmb-model-meta">
                          <span className="mmb-model-name">
                            <span
                              className="mmb-model-dot"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            {PERF_METHOD_LABELS[bundle.method_id]}
                            {isBest && <span className="mmb-leader-tag">Best {activeBarSpec.label}</span>}
                            {isBench && <span className="mmb-bench-tag">Benchmark</span>}
                          </span>
                          <span className="mmb-model-sub">{bundle.config_id}</span>
                        </span>

                        <div
                          className={isDiverging ? "mmb-diverging-track" : "mmb-track"}
                          title={`${PERF_METHOD_LABELS[bundle.method_id]} · ${activeBarSpec.label} = ${formattedVal} ${activeBarSpec.unit}`}
                        >
                          {metricScale.ticks.map((tk, tIdx) => (
                            <div
                              key={tIdx}
                              className="mmb-gridline"
                              style={{ left: `${tk.pct}%` }}
                              aria-hidden="true"
                            />
                          ))}
                          {isDiverging && (
                            <div
                              className="mmb-zero-axis"
                              style={{ left: `${metricScale.zeroPct}%` }}
                              aria-hidden="true"
                            />
                          )}
                          <div
                            className={isDiverging ? "mmb-diverging-fill" : "mmb-bar-fill"}
                            data-bar-direction={geom.direction}
                            style={{
                              left: `${geom.leftPct.toFixed(3)}%`,
                              width: `${geom.widthPct.toFixed(3)}%`,
                              backgroundColor: color
                            }}
                          />
                        </div>

                        <span className="mmb-val-col">
                          {formattedVal}
                          <span className="mmb-val-unit">{activeBarSpec.unit}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Scale Provenance & Signed-Axis Guide */}
                <div className="mmb-axis-footer">
                  <span>
                    Shared linear scale across all {rankedBars.length} primary methods (zero truncation; ARIMA retained
                    at true scale).
                  </span>
                  {metricScale.mode === "diverging" && (
                    <span>
                      <strong style={{ color: "var(--accent-gold)" }}>| 0.000</strong>{" "}
                      {barMetric === "bias"
                        ? "Left (−) under-predicts · Right (+) over-predicts · Closest to 0 ranks #1"
                        : "Left (−) below constant mean baseline · Right (+) explained variance"}
                    </span>
                  )}
                </div>

                {/* Integrated Selected Model Summary Strip (Synchronized with Bar Click) */}
                {selectedBundle && (
                  <div
                    className="perf-selected-band"
                    style={{ borderLeftColor: METHOD_COLORS[selectedBundle.method_id] }}
                    aria-label="Selected model summary"
                  >
                    <div className="perf-selected-top">
                      <div>
                        <span className="inspector-badge">
                          Selected Model Summary · {PHASE_LABELS[barPhase] ?? barPhase}
                        </span>
                        <h3 className="perf-selected-title">
                          <span
                            className="mmb-model-dot"
                            style={{
                              backgroundColor: METHOD_COLORS[selectedBundle.method_id],
                              marginRight: "0.48rem",
                              verticalAlign: "middle"
                            }}
                            aria-hidden="true"
                          />
                          {PERF_METHOD_LABELS[selectedBundle.method_id]}{" "}
                          <span className="mono field-hint">({selectedBundle.config_id})</span>
                        </h3>
                      </div>

                      <div className="chip-row">
                        <Link
                          to={`/forecast?method_id=${encodeURIComponent(selectedBundle.method_id)}`}
                          className="btn btn-brass btn-sm"
                        >
                          Replay in Forecast Lab →
                        </Link>
                      </div>
                    </div>

                    <div className="perf-selected-metrics">
                      {(
                        [
                          ["mae", "MAE", formatFixed(selectedBundle.mae, 6), "kWh / home-hr · lower better"],
                          ["rmse", "RMSE", formatFixed(selectedBundle.rmse, 6), "kWh / home-hr · lower better"],
                          ["mse", "MSE", formatFixed(selectedBundle.mse, 6), "(kWh / home-hr)² · lower better"],
                          ["r2", "R²", formatFixed(selectedBundle.r2, 6), "variance explained · higher better"],
                          ["bias", "Bias", formatSigned(selectedBundle.bias, 6), "kWh / home-hr · pred − actual"]
                        ] as Array<[BarMetricKey, string, string, string]>
                      ).map(([mKey, mLabel, mVal, mUnit]) => (
                        <div
                          key={mKey}
                          className={`perf-selected-stat${
                            barMetric === mKey ? " perf-selected-stat-active" : ""
                          }`}
                        >
                          <span className="perf-selected-stat-label">{mLabel}</span>
                          <span className="perf-selected-stat-val">{mVal}</span>
                          <span className="perf-selected-stat-unit">{mUnit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Detailed Score Table Filters & Full CSV Export */}
          <section className="card" aria-label="Score table filters">
            <div className="chart-header-row">
              <h2>Detailed Score Table &amp; Slice Explorer</h2>
              <a href={exportUrl} download="hindcast-london-comparison.csv" className="btn btn-primary btn-sm">
                Export Filtered CSV (All Pages) ↓
              </a>
            </div>
            <div className="lab-controls-grid">
              <div className="field-group">
                <label htmlFor="cmp-phase">Phase</label>
                <select
                  id="cmp-phase"
                  value={phase}
                  onChange={(e) => {
                    const nextP = e.target.value as Phase | "";
                    setPhase(nextP);
                    setFoldId(nextP === "cv" ? "all" : nextP === "" ? "" : "none");
                    resetScorePagination();
                  }}
                >
                  <option value="">All phases</option>
                  <option value="test">Exposed Final Test (180d / 4,320h)</option>
                  <option value="validation">Validation (62d / 1,488h)</option>
                  <option value="cv">Cross-Validation (F1–F5)</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="cmp-fold">Fold ID</label>
                <select
                  id="cmp-fold"
                  value={foldId}
                  onChange={(e) => {
                    setFoldId(e.target.value);
                    resetScorePagination();
                  }}
                >
                  <option value="">All folds</option>
                  <option value="none">none (val / test)</option>
                  <option value="all">all (pooled CV)</option>
                  {["F1", "F2", "F3", "F4", "F5"].map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="cmp-metric">Metric</label>
                <select
                  id="cmp-metric"
                  value={metric}
                  onChange={(e) => {
                    const nextM = e.target.value;
                    setMetric(nextM);
                    if (nextM === "skill" || nextM === "paired_mae_delta") {
                      setRefId("weekly");
                    } else if (refId !== "none" && refId !== "") {
                      setRefId("none");
                    }
                    resetScorePagination();
                  }}
                >
                  <option value="">All metrics</option>
                  {METRICS.map((m) => (
                    <option key={m} value={m}>
                      {formatMetricLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="cmp-slice">Slice</label>
                <select
                  id="cmp-slice"
                  value={slice}
                  onChange={(e) => {
                    setSlice(e.target.value);
                    setSliceValue("");
                    resetScorePagination();
                  }}
                >
                  <option value="">All slices</option>
                  {SLICES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="cmp-role">Role (Primary vs. Controls)</label>
                <select
                  id="cmp-role"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    resetScorePagination();
                  }}
                >
                  <option value="">All roles</option>
                  <option value="finalist">finalist (primary trained, val/test)</option>
                  <option value="benchmark">benchmark (primary rules)</option>
                  <option value="candidate">candidate (CV &amp; ablations)</option>
                  <option value="default">default (experimental control)</option>
                  <option value="reference">reference (historical control)</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="cmp-ref">Reference (ref_id)</label>
                <select
                  id="cmp-ref"
                  value={refId}
                  onChange={(e) => {
                    setRefId(e.target.value);
                    resetScorePagination();
                  }}
                >
                  <option value="">Any ref_id</option>
                  <option value="none">none (standalone metrics)</option>
                  <option value="weekly">weekly</option>
                  <option value="yesterday">yesterday</option>
                  <option value="four_week">four_week</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: "0.75rem" }}>
              <span className="field-label">Filter Methods (leave empty for all 7)</span>
              <div className="chip-row" style={{ marginTop: "0.35rem" }}>
                {ALL_METHOD_LIST.map((m) => {
                  const pressed = selectedMethods.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      className="toggle-chip"
                      aria-pressed={pressed}
                      onClick={() => {
                        setSelectedMethods((prev) =>
                          prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
                        );
                        resetScorePagination();
                      }}
                    >
                      <span
                        className="mmb-model-dot"
                        style={{ backgroundColor: METHOD_COLORS[m] }}
                        aria-hidden="true"
                      />
                      {PERF_METHOD_LABELS[m]}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setPhase("test");
                    setFoldId("none");
                    setRole("");
                    setMetric("mae");
                    setSlice("all");
                    setSliceValue("");
                    setRefId("none");
                    setSelectedMethods([]);
                    resetScorePagination();
                  }}
                >
                  Reset defaults
                </button>
              </div>
            </div>
          </section>

          {scoresError && (
            <ErrorBanner
              error={scoresError}
              onRetry={() => setScoresRetry((n) => n + 1)}
              context="Model comparison scores"
            />
          )}

          {scoresLoading && <LoadingPanel label="Loading comparison scores…" />}

          {!scoresLoading && scoresData && scoresData.status === "empty" && (
            <EmptyState
              title="No comparison score rows match the active filters."
              reason={scoresData.reason}
              onReset={() => {
                setPhase("test");
                setFoldId("none");
                setRole("");
                setMetric("mae");
                setSlice("all");
                setSliceValue("");
                setRefId("none");
                setSelectedMethods([]);
                resetScorePagination();
              }}
            />
          )}

          {!scoresLoading && scoresData && scoresData.rows.length > 0 && (
            <section className="card" aria-label="Comparison score table">
              <div className="chart-header-row">
                <h2>
                  Score Table ({scoresData.total_rows?.toLocaleString() ?? scoresData.rows.length} matching rows)
                </h2>
                <span className="field-hint">
                  Page {cursorStack.length} · Showing {scoresData.rows.length} rows · <span className="mono">—</span>{" "}
                  denotes undefined/null statistic
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Phase / Fold</th>
                      <th>Method</th>
                      <th>Config</th>
                      <th>Role</th>
                      <th>Ref</th>
                      <th>Slice</th>
                      <th>Metric</th>
                      <th>Value</th>
                      <th>95% Bootstrap CI</th>
                      <th>Support</th>
                      <th>Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scoresData.rows.map((r, idx) => (
                      <tr
                        key={`${r.phase}-${r.fold_id}-${r.method_id}-${r.config_id}-${r.ref_id}-${r.slice}-${r.slice_value}-${r.metric}-${idx}`}
                        className={selectedBundle?.method_id === r.method_id ? "row-highlighted" : undefined}
                      >
                        <td className="mono">
                          {r.phase}/{r.fold_id}
                        </td>
                        <td>
                          <span
                            className="mmb-model-dot"
                            style={{
                              backgroundColor: METHOD_COLORS[r.method_id],
                              marginRight: "0.45rem",
                              verticalAlign: "middle"
                            }}
                            aria-hidden="true"
                          />
                          <strong>{PERF_METHOD_LABELS[r.method_id]}</strong>
                        </td>
                        <td className="mono">{r.config_id}</td>
                        <td>
                          <span
                            className={
                              r.role === "finalist"
                                ? "badge badge-ok"
                                : r.role === "default" || r.role === "reference"
                                  ? "badge badge-warn"
                                  : "badge"
                            }
                          >
                            {r.role}
                          </span>
                        </td>
                        <td className="mono">{r.ref_id}</td>
                        <td className="mono">
                          {r.slice}={r.slice_value}
                        </td>
                        <td>{formatMetricLabel(r.metric)}</td>
                        <td className="mono">
                          {r.metric === "bias" ? formatSigned(r.value, 6) : formatFixed(r.value, 6)}
                        </td>
                        <td className="mono">
                          {r.interval_low !== null && r.interval_high !== null
                            ? `[${formatFixed(r.interval_low, 6)}, ${formatFixed(r.interval_high, 6)}]`
                            : "—"}
                        </td>
                        <td>
                          {r.n_days}d / {r.n_hours.toLocaleString()}h
                        </td>
                        <td>{r.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pagination-bar">
                <span className="field-hint">
                  CSV export includes all {scoresData.total_rows?.toLocaleString() ?? scoresData.rows.length} filtered
                  rows with full unrounded precision.
                </span>
                <div className="chip-row">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={cursorStack.length <= 1}
                    onClick={() => setCursorStack((s) => s.slice(0, -1))}
                  >
                    ← Previous page
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!scoresData.next_cursor}
                    onClick={() => {
                      if (scoresData.next_cursor) setCursorStack((s) => [...s, scoresData.next_cursor!]);
                    }}
                  >
                    Next page →
                  </button>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* TAB 2: REPRESENTATIVE CASES (OUTCOME-SELECTED)                    */}
      {/* ================================================================= */}
      {activeTab === "cases" && (
        <section className="card" aria-labelledby="cases-heading">
          <div className="chart-header-row">
            <h2 id="cases-heading">Representative Test Cases (Outcome-Selected)</h2>
            <div className="field-group" style={{ minWidth: "200px" }}>
              <label htmlFor="cases-reason-filter">Filter by Selection Reason</label>
              <select
                id="cases-reason-filter"
                value={caseReasonFilter}
                onChange={(e) => setCaseReasonFilter(e.target.value)}
              >
                <option value="">All 5 categories</option>
                <option value="typical">typical (P50 MAE)</option>
                <option value="high_error">high_error (P90 MAE)</option>
                <option value="low_error">low_error (P10 MAE)</option>
                <option value="trained_win">trained_win (largest XGB gain)</option>
                <option value="benchmark_win">benchmark_win (largest Weekly win)</option>
              </select>
            </div>
          </div>

          <div className="notice notice-warn" role="note">
            <strong>Retrospective Case Selection:</strong>{" "}
            {casesData?.retrospective_note ??
              "Cases are outcome-selected retrospective test dates comparing the frozen finalist against the weekly benchmark; they are illustrative diagnostic cases, not a random sample."}
          </div>

          {casesError && <ErrorBanner error={casesError} context="Representative cases" />}
          {casesLoading && <LoadingPanel label="Loading representative test cases…" />}

          {!casesLoading && casesData && casesData.rows.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category (reason)</th>
                    <th>Trained Model</th>
                    <th>Day MAE</th>
                    <th>Reference ({casesData.rows[0].ref_id}) MAE</th>
                    <th>Delta (Model − Ref)</th>
                    <th>Hours</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {casesData.rows.map((c) => {
                    const delta = c.day_mae - c.ref_mae;
                    const replayQs = new URLSearchParams({
                      origin: c.replay_link.origin,
                      method_id: c.replay_link.method_id,
                      compare: c.replay_link.benchmark_id,
                      from_case: "1",
                      case_reason: c.reason
                    });
                    return (
                      <tr key={`${c.date}-${c.reason}`}>
                        <td className="mono">
                          <strong>{c.date}</strong>
                        </td>
                        <td>
                          <span className="badge badge-warn">{c.reason}</span>
                        </td>
                        <td>{PERF_METHOD_LABELS[c.method_id]}</td>
                        <td className="mono">{formatFixed(c.day_mae, 6)}</td>
                        <td className="mono">{formatFixed(c.ref_mae, 6)}</td>
                        <td className={delta < 0 ? "mono sign-pos" : "mono sign-neg"}>{formatSigned(delta, 6)}</td>
                        <td>{c.n_hours}</td>
                        <td>
                          <Link to={`/forecast?${replayQs.toString()}`} className="btn btn-sm btn-brass">
                            Replay (Retrospective) →
                          </Link>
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

      {/* ================================================================= */}
      {/* TAB 3: EXPERIMENTS, SELECTION RATIONALE & MODEL BUNDLES           */}
      {/* ================================================================= */}
      {activeTab === "experiments" && (
        <>
          {expError && <ErrorBanner error={expError} context="Experiments ledger" />}
          {expLoading && !expData && <LoadingPanel label="Loading experiment ledgers & selection rationale…" />}

          {expData && (
            <>
              <section className="card" aria-labelledby="sel-rationale-heading">
                <div className="chart-header-row">
                  <h2 id="sel-rationale-heading">Frozen Pretest Selection Rationale (A4.freeze)</h2>
                  <span className="badge badge-ok">
                    status={expData.selection_summary.status} · {expData.selection_summary.decision_date}
                  </span>
                </div>
                <p className="field-hint">
                  Selection SHA-256: <span className="mono">{expData.selection_summary.frozen_selection_sha256}</span>{" "}
                  · Validation winners:{" "}
                  <strong>best_trained={PERF_METHOD_LABELS[expData.selection_summary.best_trained]}</strong>,{" "}
                  <strong>best_benchmark={PERF_METHOD_LABELS[expData.selection_summary.best_benchmark]}</strong>
                </p>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Family</th>
                        <th>CV Winner (1% Rule)</th>
                        <th>Min CV Mean MAE</th>
                        <th>Within 1% Candidates</th>
                        <th>Excluded / Failed Configs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(expData.selection_summary.chosen_cv).map(([fam, info]) => (
                        <tr key={fam}>
                          <td>
                            <strong>{fam.toUpperCase()}</strong>
                          </td>
                          <td className="mono">{info.winner}</td>
                          <td className="mono">{formatFixed(info.min_mean_fold_mae, 6)}</td>
                          <td className="mono" style={{ whiteSpace: "normal" }}>
                            {info.within_1pct.join(", ")}
                          </td>
                          <td className="mono" style={{ whiteSpace: "normal" }}>
                            {Object.entries(info.excluded)
                              .map(([cfg, folds]) => `${cfg} (${folds.join("/")})`)
                              .join("; ") || "None"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="card" aria-labelledby="fits-ledger-heading">
                <div className="chart-header-row">
                  <h2 id="fits-ledger-heading">
                    Complete Fit &amp; Metric Ledger ({expData.total_rows} matching fits)
                  </h2>
                  <span className="field-hint">Non-convergent &amp; blocked fits are preserved honestly</span>
                </div>

                <div className="lab-controls-grid" style={{ marginBottom: "0.85rem" }}>
                  <div className="field-group">
                    <label htmlFor="exp-method">Method</label>
                    <select
                      id="exp-method"
                      value={expMethod}
                      onChange={(e) => {
                        setExpMethod(e.target.value as MethodId | "");
                        resetExpPagination();
                      }}
                    >
                      <option value="">All trained methods</option>
                      {["xgboost", "sarimax", "ridge", "arima"].map((m) => (
                        <option key={m} value={m}>
                          {m.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="exp-phase">Phase</label>
                    <select
                      id="exp-phase"
                      value={expPhase}
                      onChange={(e) => {
                        setExpPhase(e.target.value as Phase | "");
                        resetExpPagination();
                      }}
                    >
                      <option value="">All phases</option>
                      <option value="cv">cv</option>
                      <option value="validation">validation</option>
                      <option value="test">test</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="exp-eligible">Eligibility</label>
                    <select
                      id="exp-eligible"
                      value={expEligible}
                      onChange={(e) => {
                        setExpEligible(e.target.value as "" | "true" | "false");
                        resetExpPagination();
                      }}
                    >
                      <option value="">All fits (eligible &amp; ineligible)</option>
                      <option value="true">Eligible only</option>
                      <option value="false">Ineligible / Failed / Blocked only</option>
                    </select>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Phase / Fold</th>
                        <th>Method</th>
                        <th>Config</th>
                        <th>Role</th>
                        <th>Converged</th>
                        <th>Eligible</th>
                        <th>n_train</th>
                        <th>MAE</th>
                        <th>Reason / Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expData.rows.map((row) => (
                        <tr key={row.fit_id}>
                          <td className="mono">
                            {row.phase}/{row.fold_id}
                          </td>
                          <td>{PERF_METHOD_LABELS[row.method_id]}</td>
                          <td className="mono">{row.config_id}</td>
                          <td>
                            <span className={row.eligible ? "badge badge-ok" : "badge badge-blocked"}>{row.role}</span>
                          </td>
                          <td className="mono">
                            {row.converged === null ? "—" : String(row.converged)}
                          </td>
                          <td className="mono">{String(row.eligible)}</td>
                          <td>{row.n_train.toLocaleString()}</td>
                          <td className="mono">{formatFixed(row.metrics?.mae, 6)}</td>
                          <td style={{ whiteSpace: "normal", minWidth: "220px" }}>{row.reason ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="pagination-bar">
                  <span className="field-hint">
                    Page {expCursorStack.length} · Showing {expData.rows.length} of {expData.total_rows} fits
                  </span>
                  <div className="chip-row">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={expCursorStack.length <= 1}
                      onClick={() => setExpCursorStack((s) => s.slice(0, -1))}
                    >
                      ← Previous page
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!expData.next_cursor}
                      onClick={() => {
                        if (expData.next_cursor) setExpCursorStack((s) => [...s, expData.next_cursor!]);
                      }}
                    >
                      Next page →
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
