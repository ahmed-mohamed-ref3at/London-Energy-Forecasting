import { CSSProperties, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, fetchAnalytics } from "../api/client";
import { fmtNum, QuantileChart, QuantilePoint, SimpleLineChart } from "../components/Charts";
import { getSeasonTheme, SEASON_THEMES } from "../styles/seasons";
import { AnalyticsResponseData } from "../types/api";

type AnalyticsView = "profile" | "weather" | "assoc" | "days" | "coverage" | "recurrence";

const VIEW_TABS: Array<{ id: AnalyticsView; label: string }> = [
  { id: "profile", label: "24h Profiles" },
  { id: "weather", label: "Weather Explorer" },
  { id: "assoc", label: "Weather Associations" },
  { id: "days", label: "Daily Series" },
  { id: "coverage", label: "Coverage & Panel" },
  { id: "recurrence", label: "Lag Recurrence" }
];

const WEATHER_FIELD_META: Record<string, { label: string; unit: string }> = {
  wx_temp_c: { label: "Temperature (2m)", unit: "°C" },
  wx_apparent_c: { label: "Apparent Temperature", unit: "°C" },
  wx_rh_pct: { label: "Relative Humidity (2m)", unit: "%" },
  wx_wind_ms: { label: "Wind Speed (10m)", unit: "m/s" },
  wx_precip_mm: { label: "Precipitation", unit: "mm" }
};

const NAMED_PERIODS = ["all", "train", "cv", "validation", "test"];
const SEASONS = ["all", "DJF", "MAM", "JJA", "SON"];
const DAY_TYPES = ["all", "weekday", "weekend"];
const WEEKDAYS = ["all", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIME_BANDS = ["all", "overnight", "morning", "afternoon", "evening", "late"];
const COUNT_BANDS = ["all", "Q1", "Q2", "Q3", "Q4", "missing"];

function parseView(raw: string | null): AnalyticsView {
  if (raw && VIEW_TABS.some((t) => t.id === raw)) {
    return raw as AnalyticsView;
  }
  return "profile";
}

function sortBins(bins: string[]): string[] {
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

export function AnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<AnalyticsResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const view = parseView(searchParams.get("view"));
  const period = searchParams.get("period") ?? "all";
  const season = searchParams.get("season") ?? "all";
  const dayType = searchParams.get("day_type") ?? "all";
  const weekday = searchParams.get("weekday") ?? "all";
  const timeBand = searchParams.get("time_band") ?? "all";
  const field = searchParams.get("field") ?? "wx_temp_c";
  const adjustment = searchParams.get("adjustment") ?? "calendar_residual";
  const countBand = searchParams.get("count_band") ?? "all";

  const updateParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    setSearchParams(next, { replace: true });
  };

  const handleViewChange = (nextView: AnalyticsView) => {
    // Reset to safe defaults for the new view so URL never holds an invalid combination.
    const base: Record<string, string> = { view: nextView, period: "all" };
    if (nextView === "weather") {
      base.field = "wx_temp_c";
      base.adjustment = "calendar_residual";
      base.season = "all";
      base.day_type = "all";
      base.time_band = "all";
    } else if (nextView === "assoc") {
      base.adjustment = "calendar_residual";
      base.season = "all";
      base.day_type = "all";
      base.time_band = "all";
    } else if (nextView === "coverage") {
      base.count_band = "all";
    }
    setSearchParams(new URLSearchParams(base), { replace: true });
  };

  const queryParams = useMemo(() => {
    if (view === "profile") {
      return {
        view: "profile",
        period,
        season: weekday !== "all" ? "all" : season,
        day_type: weekday !== "all" ? "all" : dayType,
        weekday: season !== "all" || dayType !== "all" ? "all" : weekday,
        measure: "hourly_panel_energy"
      };
    }
    if (view === "weather") {
      return {
        view: "weather",
        period: NAMED_PERIODS.includes(period) ? period : "all",
        season: dayType !== "all" ? "all" : season,
        day_type: season !== "all" ? "all" : dayType,
        time_band: timeBand,
        hour_bin: "all",
        field,
        adjustment
      };
    }
    if (view === "assoc") {
      return {
        view: "assoc",
        period: NAMED_PERIODS.includes(period) ? period : "all",
        season: dayType !== "all" ? "all" : season,
        day_type: season !== "all" ? "all" : dayType,
        time_band: timeBand,
        hour_bin: "all",
        adjustment
      };
    }
    if (view === "days") {
      return { view: "days", period };
    }
    if (view === "coverage") {
      return { view: "coverage", count_band: countBand };
    }
    return {
      view: "recurrence",
      period: NAMED_PERIODS.includes(period) ? period : "all",
      season,
      day_type: dayType
    };
  }, [view, period, season, dayType, weekday, timeBand, field, adjustment, countBand]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchAnalytics(queryParams, controller.signal)
      .then((env) => setData(env.data))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setData(null);
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [queryParams, retryToken]);

  const profilePoints: QuantilePoint[] = useMemo(() => {
    if (view !== "profile" || !data?.summary) return [];
    return data.summary
      .filter((s) => s.key.hour_bin !== "all")
      .sort((a, b) => String(a.key.hour_bin).localeCompare(String(b.key.hour_bin)))
      .map((s) => ({
        label: `${String(s.key.hour_bin)}:00`,
        median: s.median,
        q25: s.q25,
        q75: s.q75,
        iqr: s.iqr,
        n_hours: s.n_hours,
        n_days: s.n_days,
        sparse_cell: s.sparse_cell
      }));
  }, [view, data]);

  const weatherPoints: QuantilePoint[] = useMemo(() => {
    if (view !== "weather" || !data?.summary) return [];
    const sortedKeys = sortBins(data.summary.map((s) => String(s.key.bin)));
    const byBin = new Map(data.summary.map((s) => [String(s.key.bin), s]));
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
  }, [view, data]);

  const monthlyCoverageSeries = useMemo(() => {
    if (view !== "coverage" || !data?.rows) return [];
    return data.rows
      .filter(
        (r) =>
          typeof r.period === "string" &&
          /^\d{4}-\d{2}$/.test(r.period) &&
          r.stat === "median_homes_complete"
      )
      .sort((a, b) => String(a.period).localeCompare(String(b.period)))
      .map((r) => ({
        label: String(r.period),
        value: typeof r.value === "number" ? r.value : null
      }));
  }, [view, data]);

  const sparseCount = useMemo(() => {
    if (view === "weather") return weatherPoints.filter((p) => p.sparse_cell).length;
    if (view === "profile") return profilePoints.filter((p) => p.sparse_cell).length;
    return (data?.rows ?? []).filter((r) => r.sparse_cell === true).length;
  }, [view, weatherPoints, profilePoints, data]);

  const activeSeasonTheme = getSeasonTheme(
    view === "profile" || view === "weather" || view === "assoc" || view === "recurrence" ? season : "all"
  );

  return (
    <div>
      <div className="page-header">
        <h1>Energy Analytics</h1>
        <p className="page-subtitle">
          Authentic retrospective analytics from Youssef&apos;s <span className="mono">Y3</span>/<span className="mono">Y4</span>{" "}
          tables. All weather views are observational covariations only — never causal estimates or forecasts.
        </p>
      </div>

      <div className="tabs-row" role="tablist" aria-label="Analytical views">
        {VIEW_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={view === tab.id}
            onClick={() => handleViewChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="analytics-layout">
        {/* Controls panel — renders BEFORE charts on mobile (360px) and adjacent on desktop */}
        <aside className="card filter-panel" aria-label="Analytics filters">
          <h2>Filters</h2>

          {(view === "profile" || view === "weather" || view === "assoc" || view === "recurrence" || view === "days") && (
            <div className="field-group">
              <label htmlFor="filter-period">Period</label>
              <select
                id="filter-period"
                value={period}
                onChange={(e) => updateParams({ period: e.target.value })}
              >
                {NAMED_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
                {view === "days" &&
                  ["2011", "2012", "2013", "2014"].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {(view === "profile" || view === "weather" || view === "assoc" || view === "recurrence") && (
            <div className="field-group">
              <span className="field-label" id="filter-season-label">
                Season
              </span>
              <div className="season-pill-row" role="group" aria-labelledby="filter-season-label">
                {SEASONS.map((s) => {
                  const theme = SEASON_THEMES[s];
                  const isActive = season === s;
                  const isDisabled =
                    (view === "profile" && weekday !== "all") ||
                    ((view === "weather" || view === "assoc") && dayType !== "all");
                  return (
                    <button
                      key={s}
                      type="button"
                      className="season-pill"
                      aria-pressed={isActive}
                      disabled={isDisabled}
                      style={
                        {
                          "--pill-bg": isActive ? theme.soft : "#ffffff",
                          "--pill-border": isActive ? theme.accent : theme.border,
                          "--pill-ink": isActive ? theme.ink : "#334155"
                        } as CSSProperties
                      }
                      onClick={() =>
                        updateParams({
                          season: s,
                          ...(view === "weather" || view === "assoc" ? { day_type: "all" } : {}),
                          ...(view === "profile" ? { weekday: "all" } : {})
                        })
                      }
                    >
                      <span className="season-dot" style={{ background: theme.accent }} aria-hidden="true" />
                      {s === "all" ? "All" : `${s} · ${theme.name}`}
                    </button>
                  );
                })}
              </div>
              {(view === "weather" || view === "assoc") && dayType !== "all" && (
                <span className="field-hint">Reset day type to &quot;all&quot; to filter by season.</span>
              )}
            </div>
          )}

          {(view === "profile" || view === "weather" || view === "assoc" || view === "recurrence") && (
            <div className="field-group">
              <label htmlFor="filter-day-type">Day Type</label>
              <select
                id="filter-day-type"
                value={dayType}
                disabled={(view === "profile" && weekday !== "all") || ((view === "weather" || view === "assoc") && season !== "all")}
                onChange={(e) =>
                  updateParams({
                    day_type: e.target.value,
                    ...(view === "weather" || view === "assoc" ? { season: "all" } : {}),
                    ...(view === "profile" ? { weekday: "all" } : {})
                  })
                }
              >
                {DAY_TYPES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {(view === "weather" || view === "assoc") && season !== "all" && (
                <span className="field-hint">Reset season to &quot;all&quot; to filter by day type.</span>
              )}
            </div>
          )}

          {view === "profile" && (
            <div className="field-group">
              <label htmlFor="filter-weekday">Weekday</label>
              <select
                id="filter-weekday"
                value={weekday}
                disabled={season !== "all" || dayType !== "all"}
                onChange={(e) => updateParams({ weekday: e.target.value, season: "all", day_type: "all" })}
              >
                {WEEKDAYS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
              {(season !== "all" || dayType !== "all") && (
                <span className="field-hint">Reset season &amp; day type to &quot;all&quot; to select a weekday.</span>
              )}
            </div>
          )}

          {view === "weather" && (
            <div className="field-group">
              <label htmlFor="filter-field">Weather Variable</label>
              <select
                id="filter-field"
                value={field}
                onChange={(e) => updateParams({ field: e.target.value })}
              >
                {Object.entries(WEATHER_FIELD_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label} ({meta.unit})
                  </option>
                ))}
              </select>
            </div>
          )}

          {(view === "weather" || view === "assoc") && (
            <>
              <div className="field-group">
                <span className="field-label" id="filter-adjustment-label">
                  Adjustment
                </span>
                <div className="segmented-group" role="group" aria-labelledby="filter-adjustment-label">
                  <button
                    type="button"
                    className="segmented-btn"
                    aria-pressed={adjustment === "calendar_residual"}
                    onClick={() => updateParams({ adjustment: "calendar_residual" })}
                  >
                    Calendar Residual
                  </button>
                  <button
                    type="button"
                    className="segmented-btn"
                    aria-pressed={adjustment === "raw"}
                    onClick={() => updateParams({ adjustment: "raw" })}
                  >
                    Raw Observed
                  </button>
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="filter-time-band">Time Band</label>
                <select
                  id="filter-time-band"
                  value={timeBand}
                  onChange={(e) => updateParams({ time_band: e.target.value })}
                >
                  {TIME_BANDS.map((tb) => (
                    <option key={tb} value={tb}>
                      {tb}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {view === "coverage" && (
            <div className="field-group">
              <label htmlFor="filter-count-band">Participation Band</label>
              <select
                id="filter-count-band"
                value={countBand}
                onChange={(e) => updateParams({ count_band: e.target.value })}
              >
                {COUNT_BANDS.map((cb) => (
                  <option key={cb} value={cb}>
                    {cb}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="notice" style={{ marginBottom: 0 }}>
            <strong>Clock &amp; Weather Note:</strong> ERA5 Central London grid proxy (<span className="mono">assumed_gmt</span>).
            Retrospective EDA only. <Link to="/methods">Read full limits →</Link>
          </div>
        </aside>

        {/* Main visualization + accessible table panel */}
        <section
          className="card card-elevated card-accent-top"
          style={{ "--card-accent": activeSeasonTheme.accent } as CSSProperties}
          aria-live="polite"
        >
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

          {loading && <div className="skeleton-chart" aria-label="Loading analytical view" />}

          {!loading && !error && data && data.status === "empty" && (
            <div className="notice">
              <strong>Valid Empty Slice:</strong> {data.reason ?? "No rows match this filter combination."}
            </div>
          )}

          {!loading && !error && data && data.status === "ok" && (
            <>
              {sparseCount > 0 && (
                <div className="notice notice-warn">
                  <span className="badge badge-warn">Sparse Cell Warning</span>{" "}
                  {sparseCount} cell(s) in this slice have <span className="mono">n_hours &lt; 30</span>. Interpret
                  low-support bins with caution.
                </div>
              )}

              {view === "profile" && (
                <>
                  <div className="chart-header-row">
                    <h2>24-Hour Consumption Profile ({period})</h2>
                    <span
                      className="badge"
                      style={{
                        background: activeSeasonTheme.soft,
                        borderColor: activeSeasonTheme.border,
                        color: activeSeasonTheme.ink
                      }}
                    >
                      <span className="season-dot" style={{ background: activeSeasonTheme.accent }} aria-hidden="true" />
                      {activeSeasonTheme.id === "all"
                        ? "All Seasons"
                        : `${activeSeasonTheme.shortLabel} · ${activeSeasonTheme.name}`}
                    </span>
                  </div>
                  <QuantileChart
                    title="24-Hour Consumption Profile"
                    yLabel="kWh / complete home-hour"
                    points={profilePoints}
                    mode="line"
                    lineColor={activeSeasonTheme.line}
                    iqrFill={activeSeasonTheme.iqrFill}
                    barStroke={activeSeasonTheme.accent}
                  />
                  <div className="table-wrap">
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
                          <th>Support</th>
                        </tr>
                      </thead>
                      <tbody>
                        {profilePoints.map((pt) => (
                          <tr key={pt.label}>
                            <td>{pt.label}</td>
                            <td>{fmtNum(pt.median, 4)}</td>
                            <td>{fmtNum(pt.q25, 4)}</td>
                            <td>{fmtNum(pt.q75, 4)}</td>
                            <td>{fmtNum(pt.iqr, 4)}</td>
                            <td>{pt.n_hours.toLocaleString()}</td>
                            <td>{pt.n_days.toLocaleString()}</td>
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
                </>
              )}

              {view === "weather" && (
                <>
                  <div className="chart-header-row">
                    <h2>
                      {WEATHER_FIELD_META[field]?.label ?? field} ({WEATHER_FIELD_META[field]?.unit}) vs. Panel Energy (
                      <span className="mono">{adjustment}</span>)
                    </h2>
                    <span
                      className="badge"
                      style={{
                        background: activeSeasonTheme.soft,
                        borderColor: activeSeasonTheme.border,
                        color: activeSeasonTheme.ink
                      }}
                    >
                      <span className="season-dot" style={{ background: activeSeasonTheme.accent }} aria-hidden="true" />
                      {activeSeasonTheme.id === "all"
                        ? "All Seasons"
                        : `${activeSeasonTheme.shortLabel} · ${activeSeasonTheme.name}`}
                    </span>
                  </div>
                  <p className="field-hint">
                    Weather bins ({WEATHER_FIELD_META[field]?.unit}) are on the horizontal axis; panel energy response
                    (kWh per complete home-hour) is on its own vertical axis.
                  </p>
                  <QuantileChart
                    title={`${field} binned energy`}
                    yLabel={adjustment === "calendar_residual" ? "Residual kWh / home-hr" : "kWh / home-hr"}
                    points={weatherPoints}
                    mode="bar"
                    zeroLine={adjustment === "calendar_residual"}
                    lineColor={activeSeasonTheme.line}
                    iqrFill={activeSeasonTheme.iqrFill}
                    barStroke={activeSeasonTheme.accent}
                  />
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Bin ({WEATHER_FIELD_META[field]?.unit})</th>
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
                            <td>{fmtNum(pt.median, 4)}</td>
                            <td>{fmtNum(pt.q25, 4)}</td>
                            <td>{fmtNum(pt.q75, 4)}</td>
                            <td>{fmtNum(pt.iqr, 4)}</td>
                            <td>{pt.n_hours.toLocaleString()}</td>
                            <td>{pt.n_days.toLocaleString()}</td>
                            <td>{(pt.n_missing ?? 0).toLocaleString()}</td>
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
                </>
              )}

              {view === "assoc" && (
                <>
                  <h2>Spearman Weather Associations ({adjustment})</h2>
                  <p className="field-hint">
                    Dimensionless rank correlation across all 5 realized ERA5 weather variables.
                  </p>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Weather Variable</th>
                          <th>Spearman r</th>
                          <th>n_hours</th>
                          <th>n_days</th>
                          <th>n_missing</th>
                          <th>Unit</th>
                          <th>Support</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.rows.map((r, i) => (
                          <tr key={`${String(r.field)}-${i}`}>
                            <td>
                              {WEATHER_FIELD_META[String(r.field)]?.label ?? String(r.field)}{" "}
                              <span className="mono">({String(r.field)})</span>
                            </td>
                            <td>{fmtNum(typeof r.value === "number" ? r.value : null, 4)}</td>
                            <td>{Number(r.n_hours).toLocaleString()}</td>
                            <td>{Number(r.n_days).toLocaleString()}</td>
                            <td>{Number(r.n_missing ?? 0).toLocaleString()}</td>
                            <td>{String(r.unit)}</td>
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

              {view === "days" && (
                <>
                  <h2>Daily Panel Sum Series ({data.rows.length} calendar days)</h2>
                  <p className="field-hint">
                    Incomplete days (n_hours &lt; 24, such as 2011-11-23 and 2014-02-28) retain explicit null sums and
                    peaks.
                  </p>
                  <SimpleLineChart
                    title="Daily Panel Sum"
                    yLabel="Daily sum (kWh/home-day)"
                    points={data.rows.map((r) => ({
                      label: String(r.date),
                      value: typeof r.daily_panel_sum === "number" ? r.daily_panel_sum : null
                    }))}
                  />
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Daily Panel Sum</th>
                          <th>Peak Hour</th>
                          <th>Peak Level</th>
                          <th>Evening Mean</th>
                          <th>Off-Peak Mean</th>
                          <th>n_hours</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.rows.slice(0, 60).map((r) => (
                          <tr key={String(r.date)}>
                            <td className="mono">{String(r.date)}</td>
                            <td>{fmtNum(typeof r.daily_panel_sum === "number" ? r.daily_panel_sum : null, 3)}</td>
                            <td>{r.peak_hour === null ? "—" : `${String(r.peak_hour).padStart(2, "0")}:00`}</td>
                            <td>{fmtNum(typeof r.peak_level === "number" ? r.peak_level : null, 4)}</td>
                            <td>{fmtNum(typeof r.evening_mean === "number" ? r.evening_mean : null, 4)}</td>
                            <td>{fmtNum(typeof r.offpeak_mean === "number" ? r.offpeak_mean : null, 4)}</td>
                            <td>{Number(r.n_hours)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {data.rows.length > 60 && (
                    <p className="field-hint" style={{ marginTop: "0.5rem" }}>
                      Showing first 60 of {data.rows.length} daily rows in table (filter by period or year to inspect
                      specific slices).
                    </p>
                  )}
                </>
              )}

              {view === "coverage" && (
                <>
                  <h2>Panel Participation &amp; Span Coverage ({countBand})</h2>
                  {monthlyCoverageSeries.length > 0 && (
                    <>
                      <p className="field-hint">
                        Monthly median complete homes (plotted on homes axis, separate from kWh energy values).
                      </p>
                      <SimpleLineChart
                        title="Monthly Complete Homes"
                        yLabel="Median complete homes"
                        points={monthlyCoverageSeries}
                        color="#0f766e"
                      />
                    </>
                  )}
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Period</th>
                          <th>Band</th>
                          <th>Statistic</th>
                          <th>Value</th>
                          <th>Unit</th>
                          <th>n_hours</th>
                          <th>n_days</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.rows.slice(0, 80).map((r, i) => (
                          <tr key={`${String(r.period)}-${String(r.stat)}-${i}`}>
                            <td className="mono">{String(r.period)}</td>
                            <td>{String(r.count_band)}</td>
                            <td className="mono">{String(r.stat)}</td>
                            <td>{fmtNum(typeof r.value === "number" ? r.value : null, 3)}</td>
                            <td>{String(r.unit)}</td>
                            <td>{Number(r.n_hours).toLocaleString()}</td>
                            <td>{Number(r.n_days).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {view === "recurrence" && (
                <>
                  <h2>Temporal Recurrence (Matched 24h &amp; 168h Lags)</h2>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Lag (hours)</th>
                          <th>Measure</th>
                          <th>Stat</th>
                          <th>Value</th>
                          <th>Unit</th>
                          <th>n_hours</th>
                          <th>n_days</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.rows.map((r, i) => (
                          <tr key={`${String(r.lag_hours)}-${String(r.measure)}-${String(r.stat)}-${i}`}>
                            <td>{Number(r.lag_hours)}h</td>
                            <td className="mono">{String(r.measure)}</td>
                            <td className="mono">{String(r.stat)}</td>
                            <td>{fmtNum(typeof r.value === "number" ? r.value : null, 4)}</td>
                            <td>{String(r.unit)}</td>
                            <td>{Number(r.n_hours).toLocaleString()}</td>
                            <td>{Number(r.n_days).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
