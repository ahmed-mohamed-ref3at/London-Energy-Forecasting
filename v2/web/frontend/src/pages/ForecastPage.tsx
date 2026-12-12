import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ApiClientError, fetchForecast, fetchForecastCompare } from "../api/client";
import { ForecastOverlaySeries, ForecastReplayChart } from "../components/ForecastReplayChart";
import { ErrorBanner, LoadingPanel } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import { EditorialPageHeader } from "../components/WestminsterBrand";
import { useRelease } from "../context/ReleaseContext";
import {
  ForecastCompareData,
  ForecastResponseData,
  MethodId,
  Phase
} from "../types/api";
import {
  ALL_METHOD_LIST,
  BENCHMARK_METHOD_LIST,
  formatFixed,
  formatRecordedDate,
  formatRecordedHour,
  formatSigned,
  isBenchmarkMethod,
  isTrainedMethod,
  isValidMethod,
  METHOD_COLORS,
  METHOD_LABELS,
  PHASE_LABELS,
  TRAINED_METHOD_LIST
} from "../utils/time";

export function ForecastPage() {
  const { release, meta, loading: metaLoading, error: metaError, retry: retryMeta } = useRelease();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const defaultOrigin = meta?.default_origin ?? meta?.available_origins?.[0] ?? "";
  const urlOrigin = searchParams.get("origin");
  const origin = urlOrigin ?? defaultOrigin;

  const urlMethod = searchParams.get("method_id");
  const methodId: MethodId = isValidMethod(urlMethod) ? urlMethod : "xgboost";
  const invalidUrlMethod = urlMethod !== null && !isValidMethod(urlMethod) ? urlMethod : null;

  const configIdParam = searchParams.get("config_id") ?? undefined;
  const fromCase = searchParams.get("from_case") === "1";
  const caseReason = searchParams.get("case_reason");

  const urlH = Number(searchParams.get("h") ?? "20");
  const initialH = Number.isInteger(urlH) && urlH >= 1 && urlH <= 24 ? urlH : 20;

  // Optional multi-model comparison methods (NEVER auto-enabled on default entry)
  const compareRaw = searchParams.get("compare") ?? "";
  const compareOthers = useMemo<MethodId[]>(() => {
    if (!compareRaw.trim()) return [];
    const out: MethodId[] = [];
    for (const part of compareRaw.split(",")) {
      const m = part.trim();
      if (isValidMethod(m) && m !== methodId && !out.includes(m)) {
        out.push(m);
      }
    }
    return out;
  }, [compareRaw, methodId]);

  const [phaseFilter, setPhaseFilter] = useState<Phase | "all">("all");
  // Reveal state is strictly session-local per (release, origin): fresh links ALWAYS start blind!
  const [revealed, setRevealed] = useState(false);
  const [selectedH, setSelectedH] = useState<number>(initialH);

  const [singleData, setSingleData] = useState<ForecastResponseData | null>(null);
  const [compareData, setCompareData] = useState<ForecastCompareData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Sync selected hour if URL h changes (e.g., Back navigation from XAI)
  useEffect(() => {
    const hVal = Number(searchParams.get("h"));
    if (Number.isInteger(hVal) && hVal >= 1 && hVal <= 24) {
      setSelectedH(hVal);
    }
  }, [searchParams]);

  // Mandatory reveal reset whenever origin changes or a non-null release transitions to a different release.
  const prevOriginRef = useRef<string>(origin);
  const prevReleaseRef = useRef<string | null>(null);
  const [releaseEpoch, setReleaseEpoch] = useState(0);

  useEffect(() => {
    const originChanged = prevOriginRef.current !== origin;
    const releaseChanged =
      prevReleaseRef.current !== null && release !== null && prevReleaseRef.current !== release;
    prevOriginRef.current = origin;
    if (release !== null) {
      prevReleaseRef.current = release;
    }
    if (originChanged || releaseChanged) {
      setRevealed(false);
      if (releaseChanged) {
        setReleaseEpoch((n) => n + 1);
      }
    }
  }, [origin, release]);

  // Filtered origin catalog (all 392 origins)
  const originCatalog = meta?.origin_catalog ?? [];
  const filteredOrigins = useMemo(() => {
    if (phaseFilter === "all") return originCatalog;
    return originCatalog.filter((item) => item.phase === phaseFilter);
  }, [originCatalog, phaseFilter]);

  const currentOriginIdx = useMemo(
    () => originCatalog.findIndex((item) => item.origin === origin),
    [originCatalog, origin]
  );

  // Active comparison mode: enabled only when user explicitly selects overlay methods (and no custom config_id)
  const isMultiCompare = compareOthers.length > 0 && !configIdParam;
  const activeCompareMethods = useMemo<MethodId[]>(
    () => (isMultiCompare ? [methodId, ...compareOthers] : [methodId]),
    [isMultiCompare, methodId, compareOthers]
  );

  // Fetch single forecast OR aligned multi-model comparison (with strict stale-response cancellation)
  useEffect(() => {
    if (!origin || invalidUrlMethod) return;
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSingleData(null);
    setCompareData(null);

    if (isMultiCompare) {
      fetchForecastCompare(
        {
          origin,
          methods: activeCompareMethods,
          reveal: revealed
        },
        controller.signal
      )
        .then((env) => {
          if (cancelled) return;
          setCompareData(env.data);
        })
        .catch((err) => {
          if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
          setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      fetchForecast(
        {
          origin,
          method_id: methodId,
          config_id: configIdParam,
          reveal: revealed
        },
        controller.signal
      )
        .then((env) => {
          if (cancelled) return;
          setSingleData(env.data);
        })
        .catch((err) => {
          if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
          setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [origin, methodId, configIdParam, isMultiCompare, activeCompareMethods, revealed, retryTick, releaseEpoch, invalidUrlMethod]);

  const updateUrl = (patch: Record<string, string | null>, resetReveal = false) => {
    if (resetReveal) {
      setRevealed(false);
    }
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: false });
  };

  const selectOrigin = (nextOrigin: string) => {
    updateUrl({ origin: nextOrigin, from_case: null, case_reason: null }, true);
  };

  const selectMethod = (nextMethod: MethodId) => {
    const nextCompare = compareOthers.filter((m) => m !== nextMethod);
    updateUrl({
      origin: origin || null,
      method_id: nextMethod,
      config_id: null,
      compare: nextCompare.length > 0 ? nextCompare.join(",") : null
    });
  };

  const selectControlConfig = (cfg: string) => {
    const primaryCfg = meta?.primary_configs?.[methodId];
    updateUrl({
      origin: origin || null,
      method_id: methodId,
      config_id: cfg === primaryCfg || cfg === "" ? null : cfg,
      compare: cfg !== primaryCfg && cfg !== "" ? null : compareRaw || null
    });
  };

  const toggleCompareMethod = (other: MethodId) => {
    if (other === methodId) return;
    const exists = compareOthers.includes(other);
    const nextList = exists ? compareOthers.filter((m) => m !== other) : [...compareOthers, other];
    updateUrl({
      origin: origin || null,
      method_id: methodId,
      config_id: null,
      compare: nextList.length > 0 ? nextList.join(",") : null
    });
  };

  const selectForecastHour = (h: number) => {
    setSelectedH(h);
    const next = new URLSearchParams(searchParams);
    next.set("h", String(h));
    setSearchParams(next, { replace: true });
  };

  // Unified view derived from either singleData or compareData (never stale!)
  const activeUnit = isMultiCompare
    ? compareData?.unit ?? meta?.unit ?? "kWh per complete home-hour"
    : singleData?.unit ?? meta?.unit ?? "kWh per complete home-hour";
  const activeRevealed = isMultiCompare ? Boolean(compareData?.revealed) : Boolean(singleData?.revealed);
  const activePhase = isMultiCompare ? compareData?.phase : singleData?.phase;
  const activeFoldId = isMultiCompare ? compareData?.fold_id : singleData?.fold_id;
  const activePostRevealContext = activeRevealed
    ? isMultiCompare
      ? compareData?.post_reveal_context ?? null
      : singleData?.revealed
        ? singleData.post_reveal_context ?? null
        : null
    : null;

  const primarySeriesMeta = useMemo(() => {
    if (isMultiCompare && compareData) {
      return compareData.series.find((s) => s.method_id === methodId) ?? compareData.series[0] ?? null;
    }
    if (!isMultiCompare && singleData) {
      return {
        method_id: singleData.method_id,
        config_id: singleData.config_id,
        fit_id: singleData.fit_id,
        daily_mae: singleData.revealed ? singleData.daily_mae : undefined,
        points: singleData.points
      };
    }
    return null;
  }, [isMultiCompare, compareData, singleData, methodId]);

  const chartSeries: ForecastOverlaySeries[] = useMemo(() => {
    if (isMultiCompare && compareData) {
      return compareData.series.map((s) => ({
        method_id: s.method_id,
        isPrimary: s.method_id === methodId,
        points: s.points
      }));
    }
    if (!isMultiCompare && singleData) {
      return [
        {
          method_id: singleData.method_id,
          isPrimary: true,
          points: singleData.points
        }
      ];
    }
    return [];
  }, [isMultiCompare, compareData, singleData, methodId]);

  const chartActuals = useMemo(() => {
    if (!activeRevealed) return undefined;
    if (isMultiCompare && compareData?.actuals) {
      return compareData.actuals;
    }
    if (!isMultiCompare && singleData?.revealed) {
      return singleData.points.map((p) => ({ h: p.h, target_ts: p.target_ts, y_true: p.y_true }));
    }
    return undefined;
  }, [activeRevealed, isMultiCompare, compareData, singleData]);

  const selectedForecastPt =
    primarySeriesMeta ? primarySeriesMeta.points.find((p) => p.h === selectedH) ?? null : null;

  const selectedRevealedHourly =
    activeRevealed && activePostRevealContext?.hourly
      ? activePostRevealContext.hourly.find((row) => row.h === selectedH) ?? null
      : null;

  const returnToUrl = `${location.pathname}${location.search}`;

  const explainHref = useMemo(() => {
    if (!primarySeriesMeta || !selectedForecastPt || !activePhase || !activeFoldId) return null;
    const qs = new URLSearchParams();
    if (isTrainedMethod(primarySeriesMeta.method_id)) {
      qs.set("scope", "local");
      qs.set("method_id", primarySeriesMeta.method_id);
      qs.set("origin", origin);
      qs.set("h", String(selectedForecastPt.h));
      qs.set("phase", activePhase);
      qs.set("fold_id", activeFoldId);
      if (configIdParam) qs.set("config_id", configIdParam);
    } else {
      qs.set("scope", "rule");
      qs.set("method_id", primarySeriesMeta.method_id);
      qs.set("origin", origin);
      qs.set("h", String(selectedForecastPt.h));
    }
    qs.set("returnTo", returnToUrl);
    return `/xai?${qs.toString()}`;
  }, [primarySeriesMeta, selectedForecastPt, activePhase, activeFoldId, origin, configIdParam, returnToUrl]);

  // Preserve blind reveal isolation: pre-reveal links to issue-time feature serving; post-reveal links to Gold hour record
  const engineeringHref = selectedForecastPt
    ? activeRevealed
      ? `/engineering?stage=gold&target_ts=${encodeURIComponent(selectedForecastPt.target_ts)}&returnTo=${encodeURIComponent(returnToUrl)}`
      : `/engineering?stage=feature_serving&returnTo=${encodeURIComponent(returnToUrl)}`
    : `/engineering?stage=feature_serving&returnTo=${encodeURIComponent(returnToUrl)}`;

  const availableControlsForMethod = meta?.available_configs_by_method?.[methodId] ?? [];

  const hasRevealedPoint =
    activeRevealed &&
    selectedForecastPt !== null &&
    "y_true" in selectedForecastPt &&
    selectedForecastPt.y_true !== undefined;

  return (
    <div>
      <EditorialPageHeader
        compact
        heroVariant="forecast"
        eyebrow="Forecasting Workspace · 392 Midnight Origins"
        title={
          <>
            Forecast Lab · <em>London at Midnight</em>
          </>
        }
        subtitle={
          <>
            Replay any of the 392 eligible midnight forecast origins across all seven primary methods. Every origin opens{" "}
            <strong>blind</strong> with zero forecast-day actuals or realized weather until you choose to reveal observed
            consumption.
          </>
        }
        rightSlot={
          <span className={activeRevealed ? "hero-pill hero-pill-ok" : "hero-pill hero-pill-gold"}>
            <UiIcon name="eye" size={14} />
            <span>{activeRevealed ? "State: Observed Usage Revealed" : "State: Blind Pre-Reveal"}</span>
          </span>
        }
        metaPills={
          <>
            <span className="hero-pill">
              <UiIcon name="layers" size={14} />
              <span>{originCatalog.length || 392} forecast origins</span>
            </span>
            <span className="hero-pill">
              <UiIcon name="calendar" size={14} />
              <span>827 complete days</span>
            </span>
            <span className="hero-pill">
              <UiIcon name="target" size={14} />
              <span>7 primary methods</span>
            </span>
            <span className="hero-pill">
              <UiIcon name="database" size={14} />
              <span>ERA5 weather (obs. only)</span>
            </span>
          </>
        }
      />

      {fromCase && (
        <div className="notice notice-warn" role="note">
          <strong>Retrospective Case Navigation:</strong> You opened this origin from an outcome-selected representative
          case{caseReason ? ` (${caseReason})` : ""}. Replay still starts blind until you explicitly reveal observed
          usage.
        </div>
      )}

      {activePhase === "test" && (
        <div className="notice notice-warn" role="note">
          <strong>V1 Exposure Notice:</strong> {meta?.exposure_note}
        </div>
      )}

      {metaError && <ErrorBanner error={metaError} onRetry={retryMeta} context="Origin catalog" />}
      {invalidUrlMethod && (
        <ErrorBanner
          error={
            new ApiClientError(
              422,
              "INVALID_PARAMETER",
              `Unsupported method_id '${invalidUrlMethod}' in URL. Choose one of: ${ALL_METHOD_LIST.join(", ")}.`,
              "method_id"
            )
          }
          context="URL selection"
        />
      )}

      {/* Controls Card */}
      <section className="card" aria-label="Forecast replay controls">
        <div className="lab-controls-grid">
          <div className="field-group">
            <label htmlFor="lab-phase-filter">Evaluation Phase Filter</label>
            <select
              id="lab-phase-filter"
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value as Phase | "all")}
            >
              <option value="all">All phases ({originCatalog.length} origins)</option>
              <option value="cv">Cross-Validation F1–F5 (150)</option>
              <option value="validation">Validation (62)</option>
              <option value="test">Exposed Final Test (180)</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="lab-origin-select">Midnight Origin (Recorded Clock)</label>
            <select
              id="lab-origin-select"
              value={origin}
              disabled={metaLoading || originCatalog.length === 0}
              onChange={(e) => selectOrigin(e.target.value)}
            >
              {!filteredOrigins.some((o) => o.origin === origin) && origin && (
                <option value={origin}>{origin} (requested)</option>
              )}
              {filteredOrigins.map((item) => (
                <option key={item.origin} value={item.origin}>
                  {item.origin.slice(0, 10)} · {item.phase}
                  {item.fold_id !== "none" ? ` (${item.fold_id})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="lab-method-select">Primary Trained Method</label>
            <select
              id="lab-method-select"
              value={isTrainedMethod(methodId) ? methodId : ""}
              onChange={(e) => {
                if (isValidMethod(e.target.value)) selectMethod(e.target.value);
              }}
            >
              {!isTrainedMethod(methodId) && (
                <option value="">Standalone benchmark active ({METHOD_LABELS[methodId]})</option>
              )}
              {TRAINED_METHOD_LIST.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABELS[m]} ({meta?.primary_configs?.[m] ?? "finalist"})
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <span className="field-label">Day Navigation &amp; Reference</span>
            <div className="chip-row">
              <button
                type="button"
                className="btn btn-sm"
                disabled={currentOriginIdx <= 0}
                onClick={() => {
                  if (currentOriginIdx > 0) selectOrigin(originCatalog[currentOriginIdx - 1].origin);
                }}
              >
                ← Prev day
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={currentOriginIdx < 0 || currentOriginIdx >= originCatalog.length - 1}
                onClick={() => {
                  if (currentOriginIdx >= 0 && currentOriginIdx < originCatalog.length - 1) {
                    selectOrigin(originCatalog[currentOriginIdx + 1].origin);
                  }
                }}
              >
                Next day →
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => selectOrigin("2013-02-04T00:00:00")}
                title="Jump to pinned scientific reference date 2013-02-04 (CV F1)"
              >
                Ref: 2013-02-04
              </button>
            </div>
          </div>
        </div>

        {/* Optional Multi-Model Compare + Deliberate Standalone Benchmark & Control Exploration */}
        <details
          className="inline-disclosure"
          open={compareOthers.length > 0 || isBenchmarkMethod(methodId) || Boolean(configIdParam)}
        >
          <summary>
            Optional: Compare Multiple Methods, Standalone Benchmarks, or Experimental Controls
            {compareOthers.length > 0 ? ` (${compareOthers.length + 1} aligned methods active)` : ""}
          </summary>

          <div style={{ marginTop: "0.75rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div>
              <div className="field-label" style={{ marginBottom: "0.35rem" }}>
                Overlay Aligned Methods (Same Midnight Origin · 00:00–23:00)
              </div>
              <div className="chip-row" role="group" aria-label="Compare additional methods">
                {ALL_METHOD_LIST.filter((m) => m !== methodId).map((m) => {
                  const pressed = compareOthers.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      className="toggle-chip"
                      aria-pressed={pressed}
                      disabled={Boolean(configIdParam)}
                      onClick={() => toggleCompareMethod(m)}
                    >
                      <span
                        className="season-dot"
                        style={{ background: METHOD_COLORS[m] }}
                        aria-hidden="true"
                      />
                      {METHOD_LABELS[m]}
                    </button>
                  );
                })}
                {compareOthers.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => updateUrl({ compare: null })}
                  >
                    Clear overlays
                  </button>
                )}
              </div>
              {configIdParam && (
                <p className="field-hint" style={{ marginTop: "0.35rem" }}>
                  Multi-method overlay compares canonical primary configurations; reset experimental{" "}
                  <span className="mono">config_id</span> to compare multiple models.
                </p>
              )}
            </div>

            <div className="two-col-grid">
              <div>
                <div className="field-label" style={{ marginBottom: "0.35rem" }}>
                  Deliberate Standalone Benchmark Inspection
                </div>
                <div className="chip-row">
                  {BENCHMARK_METHOD_LIST.map((b) => (
                    <button
                      key={b}
                      type="button"
                      className="toggle-chip"
                      aria-pressed={methodId === b}
                      onClick={() => selectMethod(b)}
                    >
                      {METHOD_LABELS[b]}
                    </button>
                  ))}
                </div>
              </div>

              {availableControlsForMethod.length > 1 && (
                <div className="field-group">
                  <label htmlFor="lab-config-select">Configuration / Experimental Control ({methodId})</label>
                  <select
                    id="lab-config-select"
                    value={configIdParam ?? meta?.primary_configs?.[methodId] ?? ""}
                    onChange={(e) => selectControlConfig(e.target.value)}
                  >
                    {availableControlsForMethod.map((cfg) => (
                      <option key={cfg} value={cfg}>
                        {cfg}
                        {cfg === meta?.primary_configs?.[methodId] ? " (primary)" : " (control)"}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </details>
      </section>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={() => setRetryTick((n) => n + 1)}
          context="Forecast replay"
        />
      )}

      {loading && !primarySeriesMeta && (
        <LoadingPanel label={`Loading ${revealed ? "revealed" : "blind"} replay for ${origin}…`} />
      )}

      {!metaLoading && !loading && !primarySeriesMeta && (
        <section className="lab-unavailable-card" aria-label="Forecast replay workspace status">
          <div>
            <div className="section-heading-row" style={{ marginBottom: "0.6rem" }}>
              <UiIcon name="flask" size={22} />
              <h2 style={{ margin: 0 }}>Forecast Replay Artifacts Unavailable</h2>
            </div>
            <p className="page-subtitle" style={{ marginBottom: "1rem" }}>
              The interactive 24-hour replay requires the backend serving API in full release or fixture mode
              (<span className="mono">/api/v1/forecast</span>). In analytics-only mode or when the API is offline,
              forecast values are never fabricated.
            </p>
            <div className="cta-row" style={{ marginTop: 0 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  retryMeta();
                  setRetryTick((n) => n + 1);
                }}
              >
                Retry Release Connection
              </button>
              <Link to="/analytics" className="btn">
                <UiIcon name="analytics_nav" size={15} />
                <span>Open Energy Analytics</span>
              </Link>
              <Link to="/methods" className="btn">
                <UiIcon name="methodology" size={15} />
                <span>Read Protocol v2.0</span>
              </Link>
            </div>
          </div>

          <div className="lab-unavailable-checklist">
            <div className="lab-unavailable-item">
              <UiIcon name="shield_check" size={16} />
              <span>
                <strong>Blind-Safe Policy:</strong> Every midnight origin opens with zero target-day actuals until
                voluntary reveal.
              </span>
            </div>
            <div className="lab-unavailable-item">
              <UiIcon name="layers" size={16} />
              <span>
                <strong>Coverage:</strong> 392 eligible midnight origins across CV (F1–F5), Validation, and Exposed
                Final Test.
              </span>
            </div>
            <div className="lab-unavailable-item">
              <UiIcon name="target" size={16} />
              <span>
                <strong>Methods:</strong> XGBoost, SARIMAX, Ridge, ARIMA + Weekly, Yesterday, and Four-Week benchmarks.
              </span>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          Approved Refinement A — Hybrid Layout
          A. Full-Width 24-Hour Forecast Chart
          B. Selected Hour Strip directly beneath chart
          C. Expandable Technical Details beneath strip
         ===================================================================== */}
      {primarySeriesMeta && (
        <div className="lab-chart-stage">
          {/* A. Full-Width Forecast Instrument */}
          <section className="card card-elevated" style={{ marginBottom: 0 }} aria-labelledby="lab-chart-heading">
            <div className="chart-header-row">
              <div>
                <h2 id="lab-chart-heading">
                  {formatRecordedDate(origin)} · {METHOD_LABELS[methodId]}
                  {isMultiCompare ? ` + ${compareOthers.length} compared` : ""}
                </h2>
                <p className="field-hint" style={{ margin: 0 }}>
                  <span className="mono">
                    {activePhase ? PHASE_LABELS[activePhase] ?? activePhase : ""}
                    {activeFoldId && activeFoldId !== "none" ? ` (${activeFoldId})` : ""} · config=
                    {primarySeriesMeta.config_id} · fit={primarySeriesMeta.fit_id}
                  </span>
                </p>
              </div>

              <div className="chip-row">
                {!revealed ? (
                  <button
                    type="button"
                    className="btn btn-reveal"
                    onClick={() => setRevealed(true)}
                    disabled={loading}
                  >
                    Reveal Observed Usage
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setRevealed(false)}
                    disabled={loading}
                  >
                    Hide Actuals (Return Blind)
                  </button>
                )}
              </div>
            </div>

            <ForecastReplayChart
              origin={origin}
              unit={activeUnit}
              history={[]}
              series={chartSeries}
              actuals={chartActuals}
              revealed={activeRevealed}
              displayMode="forecast-only"
              selectedForecastH={selectedH}
              onSelectForecastH={selectForecastHour}
            />

            {/* Keyboard & Mobile Hour Selector */}
            <div style={{ marginTop: "0.55rem" }}>
              <div className="chart-header-row">
                <span className="field-label">Select Forecast Hour (00:00–23:00 recorded clock)</span>
                <div className="chip-row">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => selectForecastHour(selectedH > 1 ? selectedH - 1 : 24)}
                  >
                    ← Prev hr
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => selectForecastHour(selectedH < 24 ? selectedH + 1 : 1)}
                  >
                    Next hr →
                  </button>
                </div>
              </div>

              <div className="hour-strip" role="group" aria-label="Forecast horizons 1 through 24">
                {primarySeriesMeta.points.map((pt) => (
                  <button
                    key={pt.h}
                    type="button"
                    className={selectedH === pt.h ? "hour-btn active" : "hour-btn"}
                    aria-pressed={selectedH === pt.h}
                    onClick={() => selectForecastHour(pt.h)}
                  >
                    {formatRecordedHour(pt.target_ts)}
                  </button>
                ))}
              </div>
            </div>

            {/* Revealed Daily MAE Summary (STRICTLY only when activeRevealed === true) */}
            {activeRevealed && (
              <div className="kpi-grid reveal-fade-in" style={{ marginTop: "1rem", marginBottom: 0 }}>
                {isMultiCompare && compareData ? (
                  compareData.series.map((s) => (
                    <div
                      key={s.method_id}
                      className="kpi-card"
                      style={{ borderTopColor: METHOD_COLORS[s.method_id] }}
                    >
                      <div className="kpi-label">{METHOD_LABELS[s.method_id]} Daily MAE</div>
                      <div className="kpi-value mono">{formatFixed(s.daily_mae, 6)}</div>
                      <div className="kpi-note mono">{s.config_id} · 24h</div>
                    </div>
                  ))
                ) : (
                  singleData?.revealed && (
                    <div className="kpi-card" style={{ borderTopColor: METHOD_COLORS[singleData.method_id] }}>
                      <div className="kpi-label">{METHOD_LABELS[singleData.method_id]} Daily MAE (24h)</div>
                      <div className="kpi-value mono">{formatFixed(singleData.daily_mae, 6)}</div>
                      <div className="kpi-note">{activeUnit}</div>
                    </div>
                  )
                )}
              </div>
            )}
          </section>

          {/* B. Selected Hour Strip directly beneath the chart */}
          {selectedForecastPt && (
            <section className="selected-hour-strip" aria-label="Selected Hour Strip">
              <div className="strip-cell">
                <span className="strip-label">Selected Hour</span>
                <span className="strip-value strip-value-gold">
                  {formatRecordedHour(selectedForecastPt.target_ts)}
                </span>
                <span className="strip-sub mono">
                  h={selectedForecastPt.h} · {selectedForecastPt.target_ts.slice(0, 10)}
                </span>
              </div>

              <div className="strip-cell">
                <span className="strip-label">Issued Forecast</span>
                <span className="strip-value strip-value-blue">
                  {formatFixed(selectedForecastPt.y_pred, 6)}
                </span>
                <span className="strip-sub">{activeUnit}</span>
              </div>

              <div className="strip-cell">
                <span className="strip-label">Observed Usage</span>
                {hasRevealedPoint ? (
                  <>
                    <span className="strip-value strip-value-mint reveal-fade-in">
                      {formatFixed(selectedForecastPt.y_true, 6)}
                    </span>
                    <span className="strip-sub">{activeUnit}</span>
                  </>
                ) : (
                  <>
                    <span className="strip-value" style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                      Hidden (Blind)
                    </span>
                    <span className="strip-sub">Reveal to inspect actuals</span>
                  </>
                )}
              </div>

              <div className="strip-cell">
                <span className="strip-label">Signed Error</span>
                {hasRevealedPoint ? (
                  <>
                    <span
                      className={`strip-value reveal-fade-in ${
                        (selectedForecastPt.signed_error ?? 0) > 0 ? "strip-value-coral" : "strip-value-mint"
                      }`}
                    >
                      {formatSigned(selectedForecastPt.signed_error, 6)}
                    </span>
                    <span className="strip-sub">pred − actual</span>
                  </>
                ) : (
                  <>
                    <span className="strip-value" style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                      —
                    </span>
                    <span className="strip-sub">Available after reveal</span>
                  </>
                )}
              </div>

              <div className="strip-cell">
                <span className="strip-label">Active Model</span>
                <span className="strip-value" style={{ fontSize: "0.95rem", fontFamily: "var(--font-sans)" }}>
                  {METHOD_LABELS[primarySeriesMeta.method_id]}
                </span>
                <span className="strip-sub mono">{primarySeriesMeta.config_id}</span>
              </div>

              <div className="strip-actions">
                {explainHref && (
                  <Link to={explainHref} className="btn btn-brass btn-sm">
                    {isTrainedMethod(primarySeriesMeta.method_id)
                      ? "Explain this Hour →"
                      : "How this method works →"}
                  </Link>
                )}
                <Link to={engineeringHref} className="btn btn-sm">
                  {activeRevealed ? "Trace in Data Engineering →" : "Trace in Data Engineering →"}
                </Link>
              </div>
            </section>
          )}

          {/* C. Expandable Technical Details directly beneath the strip */}
          {selectedForecastPt && (
            <details className="lab-technical-details">
              <summary>
                <span>
                  Technical Details &amp; Scientific Identity ·{" "}
                  <span className="mono">{selectedForecastPt.target_ts}</span>
                </span>
                <span className="badge badge-neutral">
                  {isMultiCompare
                    ? `${compareData?.series.length ?? 1} aligned models`
                    : `fit=${primarySeriesMeta.fit_id}`}
                </span>
              </summary>

              <div className="lab-technical-details-body">
                <div className="two-col-grid">
                  <div>
                    <h3 style={{ marginTop: 0 }}>Forecast Record Metadata</h3>
                    <dl className="inspector-kv">
                      <dt>Midnight origin</dt>
                      <dd className="mono">{origin}</dd>
                      <dt>Target recorded hour</dt>
                      <dd className="mono">{selectedForecastPt.target_ts}</dd>
                      <dt>Method &amp; config</dt>
                      <dd>
                        {METHOD_LABELS[primarySeriesMeta.method_id]} (
                        <span className="mono">{primarySeriesMeta.config_id}</span>)
                      </dd>
                      <dt>Fit ID</dt>
                      <dd className="mono">{primarySeriesMeta.fit_id}</dd>
                      <dt>Evaluation slice</dt>
                      <dd className="mono">
                        {activePhase}
                        {activeFoldId && activeFoldId !== "none" ? ` / ${activeFoldId}` : ""}
                      </dd>
                    </dl>
                  </div>

                  <div>
                    <h3 style={{ marginTop: 0 }}>
                      {isMultiCompare ? "Aligned Model Comparison at Selected Hour" : "Blind-Safe Provenance & Context"}
                    </h3>
                    <dl className="inspector-kv">
                      {isMultiCompare &&
                        compareData &&
                        compareData.series.map((s) => {
                          const pt = s.points.find((p) => p.h === selectedForecastPt.h);
                          return (
                            <div key={s.method_id} style={{ display: "contents" }}>
                              <dt>{METHOD_LABELS[s.method_id]}</dt>
                              <dd className="mono">
                                {formatFixed(pt?.y_pred, 6)} {activeUnit}
                              </dd>
                            </div>
                          );
                        })}

                      {selectedRevealedHourly && (
                        <>
                          <dt>Complete homes (hour)</dt>
                          <dd>
                            {selectedRevealedHourly.homes_complete?.toLocaleString() ?? "—"} /{" "}
                            {selectedRevealedHourly.homes_reporting?.toLocaleString() ?? "—"} reporting
                          </dd>
                          <dt>Realized ERA5 weather</dt>
                          <dd>
                            {formatFixed(selectedRevealedHourly.wx_temp_c, 1)} °C ·{" "}
                            {formatFixed(selectedRevealedHourly.wx_precip_mm, 2)} mm (retrospective only)
                          </dd>
                        </>
                      )}
                    </dl>
                    <p className="field-hint" style={{ marginBottom: 0 }}>
                      Explanations carry the exact 8-field scientific key and remain blind-safe (no forecast-day actuals).
                      Data Engineering trace routes to issue-time features while blind, and to the Gold hour record after
                      reveal.
                    </p>
                  </div>
                </div>
              </div>
            </details>
          )}
        </div>
      )}

      {/* Post-Reveal Realized Weather & Panel Coverage Context (STRICTLY omitted when blind) */}
      {activeRevealed && activePostRevealContext && (
        <section className="card reveal-fade-in" aria-labelledby="post-reveal-ctx-heading">
          <div className="chart-header-row">
            <h2 id="post-reveal-ctx-heading">Post-Reveal Context · Realized Weather &amp; Panel Coverage</h2>
            <span className="badge badge-warn">
              Retrospective Only · {activePostRevealContext.clock_status} / {activePostRevealContext.wx_match_status}
            </span>
          </div>
          <p className="field-hint">
            Shown exclusively after reveal. ERA5 realized weather and target-day home counts were never supplied as
            predictive model inputs.
          </p>

          {activePostRevealContext.daily_summary && (
            <div className="kpi-grid" style={{ marginBottom: 0 }}>
              <div className="kpi-card" style={{ borderTopColor: "var(--accent-blue)" }}>
                <div className="kpi-label">Daily Temperature Range</div>
                <div className="kpi-value mono">
                  {formatFixed(activePostRevealContext.daily_summary.min_temp_c, 1)}° –{" "}
                  {formatFixed(activePostRevealContext.daily_summary.max_temp_c, 1)}°C
                </div>
                <div className="kpi-note">
                  Mean {formatFixed(activePostRevealContext.daily_summary.mean_temp_c, 1)} °C
                </div>
              </div>
              <div className="kpi-card" style={{ borderTopColor: "var(--accent-lavender)" }}>
                <div className="kpi-label">Total Precipitation</div>
                <div className="kpi-value mono">
                  {formatFixed(activePostRevealContext.daily_summary.total_precip_mm, 2)} mm
                </div>
                <div className="kpi-note">
                  Mean RH {formatFixed(activePostRevealContext.daily_summary.mean_rh_pct, 0)}% · Wind{" "}
                  {formatFixed(activePostRevealContext.daily_summary.mean_wind_ms, 1)} m/s
                </div>
              </div>
              <div className="kpi-card" style={{ borderTopColor: "var(--accent-mint)" }}>
                <div className="kpi-label">Complete Participating Homes</div>
                <div className="kpi-value mono">
                  {activePostRevealContext.daily_summary.min_homes_complete?.toLocaleString() ?? "—"} –{" "}
                  {activePostRevealContext.daily_summary.max_homes_complete?.toLocaleString() ?? "—"}
                </div>
                <div className="kpi-note">
                  Peak hour ({activePostRevealContext.target_ts}):{" "}
                  {activePostRevealContext.homes_complete?.toLocaleString() ?? "—"}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Accessible 24-Hour Tabular View (strictly matches blind vs revealed contract) */}
      {primarySeriesMeta && (
        <section className="card">
          <details>
            <summary className="btn btn-sm">
              View 24-hour forecast table ({activeRevealed ? "with revealed actuals & errors" : "blind pre-reveal"})
            </summary>
            <div className="table-wrap" style={{ marginTop: "0.75rem" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>h</th>
                    <th>Recorded Hour</th>
                    <th>{METHOD_LABELS[primarySeriesMeta.method_id]} y_pred</th>
                    {isMultiCompare &&
                      compareData?.series
                        .filter((s) => s.method_id !== methodId)
                        .map((s) => <th key={s.method_id}>{METHOD_LABELS[s.method_id]} y_pred</th>)}
                    {activeRevealed && (
                      <>
                        <th>Observed y_true</th>
                        <th>Signed Error</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {primarySeriesMeta.points.map((pt) => (
                    <tr key={pt.h} className={pt.h === selectedH ? "row-highlighted" : undefined}>
                      <td>{pt.h}</td>
                      <td className="mono">{pt.target_ts}</td>
                      <td className="mono">{formatFixed(pt.y_pred, 6)}</td>
                      {isMultiCompare &&
                        compareData?.series
                          .filter((s) => s.method_id !== methodId)
                          .map((s) => {
                            const oPt = s.points.find((p) => p.h === pt.h);
                            return (
                              <td key={s.method_id} className="mono">
                                {formatFixed(oPt?.y_pred, 6)}
                              </td>
                            );
                          })}
                      {activeRevealed && "y_true" in pt && (
                        <>
                          <td className="mono" style={{ color: "var(--accent-mint)" }}>
                            {formatFixed(pt.y_true, 6)}
                          </td>
                          <td className="mono">{formatSigned(pt.signed_error, 6)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
