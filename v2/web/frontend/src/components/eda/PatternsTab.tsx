import { CSSProperties, useLayoutEffect, useMemo, useState } from "react";
import { ApiClientError, fetchAnalytics } from "../../api/client";
import { getSeasonTheme, SEASON_THEMES } from "../../styles/seasons";
import { AnalyticsSummaryItem, WeekdayHeatmapAnalyticsRow } from "../../types/api";
import {
  DAY_TYPE_LABELS,
  fmtInt,
  fmtSigned,
  fmtVal,
  PERIOD_LABELS,
  WEEKDAY_FULL_NAMES,
  WEEKDAY_ORDER
} from "./edaConstants";
import {
  HeatmapMetric,
  HourlyProfilePoint,
  IntradayProfileChart,
  SeasonalProfilesChart,
  SeasonalSeriesData,
  WeekdayHourHeatmap,
  WeekdayWeekendChart,
  WeekdayWeekendHourRow
} from "./PatternsCharts";

const PATTERN_PERIODS = ["all", "train", "cv", "validation", "test"];
const SEASON_CODES = ["DJF", "MAM", "JJA", "SON"] as const;
const CONTRAST_HOURS = [7, 9, 12, 15, 19, 22];

function toHourlyPoints(items: AnalyticsSummaryItem[]): HourlyProfilePoint[] {
  return items
    .filter((s) => s.key.hour_bin !== "all" && /^\d{2}$/.test(String(s.key.hour_bin)))
    .sort((a, b) => Number(a.key.hour_bin) - Number(b.key.hour_bin))
    .map((s) => {
      const hr = Number(s.key.hour_bin);
      return {
        hour: hr,
        label: `${String(s.key.hour_bin)}:00`,
        median: s.median,
        q25: s.q25,
        q75: s.q75,
        iqr: s.iqr,
        mean: s.mean ?? null,
        n_hours: s.n_hours,
        n_days: s.n_days,
        sparse_cell: s.sparse_cell
      };
    });
}

export function PatternsTab({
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
  const safePeriod = PATTERN_PERIODS.includes(period) ? period : "all";
  const safeSeason = ["all", "DJF", "MAM", "JJA", "SON"].includes(season) ? season : "all";
  const safeDayType = ["all", "weekday", "weekend"].includes(dayType) ? dayType : "all";

  const [profileSummary, setProfileSummary] = useState<AnalyticsSummaryItem[]>([]);
  const [contrastSummary, setContrastSummary] = useState<AnalyticsSummaryItem[]>([]);
  const [heatmapRows, setHeatmapRows] = useState<WeekdayHeatmapAnalyticsRow[]>([]);
  const [heatmapEmptyReason, setHeatmapEmptyReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Interactive chart toggles
  const [showMean, setShowMean] = useState(false);
  const [wwShowIqr, setWwShowIqr] = useState(false);
  const [wwDiffMode, setWwDiffMode] = useState<"pct" | "abs">("pct");
  const [hmMetric, setHmMetric] = useState<HeatmapMetric>("median");
  const [hmShowValues, setHmShowValues] = useState(true);
  const [showAll24Contrast, setShowAll24Contrast] = useState(false);

  // Invalidate the previous result before the browser paints the new filter labels.
  useLayoutEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      // Fetch all season x day_type x hour_bin combinations for safePeriod in a single request
      fetchAnalytics(
        {
          view: "profile",
          period: safePeriod,
          weekday: "all",
          measure: "hourly_panel_energy"
        },
        controller.signal
      ),
      fetchAnalytics(
        {
          view: "profile",
          period: safePeriod,
          weekday: "all",
          hour_bin: "all",
          measure: "evening_minus_overnight"
        },
        controller.signal
      ),
      fetchAnalytics(
        {
          view: "heatmap",
          period: safePeriod,
          season: safeSeason
        },
        controller.signal
      )
    ])
      .then(([profEnv, contEnv, hmEnv]) => {
        if (controller.signal.aborted) return;
        setProfileSummary(profEnv.data.summary ?? []);
        setContrastSummary(contEnv.data.summary ?? []);
        setHeatmapRows((hmEnv.data.rows ?? []) as unknown as WeekdayHeatmapAnalyticsRow[]);
        setHeatmapEmptyReason(hmEnv.data.status === "empty" ? hmEnv.data.reason ?? "Empty slice." : null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [safePeriod, safeSeason, retryToken]);

  const activeTheme = getSeasonTheme(safeSeason);

  // A3: Intraday profile for (safePeriod, safeSeason, safeDayType)
  const intradayPoints = useMemo(() => {
    const sub = profileSummary.filter(
      (s) => String(s.key.season) === safeSeason && String(s.key.day_type) === safeDayType
    );
    return toHourlyPoints(sub);
  }, [profileSummary, safeSeason, safeDayType]);

  const eveMinusOff = useMemo(
    () =>
      contrastSummary.find(
        (s) => String(s.key.season) === safeSeason && String(s.key.day_type) === safeDayType
      ) ?? null,
    [contrastSummary, safeSeason, safeDayType]
  );

  const intradayStats = useMemo(() => {
    const valid = intradayPoints.filter((p) => p.median !== null);
    if (valid.length === 0) return null;
    const peak = valid.reduce((a, b) => ((b.median ?? -1) > (a.median ?? -1) ? b : a), valid[0]);
    const trough = valid.reduce((a, b) => ((b.median ?? 999) < (a.median ?? 999) ? b : a), valid[0]);
    const ratio = trough.median && trough.median > 0 && peak.median ? peak.median / trough.median : null;
    const totalHours = valid.reduce((acc, cur) => acc + cur.n_hours, 0);
    return { peak, trough, ratio, totalHours };
  }, [intradayPoints]);

  // A4: Weekday vs Weekend for (safePeriod, safeSeason)
  const weekdayWeekendRows: WeekdayWeekendHourRow[] = useMemo(() => {
    const wdPts = toHourlyPoints(
      profileSummary.filter((s) => String(s.key.season) === safeSeason && String(s.key.day_type) === "weekday")
    );
    const wePts = toHourlyPoints(
      profileSummary.filter((s) => String(s.key.season) === safeSeason && String(s.key.day_type) === "weekend")
    );
    const wdMap = new Map(wdPts.map((p) => [p.hour, p]));
    const weMap = new Map(wePts.map((p) => [p.hour, p]));

    return Array.from({ length: 24 }, (_, hr) => {
      const wd = wdMap.get(hr);
      const we = weMap.get(hr);
      const wdm = wd?.median ?? null;
      const wem = we?.median ?? null;
      const diff = wdm !== null && wem !== null ? wem - wdm : null;
      const pct = diff !== null && wdm !== null && wdm > 0 ? (100 * diff) / wdm : null;
      return {
        hour: hr,
        label: `${String(hr).padStart(2, "0")}:00`,
        weekdayMed: wdm,
        weekdayQ25: wd?.q25 ?? null,
        weekdayQ75: wd?.q75 ?? null,
        weekdayHours: wd?.n_hours ?? 0,
        weekendMed: wem,
        weekendQ25: we?.q25 ?? null,
        weekendQ75: we?.q75 ?? null,
        weekendHours: we?.n_hours ?? 0,
        diffKwh: diff,
        pctDiff: pct
      };
    });
  }, [profileSummary, safeSeason]);

  const wwInsights = useMemo(() => {
    const valid = weekdayWeekendRows.filter((r) => r.weekdayMed !== null && r.weekendMed !== null);
    if (valid.length === 0) return null;
    const wdPeak = valid.reduce((a, b) => ((b.weekdayMed ?? -1) > (a.weekdayMed ?? -1) ? b : a), valid[0]);
    const wePeak = valid.reduce((a, b) => ((b.weekendMed ?? -1) > (a.weekendMed ?? -1) ? b : a), valid[0]);
    const midday = valid.filter((r) => r.hour >= 11 && r.hour <= 15);
    const wdMidMean = midday.reduce((acc, r) => acc + (r.weekdayMed ?? 0), 0) / Math.max(midday.length, 1);
    const weMidMean = midday.reduce((acc, r) => acc + (r.weekendMed ?? 0), 0) / Math.max(midday.length, 1);
    const middayPct = wdMidMean > 0 ? (100 * (weMidMean - wdMidMean)) / wdMidMean : null;
    const hr07 = valid.find((r) => r.hour === 7);
    const wdTotal = valid.reduce((acc, r) => acc + r.weekdayHours, 0);
    const weTotal = valid.reduce((acc, r) => acc + r.weekendHours, 0);
    return { wdPeak, wePeak, middayPct, hr07, wdTotal, weTotal };
  }, [weekdayWeekendRows]);

  // A5: Heatmap top-5 and bottom-5 cells
  const heatmapRankings = useMemo(() => {
    const valid = heatmapRows.filter((c) => c.median !== null && c.n_hours > 0);
    const sortedDesc = valid.slice().sort((a, b) => (b.median ?? 0) - (a.median ?? 0));
    const sortedAsc = valid.slice().sort((a, b) => (a.median ?? 0) - (b.median ?? 0));
    const sparseCount = valid.filter((c) => c.sparse_cell).length;
    return {
      top5: sortedDesc.slice(0, 5),
      bottom5: sortedAsc.slice(0, 5),
      sparseCount
    };
  }, [heatmapRows]);

  // A6: Seasonal profiles for (safePeriod, safeDayType)
  const seasonalSeries: SeasonalSeriesData[] = useMemo(() => {
    return SEASON_CODES.map((code) => ({
      seasonCode: code,
      points: toHourlyPoints(
        profileSummary.filter((s) => String(s.key.season) === code && String(s.key.day_type) === safeDayType)
      )
    }));
  }, [profileSummary, safeDayType]);

  const seasonalSummaryTable = useMemo(() => {
    return seasonalSeries
      .map((s) => {
        const valid = s.points.filter((p) => p.median !== null);
        if (valid.length === 0) {
          return {
            code: s.seasonCode,
            name: SEASON_THEMES[s.seasonCode].name,
            hours: 0,
            peakHour: "—",
            peakKwh: null,
            troughHour: "—",
            troughKwh: null,
            amplitude: null,
            ratio: null
          };
        }
        const peak = valid.reduce((a, b) => ((b.median ?? -1) > (a.median ?? -1) ? b : a), valid[0]);
        const trough = valid.reduce((a, b) => ((b.median ?? 999) < (a.median ?? 999) ? b : a), valid[0]);
        const amp = peak.median !== null && trough.median !== null ? peak.median - trough.median : null;
        const ratio = peak.median !== null && trough.median && trough.median > 0 ? peak.median / trough.median : null;
        const hours = valid.reduce((acc, r) => acc + r.n_hours, 0);
        return {
          code: s.seasonCode,
          name: SEASON_THEMES[s.seasonCode].name,
          hours,
          peakHour: peak.label,
          peakKwh: peak.median,
          troughHour: trough.label,
          troughKwh: trough.median,
          amplitude: amp,
          ratio
        };
      });
  }, [seasonalSeries]);

  const sparseIntradayCount = intradayPoints.filter((p) => p.sparse_cell).length;

  return (
    <div className="eda-root">
      {/* Shared Filter Bar */}
      <div className="eda-control-bar" role="region" aria-label="Consumption Patterns filters">
        <div className="eda-control-row">
          <div className="eda-control-group eda-control-group-wide">
            <label htmlFor="patterns-period" className="eda-control-label">
              Protocol Window
            </label>
            <select
              id="patterns-period"
              className="eda-select"
              value={safePeriod}
              onChange={(e) => onUpdateParams({ period: e.target.value })}
            >
              {PATTERN_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABELS[p] ?? p}
                </option>
              ))}
            </select>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="patterns-season-lbl">
              Meteorological Season (A3, A4 &amp; A5)
            </span>
            <div className="season-pill-row" role="group" aria-labelledby="patterns-season-lbl" style={{ marginTop: 0 }}>
              {(["all", ...SEASON_CODES] as const).map((s) => {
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
                        "--pill-border": isActive ? th.accent : "var(--border-structural)",
                        "--pill-ink": isActive ? th.ink : "var(--text-secondary)"
                      } as CSSProperties
                    }
                    onClick={() => onUpdateParams({ season: s })}
                  >
                    <span className="season-dot" style={{ background: th.accent }} aria-hidden="true" />
                    {s === "all" ? "All Seasons" : `${s} · ${th.name}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="patterns-dt-lbl">
              Day Type (A3 &amp; A6)
            </span>
            <div className="eda-segmented" role="group" aria-labelledby="patterns-dt-lbl">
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
        <div className="skeleton-chart" aria-label="Loading consumption pattern profiles" />
      )}
      {!loading && !error && (
        <>
          {/* Dynamic KPI Strip */}
          <section className="eda-kpi-grid" aria-label="Consumption pattern key metrics">
            <div className="eda-kpi-card" style={{ "--kpi-accent": "var(--accent-gold)" } as CSSProperties}>
              <span className="eda-kpi-label">Intraday Peak Hour</span>
              <span className="eda-kpi-value">
                {intradayStats ? `${intradayStats.peak.label} (${fmtVal(intradayStats.peak.median)})` : "Empty Slice"}
              </span>
              <span className="eda-kpi-sub">
                {intradayStats
                  ? `IQR ${fmtVal(intradayStats.peak.iqr)} · n=${fmtInt(intradayStats.peak.n_hours)}h`
                  : "No matching observations in season/window"}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "var(--accent-mint)" } as CSSProperties}>
              <span className="eda-kpi-label">Overnight Trough Hour</span>
              <span className="eda-kpi-value">
                {intradayStats ? `${intradayStats.trough.label} (${fmtVal(intradayStats.trough.median)})` : "—"}
              </span>
              <span className="eda-kpi-sub">
                {intradayStats
                  ? `IQR ${fmtVal(intradayStats.trough.iqr)} · n=${fmtInt(intradayStats.trough.n_hours)}h`
                  : "—"}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "var(--accent-blue)" } as CSSProperties}>
              <span className="eda-kpi-label">Peak-to-Trough Ratio</span>
              <span className="eda-kpi-value">
                {intradayStats?.ratio ? `${intradayStats.ratio.toFixed(2)}×` : "—"}
              </span>
              <span className="eda-kpi-sub">
                {intradayStats
                  ? `Amplitude +${((intradayStats.peak.median ?? 0) - (intradayStats.trough.median ?? 0)).toFixed(4)} kWh`
                  : "—"}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "var(--accent-lavender)" } as CSSProperties}>
              <span className="eda-kpi-label">Evening − Overnight Spread</span>
              <span className="eda-kpi-value">{fmtSigned(eveMinusOff?.median, 4)} kWh</span>
              <span className="eda-kpi-sub">
                {eveMinusOff
                  ? `Complete days n=${fmtInt(eveMinusOff.n_days)}d (${fmtInt(eveMinusOff.n_hours)} eve/off-peak hrs)`
                  : "Requires complete 24h days"}
              </span>
            </div>
          </section>

          {/* SECTION 2A: Notebook A3 — 24-Hour Intraday Profile */}
          <article className="eda-section" aria-labelledby="sec-a3-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A3 · Intraday Profile</span>
                <h2 id="sec-a3-heading">24-Hour Electricity Consumption Profile</h2>
                <p className="eda-question">
                  Which recorded clock hours exhibit the highest typical electricity consumption and dispersion per
                  complete household?
                </p>
              </div>
              <span
                className="badge"
                style={{
                  background: activeTheme.soft,
                  borderColor: activeTheme.border,
                  color: activeTheme.ink
                }}
              >
                <span className="season-dot" style={{ background: activeTheme.accent }} />
                {activeTheme.name} · {DAY_TYPE_LABELS[safeDayType]}
              </span>
            </div>

            {sparseIntradayCount > 0 && (
              <div className="notice notice-warn" style={{ marginBottom: 0 }}>
                <span className="badge badge-warn">Sparse Cell Warning</span> {sparseIntradayCount} hourly bin(s) in this
                slice have <span className="mono">n_hours &lt; 30</span>. Interpret low-support quantiles cautiously.
              </div>
            )}

            {intradayStats ? (
              <>
                <div className="eda-insight-box" style={{ "--insight-accent": activeTheme.accent } as CSSProperties}>
                  <div>
                    <span className="eda-insight-title">Intraday Shape ({fmtInt(intradayStats.totalHours)} valid hours):</span>
                    Typical household consumption troughs overnight at <strong>{intradayStats.trough.label}</strong> (
                    <strong>{fmtVal(intradayStats.trough.median)} kWh/home-hr</strong>, IQR{" "}
                    {fmtVal(intradayStats.trough.iqr)}), ramps sharply from 06:00, and reaches its evening peak at{" "}
                    <strong>{intradayStats.peak.label}</strong> (
                    <strong>{fmtVal(intradayStats.peak.median)} kWh/home-hr</strong>, IQR{" "}
                    {fmtVal(intradayStats.peak.iqr)}) — a{" "}
                    <strong>{intradayStats.ratio ? `${intradayStats.ratio.toFixed(2)}×` : "—"}</strong> peak-to-trough
                    multiplier.
                  </div>
                  <div className="eda-insight-limit">
                    <strong>Clock Semantics Guardrail:</strong> Hours represent recorded meter timestamps (
                    <span className="mono">assumed_gmt</span>) without household occupancy telemetry; diurnal shapes
                    describe empirical panel rhythms rather than verified appliance causes.
                  </div>
                </div>

                <IntradayProfileChart
                  points={intradayPoints}
                  theme={activeTheme}
                  showMean={showMean}
                  onToggleMean={() => setShowMean((v) => !v)}
                />

                <details className="eda-details">
                  <summary>
                    <span>24-Hour Quantile Table ({intradayPoints.length} recorded hours)</span>
                    <span className="mono">profiles.csv</span>
                  </summary>
                  <div className="eda-details-body">
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Recorded Hour</th>
                            <th>Median kWh</th>
                            <th>Q25</th>
                            <th>Q75</th>
                            <th>IQR</th>
                            <th>Mean kWh</th>
                            <th>n_hours</th>
                            <th>n_days</th>
                            <th>Support</th>
                          </tr>
                        </thead>
                        <tbody>
                          {intradayPoints.map((pt) => (
                            <tr key={pt.hour}>
                              <td className="mono">{pt.label}</td>
                              <td>{fmtVal(pt.median)}</td>
                              <td>{fmtVal(pt.q25)}</td>
                              <td>{fmtVal(pt.q75)}</td>
                              <td>{fmtVal(pt.iqr)}</td>
                              <td>{fmtVal(pt.mean)}</td>
                              <td>{fmtInt(pt.n_hours)}</td>
                              <td>{fmtInt(pt.n_days)}</td>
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
            ) : (
              <div className="notice">
                <strong>Valid Empty Slice:</strong> The selected evaluation window (
                <span className="mono">{safePeriod}</span>) contains no observations in season{" "}
                <span className="mono">{safeSeason}</span>. Select &quot;All Seasons&quot; or a window spanning{" "}
                {activeTheme.name}.
              </div>
            )}
          </article>

          {/* SECTION 2B: Notebook A4 — Weekday vs Weekend */}
          <article className="eda-section" aria-labelledby="sec-a4-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A4 · Weekday vs. Weekend</span>
                <h2 id="sec-a4-heading">Weekday vs. Weekend Diurnal Comparison</h2>
                <p className="eda-question">
                  How do morning ramp timing, midday elevation, and evening peak magnitude differ between weekdays
                  (Mon–Fri) and weekends (Sat–Sun)?
                </p>
              </div>
              {wwInsights && (
                <span className="badge">
                  Mon–Fri {fmtInt(wwInsights.wdTotal)}h vs. Sat–Sun {fmtInt(wwInsights.weTotal)}h
                </span>
              )}
            </div>

            {wwInsights ? (
              <>
                <div className="eda-insight-box" style={{ "--insight-accent": "#ea580c" } as CSSProperties}>
                  <div>
                    <span className="eda-insight-title">Behavioral Timing Contrast ({activeTheme.name}):</span>
                    At <strong>07:00</strong>, weekend consumption trails weekdays by{" "}
                    <strong>{fmtSigned(wwInsights.hr07?.pctDiff, 2, "%")}</strong> (
                    {fmtSigned(wwInsights.hr07?.diffKwh, 4, " kWh")}), reflecting a later morning ramp. Between{" "}
                    <strong>11:00 and 15:00</strong>, weekend median demand stands{" "}
                    <strong>{fmtSigned(wwInsights.middayPct, 2, "%")}</strong> above weekdays, before both regimes
                    converge to nearly identical evening peaks (Weekday <strong>{wwInsights.wdPeak.label}</strong>:{" "}
                    {fmtVal(wwInsights.wdPeak.weekdayMed)} vs. Weekend <strong>{wwInsights.wePeak.label}</strong>:{" "}
                    {fmtVal(wwInsights.wePeak.weekendMed)} kWh).
                  </div>
                </div>

                <WeekdayWeekendChart
                  rows={weekdayWeekendRows}
                  showIqr={wwShowIqr}
                  diffMode={wwDiffMode}
                  onToggleIqr={() => setWwShowIqr((v) => !v)}
                  onToggleDiffMode={setWwDiffMode}
                />

                <details className="eda-details">
                  <summary>
                    <span>
                      Weekday vs. Weekend Hourly Contrasts ({showAll24Contrast ? "All 24 Hours" : "6 Key Benchmark Hours"})
                    </span>
                    <span className="mono">Difference = Weekend − Weekday</span>
                  </summary>
                  <div className="eda-details-body">
                    <div className="eda-table-controls">
                      <span className="field-hint">
                        Positive difference indicates higher weekend consumption; negative indicates higher weekday consumption.
                      </span>
                      <button
                        type="button"
                        className="eda-legend-btn"
                        aria-pressed={showAll24Contrast}
                        onClick={() => setShowAll24Contrast((v) => !v)}
                      >
                        {showAll24Contrast ? "Show 6 Key Hours (A4)" : "Show All 24 Hours"}
                      </button>
                    </div>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Hour</th>
                            <th>Weekday Median</th>
                            <th>Weekend Median</th>
                            <th>Diff (Weekend − Weekday)</th>
                            <th>% Difference</th>
                            <th>Weekday Hours</th>
                            <th>Weekend Hours</th>
                          </tr>
                        </thead>
                        <tbody>
                          {weekdayWeekendRows
                            .filter((r) => showAll24Contrast || CONTRAST_HOURS.includes(r.hour))
                            .map((r) => (
                              <tr key={r.hour}>
                                <td className="mono">{r.label}</td>
                                <td>{fmtVal(r.weekdayMed)}</td>
                                <td>{fmtVal(r.weekendMed)}</td>
                                <td className="mono">{fmtSigned(r.diffKwh, 4)}</td>
                                <td className="mono">{fmtSigned(r.pctDiff, 2, "%")}</td>
                                <td>{fmtInt(r.weekdayHours)}</td>
                                <td>{fmtInt(r.weekendHours)}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </details>
              </>
            ) : (
              <div className="notice">
                <strong>Valid Empty Slice:</strong> No weekday/weekend rows exist for{" "}
                <span className="mono">
                  {safePeriod} / {safeSeason}
                </span>
                .
              </div>
            )}
          </article>

          {/* SECTION 2C: Notebook A5 — 7 x 24 Weekday x Hour Heatmap */}
          <article className="eda-section" aria-labelledby="sec-a5-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A5 · 7 × 24 Matrix</span>
                <h2 id="sec-a5-heading">Weekday × Recorded-Hour Consumption Heatmap</h2>
                <p className="eda-question">
                  Which specific day-of-week and recorded-hour combinations sustain the highest and lowest per-home
                  electricity demand?
                </p>
              </div>
              <span className="badge">
                7 days × 24 hours = 168 cells · {activeTheme.name}
              </span>
            </div>

            {heatmapEmptyReason ? (
              <div className="notice">
                <strong>Valid Empty Slice:</strong> {heatmapEmptyReason}
              </div>
            ) : (
              <>
                {heatmapRankings.sparseCount > 0 && (
                  <div className="notice notice-warn" style={{ marginBottom: 0 }}>
                    <span className="badge badge-warn">Sparse Cell Warning</span> {heatmapRankings.sparseCount} of 168
                    weekday-hour cells have <span className="mono">n_hours &lt; 30</span> (marked with amber corner dots).
                  </div>
                )}

                <WeekdayHourHeatmap
                  cells={heatmapRows}
                  metric={hmMetric}
                  showValues={hmShowValues}
                  onChangeMetric={setHmMetric}
                  onToggleValues={() => setHmShowValues((v) => !v)}
                />

                {/* Top 5 Highest & Lowest Consumption Cells (matches Notebook A5 output) */}
                <div className="eda-equal-grid">
                  <div className="eda-chart-frame">
                    <strong style={{ fontSize: "0.85rem", color: "var(--accent-gold)" }}>
                      Top 5 Highest Median Consumption Cells
                    </strong>
                    <ol className="eda-rank-list">
                      {heatmapRankings.top5.map((c, idx) => (
                        <li key={`top-${c.weekday}-${c.hour_bin}`} className="eda-rank-item">
                          <span>
                            <strong>#{idx + 1}</strong> {WEEKDAY_FULL_NAMES[c.weekday]} ·{" "}
                            <span className="mono">{c.hour_bin}:00</span>
                          </span>
                          <span>
                            <strong>{fmtVal(c.median)} kWh</strong>{" "}
                            <span style={{ color: "var(--text-muted)", fontSize: "0.76rem" }}>(n={c.n_hours}h)</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="eda-chart-frame">
                    <strong style={{ fontSize: "0.85rem", color: "var(--accent-mint)" }}>
                      Top 5 Lowest Median Consumption Cells
                    </strong>
                    <ol className="eda-rank-list">
                      {heatmapRankings.bottom5.map((c, idx) => (
                        <li key={`bot-${c.weekday}-${c.hour_bin}`} className="eda-rank-item">
                          <span>
                            <strong>#{idx + 1}</strong> {WEEKDAY_FULL_NAMES[c.weekday]} ·{" "}
                            <span className="mono">{c.hour_bin}:00</span>
                          </span>
                          <span>
                            <strong>{fmtVal(c.median)} kWh</strong>{" "}
                            <span style={{ color: "var(--text-muted)", fontSize: "0.76rem" }}>(n={c.n_hours}h)</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>

                <details className="eda-details">
                  <summary>
                    <span>Accessible 7 × 24 Matrix Table ({hmMetric.toUpperCase()} kWh/home-hr)</span>
                    <span className="mono">weekday_heatmap.csv</span>
                  </summary>
                  <div className="eda-details-body">
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Weekday</th>
                            {Array.from({ length: 24 }, (_, hr) => (
                              <th key={hr} className="mono">
                                {String(hr).padStart(2, "0")}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {WEEKDAY_ORDER.map((wd) => (
                            <tr key={wd}>
                              <td>
                                <strong>{WEEKDAY_FULL_NAMES[wd]}</strong>
                              </td>
                              {Array.from({ length: 24 }, (_, hr) => {
                                const hb = String(hr).padStart(2, "0");
                                const cell = heatmapRows.find((r) => r.weekday === wd && r.hour_bin === hb);
                                const v =
                                  hmMetric === "median"
                                    ? cell?.median
                                    : hmMetric === "iqr"
                                    ? cell?.iqr
                                    : cell?.mean;
                                return (
                                  <td key={hb} title={cell ? `n_hours=${cell.n_hours}, IQR=${fmtVal(cell.iqr)}` : "Missing"}>
                                    {fmtVal(v, 3)}
                                  </td>
                                );
                              })}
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

          {/* SECTION 2D: Notebook A6 — Meteorological Seasonal Demand Profiles */}
          <article className="eda-section" aria-labelledby="sec-a6-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A6 · Seasonal Profiles</span>
                <h2 id="sec-a6-heading">Meteorological Seasonal Consumption Profiles</h2>
                <p className="eda-question">
                  Does the timing or amplitude of the evening electricity peak shift across Winter (DJF), Spring (MAM),
                  Summer (JJA), and Autumn (SON)?
                </p>
              </div>
              <span className="badge">{DAY_TYPE_LABELS[safeDayType]} · Shared Scale</span>
            </div>

            <div className="eda-insight-box" style={{ "--insight-accent": "#0369a1" } as CSSProperties}>
              <div>
                <span className="eda-insight-title">Seasonal Amplitude &amp; Peak-Hour Shift:</span>
                Winter (<span className="mono">DJF</span>) drives the highest peak and daily swing, while peak timing
                tracks daylight shifts across seasons — occurring earliest in <strong>Autumn (18:00)</strong>, at{" "}
                <strong>19:00 in Winter &amp; Spring</strong>, and shifting latest in <strong>Summer (20:00)</strong>{" "}
                with a flatter evening plateau. Toggle individual season pills below to isolate curves or inspect a
                season&apos;s IQR envelope.
              </div>
            </div>

            <SeasonalProfilesChart seriesList={seasonalSeries} />

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Meteorological Season</th>
                    <th>Valid Hours</th>
                    <th>Peak Hour</th>
                    <th>Peak Median (kWh)</th>
                    <th>Trough Hour</th>
                    <th>Trough Median (kWh)</th>
                    <th>Daily Amplitude (kWh)</th>
                    <th>Peak / Trough Ratio</th>
                  </tr>
                </thead>
                <tbody>
                  {seasonalSummaryTable.map((row) => {
                    const th = SEASON_THEMES[row.code];
                    return (
                      <tr key={row.code}>
                        <td>
                          <span className="season-dot" style={{ background: th.accent, marginRight: 6 }} />
                          <strong>
                            {row.code} · {row.name}
                          </strong>
                        </td>
                        <td>{fmtInt(row.hours)}</td>
                        <td className="mono">{row.peakHour}</td>
                        <td>{fmtVal(row.peakKwh)}</td>
                        <td className="mono">{row.troughHour}</td>
                        <td>{fmtVal(row.troughKwh)}</td>
                        <td>{fmtVal(row.amplitude)}</td>
                        <td>{row.ratio !== null ? `${row.ratio.toFixed(2)}×` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
    </div>
  );
}
