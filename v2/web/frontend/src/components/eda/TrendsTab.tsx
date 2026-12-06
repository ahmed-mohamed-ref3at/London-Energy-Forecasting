import { CSSProperties, useLayoutEffect, useMemo, useState } from "react";
import { ApiClientError, fetchAnalytics } from "../../api/client";
import { AnalyticsSummaryItem, CoverageAnalyticsRow, DayAnalyticsRow } from "../../types/api";
import { DAY_TYPE_LABELS, fmtInt, fmtSigned, fmtVal, MONTH_NAMES, PERIOD_LABELS } from "./edaConstants";
import {
  DailySeriesMetric,
  DailyZoomSeriesChart,
  MonthlyEvolutionDualChart,
  MonthlyTrendPoint,
  PeakHourDistributionChart,
  YoYComparisonChart,
  YoYMonthRow
} from "./TrendsCharts";

const TREND_PERIODS = ["all", "train", "cv", "validation", "test", "2011", "2012", "2013", "2014"];

const PERIOD_MONTH_PREFIXES: Record<string, [string, string] | null> = {
  all: null,
  train: ["2012-07", "2013-06"],
  cv: ["2013-02", "2013-06"],
  validation: ["2013-07", "2013-08"],
  test: ["2013-09", "2014-02"],
  "2011": ["2011-11", "2011-12"],
  "2012": ["2012-01", "2012-12"],
  "2013": ["2013-01", "2013-12"],
  "2014": ["2014-01", "2014-02"]
};

export function TrendsTab({
  period,
  dayType,
  onUpdateParams,
  onResetFilters
}: {
  period: string;
  dayType: string;
  onUpdateParams: (patch: Record<string, string | null>) => void;
  onResetFilters: () => void;
}) {
  const safePeriod = TREND_PERIODS.includes(period) ? period : "all";
  const safeDayType = dayType === "weekday" || dayType === "weekend" ? dayType : "all";

  const [profileSummary, setProfileSummary] = useState<AnalyticsSummaryItem[]>([]);
  const [coverageRows, setCoverageRows] = useState<CoverageAnalyticsRow[]>([]);
  const [dayRows, setDayRows] = useState<DayAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Local interactive chart controls
  const [showMean, setShowMean] = useState(false);
  const [dailyMetric, setDailyMetric] = useState<DailySeriesMetric>("daily_panel_sum");
  const [showSplits, setShowSplits] = useState(true);
  const [zoomRange, setZoomRange] = useState<[number, number]>([0, 9999]);
  const [yoyDeltaMode, setYoyDeltaMode] = useState<"pct" | "abs">("pct");
  const [yoyShowIqr, setYoyShowIqr] = useState(false);
  const [daySearch, setDaySearch] = useState("");
  const [dayPage, setDayPage] = useState(0);

  // Invalidate the previous result before the browser paints the new filter labels.
  useLayoutEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      // Fetch all period-level & month-level summaries for the selected day_type in one request
      fetchAnalytics(
        {
          view: "profile",
          season: "all",
          day_type: safeDayType,
          weekday: "all",
          hour_bin: "all",
          measure: "hourly_panel_energy"
        },
        controller.signal
      ),
      fetchAnalytics({ view: "coverage", count_band: "all" }, controller.signal),
      fetchAnalytics({ view: "days", period: safePeriod }, controller.signal)
    ])
      .then(([profEnv, covEnv, daysEnv]) => {
        if (controller.signal.aborted) return;
        setProfileSummary(profEnv.data.summary ?? []);
        setCoverageRows((covEnv.data.rows ?? []) as unknown as CoverageAnalyticsRow[]);
        const loadedDays = (daysEnv.data.rows ?? []) as unknown as DayAnalyticsRow[];
        setDayRows(loadedDays);
        setZoomRange([0, Math.max(0, loadedDays.length - 1)]);
        setDayPage(0);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [safePeriod, safeDayType, retryToken]);

  const covByPeriodStat = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const r of coverageRows) {
      map.set(`${r.period}::${r.stat}`, r.value);
    }
    return map;
  }, [coverageRows]);

  // Pooled population summary for the active period + dayType (never averaging monthly medians)
  const pooledPeriodSummary = useMemo(
    () => profileSummary.find((s) => String(s.key.period) === safePeriod) ?? null,
    [profileSummary, safePeriod]
  );

  // Monthly series filtered to active period window
  const monthlySeries: MonthlyTrendPoint[] = useMemo(() => {
    const bounds = PERIOD_MONTH_PREFIXES[safePeriod] ?? null;
    return profileSummary
      .filter((s) => {
        const p = String(s.key.period);
        if (!/^\d{4}-\d{2}$/.test(p)) return false;
        if (bounds && (p < bounds[0] || p > bounds[1])) return false;
        return true;
      })
      .sort((a, b) => String(a.key.period).localeCompare(String(b.key.period)))
      .map((s) => {
        const ym = String(s.key.period);
        return {
          ym,
          median: s.median,
          q25: s.q25,
          q75: s.q75,
          iqr: s.iqr,
          mean: s.mean ?? null,
          n_hours: s.n_hours,
          n_days: s.n_days,
          complete_homes: covByPeriodStat.get(`${ym}::median_homes_complete`) ?? null,
          reporting_homes: covByPeriodStat.get(`${ym}::median_homes_reporting`) ?? null,
          coverage_pct: covByPeriodStat.get(`${ym}::pooled_coverage_pct`) ?? null
        };
      });
  }, [profileSummary, safePeriod, covByPeriodStat]);

  const peakMonth = useMemo(() => {
    const valid = monthlySeries.filter((m) => m.median !== null);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => ((b.median ?? -Infinity) > (a.median ?? -Infinity) ? b : a), valid[0]);
  }, [monthlySeries]);

  const troughMonth = useMemo(() => {
    const valid = monthlySeries.filter((m) => m.median !== null);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => ((b.median ?? Infinity) < (a.median ?? Infinity) ? b : a), valid[0]);
  }, [monthlySeries]);

  // Matched 12-month YoY (2012 vs 2013) reactive to dayType
  const yoyRows: YoYMonthRow[] = useMemo(() => {
    const byYm = new Map(
      profileSummary
        .filter((s) => /^\d{4}-\d{2}$/.test(String(s.key.period)))
        .map((s) => [String(s.key.period), s])
    );

    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const mm = String(m).padStart(2, "0");
      const s12 = byYm.get(`2012-${mm}`);
      const s13 = byYm.get(`2013-${mm}`);
      const med12 = s12?.median ?? null;
      const med13 = s13?.median ?? null;
      const absDiff = med12 !== null && med13 !== null ? med13 - med12 : null;
      const pctDiff = absDiff !== null && med12 !== null && med12 > 0 ? (100 * absDiff) / med12 : null;
      return {
        month: m,
        monthLabel: MONTH_NAMES[idx],
        med2012: med12,
        q25_2012: s12?.q25 ?? null,
        q75_2012: s12?.q75 ?? null,
        hours2012: s12?.n_hours ?? 0,
        homes2012: covByPeriodStat.get(`2012-${mm}::median_homes_complete`) ?? null,
        med2013: med13,
        q25_2013: s13?.q25 ?? null,
        q75_2013: s13?.q75 ?? null,
        hours2013: s13?.n_hours ?? 0,
        homes2013: covByPeriodStat.get(`2013-${mm}::median_homes_complete`) ?? null,
        absDiff,
        pctDiff
      };
    });
  }, [profileSummary, covByPeriodStat]);

  // Partial boundary months (2011 Nov-Dec, 2014 Jan-Feb) disclosed transparently without false annual aggregation
  const boundaryYearMonths = useMemo(() => {
    const targets = ["2011-11", "2011-12", "2014-01", "2014-02"];
    return targets
      .map((ym) => {
        const s = profileSummary.find((x) => String(x.key.period) === ym);
        if (!s) return null;
        return {
          ym,
          median: s.median,
          iqr: s.iqr,
          n_hours: s.n_hours,
          n_days: s.n_days,
          homes: covByPeriodStat.get(`${ym}::median_homes_complete`) ?? null,
          isPartialMonth: ym === "2011-11" || ym === "2014-02"
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [profileSummary, covByPeriodStat]);

  // Zoomed slice of daily rows for synchronized Peak Hour Distribution & Daily KPI
  const zoomedDays = useMemo(() => {
    const s = Math.max(0, Math.min(zoomRange[0], Math.max(0, dayRows.length - 1)));
    const e = Math.max(s, Math.min(zoomRange[1], Math.max(0, dayRows.length - 1)));
    return dayRows.slice(s, e + 1);
  }, [dayRows, zoomRange]);

  const completeDaysCount = useMemo(() => dayRows.filter((d) => d.is_complete_day).length, [dayRows]);

  const maxPeakDay = useMemo(() => {
    const valid = zoomedDays.filter((d) => d.peak_level !== null);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => ((b.peak_level ?? -1) > (a.peak_level ?? -1) ? b : a), valid[0]);
  }, [zoomedDays]);

  const yoyLargestPos = useMemo(() => {
    const valid = yoyRows.filter((r) => r.pctDiff !== null);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => ((b.pctDiff ?? -999) > (a.pctDiff ?? -999) ? b : a), valid[0]);
  }, [yoyRows]);

  const yoyLargestNeg = useMemo(() => {
    const valid = yoyRows.filter((r) => r.pctDiff !== null);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => ((b.pctDiff ?? 999) < (a.pctDiff ?? 999) ? b : a), valid[0]);
  }, [yoyRows]);

  const filteredTableDays = useMemo(() => {
    const q = daySearch.trim().toLowerCase();
    if (!q) return zoomedDays;
    return zoomedDays.filter((d) => d.date.toLowerCase().includes(q));
  }, [zoomedDays, daySearch]);

  const PAGE_SIZE = 25;
  const totalDayPages = Math.max(1, Math.ceil(filteredTableDays.length / PAGE_SIZE));
  const safeDayPage = Math.min(dayPage, totalDayPages - 1);
  const pagedDays = filteredTableDays.slice(safeDayPage * PAGE_SIZE, (safeDayPage + 1) * PAGE_SIZE);

  return (
    <div className="eda-root">
      {/* Shared Filter Bar */}
      <div className="eda-control-bar" role="region" aria-label="Historical Trends filters">
        <div className="eda-control-row">
          <div className="eda-control-group eda-control-group-wide">
            <label htmlFor="trends-period" className="eda-control-label">
              Evaluation / Calendar Window
            </label>
            <select
              id="trends-period"
              className="eda-select"
              value={safePeriod}
              onChange={(e) => onUpdateParams({ period: e.target.value })}
            >
              {TREND_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABELS[p] ?? p}
                </option>
              ))}
            </select>
          </div>

          <div className="eda-control-group">
            <span className="eda-control-label" id="trends-daytype-lbl">
              Day-Type Scope (Monthly &amp; YoY)
            </span>
            <div className="eda-segmented" role="group" aria-labelledby="trends-daytype-lbl">
              {(["all", "weekday", "weekend"] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  className="eda-seg-btn"
                  aria-pressed={safeDayType === dt}
                  onClick={() => onUpdateParams({ day_type: dt })}
                >
                  {dt === "all" ? "All Days" : dt === "weekday" ? "Weekdays" : "Weekends"}
                </button>
              ))}
            </div>
          </div>

          {(safePeriod !== "all" || safeDayType !== "all") && (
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
        <div className="skeleton-chart" aria-label="Loading historical trend analytics" />
      )}
      {!loading && !error && (
        <>
          {/* Dynamic 4-Card KPI Strip */}
          <section className="eda-kpi-grid" aria-label="Historical trend key metrics">
            <div className="eda-kpi-card" style={{ "--kpi-accent": "#1e40af" } as CSSProperties}>
              <span className="eda-kpi-label">Pooled Window Median ({DAY_TYPE_LABELS[safeDayType]})</span>
              <span className="eda-kpi-value">{fmtVal(pooledPeriodSummary?.median)} kWh</span>
              <span className="eda-kpi-sub">
                IQR {fmtVal(pooledPeriodSummary?.iqr)} ({fmtVal(pooledPeriodSummary?.q25)}–
                {fmtVal(pooledPeriodSummary?.q75)}) · {fmtInt(pooledPeriodSummary?.n_hours)} valid hrs
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#c2410c" } as CSSProperties}>
              <span className="eda-kpi-label">Highest Monthly Median</span>
              <span className="eda-kpi-value">
                {peakMonth ? `${fmtVal(peakMonth.median)} kWh` : "—"}
              </span>
              <span className="eda-kpi-sub">
                {peakMonth
                  ? `${peakMonth.ym} (${fmtInt(peakMonth.n_hours)}h · ${fmtInt(peakMonth.complete_homes)} median homes)`
                  : "No monthly rows"}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#0f766e" } as CSSProperties}>
              <span className="eda-kpi-label">Lowest Monthly Median</span>
              <span className="eda-kpi-value">
                {troughMonth ? `${fmtVal(troughMonth.median)} kWh` : "—"}
              </span>
              <span className="eda-kpi-sub">
                {troughMonth
                  ? `${troughMonth.ym} (${fmtInt(troughMonth.n_hours)}h · ${fmtInt(troughMonth.complete_homes)} median homes)`
                  : "No monthly rows"}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#7c3aed" } as CSSProperties}>
              <span className="eda-kpi-label">Daily Panel Support &amp; Record Peak</span>
              <span className="eda-kpi-value">
                {completeDaysCount}/{dayRows.length} complete days
              </span>
              <span className="eda-kpi-sub">
                {maxPeakDay
                  ? `Zoom peak ${fmtVal(maxPeakDay.peak_level, 3)} kWh on ${maxPeakDay.date} (${String(maxPeakDay.peak_hour ?? 0).padStart(2, "0")}:00)`
                  : "Explicit nulls preserved on partial days"}
              </span>
            </div>
          </section>

          {/* SECTION 1A: Notebook A1 — Historical Monthly Evolution */}
          <article className="eda-section" aria-labelledby="sec-a1-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A1 · Monthly Evolution</span>
                <h2 id="sec-a1-heading">Historical Electricity Consumption per Complete Home</h2>
                <p className="eda-question">
                  How has typical hourly electricity consumption per complete reporting household evolved across the
                  monitored trial, and how does cohort growth contextualize level shifts?
                </p>
              </div>
              <span className="badge badge-ok">{monthlySeries.length} calendar months in window</span>
            </div>

            {peakMonth && troughMonth && (
              <div className="eda-insight-box" style={{ "--insight-accent": "#1e40af" } as CSSProperties}>
                <div>
                  <span className="eda-insight-title">Dynamic Evidence ({DAY_TYPE_LABELS[safeDayType]}):</span>
                  Across the <strong>{monthlySeries.length}</strong> monthly aggregates in{" "}
                  <strong>{PERIOD_LABELS[safePeriod] ?? safePeriod}</strong>, per-home demand follows a pronounced winter-high /
                  summer-low seasonal wave, peaking in <strong>{peakMonth.ym}</strong> at{" "}
                  <strong>{fmtVal(peakMonth.median)} kWh/home-hour</strong> (IQR {fmtVal(peakMonth.iqr)}) and troughing in{" "}
                  <strong>{troughMonth.ym}</strong> at <strong>{fmtVal(troughMonth.median)} kWh/home-hour</strong>
                  {troughMonth.median && peakMonth.median
                    ? ` (${(peakMonth.median / troughMonth.median).toFixed(2)}× seasonal swing)`
                    : ""}
                  . The pooled window median is computed directly over all{" "}
                  <strong>{fmtInt(pooledPeriodSummary?.n_hours)}</strong> eligible hours (never by averaging monthly medians).
                </div>
                <div className="eda-insight-limit">
                  <strong>Denomination &amp; Cohort Guardrail:</strong> Active complete households scaled from{" "}
                  <span className="mono">41</span> in <span className="mono">2011-11</span> to{" "}
                  <span className="mono">5,526</span> in <span className="mono">2012-11</span>. Normalizing by{" "}
                  <span className="mono">homes_complete</span> prevents onboarding volume from inflating historical trend lines,
                  though early pilot months (<span className="mono">Nov 2011–Apr 2012</span>) reflect a smaller initial household cohort.
                </div>
              </div>
            )}

            <MonthlyEvolutionDualChart
              points={monthlySeries}
              showMean={showMean}
              onToggleMean={() => setShowMean((v) => !v)}
            />

            <details className="eda-details">
              <summary>
                <span>Underlying Monthly Evolution Table ({monthlySeries.length} months · {DAY_TYPE_LABELS[safeDayType]})</span>
                <span className="mono">Unit: kWh per complete home-hour</span>
              </summary>
              <div className="eda-details-body">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Year-Month</th>
                        <th>Median kWh</th>
                        <th>Q25</th>
                        <th>Q75</th>
                        <th>IQR</th>
                        <th>Mean kWh</th>
                        <th>Median Complete Homes</th>
                        <th>Span Coverage (%)</th>
                        <th>n_hours</th>
                        <th>n_days</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthlySeries.map((m) => (
                        <tr key={m.ym}>
                          <td className="mono">{m.ym}</td>
                          <td>{fmtVal(m.median)}</td>
                          <td>{fmtVal(m.q25)}</td>
                          <td>{fmtVal(m.q75)}</td>
                          <td>{fmtVal(m.iqr)}</td>
                          <td>{fmtVal(m.mean)}</td>
                          <td>{fmtInt(m.complete_homes)}</td>
                          <td>{fmtVal(m.coverage_pct, 2)}%</td>
                          <td>{fmtInt(m.n_hours)}</td>
                          <td>{fmtInt(m.n_days)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </article>

          {/* SECTION 1B: Youssef DAYS — Zoomable Daily Series & Peak Stability */}
          <article className="eda-section" aria-labelledby="sec-days-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Youssef Y4 · Daily Panel Series &amp; Peak Stability</span>
                <h2 id="sec-days-heading">Daily Panel Trajectory &amp; Peak-Hour Stability</h2>
                <p className="eda-question">
                  How stable is the timing of daily peak demand across individual calendar days, and how are incomplete
                  boundary dates preserved?
                </p>
              </div>

              <div className="eda-section-actions">
                <div className="eda-segmented" role="group" aria-label="Daily metric selector">
                  <button
                    type="button"
                    className="eda-seg-btn"
                    aria-pressed={dailyMetric === "daily_panel_sum"}
                    onClick={() => setDailyMetric("daily_panel_sum")}
                  >
                    24h Panel Sum
                  </button>
                  <button
                    type="button"
                    className="eda-seg-btn"
                    aria-pressed={dailyMetric === "peak_level"}
                    onClick={() => setDailyMetric("peak_level")}
                  >
                    Daily Peak
                  </button>
                  <button
                    type="button"
                    className="eda-seg-btn"
                    aria-pressed={dailyMetric === "eve_spread"}
                    onClick={() => setDailyMetric("eve_spread")}
                  >
                    Evening − Off-Peak
                  </button>
                </div>

                <button
                  type="button"
                  className="eda-legend-btn"
                  aria-pressed={showSplits}
                  onClick={() => setShowSplits((s) => !s)}
                >
                  {showSplits ? "Split Windows: On" : "Show Split Windows"}
                </button>
              </div>
            </div>

            <div className="eda-split-grid">
              <DailyZoomSeriesChart
                rows={dayRows}
                metric={dailyMetric}
                showSplits={showSplits}
                startIdx={zoomRange[0]}
                endIdx={zoomRange[1]}
                onChangeZoom={(s, e) => {
                  setZoomRange([s, e]);
                  setDayPage(0);
                }}
                onResetZoom={() => {
                  setZoomRange([0, Math.max(0, dayRows.length - 1)]);
                  setDayPage(0);
                }}
              />

              <PeakHourDistributionChart rows={zoomedDays} />
            </div>

            <div className="eda-insight-box" style={{ "--insight-accent": "#0f766e" } as CSSProperties}>
              <div>
                <span className="eda-insight-title">Boundary Completeness Rule:</span>
                <span className="mono">daily_panel_sum</span> sums the 24 hourly panel means strictly on complete 24-hour
                calendar days (<span className="mono">n_hours == 24</span>, <strong>{completeDaysCount}</strong> of{" "}
                <strong>{dayRows.length}</strong> days in this window). Incomplete boundary days (such as{" "}
                <span className="mono">2011-11-23</span> [15h] and <span className="mono">2014-02-28</span> [0 valid{" "}
                <span className="mono">y</span> hours]) retain explicit <span className="mono">null</span> sums and peaks
                — never coerced to zero.
              </div>
            </div>

            <details className="eda-details">
              <summary>
                <span>Searchable Daily Panel Records ({zoomedDays.length} days in zoom window)</span>
                <span className="mono">days.parquet</span>
              </summary>
              <div className="eda-details-body">
                <div className="eda-table-controls">
                  <input
                    type="search"
                    className="eda-search-input"
                    placeholder="Filter date (e.g. 2012-02 or 2014-02-28)…"
                    aria-label="Search daily records by date"
                    value={daySearch}
                    onChange={(e) => {
                      setDaySearch(e.target.value);
                      setDayPage(0);
                    }}
                  />
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.81rem" }}>
                    <span>
                      Page {safeDayPage + 1} of {totalDayPages} ({filteredTableDays.length} matching days)
                    </span>
                    <button
                      type="button"
                      className="eda-seg-btn"
                      disabled={safeDayPage === 0}
                      onClick={() => setDayPage((p) => Math.max(0, p - 1))}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      className="eda-seg-btn"
                      disabled={safeDayPage >= totalDayPages - 1}
                      onClick={() => setDayPage((p) => Math.min(totalDayPages - 1, p + 1))}
                    >
                      Next →
                    </button>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Daily Panel Sum</th>
                        <th>Peak Hour</th>
                        <th>Peak Level</th>
                        <th>Evening Mean (17–21)</th>
                        <th>Off-Peak Mean (00–05)</th>
                        <th>n_hours</th>
                        <th>Day Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedDays.map((r) => (
                        <tr key={r.date}>
                          <td className="mono">{r.date}</td>
                          <td>{fmtVal(r.daily_panel_sum, 3)}</td>
                          <td className="mono">
                            {r.peak_hour === null ? "—" : `${String(r.peak_hour).padStart(2, "0")}:00`}
                          </td>
                          <td>{fmtVal(r.peak_level)}</td>
                          <td>{fmtVal(r.evening_mean)}</td>
                          <td>{fmtVal(r.offpeak_mean)}</td>
                          <td>{r.n_hours}</td>
                          <td>
                            {r.is_complete_day ? (
                              <span className="badge badge-ok">Complete (24h)</span>
                            ) : (
                              <span className="badge badge-warn">Incomplete ({r.n_hours}h · null sum)</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </article>

          {/* SECTION 1C: Notebook A2 — Year-over-Year Comparison (2012 vs 2013) */}
          <article className="eda-section" aria-labelledby="sec-a2-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A2 · Year-over-Year Seasonality</span>
                <h2 id="sec-a2-heading">Year-over-Year Monthly Comparison (2012 vs. 2013)</h2>
                <p className="eda-question">
                  Do corresponding calendar months across the two complete monitored years (2012 and 2013) follow
                  consistent seasonal trajectories, and where do the largest year-over-year shifts occur?
                </p>
              </div>
              <span className="badge">12 matched calendar months · {DAY_TYPE_LABELS[safeDayType]}</span>
            </div>

            <div className="eda-insight-box" style={{ "--insight-accent": "#c2410c" } as CSSProperties}>
              <div>
                <span className="eda-insight-title">Matched Calendar Comparison ({DAY_TYPE_LABELS[safeDayType]}):</span>
                Both complete calendar years reproduce the same U-shaped annual rhythm.{" "}
                {yoyLargestPos && yoyLargestPos.pctDiff !== null && (
                  <>
                    The largest upward shift in 2013 occurred in <strong>{yoyLargestPos.monthLabel}</strong> (
                    <strong>{fmtSigned(yoyLargestPos.pctDiff, 2, "%")}</strong>,{" "}
                    {fmtSigned(yoyLargestPos.absDiff, 4, " kWh")}),{" "}
                  </>
                )}
                {yoyLargestNeg && yoyLargestNeg.pctDiff !== null && (
                  <>
                    while the largest downward shift occurred in <strong>{yoyLargestNeg.monthLabel}</strong> (
                    <strong>{fmtSigned(yoyLargestNeg.pctDiff, 2, "%")}</strong>,{" "}
                    {fmtSigned(yoyLargestNeg.absDiff, 4, " kWh")}).
                  </>
                )}
              </div>
              <div className="eda-insight-limit">
                <strong>Comparability &amp; Partial-Year Guardrail:</strong> 2012 is a leap year (February has{" "}
                <span className="mono">29d / 696h</span> in 2012 vs. <span className="mono">28d / 672h</span> in 2013),
                and early-2012 cohort size (<span className="mono">442–1,498</span> complete homes) was much smaller than
                2013 (<span className="mono">5,105–5,501</span> homes). Boundary years <span className="mono">2011</span>{" "}
                (Nov 23–Dec 31) and <span className="mono">2014</span> (Jan 1–Feb 27) are partial years and are never
                presented as complete-year annual comparisons.
              </div>
            </div>

            <YoYComparisonChart
              rows={yoyRows}
              deltaMode={yoyDeltaMode}
              showIqr={yoyShowIqr}
              onToggleDeltaMode={setYoyDeltaMode}
              onToggleIqr={() => setYoyShowIqr((v) => !v)}
            />

            <details className="eda-details">
              <summary>
                <span>2012 vs. 2013 Matched Month-by-Month Evidence Table &amp; Partial Boundary Years</span>
                <span className="mono">12 matched months + 4 boundary months</span>
              </summary>
              <div className="eda-details-body">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>2012 Median</th>
                        <th>2013 Median</th>
                        <th>Abs Δ (2013 − 2012)</th>
                        <th>% Δ</th>
                        <th>2012 Support (h / homes)</th>
                        <th>2013 Support (h / homes)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yoyRows.map((r) => (
                        <tr key={r.month}>
                          <td>
                            <strong>{r.monthLabel}</strong>
                          </td>
                          <td>{fmtVal(r.med2012)}</td>
                          <td>{fmtVal(r.med2013)}</td>
                          <td className="mono">{fmtSigned(r.absDiff, 4)}</td>
                          <td className="mono">{fmtSigned(r.pctDiff, 2, "%")}</td>
                          <td>
                            {fmtInt(r.hours2012)}h · {fmtInt(r.homes2012)} homes
                          </td>
                          <td>
                            {fmtInt(r.hours2013)}h · {fmtInt(r.homes2013)} homes
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {boundaryYearMonths.length > 0 && (
                  <div style={{ marginTop: "0.9rem" }}>
                    <h3 style={{ fontSize: "0.88rem", marginBottom: "0.4rem" }}>
                      Partial Boundary-Year Months (2011 &amp; 2014 — Excluded from Full-Year YoY)
                    </h3>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Boundary Month</th>
                            <th>Median kWh</th>
                            <th>IQR</th>
                            <th>Valid Hours</th>
                            <th>Calendar Days</th>
                            <th>Median Complete Homes</th>
                            <th>Temporal Completeness</th>
                          </tr>
                        </thead>
                        <tbody>
                          {boundaryYearMonths.map((b) => (
                            <tr key={b.ym}>
                              <td className="mono">{b.ym}</td>
                              <td>{fmtVal(b.median)}</td>
                              <td>{fmtVal(b.iqr)}</td>
                              <td>{fmtInt(b.n_hours)}</td>
                              <td>{fmtInt(b.n_days)}</td>
                              <td>{fmtInt(b.homes)}</td>
                              <td>
                                {b.isPartialMonth ? (
                                  <span className="badge badge-warn">
                                    Partial month ({b.ym === "2011-11" ? "starts Nov 23 09:00" : "ends Feb 27 23:00"})
                                  </span>
                                ) : (
                                  <span className="badge badge-ok">Full calendar month (partial year)</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </details>
          </article>
        </>
      )}
    </div>
  );
}
