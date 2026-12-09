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
  ALL_METHOD_LIST,
  formatFixed,
  formatSigned,
  METHOD_COLORS,
  METHOD_LABELS,
  PHASE_LABELS
} from "../utils/time";

type PerfTab = "scores" | "heatmap" | "cases" | "experiments";

const WEEKDAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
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

export function ModelsPage() {
  const { meta } = useRelease();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get("tab") as PerfTab | null;
  const activeTab: PerfTab =
    rawTab && ["scores", "heatmap", "cases", "experiments"].includes(rawTab) ? rawTab : "scores";

  // --- Tab 1: Scores filters & cursor stack ---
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

  // --- Tab 2: Weekday x Horizon heatmap ---
  const [hmPhase, setHmPhase] = useState<Phase>("test");
  const [hmMethod, setHmMethod] = useState<MethodId>("xgboost");
  const [hmMetric, setHmMetric] = useState<string>("mae");
  const [hmRows, setHmRows] = useState<ScoreRow[]>([]);
  const [hmLoading, setHmLoading] = useState(false);
  const [hmError, setHmError] = useState<ApiClientError | null>(null);
  const [hmSelected, setHmSelected] = useState<ScoreRow | null>(null);

  // --- Tab 3: Representative Cases ---
  const [casesData, setCasesData] = useState<CasesData | null>(null);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<ApiClientError | null>(null);
  const [caseReasonFilter, setCaseReasonFilter] = useState<string>("");

  // --- Tab 4: Experiments & Selection ---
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

  // Load Scores tab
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

  // Load Weekday x Horizon Heatmap tab
  useEffect(() => {
    if (activeTab !== "heatmap") return;
    const controller = new AbortController();
    let cancelled = false;
    setHmLoading(true);
    setHmError(null);
    setHmSelected(null);

    fetchComparison(
      {
        phase: hmPhase,
        fold_id: hmPhase === "cv" ? "all" : "none",
        methods: [hmMethod],
        role:
          hmMethod === "weekly" || hmMethod === "yesterday" || hmMethod === "four_week"
            ? "benchmark"
            : hmPhase === "cv"
              ? "candidate"
              : "finalist",
        config_id: meta?.primary_configs?.[hmMethod],
        ref_id: "none",
        slice: "weekday_horizon",
        metric: hmMetric,
        limit: 200
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) {
          setHmRows(env.data.rows);
          if (env.data.rows.length > 0) setHmSelected(env.data.rows[0]);
        }
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setHmRows([]);
        setHmError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setHmLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTab, hmPhase, hmMethod, hmMetric, meta?.primary_configs]);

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

  // Build lookup for weekday_horizon heatmap (handles formats like "Fri/1", "Mon_h01", "Mon|1", "Monday_1")
  const heatmapGrid = useMemo(() => {
    const map = new Map<string, ScoreRow>();
    const vals: number[] = [];
    for (const r of hmRows) {
      const m = r.slice_value.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*[_|\-:/ ]+h?0?(\d{1,2})$/i);
      if (m) {
        const day = m[1].slice(0, 3);
        const dayNorm = day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
        const hr = Number(m[2]);
        map.set(`${dayNorm}|${hr}`, r);
        if (r.value !== null && Number.isFinite(r.value)) vals.push(r.value);
      }
    }
    const min = vals.length > 0 ? Math.min(...vals) : 0;
    const max = vals.length > 0 ? Math.max(...vals) : 1;
    return { map, min, max };
  }, [hmRows]);

  const primaryMethodScores = useMemo(() => {
    if (!scoresData || slice !== "all" || !metric) return [];
    const primarySet = new Set(Object.values(meta?.primary_configs ?? {}));
    return scoresData.rows
      .filter((r) => primarySet.has(r.config_id) && r.value !== null)
      .sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
  }, [scoresData, slice, metric, meta?.primary_configs]);

  return (
    <div>
      <div className="page-header">
        <h1>Model Performance &amp; Experiment Evidence</h1>
        <p className="page-subtitle">
          Compare all 7 primary configurations separately from experimental controls across CV folds, validation, and
          exposed final test. Export exact filtered CSV tables across all pages.
        </p>
      </div>

      <div className="notice notice-warn" role="note">
        <strong>V1 Final-Test Exposure Disclosure:</strong>{" "}
        {meta?.exposure_note ??
          "The final historical test period [2013-09-01T00:00:00, 2014-02-28T00:00:00) was previously exposed in V1. It is not a genuinely unseen test set."}{" "}
        <Link to="/methods">Inspect evaluation protocol &amp; selection rules →</Link>
      </div>

      <div className="tabs-row" role="tablist" aria-label="Model performance views">
        {(
          [
            ["scores", "Scores & CSV Export"],
            ["heatmap", "Weekday × Horizon Heatmap"],
            ["cases", "Representative Cases (5)"],
            ["experiments", "Experiments & Selection (160 Fits)"]
          ] as Array<[PerfTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className="tab-btn"
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: SCORES & CSV EXPORT                                        */}
      {/* ================================================================= */}
      {activeTab === "scores" && (
        <>
          <section className="card" aria-label="Score filters">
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
                <label htmlFor="cmp-ref">Reference (`ref_id`)</label>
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
                      {METHOD_LABELS[m]}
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
                <a href={exportUrl} download="hindcast-london-comparison.csv" className="btn btn-primary btn-sm">
                  Export Filtered CSV (All Pages) ↓
                </a>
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

          {/* Visual Bar Comparison when viewing slice=all */}
          {!scoresLoading && primaryMethodScores.length > 0 && (
            <section className="card" aria-label="Primary method score comparison chart">
              <h2>
                Primary Method Comparison · {phase ? PHASE_LABELS[phase] ?? phase : "All Phases"} ·{" "}
                {formatMetricLabel(metric)}
              </h2>
              <div className="chart-wrap">
                {(() => {
                  const maxAbs = Math.max(...primaryMethodScores.map((r) => Math.abs(r.value ?? 0)), 0.001);
                  const rowH = 34;
                  const W = 740;
                  const H = primaryMethodScores.length * rowH + 24;
                  const labelW = 190;
                  const barMaxW = W - labelW - 110;
                  const metricDisplay = formatMetricLabel(metric);
                  return (
                    <svg
                      className="chart-svg"
                      viewBox={`0 0 ${W} ${H}`}
                      role="img"
                      aria-label={`Bar chart of ${metricDisplay} across primary methods`}
                    >
                      {primaryMethodScores.map((r, idx) => {
                        const y = 12 + idx * rowH;
                        const w = Math.max(2, (Math.abs(r.value ?? 0) / maxAbs) * barMaxW);
                        return (
                          <g key={`${r.method_id}-${r.config_id}-${r.fold_id}`}>
                            <title>{`${METHOD_LABELS[r.method_id]}: ${metricDisplay} = ${formatFixed(r.value, 6)}`}</title>
                            <text x={labelW - 10} y={y + 18} textAnchor="end" fontSize="12" fill="#0f172a" fontWeight="600">
                              {METHOD_LABELS[r.method_id]}
                            </text>
                            <rect
                              x={labelW}
                              y={y + 5}
                              width={w}
                              height={18}
                              rx={3}
                              fill={METHOD_COLORS[r.method_id]}
                            />
                            <text x={labelW + w + 8} y={y + 18} fontSize="12" fill="#0f172a">
                              {formatFixed(r.value, 6)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </section>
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
                      <tr key={`${r.phase}-${r.fold_id}-${r.method_id}-${r.config_id}-${r.ref_id}-${r.slice}-${r.slice_value}-${r.metric}-${idx}`}>
                        <td className="mono">
                          {r.phase}/{r.fold_id}
                        </td>
                        <td>
                          <strong>{METHOD_LABELS[r.method_id]}</strong>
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
                        <td className="mono">{formatFixed(r.value, 6)}</td>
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
      {/* TAB 2: WEEKDAY x HORIZON ERROR HEATMAP                            */}
      {/* ================================================================= */}
      {activeTab === "heatmap" && (
        <section className="card" aria-labelledby="hm-heading">
          <div className="chart-header-row">
            <h2 id="hm-heading">Weekday × Horizon Error Heatmap (7 × 24)</h2>
            <span className="badge">slice=weekday_horizon</span>
          </div>

          <div className="lab-controls-grid" style={{ marginBottom: "0.9rem" }}>
            <div className="field-group">
              <label htmlFor="hm-phase">Phase</label>
              <select id="hm-phase" value={hmPhase} onChange={(e) => setHmPhase(e.target.value as Phase)}>
                <option value="test">Exposed Final Test (180d)</option>
                <option value="validation">Validation (62d)</option>
                <option value="cv">Pooled CV (150d)</option>
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="hm-method">Primary Method</label>
              <select id="hm-method" value={hmMethod} onChange={(e) => setHmMethod(e.target.value as MethodId)}>
                {ALL_METHOD_LIST.map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="hm-metric">Error Metric</label>
              <select id="hm-metric" value={hmMetric} onChange={(e) => setHmMetric(e.target.value)}>
                <option value="mae">MAE</option>
                <option value="rmse">RMSE</option>
                <option value="bias">Bias (pred − actual)</option>
              </select>
            </div>
          </div>

          {hmError && <ErrorBanner error={hmError} context="Weekday × horizon heatmap" />}
          {hmLoading && <LoadingPanel label="Loading 7 × 24 error heatmap…" />}

          {!hmLoading && hmRows.length === 0 && !hmError && (
            <EmptyState title="No weekday × horizon cells returned for this selection." />
          )}

          {!hmLoading && hmRows.length > 0 && (
            <>
              {hmSelected && (
                <div className="notice" style={{ marginBottom: "0.75rem" }}>
                  <strong>Selected Cell:</strong> <span className="mono">{hmSelected.slice_value}</span> ·{" "}
                  <strong>{formatMetricLabel(hmSelected.metric)}</strong> ={" "}
                  <strong>{formatFixed(hmSelected.value, 6)}</strong> {hmSelected.unit} ({hmSelected.n_days}d /{" "}
                  {hmSelected.n_hours}h)
                </div>
              )}

              <div className="chart-wrap">
                {(() => {
                  const cellW = 28;
                  const cellH = 26;
                  const left = 52;
                  const top = 26;
                  const W = left + 24 * cellW + 16;
                  const H = top + 7 * cellH + 16;
                  const span = Math.max(heatmapGrid.max - heatmapGrid.min, 1e-9);
                  const hmMetricLabel = formatMetricLabel(hmMetric);
                  const fillFor = (v: number | null) => {
                    if (v === null) return "#e2e8f0";
                    if (hmMetric === "bias") {
                      const norm = Math.max(-1, Math.min(1, v / Math.max(Math.abs(heatmapGrid.min), Math.abs(heatmapGrid.max), 1e-6)));
                      return norm >= 0
                        ? `rgba(141, 69, 58, ${0.15 + 0.75 * norm})`
                        : `rgba(34, 88, 133, ${0.15 + 0.75 * Math.abs(norm)})`;
                    }
                    const t = (v - heatmapGrid.min) / span;
                    return `rgba(34, 88, 133, ${0.12 + 0.82 * t})`;
                  };

                  return (
                    <svg
                      className="chart-svg"
                      viewBox={`0 0 ${W} ${H}`}
                      role="img"
                      aria-label={`7 by 24 ${hmMetricLabel} heatmap for ${METHOD_LABELS[hmMethod]} in ${PHASE_LABELS[hmPhase] ?? hmPhase}`}
                    >
                      {Array.from({ length: 24 }, (_, idx) => (
                        <text
                          key={idx}
                          x={left + idx * cellW + cellW / 2}
                          y={16}
                          textAnchor="middle"
                          fontSize="10"
                          fill="#475569"
                        >
                          {String(idx).padStart(2, "0")}
                        </text>
                      ))}
                      {WEEKDAY_ORDER.map((day, dIdx) => (
                        <g key={day}>
                          <text x={left - 8} y={top + dIdx * cellH + 17} textAnchor="end" fontSize="11" fill="#0f172a" fontWeight="600">
                            {day}
                          </text>
                          {Array.from({ length: 24 }, (_, hIdx) => {
                            const row = heatmapGrid.map.get(`${day}|${hIdx + 1}`);
                            const isSel = hmSelected && row && hmSelected.slice_value === row.slice_value;
                            return (
                              <rect
                                key={`${day}-${hIdx}`}
                                role={row ? "button" : undefined}
                                tabIndex={row ? 0 : undefined}
                                aria-label={
                                  row
                                    ? `${day} hour ${hIdx + 1}: ${hmMetricLabel} ${formatFixed(row.value, 5)}`
                                    : `${day} hour ${hIdx + 1}: no data`
                                }
                                x={left + hIdx * cellW + 1}
                                y={top + dIdx * cellH + 1}
                                width={cellW - 2}
                                height={cellH - 2}
                                rx={3}
                                fill={fillFor(row?.value ?? null)}
                                stroke={isSel ? "#102831" : "#ffffff"}
                                strokeWidth={isSel ? 2 : 0.8}
                                style={{ cursor: row ? "pointer" : "default" }}
                                onClick={() => row && setHmSelected(row)}
                                onKeyDown={(e) => {
                                  if (row && (e.key === "Enter" || e.key === " ")) {
                                    e.preventDefault();
                                    setHmSelected(row);
                                  }
                                }}
                              >
                                <title>
                                  {row
                                    ? `${day} h=${hIdx + 1}: ${hmMetricLabel}=${formatFixed(row.value, 5)} (${row.n_hours}h)`
                                    : `${day} h=${hIdx + 1}: no data`}
                                </title>
                              </rect>
                            );
                          })}
                        </g>
                      ))}
                    </svg>
                  );
                })()}
              </div>

              <details style={{ marginTop: "0.5rem" }}>
                <summary className="btn btn-sm">View tabular heatmap data ({hmRows.length} cells)</summary>
                <div className="table-wrap" style={{ marginTop: "0.6rem" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Slice Value</th>
                        <th>{formatMetricLabel(hmMetric)}</th>
                        <th>n_days</th>
                        <th>n_hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hmRows.map((r) => (
                        <tr key={r.slice_value}>
                          <td className="mono">{r.slice_value}</td>
                          <td className="mono">{formatFixed(r.value, 6)}</td>
                          <td>{r.n_days}</td>
                          <td>{r.n_hours}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 3: REPRESENTATIVE CASES (OUTCOME-SELECTED)                    */}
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
                    <th>Category (`reason`)</th>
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
                        <td>{METHOD_LABELS[c.method_id]}</td>
                        <td className="mono">{formatFixed(c.day_mae, 6)}</td>
                        <td className="mono">{formatFixed(c.ref_mae, 6)}</td>
                        <td className={delta < 0 ? "mono sign-pos" : "mono sign-neg"}>{formatSigned(delta, 6)}</td>
                        <td>{c.n_hours}</td>
                        <td>
                          <Link to={`/forecast?${replayQs.toString()}`} className="btn btn-sm btn-primary">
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
      {/* TAB 4: EXPERIMENTS, SELECTION RATIONALE & MODEL BUNDLES           */}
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
                  <strong>best_trained={METHOD_LABELS[expData.selection_summary.best_trained]}</strong>,{" "}
                  <strong>best_benchmark={METHOD_LABELS[expData.selection_summary.best_benchmark]}</strong>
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
                          <td>{METHOD_LABELS[row.method_id]}</td>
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
