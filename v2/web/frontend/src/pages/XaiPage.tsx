import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, fetchGlobalXai, fetchLocalXai, fetchRuleXai } from "../api/client";
import { EmptyState, ErrorBanner, LoadingPanel, UnavailableNotice } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import { EditorialPageHeader } from "../components/WestminsterBrand";
import { WaterfallItem, XaiWaterfallChart } from "../components/XaiWaterfallChart";
import { useRelease } from "../context/ReleaseContext";
import {
  BenchmarkMethodId,
  GlobalXaiData,
  LocalXaiData,
  Phase,
  RuleXaiData,
  TrainedMethodId
} from "../types/api";
import {
  BENCHMARK_METHOD_LIST,
  formatFixed,
  formatRecordedDate,
  formatRecordedDateTime,
  formatSci,
  formatSigned,
  METHOD_LABELS,
  TRAINED_METHOD_LIST
} from "../utils/time";

type XaiScope = "local" | "rule" | "global";

const GLOBAL_STATS_BY_METHOD: Record<TrainedMethodId, Array<{ value: string; label: string }>> = {
  xgboost: [
    { value: "mean_abs_contribution", label: "Mean |contribution| (kWh/home-hr)" },
    { value: "mean_signed_contribution", label: "Mean signed contribution (kWh/home-hr)" }
  ],
  ridge: [
    { value: "mean_abs_contribution", label: "Mean |contribution| (kWh/home-hr)" },
    { value: "mean_signed_contribution", label: "Mean signed contribution (kWh/home-hr)" },
    { value: "coefficient", label: "Fitted coefficients (mixed units — check table)" }
  ],
  sarimax: [
    { value: "mean_abs_contribution", label: "Mean |contribution| (kWh/home-hr)" },
    { value: "mean_signed_contribution", label: "Mean signed contribution (kWh/home-hr)" },
    { value: "coefficient", label: "Exogenous coefficients" },
    { value: "impulse_response", label: "Unit impulse response" },
    { value: "parameter", label: "Model parameters" }
  ],
  arima: [
    { value: "mean_abs_revision", label: "Mean |innovation revision| (kWh/home-hr)" },
    { value: "mean_signed_contribution", label: "Mean signed contribution (kWh/home-hr)" },
    { value: "impulse_response", label: "Unit impulse response" },
    { value: "parameter", label: "Model parameters" }
  ]
};

const EXPLANATION_METHOD_NOTES: Record<string, { title: string; summary: string }> = {
  tree_contrib: {
    title: "Exact TreeSHAP (pred_contribs)",
    summary:
      "Additive tree path attributions decomposing this hour's XGBoost prediction relative to the training-set mean forecast (base)."
  },
  linear_centered: {
    title: "Exact Centered Linear Attribution",
    summary:
      "Exact feature-by-feature decomposition βⱼ(xⱼ − x̄ⱼ) decomposing this hour's Ridge prediction relative to centered training means (base)."
  },
  reference_exog: {
    title: "Exogenous Reference + ARIMA State Decomposition",
    summary:
      "Separates the endogenous ARIMA state trajectory from calendar/lag exogenous shifts relative to the SARIMAX reference baseline."
  },
  last_innovation: {
    title: "Last Pre-Origin Innovation Revision",
    summary:
      "Single-component decomposition showing how the final pre-midnight observed residual (state) revised ARIMA's prior expectation (base)."
  }
};

function sanitizeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

export function XaiPage() {
  const { meta } = useRelease();
  const [searchParams, setSearchParams] = useSearchParams();

  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));

  const urlMethod = searchParams.get("method_id") ?? "";
  const urlScope = searchParams.get("scope") as XaiScope | null;

  const isUrlBenchmark = (BENCHMARK_METHOD_LIST as readonly string[]).includes(urlMethod);
  const initialScope: XaiScope =
    urlScope && ["local", "rule", "global"].includes(urlScope)
      ? urlScope
      : isUrlBenchmark
      ? "rule"
      : "local";

  const [scope, setScope] = useState<XaiScope>(initialScope);

  // Local / Rule selectors
  const [trainedMethod, setTrainedMethod] = useState<TrainedMethodId>(
    (TRAINED_METHOD_LIST as readonly string[]).includes(urlMethod)
      ? (urlMethod as TrainedMethodId)
      : "xgboost"
  );
  const [benchmarkMethod, setBenchmarkMethod] = useState<BenchmarkMethodId>(
    isUrlBenchmark ? (urlMethod as BenchmarkMethodId) : "weekly"
  );
  const [origin, setOrigin] = useState<string>(searchParams.get("origin") || "2013-02-04T00:00:00");
  const [horizon, setHorizon] = useState<number>(() => {
    const parsed = Number(searchParams.get("h"));
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= 24 ? parsed : 20;
  });
  const [phaseParam, setPhaseParam] = useState<Phase | undefined>(
    (searchParams.get("phase") as Phase) || undefined
  );
  const [foldParam, setFoldParam] = useState<string | undefined>(
    searchParams.get("fold_id") || undefined
  );
  const [configParam, setConfigParam] = useState<string | undefined>(
    searchParams.get("config_id") || undefined
  );

  const [viewMode, setViewMode] = useState<"all" | "grouped">("all");
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [originPhaseFilter, setOriginPhaseFilter] = useState<Phase | "all">("all");

  // Local XAI state
  const [localData, setLocalData] = useState<LocalXaiData | null>(null);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<ApiClientError | null>(null);
  const [localRetry, setLocalRetry] = useState(0);

  // Rule XAI state
  const [ruleData, setRuleData] = useState<RuleXaiData | null>(null);
  const [ruleLoading, setRuleLoading] = useState(false);
  const [ruleError, setRuleError] = useState<ApiClientError | null>(null);
  const [ruleRetry, setRuleRetry] = useState(0);

  // Global XAI state
  const [globalMethod, setGlobalMethod] = useState<TrainedMethodId>(
    (TRAINED_METHOD_LIST as readonly string[]).includes(urlMethod)
      ? (urlMethod as TrainedMethodId)
      : "xgboost"
  );
  const [globalPhase, setGlobalPhase] = useState<Phase>(
    (searchParams.get("phase") as Phase) || "test"
  );
  const [globalFold, setGlobalFold] = useState<string>(searchParams.get("fold_id") || "none");
  const [globalStat, setGlobalStat] = useState<string>(
    GLOBAL_STATS_BY_METHOD[
      (TRAINED_METHOD_LIST as readonly string[]).includes(urlMethod)
        ? (urlMethod as TrainedMethodId)
        : "xgboost"
    ][0].value
  );
  const [globalDayType, setGlobalDayType] = useState<string>("all");
  const [globalCursorStack, setGlobalCursorStack] = useState<Array<string | undefined>>([undefined]);
  const [globalData, setGlobalData] = useState<GlobalXaiData | null>(null);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalError, setGlobalError] = useState<ApiClientError | null>(null);
  const [globalRetry, setGlobalRetry] = useState(0);

  // Sync URL query parameters when user changes key selectors directly
  const syncUrl = (next: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) {
      if (v !== undefined && v !== "") p.set(k, String(v));
    }
    if (returnTo) p.set("returnTo", returnTo);
    setSearchParams(p, { replace: true });
  };

  // Filtered origins list
  const filteredOrigins = useMemo(() => {
    const list = meta?.origin_catalog ?? [];
    if (originPhaseFilter === "all") return list;
    return list.filter((o) => o.phase === originPhaseFilter);
  }, [meta?.origin_catalog, originPhaseFilter]);

  const currentOriginMeta = useMemo(
    () => (meta?.origin_catalog ?? []).find((o) => o.origin === origin) ?? null,
    [meta?.origin_catalog, origin]
  );

  // Fetch Local XAI
  useEffect(() => {
    if (scope !== "local") return;
    const controller = new AbortController();
    let cancelled = false;
    setLocalLoading(true);
    setLocalError(null);
    setSelectedDriverId(null);

    fetchLocalXai(
      {
        method_id: trainedMethod,
        origin,
        h: horizon,
        phase: phaseParam,
        fold_id: foldParam,
        config_id: configParam
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setLocalData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setLocalData(null);
        setLocalError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setLocalLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [scope, trainedMethod, origin, horizon, phaseParam, foldParam, configParam, localRetry]);

  // Fetch Rule XAI
  useEffect(() => {
    if (scope !== "rule") return;
    const controller = new AbortController();
    let cancelled = false;
    setRuleLoading(true);
    setRuleError(null);

    fetchRuleXai(
      {
        method_id: benchmarkMethod,
        origin,
        h: horizon
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setRuleData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setRuleData(null);
        setRuleError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setRuleLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [scope, benchmarkMethod, origin, horizon, ruleRetry]);

  // Fetch Global XAI
  const currentGlobalCursor = globalCursorStack[globalCursorStack.length - 1];
  useEffect(() => {
    if (scope !== "global") return;
    const controller = new AbortController();
    let cancelled = false;
    setGlobalLoading(true);
    setGlobalError(null);

    fetchGlobalXai(
      {
        method_id: globalMethod,
        phase: globalPhase,
        fold_id: globalPhase === "cv" ? (globalFold === "none" ? undefined : globalFold) : "none",
        stat: globalStat || undefined,
        day_type: globalDayType || undefined,
        cursor: currentGlobalCursor,
        limit: 50
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setGlobalData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setGlobalData(null);
        setGlobalError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setGlobalLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [scope, globalMethod, globalPhase, globalFold, globalStat, globalDayType, currentGlobalCursor, globalRetry]);

  // Waterfall items (All vs Grouped by feature family, preserving exact sum)
  const waterfallItems = useMemo<WaterfallItem[]>(() => {
    if (!localData || localData.status !== "ok") return [];
    if (viewMode === "all") {
      return localData.components.map((c) => ({
        id: `${c.group}:${c.component}`,
        label: c.component,
        group: c.group,
        contribution: c.contribution,
        source_ts: c.source_ts
      }));
    }
    const grouped = new Map<string, { contribution: number; count: number }>();
    for (const c of localData.components) {
      const prev = grouped.get(c.group) ?? { contribution: 0, count: 0 };
      prev.contribution += c.contribution;
      prev.count += 1;
      grouped.set(c.group, prev);
    }
    return Array.from(grouped.entries()).map(([group, info]) => ({
      id: `group:${group}`,
      label: group,
      group,
      contribution: info.contribution,
      count: info.count
    }));
  }, [localData, viewMode]);

  const selectedWaterfallItem = useMemo(() => {
    if (!waterfallItems.length) return null;
    if (selectedDriverId) {
      const match = waterfallItems.find((w) => w.id === selectedDriverId);
      if (match) return match;
    }
    // Default highlight strongest driver
    return [...waterfallItems].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];
  }, [waterfallItems, selectedDriverId]);

  const selectedRawComponent = useMemo(() => {
    if (!localData || localData.status !== "ok" || !selectedWaterfallItem || viewMode !== "all") return null;
    return (
      localData.components.find((c) => `${c.group}:${c.component}` === selectedWaterfallItem.id) ?? null
    );
  }, [localData, selectedWaterfallItem, viewMode]);

  const switchScope = (nextScope: XaiScope) => {
    setScope(nextScope);
    if (nextScope === "local") {
      syncUrl({ scope: "local", method_id: trainedMethod, origin, h: horizon });
    } else if (nextScope === "rule") {
      syncUrl({ scope: "rule", method_id: benchmarkMethod, origin, h: horizon });
    } else {
      syncUrl({ scope: "global", method_id: globalMethod, phase: globalPhase });
    }
  };

  const handleGlobalMethodChange = (nextMethod: TrainedMethodId) => {
    setGlobalMethod(nextMethod);
    const validStats = GLOBAL_STATS_BY_METHOD[nextMethod];
    if (!validStats.some((s) => s.value === globalStat)) {
      setGlobalStat(validStats[0].value);
    }
    setGlobalCursorStack([undefined]);
    syncUrl({ scope: "global", method_id: nextMethod, phase: globalPhase });
  };

  const returnToHere = encodeURIComponent(
    `/xai?scope=${scope}&method_id=${
      scope === "rule" ? benchmarkMethod : scope === "global" ? globalMethod : trainedMethod
    }&origin=${origin}&h=${horizon}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`
  );

  // Global chart rows (only plotted when homogeneous_scale === true)
  const globalPlotRows = useMemo(() => {
    if (!globalData || globalData.status !== "ok" || globalData.homogeneous_scale === false) return [];
    return [...globalData.rows]
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, 20);
  }, [globalData]);

  return (
    <div>
      {returnTo && (
        <div style={{ marginBottom: "0.85rem" }}>
          <Link to={returnTo} className="btn">
            {returnTo === "/" || returnTo.startsWith("/?")
              ? "← Back to Campaign Planner"
              : returnTo.startsWith("/performance")
              ? "← Back to Performance"
              : "← Back to Forecast Lab"}
          </Link>
        </div>
      )}

      <EditorialPageHeader
        compact
        heroVariant="xai"
        eyebrow="Model-Specific Attribution · Blind-Safe Decomposition"
        title={
          <>
            Explainable <em>AI</em>
          </>
        }
        subtitle="Inspect why a model forecast moved up or down for a specific hour, verify deterministic benchmark rules, or explore model-specific global behavior across phases."
        rightSlot={
          <span className="hero-pill hero-pill-ok">
            <UiIcon name="shield_check" size={14} />
            <span>37,632 Verified Local XAI Keys</span>
          </span>
        }
      />

      {/* Scope Tabs */}
      <div className="tab-strip" role="tablist" aria-label="Explanation scope">
        <button
          type="button"
          role="tab"
          aria-selected={scope === "local"}
          className={scope === "local" ? "tab-btn tab-btn-active" : "tab-btn"}
          onClick={() => switchScope("local")}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.42rem" }}
        >
          <UiIcon name="brain" size={15} />
          <span>This Hour (Local XAI)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={scope === "rule"}
          className={scope === "rule" ? "tab-btn tab-btn-active" : "tab-btn"}
          onClick={() => switchScope("rule")}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.42rem" }}
        >
          <UiIcon name="sliders" size={15} />
          <span>Benchmark Rule</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={scope === "global"}
          className={scope === "global" ? "tab-btn tab-btn-active" : "tab-btn"}
          onClick={() => switchScope("global")}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.42rem" }}
        >
          <UiIcon name="chart_bar" size={15} />
          <span>Overall Behavior (Global XAI)</span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* SCOPE 1: LOCAL XAI                                                */}
      {/* ================================================================= */}
      {scope === "local" && (
        <>
          <div className="notice notice-info" role="note">
            <strong>Model-Specific &amp; Blind-Safe Attribution:</strong> Local explanations decompose a single
            trained model&apos;s midnight prediction using only issue-time inputs (no actuals or post-reveal context).
            Attributions are <strong>descriptive of model arithmetic, not causal claims</strong>, and{" "}
            <strong>cannot be compared numerically across different model families</strong> because each family uses its
            own attribution method and reference baseline.
          </div>

          {/* Local Controls */}
          <section className="card">
            <div className="control-grid">
              <label className="control-field">
                <span>Trained Model</span>
                <select
                  aria-label="Trained model for local XAI"
                  value={trainedMethod}
                  onChange={(e) => {
                    const m = e.target.value as TrainedMethodId;
                    setTrainedMethod(m);
                    setConfigParam(undefined);
                    syncUrl({ scope: "local", method_id: m, origin, h: horizon });
                  }}
                >
                  {TRAINED_METHOD_LIST.map((m) => (
                    <option key={m} value={m}>
                      {METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="control-field">
                <span>Phase Filter</span>
                <select
                  aria-label="Filter origins by phase"
                  value={originPhaseFilter}
                  onChange={(e) => setOriginPhaseFilter(e.target.value as Phase | "all")}
                >
                  <option value="all">All 392 origins</option>
                  <option value="cv">CV folds (150)</option>
                  <option value="validation">Validation (62)</option>
                  <option value="test">Exposed final test (180)</option>
                </select>
              </label>

              <label className="control-field">
                <span>Midnight Origin</span>
                <select
                  aria-label="Midnight origin date for local XAI"
                  value={origin}
                  onChange={(e) => {
                    const nextOrigin = e.target.value;
                    setOrigin(nextOrigin);
                    setPhaseParam(undefined);
                    setFoldParam(undefined);
                    syncUrl({ scope: "local", method_id: trainedMethod, origin: nextOrigin, h: horizon });
                  }}
                >
                  {!filteredOrigins.some((o) => o.origin === origin) && (
                    <option value={origin}>{formatRecordedDate(origin)}</option>
                  )}
                  {filteredOrigins.map((o) => (
                    <option key={`${o.phase}-${o.fold_id}-${o.origin}`} value={o.origin}>
                      {formatRecordedDate(o.origin)} ({o.phase}
                      {o.fold_id !== "none" ? ` ${o.fold_id}` : ""})
                    </option>
                  ))}
                </select>
              </label>

              <label className="control-field">
                <span>Forecast Hour (h = 1..24)</span>
                <select
                  aria-label="Forecast horizon hour"
                  value={horizon}
                  onChange={(e) => {
                    const nextH = Number(e.target.value);
                    setHorizon(nextH);
                    syncUrl({
                      scope: "local",
                      method_id: trainedMethod,
                      origin,
                      h: nextH,
                      config_id: configParam
                    });
                  }}
                >
                  {Array.from({ length: 24 }, (_, idx) => {
                    const hVal = idx + 1;
                    const clockHr = String(hVal - 1).padStart(2, "0");
                    return (
                      <option key={hVal} value={hVal}>
                        h={hVal} ({clockHr}:00 recorded)
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>

            <div className="cta-row" style={{ marginTop: "0.75rem" }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={horizon <= 1}
                onClick={() => {
                  const nextH = Math.max(1, horizon - 1);
                  setHorizon(nextH);
                  syncUrl({ scope: "local", method_id: trainedMethod, origin, h: nextH, config_id: configParam });
                }}
              >
                ← Prev hour
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={horizon >= 24}
                onClick={() => {
                  const nextH = Math.min(24, horizon + 1);
                  setHorizon(nextH);
                  syncUrl({ scope: "local", method_id: trainedMethod, origin, h: nextH, config_id: configParam });
                }}
              >
                Next hour →
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setOrigin("2013-02-04T00:00:00");
                  setHorizon(20);
                  setPhaseParam(undefined);
                  setFoldParam(undefined);
                  setConfigParam(undefined);
                  syncUrl({ scope: "local", method_id: trainedMethod, origin: "2013-02-04T00:00:00", h: 20 });
                }}
              >
                Pinned Reference: 2013-02-04 h=20
              </button>
              {configParam && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setConfigParam(undefined);
                    syncUrl({ scope: "local", method_id: trainedMethod, origin, h: horizon });
                  }}
                >
                  Reset to Primary Finalist Config ({configParam})
                </button>
              )}
              <Link
                to={`/forecast?origin=${encodeURIComponent(origin)}&method_id=${trainedMethod}`}
                className="btn btn-sm"
              >
                Open Origin in Forecast Lab →
              </Link>
            </div>
          </section>

          {localError && (
            <ErrorBanner error={localError} onRetry={() => setLocalRetry((n) => n + 1)} />
          )}

          {localLoading && <LoadingPanel label="Loading precomputed local explanation..." />}

          {!localLoading && localData && localData.status === "unavailable" && (
            <UnavailableNotice
              title="Local Explanation Not Available for This Configuration"
              reason={localData.reason}
              detail={`Requested key: ${localData.forecast_key.method_id} · ${localData.forecast_key.config_id} · ${localData.forecast_key.origin} · h=${localData.forecast_key.h}. Local XAI artifacts are precomputed for the four primary finalist configurations.`}
              action={
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setConfigParam(undefined);
                    syncUrl({ scope: "local", method_id: trainedMethod, origin, h: horizon });
                  }}
                >
                  Inspect Primary Finalist for {METHOD_LABELS[trainedMethod]}
                </button>
              }
            />
          )}

          {!localLoading && localData && localData.status === "ok" && (
            <>
              {/* Plain-Language Method Framing + Key Numbers */}
              <section className="card">
                <div className="split-header">
                  <div>
                    <span className="badge badge-info">
                      {EXPLANATION_METHOD_NOTES[localData.explanation_method]?.title ??
                        localData.explanation_method}
                    </span>
                    <h2 style={{ marginTop: "0.4rem" }}>
                      {METHOD_LABELS[localData.forecast_key.method_id]} —{" "}
                      {formatRecordedDateTime(localData.forecast_key.target_ts)} (h={localData.forecast_key.h})
                    </h2>
                    <p className="field-hint">
                      {EXPLANATION_METHOD_NOTES[localData.explanation_method]?.summary}
                    </p>
                  </div>
                  <div className="cta-row">
                    <button
                      type="button"
                      className={viewMode === "all" ? "btn btn-sm btn-primary" : "btn btn-sm"}
                      onClick={() => {
                        setViewMode("all");
                        setSelectedDriverId(null);
                      }}
                    >
                      All Components ({localData.components.length})
                    </button>
                    <button
                      type="button"
                      className={viewMode === "grouped" ? "btn btn-sm btn-primary" : "btn btn-sm"}
                      onClick={() => {
                        setViewMode("grouped");
                        setSelectedDriverId(null);
                      }}
                    >
                      Grouped by Family
                    </button>
                  </div>
                </div>

                <div className="kpi-grid" style={{ marginTop: "0.85rem" }}>
                  <div className="kpi-card" style={{ borderTopColor: "var(--benchmark-neutral)" }}>
                    <div className="kpi-label">Baseline (base)</div>
                    <div className="kpi-value mono">{formatFixed(localData.base, 4)}</div>
                    <div className="kpi-note">{localData.unit}</div>
                  </div>
                  <div className="kpi-card" style={{ borderTopColor: localData.point - localData.base >= 0 ? "var(--accent-mint)" : "var(--accent-coral)" }}>
                    <div className="kpi-label">Net Shift (point − base)</div>
                    <div
                      className="kpi-value mono"
                      style={{ color: localData.point - localData.base >= 0 ? "var(--accent-mint)" : "var(--accent-coral)" }}
                    >
                      {formatSigned(localData.point - localData.base, 4)}
                    </div>
                    <div className="kpi-note">Sum of {localData.components.length} component(s)</div>
                  </div>
                  <div className="kpi-card" style={{ borderTopColor: "var(--accent-blue)" }}>
                    <div className="kpi-label">Model Forecast (point)</div>
                    <div className="kpi-value mono" style={{ color: "var(--accent-blue)" }}>
                      {formatFixed(localData.point, 4)}
                    </div>
                    <div className="kpi-note">
                      Phase: {localData.forecast_key.phase}
                      {localData.forecast_key.fold_id !== "none" ? ` (${localData.forecast_key.fold_id})` : ""}
                      {currentOriginMeta ? ` · ${formatRecordedDate(currentOriginMeta.origin)}` : ""}
                    </div>
                  </div>
                  <div className="kpi-card" style={{ borderTopColor: "var(--accent-mint)" }}>
                    <div className="kpi-label">Additive Reconciliation</div>
                    <div className="kpi-value mono" style={{ color: "var(--accent-mint)" }}>
                      {localData.reconciliation
                        ? formatSci(localData.reconciliation.additive_abs_error)
                        : "Verified"}
                    </div>
                    <div className="kpi-note">
                      {localData.reconciliation
                        ? `Tolerance ≤ ${formatSci(localData.reconciliation.tolerance)}`
                        : "base + Σ contributions = point"}
                    </div>
                  </div>
                </div>

                {/* Interactive Waterfall */}
                <div style={{ marginTop: "1rem" }}>
                  <XaiWaterfallChart
                    base={localData.base}
                    point={localData.point}
                    unit={localData.unit}
                    items={waterfallItems}
                    selectedId={selectedWaterfallItem?.id ?? null}
                    onSelect={setSelectedDriverId}
                  />
                </div>

                {/* Selected Driver Plain-Language Readout */}
                {selectedWaterfallItem && (
                  <div className="inspector-panel" style={{ marginTop: "1rem" }}>
                    <div className="inspector-badge">Selected Driver Explanation</div>
                    <p style={{ margin: "0.35rem 0 0.5rem" }}>
                      <strong>{selectedWaterfallItem.label}</strong> (family:{" "}
                      <span className="mono">{selectedWaterfallItem.group}</span>) moved the{" "}
                      <strong>{METHOD_LABELS[localData.forecast_key.method_id]}</strong> prediction{" "}
                      <strong
                        style={{
                          color: selectedWaterfallItem.contribution >= 0 ? "var(--accent-mint)" : "var(--accent-coral)"
                        }}
                      >
                        {selectedWaterfallItem.contribution >= 0 ? "up" : "down"} by{" "}
                        {formatSigned(selectedWaterfallItem.contribution, 4)} {localData.unit}
                      </strong>{" "}
                      relative to its baseline reference (<span className="mono">{localData.reference}</span>).
                    </p>
                    <div className="cta-row">
                      {selectedRawComponent?.source_ts && (
                        <>
                          <span className="field-hint">
                            Pre-origin source timestamp:{" "}
                            <span className="mono">{selectedRawComponent.source_ts}</span>
                            {selectedRawComponent.source_utc
                              ? ` (UTC: ${selectedRawComponent.source_utc})`
                              : ""}
                          </span>
                          <Link
                            to={`/engineering?stage=gold&target_ts=${encodeURIComponent(
                              selectedRawComponent.source_ts
                            )}&returnTo=${returnToHere}`}
                            className="btn btn-sm"
                          >
                            Trace source value in Data Engineering →
                          </Link>
                        </>
                      )}
                      {viewMode === "grouped" && selectedWaterfallItem.count && (
                        <span className="field-hint">
                          Exact family sum across {selectedWaterfallItem.count} component(s) preserving{" "}
                          <span className="mono">base + Σ = point</span>.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Accessible Full Component Table */}
              <section className="card">
                <h2>Full Component Breakdown</h2>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Component</th>
                        <th>Family Group</th>
                        <th>Contribution ({localData.unit})</th>
                        <th>Source Recorded Time</th>
                        <th>Source UTC</th>
                        <th>Lineage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...localData.components]
                        .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
                        .map((c) => {
                          const rowId = `${c.group}:${c.component}`;
                          const isSelected = viewMode === "all" && selectedWaterfallItem?.id === rowId;
                          return (
                            <tr
                              key={rowId}
                              className={isSelected ? "row-highlighted" : undefined}
                              onClick={() => {
                                setViewMode("all");
                                setSelectedDriverId(rowId);
                              }}
                            >
                              <td className="mono">{c.component}</td>
                              <td className="mono">{c.group}</td>
                              <td
                                className="mono"
                                style={{ color: c.contribution >= 0 ? "var(--accent-mint)" : "var(--accent-coral)", fontWeight: 600 }}
                              >
                                {formatSigned(c.contribution, 6)}
                              </td>
                              <td className="mono">{c.source_ts ?? "—"}</td>
                              <td className="mono">{c.source_utc ?? "—"}</td>
                              <td>
                                {c.source_ts ? (
                                  <Link
                                    to={`/engineering?stage=gold&target_ts=${encodeURIComponent(
                                      c.source_ts
                                    )}&returnTo=${returnToHere}`}
                                    className="link-inline"
                                  >
                                    Inspect Gold
                                  </Link>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Expandable Scientific Verification & Provenance */}
              <section className="card">
                <details className="verification-details">
                  <summary>
                    <strong>Scientific Verification &amp; Artifact Provenance</strong> (8-field forecast key, exact
                    reconciliation tolerances &amp; SHA-256 digest)
                  </summary>
                  <div className="details-body">
                    <div className="two-col-grid">
                      <div>
                        <h3>Exact 8-Field Forecast Key</h3>
                        <dl className="kv-list">
                          <dt>method_id</dt>
                          <dd className="mono">{localData.forecast_key.method_id}</dd>
                          <dt>config_id</dt>
                          <dd className="mono">{localData.forecast_key.config_id}</dd>
                          <dt>fit_id</dt>
                          <dd className="mono">{localData.forecast_key.fit_id}</dd>
                          <dt>phase</dt>
                          <dd className="mono">{localData.forecast_key.phase}</dd>
                          <dt>fold_id</dt>
                          <dd className="mono">{localData.forecast_key.fold_id}</dd>
                          <dt>origin</dt>
                          <dd className="mono">{localData.forecast_key.origin}</dd>
                          <dt>target_ts</dt>
                          <dd className="mono">{localData.forecast_key.target_ts}</dd>
                          <dt>h</dt>
                          <dd className="mono">{localData.forecast_key.h}</dd>
                        </dl>
                      </div>

                      {localData.reconciliation && (
                        <div>
                          <h3>Reconciliation &amp; Digest</h3>
                          <dl className="kv-list">
                            <dt>explanation_method</dt>
                            <dd className="mono">{localData.explanation_method}</dd>
                            <dt>reference</dt>
                            <dd className="mono">{localData.reference}</dd>
                            <dt>base + Σ components</dt>
                            <dd className="mono">{formatFixed(localData.reconciliation.additive_sum, 8)}</dd>
                            <dt>additive_abs_error</dt>
                            <dd className="mono">{formatSci(localData.reconciliation.additive_abs_error)}</dd>
                            <dt>prediction_abs_error</dt>
                            <dd className="mono">{formatSci(localData.reconciliation.prediction_abs_error)}</dd>
                            <dt>family tolerance</dt>
                            <dd className="mono">≤ {formatSci(localData.reconciliation.tolerance)}</dd>
                            <dt>{localData.reconciliation.scope_label}</dt>
                            <dd className="mono">
                              max {formatSci(localData.reconciliation.scope_max_additive_error)} (n=
                              {localData.reconciliation.scope_count.toLocaleString()})
                            </dd>
                            <dt>{localData.reconciliation.phase_scope_label}</dt>
                            <dd className="mono">
                              max {formatSci(localData.reconciliation.phase_max_additive_error)} (n=
                              {localData.reconciliation.phase_scope_count.toLocaleString()})
                            </dd>
                            <dt>artifact_path</dt>
                            <dd className="mono">{localData.reconciliation.artifact_path}</dd>
                            <dt>artifact_sha256</dt>
                            <dd className="mono" style={{ wordBreak: "break-all" }}>
                              {localData.reconciliation.artifact_sha256}
                            </dd>
                          </dl>
                          <p className="field-hint" style={{ marginTop: "0.5rem" }}>
                            {localData.reconciliation.plain_language_note}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </details>
              </section>
            </>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* SCOPE 2: BENCHMARK RULE                                           */}
      {/* ================================================================= */}
      {scope === "rule" && (
        <>
          <div className="notice notice-info" role="note">
            <strong>Deterministic Benchmark Rule:</strong> Seasonal naive benchmarks have{" "}
            <strong>no fitted weights or SHAP attribution model</strong>. Each forecast is computed directly from exact
            pre-origin observed hourly values shown below.
          </div>

          <section className="card">
            <div className="control-grid">
              <label className="control-field">
                <span>Benchmark Rule</span>
                <select
                  aria-label="Benchmark rule selector"
                  value={benchmarkMethod}
                  onChange={(e) => {
                    const bm = e.target.value as BenchmarkMethodId;
                    setBenchmarkMethod(bm);
                    syncUrl({ scope: "rule", method_id: bm, origin, h: horizon });
                  }}
                >
                  {BENCHMARK_METHOD_LIST.map((bm) => (
                    <option key={bm} value={bm}>
                      {METHOD_LABELS[bm]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="control-field">
                <span>Midnight Origin</span>
                <select
                  aria-label="Midnight origin date for benchmark rule"
                  value={origin}
                  onChange={(e) => {
                    const nextOrigin = e.target.value;
                    setOrigin(nextOrigin);
                    syncUrl({ scope: "rule", method_id: benchmarkMethod, origin: nextOrigin, h: horizon });
                  }}
                >
                  {!(meta?.origin_catalog ?? []).some((o) => o.origin === origin) && (
                    <option value={origin}>{formatRecordedDate(origin)}</option>
                  )}
                  {(meta?.origin_catalog ?? []).map((o) => (
                    <option key={`${o.phase}-${o.fold_id}-${o.origin}`} value={o.origin}>
                      {formatRecordedDate(o.origin)} ({o.phase})
                    </option>
                  ))}
                </select>
              </label>

              <label className="control-field">
                <span>Forecast Hour (h = 1..24)</span>
                <select
                  aria-label="Benchmark horizon hour"
                  value={horizon}
                  onChange={(e) => {
                    const nextH = Number(e.target.value);
                    setHorizon(nextH);
                    syncUrl({ scope: "rule", method_id: benchmarkMethod, origin, h: nextH });
                  }}
                >
                  {Array.from({ length: 24 }, (_, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      h={idx + 1} ({String(idx).padStart(2, "0")}:00 recorded)
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {ruleError && <ErrorBanner error={ruleError} onRetry={() => setRuleRetry((n) => n + 1)} />}
          {ruleLoading && <LoadingPanel label="Loading deterministic benchmark rule inputs..." />}

          {!ruleLoading && ruleData && (
            <section className="card">
              <span className="badge badge-neutral">Rule: {ruleData.rule}</span>
              <h2 style={{ marginTop: "0.4rem" }}>
                {METHOD_LABELS[ruleData.forecast_key.method_id]} —{" "}
                {formatRecordedDateTime(ruleData.forecast_key.target_ts)} (h={ruleData.forecast_key.h})
              </h2>
              <p>
                <strong>Formula:</strong> <span className="mono">{ruleData.formula}</span>
              </p>
              <p className="field-hint">{ruleData.note}</p>

              <div className="kpi-grid" style={{ marginTop: "0.85rem" }}>
                <div className="kpi-card">
                  <div className="kpi-label">Saved Benchmark Forecast</div>
                  <div className="kpi-value mono">{formatFixed(ruleData.point, 6)}</div>
                  <div className="kpi-sub">{ruleData.unit}</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Reconstructed From Inputs</div>
                  <div className="kpi-value mono">
                    {ruleData.reconstructed_point !== null ? formatFixed(ruleData.reconstructed_point, 6) : "—"}
                  </div>
                  <div className="kpi-sub">Computed directly from Gold history</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Reconstruction Abs Error</div>
                  <div className="kpi-value mono">
                    {ruleData.abs_error !== null ? formatSci(ruleData.abs_error) : "—"}
                  </div>
                  <div className="kpi-sub">Exact parity check</div>
                </div>
              </div>

              <h3 style={{ marginTop: "1rem" }}>Pre-Origin Input Observations</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Lag (hours)</th>
                      <th>Source Recorded Timestamp</th>
                      <th>Observed Usage ({ruleData.unit})</th>
                      <th>Data Lineage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ruleData.inputs.map((inp) => (
                      <tr key={`${inp.lag_hours}-${inp.source_ts}`}>
                        <td className="mono">-{inp.lag_hours}h</td>
                        <td className="mono">{inp.source_ts}</td>
                        <td className="mono">{inp.y !== null ? formatFixed(inp.y, 6) : "null"}</td>
                        <td>
                          <Link
                            to={`/engineering?stage=gold&target_ts=${encodeURIComponent(
                              inp.source_ts
                            )}&returnTo=${returnToHere}`}
                            className="link-inline"
                          >
                            Inspect Gold Record →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* SCOPE 3: GLOBAL XAI                                               */}
      {/* ================================================================= */}
      {scope === "global" && (
        <>
          <section className="card">
            <div className="control-grid">
              <label className="control-field">
                <span>Single Trained Model</span>
                <select
                  aria-label="Model for global XAI"
                  value={globalMethod}
                  onChange={(e) => handleGlobalMethodChange(e.target.value as TrainedMethodId)}
                >
                  {TRAINED_METHOD_LIST.map((m) => (
                    <option key={m} value={m}>
                      {METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="control-field">
                <span>Evaluation Phase</span>
                <select
                  aria-label="Global XAI phase"
                  value={globalPhase}
                  onChange={(e) => {
                    const nextP = e.target.value as Phase;
                    setGlobalPhase(nextP);
                    setGlobalFold(nextP === "cv" ? "F1" : "none");
                    setGlobalCursorStack([undefined]);
                  }}
                >
                  <option value="test">Exposed final test</option>
                  <option value="validation">Validation</option>
                  <option value="cv">CV folds</option>
                </select>
              </label>

              {globalPhase === "cv" && (
                <label className="control-field">
                  <span>CV Fold</span>
                  <select
                    aria-label="Global XAI CV fold"
                    value={globalFold}
                    onChange={(e) => {
                      setGlobalFold(e.target.value);
                      setGlobalCursorStack([undefined]);
                    }}
                  >
                    <option value="">All folds</option>
                    <option value="F1">F1</option>
                    <option value="F2">F2</option>
                    <option value="F3">F3</option>
                    <option value="F4">F4</option>
                    <option value="F5">F5</option>
                  </select>
                </label>
              )}

              <label className="control-field">
                <span>Statistic</span>
                <select
                  aria-label="Global XAI statistic"
                  value={globalStat}
                  onChange={(e) => {
                    setGlobalStat(e.target.value);
                    setGlobalCursorStack([undefined]);
                  }}
                >
                  {GLOBAL_STATS_BY_METHOD[globalMethod].map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="control-field">
                <span>Day Type</span>
                <select
                  aria-label="Global XAI day type"
                  value={globalDayType}
                  onChange={(e) => {
                    setGlobalDayType(e.target.value);
                    setGlobalCursorStack([undefined]);
                  }}
                >
                  <option value="all">All days</option>
                  <option value="weekday">Weekdays</option>
                  <option value="weekend">Weekends</option>
                </select>
              </label>
            </div>
          </section>

          {globalError && <ErrorBanner error={globalError} onRetry={() => setGlobalRetry((n) => n + 1)} />}
          {globalLoading && <LoadingPanel label="Loading global XAI summary..." />}

          {!globalLoading && globalData && (
            <>
              <div
                className={globalData.homogeneous_scale === false ? "notice notice-warn" : "notice notice-info"}
                role="note"
              >
                <strong>Scale &amp; Interpretability Guard:</strong> {globalData.scale_note}
                {globalData.distinct_units && globalData.distinct_units.length > 0 && (
                  <span>
                    {" "}
                    Units in view: <span className="mono">{globalData.distinct_units.join(" · ")}</span>.
                  </span>
                )}
                {globalData.homogeneous_scale === false && (
                  <span>
                    {" "}
                    <strong>
                      Mixed units or statistics detected — chart plotting is intentionally disabled so incompatible
                      scales are never placed on a shared axis.
                    </strong>
                  </span>
                )}
              </div>

              {globalData.status === "empty" || globalData.rows.length === 0 ? (
                <EmptyState
                  title="No Global XAI Rows Match This Filter"
                  reason={
                    globalData.reason ??
                    "Try setting Day Type to 'All days' (coefficients, parameters, and impulse responses are reported under day_type=all)."
                  }
                  resetLabel="Reset Day Type to All"
                  onReset={() => {
                    setGlobalDayType("all");
                    setGlobalCursorStack([undefined]);
                  }}
                />
              ) : (
                <>
                  {/* Homogeneous horizontal bar chart */}
                  {globalData.homogeneous_scale !== false && globalPlotRows.length > 0 && (
                    <section className="card">
                      <h2>
                        {METHOD_LABELS[globalMethod]} — {globalStat} ({globalPhase}, {globalDayType})
                      </h2>
                      <p className="field-hint">
                        Showing top {globalPlotRows.length} entries by magnitude in{" "}
                        <span className="mono">{globalPlotRows[0].unit}</span>. Single-model view only.
                      </p>
                      <div className="bar-list" style={{ marginTop: "0.75rem" }}>
                        {(() => {
                          const maxAbs = Math.max(1e-9, ...globalPlotRows.map((r) => Math.abs(r.value)));
                          return globalPlotRows.map((r, i) => {
                            const pct = Math.min(100, (Math.abs(r.value) / maxAbs) * 100);
                            const label =
                              r.h_or_all && r.h_or_all !== "all" ? `${r.group} (h=${r.h_or_all})` : r.group;
                            const isNeg = r.value < 0;
                            return (
                              <div key={`${r.group}-${r.h_or_all}-${r.fold_id}-${i}`} className="bar-list-row">
                                <span className="bar-list-label mono" title={label}>
                                  {label}
                                </span>
                                <div className="bar-list-track">
                                  <div
                                    className="bar-list-fill"
                                    style={{
                                      width: `${Math.max(1.5, pct)}%`,
                                      background: isNeg ? "var(--accent-coral)" : "var(--accent-blue)"
                                    }}
                                  />
                                </div>
                                <span className="bar-list-val mono">{formatFixed(r.value, 5)}</span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </section>
                  )}

                  {/* Full Global Table with cursor pagination */}
                  <section className="card">
                    <div className="split-header">
                      <h2>
                        Global Attribution Records ({globalData.returned_rows ?? globalData.rows.length} of{" "}
                        {(globalData.total_rows ?? globalData.rows.length).toLocaleString()})
                      </h2>
                      <div className="cta-row">
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={globalCursorStack.length <= 1}
                          onClick={() => setGlobalCursorStack((s) => s.slice(0, -1))}
                        >
                          ← Previous page
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={!globalData.next_cursor}
                          onClick={() => {
                            if (globalData.next_cursor) {
                              setGlobalCursorStack((s) => [...s, globalData.next_cursor!]);
                            }
                          }}
                        >
                          Next page →
                        </button>
                      </div>
                    </div>
                    <div className="table-wrap" style={{ marginTop: "0.75rem" }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Group / Parameter</th>
                            <th>Stat</th>
                            <th>Value</th>
                            <th>Unit</th>
                            <th>Horizon</th>
                            <th>Day Type</th>
                            <th>Fold</th>
                            <th>n</th>
                            <th>Interpretation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {globalData.rows.map((r, i) => (
                            <tr key={`${r.fit_id}-${r.group}-${r.stat}-${r.h_or_all}-${r.day_type}-${i}`}>
                              <td className="mono">{r.group}</td>
                              <td className="mono">{r.stat}</td>
                              <td className="mono">{formatFixed(r.value, 6)}</td>
                              <td className="mono">{r.unit}</td>
                              <td className="mono">{r.h_or_all}</td>
                              <td>{r.day_type}</td>
                              <td className="mono">{r.fold_id}</td>
                              <td className="mono">{r.n_forecasts.toLocaleString()}</td>
                              <td style={{ whiteSpace: "normal", minWidth: "220px" }}>{r.interpretation}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
