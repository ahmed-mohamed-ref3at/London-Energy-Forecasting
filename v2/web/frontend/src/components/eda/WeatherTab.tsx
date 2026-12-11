import { CSSProperties, useLayoutEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchAnalytics } from "../../api/client";
import { QuantilePoint } from "../Charts";
import { getSeasonTheme, SEASON_THEMES } from "../../styles/seasons";
import { AnalyticsResponseData, WeatherAssocAnalyticsRow } from "../../types/api";
import {
  DAY_TYPE_LABELS,
  fmtInt,
  fmtSigned,
  fmtVal,
  PERIOD_LABELS,
  TIME_BAND_LABELS,
  WEATHER_FIELD_META
} from "./edaConstants";
import { WeatherAssocDivergingChart, WeatherBinsChart } from "./WeatherCoverageDiagCharts";

const WEATHER_PERIODS = ["all", "train", "cv", "validation", "test"];
const TIME_BANDS = ["all", "overnight", "morning", "afternoon", "evening", "late"];

function sortWeatherBins(bins: string[]): string[] {
  const order = ["Q1", "Q2", "Q3", "Q4", "dry", "wet", "missing"];
  return bins.slice().sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) return -1;
      if (ib === -1) return 1;
      return ia - ib;
    }
    const ma = /^\[(-?\d+)/.exec(a);
    const mb = /^\[(-?\d+)/.exec(b);
    if (ma && mb) return Number(ma[1]) - Number(mb[1]);
    return a.localeCompare(b);
  });
}

export function WeatherTab({
  period,
  season,
  dayType,
  timeBand,
  hourBin,
  field,
  adjustment,
  onUpdateParams,
  onResetFilters
}: {
  period: string;
  season: string;
  dayType: string;
  timeBand: string;
  hourBin: string;
  field: string;
  adjustment: string;
  onUpdateParams: (patch: Record<string, string | null>) => void;
  onResetFilters: () => void;
}) {
  const safePeriod = WEATHER_PERIODS.includes(period) ? period : "all";
  const safeField = WEATHER_FIELD_META[field] ? field : "wx_temp_c";
  const safeAdj = adjustment === "raw" ? "raw" : "calendar_residual";

  // Enforce Youssef's exact weather filter matrix without clumsy deadlocks:
  // 1) Either season != 'all' (with day_type='all', hour_bin='all') OR day_type != 'all' (with season='all')
  // 2) hour_bin != 'all' is only supported on period in {all, train} with season='all' and time_band='all'
  const canUseHourBin = safePeriod === "all" || safePeriod === "train";
  const effectiveHourBin =
    canUseHourBin && /^\d{2}$/.test(hourBin) && Number(hourBin) >= 0 && Number(hourBin) <= 23 ? hourBin : "all";
  const effectiveSeason = effectiveHourBin !== "all" || dayType !== "all" ? "all" : ["DJF", "MAM", "JJA", "SON"].includes(season) ? season : "all";
  const effectiveDayType = effectiveSeason !== "all" ? "all" : ["weekday", "weekend"].includes(dayType) ? dayType : "all";
  const effectiveTimeBand = effectiveHourBin !== "all" ? "all" : TIME_BANDS.includes(timeBand) ? timeBand : "all";

  const [binsData, setBinsData] = useState<AnalyticsResponseData | null>(null);
  const [assocAllRows, setAssocAllRows] = useState<WeatherAssocAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Invalidate the previous result before the browser paints the new filter labels.
  useLayoutEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchAnalytics(
        {
          view: "weather",
          period: safePeriod,
          season: effectiveSeason,
          day_type: effectiveDayType,
          time_band: effectiveTimeBand,
          hour_bin: effectiveHourBin,
          field: safeField,
          adjustment: safeAdj
        },
        controller.signal
      ),
      // Fetch both adjustments for assoc so we can display Raw vs Calendar Residual side-by-side!
      fetchAnalytics(
        {
          view: "assoc",
          period: safePeriod,
          season: effectiveSeason,
          day_type: effectiveDayType,
          time_band: effectiveTimeBand,
          hour_bin: effectiveHourBin
        },
        controller.signal
      )
    ])
      .then(([binsEnv, assocEnv]) => {
        if (controller.signal.aborted) return;
        setBinsData(binsEnv.data);
        setAssocAllRows((assocEnv.data.rows ?? []) as unknown as WeatherAssocAnalyticsRow[]);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [safePeriod, effectiveSeason, effectiveDayType, effectiveTimeBand, effectiveHourBin, safeField, safeAdj, retryToken]);

  const weatherPoints: QuantilePoint[] = useMemo(() => {
    if (!binsData?.summary) return [];
    const validBins = binsData.summary.filter((s) => s.key.bin !== undefined);
    const sortedKeys = sortWeatherBins(validBins.map((s) => String(s.key.bin)));
    const byBin = new Map(validBins.map((s) => [String(s.key.bin), s]));
    return sortedKeys.map((b) => {
      const s = byBin.get(b)!;
      return {
        label: b,
        median: s.median,
        q25: s.q25,
        q75: s.q75,
        iqr: s.iqr,
        n_hours: s.n_hours,
        n_days: s.n_days,
        n_missing: s.n_missing,
        sparse_cell: s.sparse_cell
      };
    });
  }, [binsData]);

  const residualAssocRows = useMemo(
    () => assocAllRows.filter((r) => r.adjustment === "calendar_residual"),
    [assocAllRows]
  );
  const rawAssocRows = useMemo(() => assocAllRows.filter((r) => r.adjustment === "raw"), [assocAllRows]);

  const activeFieldAssoc = useMemo(
    () => assocAllRows.find((r) => r.field === safeField && r.adjustment === safeAdj) ?? null,
    [assocAllRows, safeField, safeAdj]
  );
  const altFieldAssoc = useMemo(
    () =>
      assocAllRows.find(
        (r) => r.field === safeField && r.adjustment === (safeAdj === "calendar_residual" ? "raw" : "calendar_residual")
      ) ?? null,
    [assocAllRows, safeField, safeAdj]
  );

  const strongestResidual = useMemo(() => {
    const valid = residualAssocRows.filter((r) => r.value !== null);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => (Math.abs(b.value ?? 0) > Math.abs(a.value ?? 0) ? b : a), valid[0]);
  }, [residualAssocRows]);

  const sparseBinCount = weatherPoints.filter((p) => p.sparse_cell).length;
  const activeTheme = getSeasonTheme(effectiveSeason);
  const meta = WEATHER_FIELD_META[safeField];

  const hasNonDefaultFilter =
    safePeriod !== "all" ||
    effectiveSeason !== "all" ||
    effectiveDayType !== "all" ||
    effectiveTimeBand !== "all" ||
    effectiveHourBin !== "all" ||
    safeField !== "wx_temp_c" ||
    safeAdj !== "calendar_residual";

  return (
    <div className="eda-root">
      {/* Weather Filter Toolbar */}
      <div className="eda-control-bar" role="region" aria-label="Weather and energy filters">
        <div className="eda-control-row">
          <div className="eda-control-group">
            <label htmlFor="wx-period" className="eda-control-label">
              Named Window
            </label>
            <select
              id="wx-period"
              className="eda-select"
              value={safePeriod}
              onChange={(e) => {
                const nextP = e.target.value;
                onUpdateParams({
                  period: nextP,
                  ...(nextP !== "all" && nextP !== "train" ? { hour_bin: "all" } : {})
                });
              }}
            >
              {WEATHER_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABELS[p] ?? p}
                </option>
              ))}
            </select>
          </div>

          <div className="eda-control-group">
            <label htmlFor="wx-field" className="eda-control-label">
              Realized ERA5 Weather Variable
            </label>
            <select
              id="wx-field"
              className="eda-select"
              value={safeField}
              onChange={(e) => onUpdateParams({ field: e.target.value })}
            >
              {Object.entries(WEATHER_FIELD_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label} ({m.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="wx-adj-lbl">
              Energy Adjustment
            </span>
            <div className="eda-segmented" role="group" aria-labelledby="wx-adj-lbl">
              <button
                type="button"
                className="eda-seg-btn"
                aria-pressed={safeAdj === "calendar_residual"}
                onClick={() => onUpdateParams({ adjustment: "calendar_residual" })}
              >
                Calendar Residual
              </button>
              <button
                type="button"
                className="eda-seg-btn"
                aria-pressed={safeAdj === "raw"}
                onClick={() => onUpdateParams({ adjustment: "raw" })}
              >
                Raw Observed
              </button>
            </div>
          </div>

          <div className="eda-control-group">
            <label htmlFor="wx-timeband" className="eda-control-label">
              Diurnal Time Band
            </label>
            <select
              id="wx-timeband"
              className="eda-select"
              value={effectiveTimeBand}
              onChange={(e) => onUpdateParams({ time_band: e.target.value, hour_bin: "all" })}
            >
              {TIME_BANDS.map((tb) => (
                <option key={tb} value={tb}>
                  {TIME_BAND_LABELS[tb] ?? tb}
                </option>
              ))}
            </select>
          </div>

          {canUseHourBin && (
            <div className="eda-control-group">
              <label htmlFor="wx-hourbin" className="eda-control-label">
                Single Hour (all/train)
              </label>
              <select
                id="wx-hourbin"
                className="eda-select"
                value={effectiveHourBin}
                onChange={(e) =>
                  onUpdateParams({
                    hour_bin: e.target.value,
                    ...(e.target.value !== "all" ? { season: "all", time_band: "all" } : {})
                  })
                }
              >
                <option value="all">All Hours (use Time Band)</option>
                {Array.from({ length: 24 }, (_, hr) => {
                  const hb = String(hr).padStart(2, "0");
                  return (
                    <option key={hb} value={hb}>
                      {hb}:00
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {hasNonDefaultFilter && (
            <button type="button" className="eda-reset-btn" onClick={onResetFilters}>
              Reset Filters
            </button>
          )}
        </div>

        <div className="eda-control-row" style={{ borderTop: "1px dashed #e2e8f0", paddingTop: "0.6rem" }}>
          <div className="eda-control-group">
            <span className="eda-control-label" id="wx-season-lbl">
              Season Slice (sets Day Type = All)
            </span>
            <div className="season-pill-row" role="group" aria-labelledby="wx-season-lbl" style={{ marginTop: 0 }}>
              {(["all", "DJF", "MAM", "JJA", "SON"] as const).map((s) => {
                const th = SEASON_THEMES[s];
                const isActive = effectiveSeason === s && effectiveDayType === "all" && effectiveHourBin === "all";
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
                    onClick={() => onUpdateParams({ season: s, day_type: "all", hour_bin: "all" })}
                  >
                    <span className="season-dot" style={{ background: th.accent }} aria-hidden="true" />
                    {s === "all" ? "All" : `${s} · ${th.name}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="wx-dt-lbl">
              Or Day-Type Slice (sets Season = All)
            </span>
            <div className="eda-segmented" role="group" aria-labelledby="wx-dt-lbl">
              {(["all", "weekday", "weekend"] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  className="eda-seg-btn"
                  aria-pressed={effectiveDayType === dt}
                  onClick={() => onUpdateParams({ day_type: dt, season: "all" })}
                >
                  {DAY_TYPE_LABELS[dt]}
                </button>
              ))}
            </div>
          </div>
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
        <div className="skeleton-chart" aria-label="Loading weather analytics" />
      )}
      {!loading && !error && (
        <>
          {/* Dynamic KPI Strip */}
          <section className="eda-kpi-grid" aria-label="Weather association key metrics">
            <div className="eda-kpi-card" style={{ "--kpi-accent": activeTheme.accent } as CSSProperties}>
              <span className="eda-kpi-label">
                {meta.shortLabel} Spearman <span style={{ textTransform: "none" }}>ρ</span> ({safeAdj})
              </span>
              <span className="eda-kpi-value">{fmtSigned(activeFieldAssoc?.value, 4)}</span>
              <span className="eda-kpi-sub">
                {safeAdj === "calendar_residual" ? "Raw" : "Calendar residual"} comparison:{" "}
                <strong>{fmtSigned(altFieldAssoc?.value, 4)}</strong>
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#79C9F2" } as CSSProperties}>
              <span className="eda-kpi-label">Strongest Residual Covariate</span>
              <span className="eda-kpi-value">
                {strongestResidual
                  ? `${WEATHER_FIELD_META[strongestResidual.field]?.shortLabel ?? strongestResidual.field} (${fmtSigned(strongestResidual.value, 3)})`
                  : "—"}
              </span>
              <span className="eda-kpi-sub">After subtracting F1-train hour × day-type median</span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#64D8AD" } as CSSProperties}>
              <span className="eda-kpi-label">Eligible Sample Support</span>
              <span className="eda-kpi-value">{fmtInt(activeFieldAssoc?.n_hours)} hours</span>
              <span className="eda-kpi-sub">
                {fmtInt(activeFieldAssoc?.n_days)} calendar days · {fmtInt(activeFieldAssoc?.n_missing ?? 0)} null target(s)
              </span>
            </div>

            <div
              className="eda-kpi-card"
              style={{ "--kpi-accent": sparseBinCount > 0 ? "#EDBE70" : "#059669" } as CSSProperties}
            >
              <span className="eda-kpi-label">Weather Bin Support Audit</span>
              <span className="eda-kpi-value">
                {weatherPoints.length - sparseBinCount}/{weatherPoints.length} well-supported
              </span>
              <span className="eda-kpi-sub">
                {sparseBinCount > 0
                  ? `${sparseBinCount} sparse tail bin(s) with n_hours < 30 flagged`
                  : "All active bins have n_hours ≥ 30"}
              </span>
            </div>
          </section>

          {/* SECTION 3A: Weather Bins Quantile Explorer */}
          <article className="eda-section" aria-labelledby="sec-wxbins-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Youssef Y4 · Binned Weather Response</span>
                <h2 id="sec-wxbins-heading">
                  {meta.label} ({meta.unit}) vs. Panel Energy (<span className="mono">{safeAdj}</span>)
                </h2>
                <p className="eda-question">
                  How does panel electricity consumption covary across realized {meta.label.toLowerCase()} regimes once
                  routine diurnal and weekly cycles are accounted for?
                </p>
              </div>
              <span className="badge">Separate physical axes · {meta.unit} vs. kWh/home-hr</span>
            </div>

            {sparseBinCount > 0 && (
              <div className="notice notice-warn" style={{ marginBottom: 0 }}>
                <span className="badge badge-warn">Sparse Cell Warning</span> {sparseBinCount} bin(s) in this slice have{" "}
                <span className="mono">n_hours &lt; 30</span> (rendered with dashed amber borders). Suppress strong
                substantive claims on extreme tail bins.
              </div>
            )}

            {binsData?.status === "empty" ? (
              <div className="notice">
                <strong>Valid Empty Slice:</strong> {binsData.reason ?? "No weather-bin rows match this slice."}
              </div>
            ) : (
              <>
                <div className="eda-insight-box" style={{ "--insight-accent": activeTheme.accent } as CSSProperties}>
                  <div>
                    <span className="eda-insight-title">Binning &amp; Adjustment Interpretation:</span>
                    {meta.ruleNote}{" "}
                    {safeAdj === "calendar_residual" ? (
                      <>
                        Displaying <span className="mono">calendar_residual = y − ref_median(hour_bin, day_type)</span>{" "}
                        fitted strictly on the frozen F1 prefix (<span className="mono">2012-07-01</span> to{" "}
                        <span className="mono">2013-02-01</span>, <span className="mono">n = 5,160h</span>). Positive
                        residuals indicate above-baseline consumption for that clock hour and day type.
                      </>
                    ) : (
                      <>
                        Displaying unadjusted <span className="mono">raw</span> consumption; note that diurnal solar
                        warming (warm afternoons vs. cool evenings) partially masks winter heating covariation until
                        calendar residuals are used.
                      </>
                    )}
                  </div>
                  <div className="eda-insight-limit">
                    <strong>Observational &amp; Non-Predictive Status:</strong> Realized ERA5 reanalysis variables are
                    retrospective context only (<span className="mono">known_at_issue = false</span>; blocked from V2
                    forecasting models) and describe observational covariation, never causal elasticities.
                  </div>
                </div>

                <WeatherBinsChart
                  points={weatherPoints}
                  fieldLabel={meta.label}
                  fieldUnit={meta.unit}
                  adjustment={safeAdj}
                  theme={activeTheme}
                />

                <details className="eda-details">
                  <summary>
                    <span>
                      Underlying {meta.label} Bin Quantiles ({weatherPoints.length} bins · {safeAdj})
                    </span>
                    <span className="mono">weather_bins.csv</span>
                  </summary>
                  <div className="eda-details-body">
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Weather Bin ({meta.unit})</th>
                            <th>Median</th>
                            <th>Q25</th>
                            <th>Q75</th>
                            <th>IQR</th>
                            <th>n_hours</th>
                            <th>n_days</th>
                            <th>n_missing</th>
                            <th>Support</th>
                          </tr>
                        </thead>
                        <tbody>
                          {weatherPoints.map((pt) => (
                            <tr key={pt.label}>
                              <td className="mono">{pt.label}</td>
                              <td>{fmtVal(pt.median)}</td>
                              <td>{fmtVal(pt.q25)}</td>
                              <td>{fmtVal(pt.q75)}</td>
                              <td>{fmtVal(pt.iqr)}</td>
                              <td>{fmtInt(pt.n_hours)}</td>
                              <td>{fmtInt(pt.n_days)}</td>
                              <td>{fmtInt(pt.n_missing ?? 0)}</td>
                              <td>
                                {pt.sparse_cell ? (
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
                  </div>
                </details>
              </>
            )}
          </article>

          {/* SECTION 3B: All-5-Variables Spearman Association Comparison */}
          <article className="eda-section" aria-labelledby="sec-wxassoc-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Youssef Y4 · Multi-Variable Rank Association</span>
                <h2 id="sec-wxassoc-heading">Spearman Rank Associations Across All Five ERA5 Variables</h2>
                <p className="eda-question">
                  Which meteorological variables covary most strongly with panel consumption, and how does removing the
                  diurnal/weekly calendar cycle alter rank correlations?
                </p>
              </div>
              <span className="badge">Dimensionless Spearman ρ (−1 to +1)</span>
            </div>

            <WeatherAssocDivergingChart
              residualRows={residualAssocRows}
              rawRows={rawAssocRows}
              selectedField={safeField}
              onSelectField={(f) => onUpdateParams({ field: f })}
            />

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Weather Variable</th>
                    <th>Calendar Residual Spearman ρ</th>
                    <th>Raw Observed Spearman ρ</th>
                    <th>n_hours</th>
                    <th>n_days</th>
                    <th>n_missing</th>
                    <th>Support</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(WEATHER_FIELD_META).map(([fKey, fMeta]) => {
                    const rRes = residualAssocRows.find((r) => r.field === fKey);
                    const rRaw = rawAssocRows.find((r) => r.field === fKey);
                    const rowRef = rRes ?? rRaw;
                    return (
                      <tr key={fKey}>
                        <td>
                          <strong>{fMeta.label}</strong> <span className="mono">({fKey})</span>
                        </td>
                        <td className="mono">
                          <strong>{fmtSigned(rRes?.value, 4)}</strong>
                        </td>
                        <td className="mono">{fmtSigned(rRaw?.value, 4)}</td>
                        <td>{fmtInt(rowRef?.n_hours)}</td>
                        <td>{fmtInt(rowRef?.n_days)}</td>
                        <td>{fmtInt(rowRef?.n_missing ?? 0)}</td>
                        <td>
                          {rowRef?.sparse_cell ? (
                            <span className="badge badge-warn">Sparse (&lt;30h)</span>
                          ) : (
                            <span className="badge badge-ok">Supported</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>

          {/* SECTION 3C: Provenance, Clock Alignment & BST Sensitivity */}
          <article className="eda-section" aria-labelledby="sec-wxlimits-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Scientific Provenance &amp; Sensitivity</span>
                <h2 id="sec-wxlimits-heading">ERA5 Alignment Rules, Clock Uncertainty &amp; BST Sensitivity</h2>
              </div>
              <Link to="/methods" className="btn" style={{ minHeight: "36px", padding: "0.3rem 0.75rem", fontSize: "0.82rem" }}>
                Full Weather Documentation →
              </Link>
            </div>

            <div className="eda-concept-grid">
              <div className="eda-concept-card">
                <h3>Central London ERA5 Proxy</h3>
                Open-Meteo ERA5 archive (CC-BY-4.0, C3S) queried for <span className="mono">51.5074, -0.1278</span>{" "}
                (returned grid <span className="mono">51.50°N, -0.25°E</span>, 16 m elevation). Zero missing weather
                cells across all 19,864 hourly rows (<span className="mono">wx_match_status = &quot;full&quot;</span>).
              </div>

              <div className="eda-concept-card">
                <h3>Instantaneous vs. Precipitation Join</h3>
                <span className="mono">wx_temp_c</span>, <span className="mono">wx_apparent_c</span>,{" "}
                <span className="mono">wx_rh_pct</span>, and <span className="mono">wx_wind_ms</span> match at{" "}
                <span className="mono">u = hour_start</span>. Because Open-Meteo precipitation sums the preceding hour,{" "}
                <span className="mono">wx_precip_mm</span> for <span className="mono">[u, u+1h)</span> matches{" "}
                <span className="mono">u + 1h</span>.
              </div>

              <div className="eda-concept-card">
                <h3>Recorded Clock (assumed_gmt) &amp; BST Check</h3>
                All four UK DST transitions contain 4 contiguous hours with zero skips or duplicates, but physical UTC is
                unverified (<span className="mono">assumed_gmt</span>). Under a <span className="mono">-1h</span> summer
                BST shift (<span className="mono">JJA, n=4,416h</span>), residual Spearman ρ stays stable (
                <span className="mono">-0.5882</span> vs. <span className="mono">-0.5997</span> on{" "}
                <span className="mono">wx_temp_c</span>).
              </div>
            </div>
          </article>
        </>
      )}
    </div>
  );
}
