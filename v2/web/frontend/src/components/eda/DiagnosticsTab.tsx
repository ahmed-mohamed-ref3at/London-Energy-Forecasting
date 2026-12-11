import { CSSProperties, useLayoutEffect, useMemo, useState } from "react";
import { ApiClientError, fetchAnalytics } from "../../api/client";
import { SEASON_THEMES } from "../../styles/seasons";
import { AcfAnalyticsRow, RecurrenceAnalyticsRow } from "../../types/api";
import { DAY_TYPE_LABELS, fmtInt, fmtSigned, fmtVal, PERIOD_LABELS } from "./edaConstants";
import { AcfCorrelogramPairChart, RecurrenceComparisonChart } from "./WeatherCoverageDiagCharts";

const DIAG_PERIODS = ["all", "train", "cv", "validation", "test"] as const;

const KEY_NOTEBOOK_LAGS: Array<{ lag: number; desc: string }> = [
  { lag: 1, desc: "Previous hour (1h)" },
  { lag: 2, desc: "2 hours" },
  { lag: 12, desc: "Half-day trough (12h)" },
  { lag: 23, desc: "23 hours" },
  { lag: 24, desc: "1 day (diurnal cycle)" },
  { lag: 25, desc: "25 hours" },
  { lag: 48, desc: "2 days" },
  { lag: 72, desc: "3 days" },
  { lag: 96, desc: "4 days" },
  { lag: 120, desc: "5 days" },
  { lag: 144, desc: "6 days" },
  { lag: 167, desc: "167 hours" },
  { lag: 168, desc: "1 week (weekly cycle)" },
  { lag: 169, desc: "169 hours" },
  { lag: 336, desc: "2 weeks (biweekly)" }
];

export function DiagnosticsTab({
  period,
  season,
  dayType,
  onUpdateParams,
  onResetFilters
}: {
  period: string;
  season: string;
  dayType: string;
  onUpdateParams: (patch: Record<string, string | null>) => void;
  onResetFilters: () => void;
}) {
  const safePeriod = (DIAG_PERIODS as ReadonlyArray<string>).includes(period) ? period : "all";
  const safeSeason = ["all", "DJF", "MAM", "JJA", "SON"].includes(season) ? season : "all";
  const safeDayType = ["all", "weekday", "weekend"].includes(dayType) ? dayType : "all";

  const [acfRows, setAcfRows] = useState<AcfAnalyticsRow[]>([]);
  const [recurRows, setRecurRows] = useState<RecurrenceAnalyticsRow[]>([]);
  const [recurEmptyReason, setRecurEmptyReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [maxLag, setMaxLag] = useState<72 | 192 | 336>(336);
  const [showFullLagTable, setShowFullLagTable] = useState(false);
  const [lagSearch, setLagSearch] = useState("");

  // Invalidate the previous result before the browser paints the new filter labels.
  useLayoutEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      // ACF correlograms strictly use the contiguous named window (never stitched seasons/day_types)
      fetchAnalytics({ view: "acf", period: safePeriod }, controller.signal),
      // Youssef's exact timestamp-matched recurrence supports season x day_type filtering
      fetchAnalytics(
        {
          view: "recurrence",
          period: safePeriod,
          season: safeSeason,
          day_type: safeDayType
        },
        controller.signal
      )
    ])
      .then(([acfEnv, recEnv]) => {
        if (controller.signal.aborted) return;
        setAcfRows((acfEnv.data.rows ?? []) as unknown as AcfAnalyticsRow[]);
        setRecurRows((recEnv.data.rows ?? []) as unknown as RecurrenceAnalyticsRow[]);
        setRecurEmptyReason(recEnv.data.status === "empty" ? recEnv.data.reason ?? "Empty slice." : null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [safePeriod, safeSeason, safeDayType, retryToken]);

  const rawAcf = useMemo(() => acfRows.filter((r) => r.series === "raw"), [acfRows]);
  const diffAcf = useMemo(() => acfRows.filter((r) => r.series === "diff24"), [acfRows]);

  const rawByLag = useMemo(() => new Map(rawAcf.map((r) => [r.lag_hours, r])), [rawAcf]);
  const diffByLag = useMemo(() => new Map(diffAcf.map((r) => [r.lag_hours, r])), [diffAcf]);

  const lag24Raw = rawByLag.get(24);
  const lag168Raw = rawByLag.get(168);
  const lag168Diff = diffByLag.get(168);
  const lag336Diff = diffByLag.get(336);

  const displayedLagNumbers = useMemo(() => {
    const baseLags = showFullLagTable
      ? Array.from({ length: 337 }, (_, k) => k)
      : KEY_NOTEBOOK_LAGS.map((k) => k.lag);
    const q = lagSearch.trim();
    if (!q) return baseLags;
    return baseLags.filter((k) => String(k).includes(q));
  }, [showFullLagTable, lagSearch]);

  const keyDescMap = useMemo(() => new Map(KEY_NOTEBOOK_LAGS.map((x) => [x.lag, x.desc])), []);

  return (
    <div className="eda-root">
      {/* Controls */}
      <div className="eda-control-bar" role="region" aria-label="Time series diagnostics filters">
        <div className="eda-control-row">
          <div className="eda-control-group eda-control-group-wide">
            <label htmlFor="diag-period" className="eda-control-label">
              Contiguous Hourly Window (A8 ACF &amp; Y4 Recurrence)
            </label>
            <select
              id="diag-period"
              className="eda-select"
              value={safePeriod}
              onChange={(e) => onUpdateParams({ period: e.target.value })}
            >
              {DIAG_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABELS[p] ?? p}
                </option>
              ))}
            </select>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="diag-season-lbl">
              Recurrence Season Filter (Matched 24h/168h Pairs Only)
            </span>
            <div className="season-pill-row" role="group" aria-labelledby="diag-season-lbl" style={{ marginTop: 0 }}>
              {(["all", "DJF", "MAM", "JJA", "SON"] as const).map((s) => {
                const th = SEASON_THEMES[s];
                const isActive = safeSeason === s;
                return (
                  <button
                    key={s}
                    type="button"
                    className="season-pill"
                    aria-pressed={isActive}
                    style={
                      {
                        "--pill-bg": isActive ? th.soft : "var(--bg-inset)",
                        "--pill-border": isActive ? th.accent : th.border,
                        "--pill-ink": isActive ? th.ink : "var(--text-secondary)"
                      } as CSSProperties
                    }
                    onClick={() => onUpdateParams({ season: s })}
                  >
                    <span className="season-dot" style={{ background: th.accent }} aria-hidden="true" />
                    {s === "all" ? "All" : `${s} · ${th.name}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="diag-dt-lbl">
              Recurrence Day Type
            </span>
            <div className="eda-segmented" role="group" aria-labelledby="diag-dt-lbl">
              {(["all", "weekday", "weekend"] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  className="eda-seg-btn"
                  aria-pressed={safeDayType === dt}
                  onClick={() => onUpdateParams({ day_type: dt })}
                >
                  {dt === "all" ? "All" : dt === "weekday" ? "Weekday" : "Weekend"}
                </button>
              ))}
            </div>
          </div>

          {(safePeriod !== "all" || safeSeason !== "all" || safeDayType !== "all") && (
            <button type="button" className="eda-reset-btn" onClick={onResetFilters}>
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <strong>
            {error.code} (HTTP {error.status || "network"}):
          </strong>{" "}
          {error.message}
          <div className="cta-row">
            <button type="button" className="btn" onClick={() => setRetryToken((t) => t + 1)}>
              Retry Request
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="skeleton-chart" aria-label="Loading time-series autocorrelation diagnostics" />
      )}
      {!loading && !error && (
        <>
          {/* Dynamic KPI Strip */}
          <section className="eda-kpi-grid" aria-label="Autocorrelation key metrics">
            <div className="eda-kpi-card" style={{ "--kpi-accent": "#EDBE70" } as CSSProperties}>
              <span className="eda-kpi-label">Raw ACF at Lag 24h (1 Day)</span>
              <span className="eda-kpi-value">{fmtSigned(lag24Raw?.acf, 4)}</span>
              <span className="eda-kpi-sub">
                Lag 1h: {fmtSigned(rawByLag.get(1)?.acf, 4)} · Lag 12h: {fmtSigned(rawByLag.get(12)?.acf, 4)}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#EB8580" } as CSSProperties}>
              <span className="eda-kpi-label">Raw ACF at Lag 168h (1 Week)</span>
              <span className="eda-kpi-value">{fmtSigned(lag168Raw?.acf, 4)}</span>
              <span className="eda-kpi-sub">
                Lag 336h (2w): {fmtSigned(rawByLag.get(336)?.acf, 4)}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#64D8AD" } as CSSProperties}>
              <span className="eda-kpi-label">Δ24h-Differenced Weekly ACF (168h)</span>
              <span className="eda-kpi-value">{fmtSigned(lag168Diff?.acf, 4)}</span>
              <span className="eda-kpi-sub">
                Lag 24h trough: {fmtSigned(diffByLag.get(24)?.acf, 4)} · Lag 336h: {fmtSigned(lag336Diff?.acf, 4)}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#79C9F2" } as CSSProperties}>
              <span className="eda-kpi-label">Verified Contiguous Grid</span>
              <span className="eda-kpi-value">{fmtInt(lag24Raw?.n_hours)} hours</span>
              <span className="eda-kpi-sub">
                0 internal gaps · Δ24h sample n={fmtInt(lag168Diff?.n_hours)}h
              </span>
            </div>
          </section>

          {/* SECTION 5A & 5B: Notebook A8 — Raw & 24h-Differenced Correlograms */}
          <article className="eda-section" aria-labelledby="sec-a8-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A8 · Raw &amp; Δ24h Correlograms</span>
                <h2 id="sec-a8-heading">Autocorrelation &amp; Seasonal Differencing Diagnostics (Lags 0–336h)</h2>
                <p className="eda-question">
                  Does the contiguous hourly series exhibit persistent daily (24h) and weekly (168h) dependence, and
                  what structure remains after 24-hour seasonal differencing?
                </p>
              </div>
              <span className="badge badge-ok">Contiguous 1h Grid Verified · {safePeriod}</span>
            </div>

            <div className="eda-insight-box" style={{ "--insight-accent": "#79C9F2" } as CSSProperties}>
              <div>
                <span className="eda-insight-title">Stationarity &amp; Weekly Cycle Isolation:</span>
                In the raw level series (<span className="mono">n = {fmtInt(lag24Raw?.n_hours)}</span> contiguous hours),
                every multiple of 24 hours shows intense positive correlation (Lag 24h ={" "}
                <strong>{fmtSigned(lag24Raw?.acf, 4)}</strong>, Lag 168h ={" "}
                <strong>{fmtSigned(lag168Raw?.acf, 4)}</strong>). Applying 24-hour seasonal differencing (
                <span className="mono">Δ₂₄ E_t = E_t − E_{"{t−24}"}</span>) removes the dominant diurnal wave, producing
                a negative lag-24 trough (<strong>{fmtSigned(diffByLag.get(24)?.acf, 4)}</strong>) while cleanly
                isolating genuine weekly recurrence spikes at <strong>Lag 168h ({fmtSigned(lag168Diff?.acf, 4)})</strong>{" "}
                and <strong>Lag 336h ({fmtSigned(lag336Diff?.acf, 4)})</strong>.
              </div>
              <div className="eda-insight-limit">
                <strong>Methodological Guardrail:</strong> Missing observations are never imputed as zero (the single
                terminal null at <span className="mono">2014-02-28 00:00:00</span> is excluded on{" "}
                <span className="mono">all</span>). Season and day-type filters are intentionally not applied to full
                correlograms because stitching non-adjacent days creates artificial lag jumps. High autocorrelation
                motivates lag/seasonal benchmarks (<span className="mono">yesterday</span>,{" "}
                <span className="mono">weekly</span>) but is descriptive temporal structure — never causal proof or
                evidence that one forecasting model family is superior.
              </div>
            </div>

            <AcfCorrelogramPairChart
              rawRows={rawAcf}
              diffRows={diffAcf}
              maxLag={maxLag}
              onChangeMaxLag={setMaxLag}
            />

            <details className="eda-details" open>
              <summary>
                <span>
                  {showFullLagTable
                    ? `Complete Correlogram Table (0–336h · ${displayedLagNumbers.length} rows)`
                    : "Key Diagnostic Lags Table (Notebook A8 · 15 Benchmark Lags)"}
                </span>
                <span className="mono">acf.csv</span>
              </summary>
              <div className="eda-details-body">
                <div className="eda-table-controls">
                  <input
                    type="search"
                    className="eda-search-input"
                    placeholder="Filter by lag hour (e.g. 24, 168, 336)…"
                    aria-label="Filter autocorrelation lags"
                    value={lagSearch}
                    onChange={(e) => setLagSearch(e.target.value)}
                  />
                  <button
                    type="button"
                    className="eda-legend-btn"
                    aria-pressed={showFullLagTable}
                    onClick={() => setShowFullLagTable((v) => !v)}
                  >
                    {showFullLagTable ? "Show 15 Key Lags Only" : "Show All 337 Lags (0–336h)"}
                  </button>
                </div>

                <div className="table-wrap" style={{ maxHeight: showFullLagTable ? "380px" : undefined, overflowY: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Lag (Hours)</th>
                        <th>Temporal Offset</th>
                        <th>Raw Series ACF</th>
                        <th>24h-Differenced ACF (Δ24)</th>
                        <th>±95% White-Noise Bound</th>
                        <th>Raw n_hours</th>
                        <th>Δ24 n_hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedLagNumbers.map((lag) => {
                        const r = rawByLag.get(lag);
                        const d = diffByLag.get(lag);
                        const desc =
                          keyDescMap.get(lag) ??
                          (lag === 0
                            ? "Zero lag (identity)"
                            : lag % 24 === 0
                            ? `${lag / 24} day(s) exact`
                            : `${Math.floor(lag / 24)}d ${lag % 24}h`);
                        return (
                          <tr key={lag}>
                            <td className="mono">
                              <strong>{lag}h</strong>
                            </td>
                            <td>{desc}</td>
                            <td className="mono">{fmtSigned(r?.acf, 4)}</td>
                            <td className="mono">{fmtSigned(d?.acf, 4)}</td>
                            <td className="mono">±{fmtVal(r?.ci95_bound, 4)}</td>
                            <td>{fmtInt(r?.n_hours)}</td>
                            <td>{fmtInt(d?.n_hours)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </article>

          {/* SECTION 5C: Youssef's Matched-Timestamp Recurrence (Supports Season x Day Type) */}
          <article className="eda-section" aria-labelledby="sec-recur-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Youssef Y4 · Matched-Timestamp Recurrence</span>
                <h2 id="sec-recur-heading">
                  Exact Timestamp-Matched Daily (24h) vs. Weekly (168h) Recurrence
                </h2>
                <p className="eda-question">
                  When restricting strictly to timestamps where y_t, y_{"{t−24h}"}, and y_{"{t−168h}"} are all defined,
                  how do daily and weekly persistence compare across seasons and day types?
                </p>
              </div>
              <span className="badge">
                {SEASON_THEMES[safeSeason]?.name ?? safeSeason} · {DAY_TYPE_LABELS[safeDayType]}
              </span>
            </div>

            {recurEmptyReason ? (
              <div className="notice">
                <strong>Valid Empty Slice:</strong> {recurEmptyReason}
              </div>
            ) : (
              <>
                <div className="eda-insight-box" style={{ "--insight-accent": "#EB8580" } as CSSProperties}>
                  <div>
                    <span className="eda-insight-title">Global ACF vs. Matched Pairwise Pearson Explained:</span>
                    Unlike global-variance correlograms above (<span className="mono">n = 19,863h</span> on{" "}
                    <span className="mono">all</span>, <span className="mono">ACF = +0.9644 / +0.9531</span>),{" "}
                    <span className="mono">recurrence.csv</span> evaluates pairwise Pearson <span className="mono">r</span>{" "}
                    and signed differences on the exact common-support set where both 24h and 168h predecessors exist (
                    <span className="mono">n = 19,695h</span> on <span className="mono">all</span>,{" "}
                    <span className="mono">r = +0.9666 / +0.9600</span>), allowing valid stratification by{" "}
                    <strong>Season</strong> and <strong>Day Type</strong> without stitching discontinuities. Notice how on{" "}
                    <strong>Weekends</strong> or Monday/Saturday transitions, Lag 168h (same weekday last week) narrows
                    dispersion relative to Lag 24h!
                  </div>
                </div>

                <RecurrenceComparisonChart rows={recurRows} />

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Lag (Hours)</th>
                        <th>Measure</th>
                        <th>Statistic</th>
                        <th>Value</th>
                        <th>Unit</th>
                        <th>Matched n_hours</th>
                        <th>Matched n_days</th>
                        <th>Support</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recurRows.map((r, i) => (
                        <tr key={`${r.lag_hours}-${r.measure}-${r.stat}-${i}`}>
                          <td className="mono">
                            <strong>{r.lag_hours}h</strong>
                          </td>
                          <td className="mono">{r.measure}</td>
                          <td className="mono">{r.stat}</td>
                          <td className="mono">
                            {r.stat === "pearson" ? fmtVal(r.value, 4) : fmtSigned(r.value, 4)}
                          </td>
                          <td>{r.unit}</td>
                          <td>{fmtInt(r.n_hours)}</td>
                          <td>{fmtInt(r.n_days)}</td>
                          <td>
                            {r.sparse_cell ? (
                              <span className="badge badge-warn">Sparse (&lt;30h)</span>
                            ) : (
                              <span className="badge badge-ok">Supported</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </article>
        </>
      )}
    </div>
  );
}
