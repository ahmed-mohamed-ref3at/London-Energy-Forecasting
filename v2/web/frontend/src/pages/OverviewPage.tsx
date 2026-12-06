import { CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, fetchAnalytics, fetchMeta } from "../api/client";
import { fmtNum, QuantileChart, QuantilePoint } from "../components/Charts";
import { SEASON_THEMES } from "../styles/seasons";
import { AnalyticsSummaryItem, MetaData } from "../types/api";

export function OverviewPage() {
  const [meta, setMeta] = useState<MetaData | null>(null);
  const [profile, setProfile] = useState<AnalyticsSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchMeta(controller.signal),
      fetchAnalytics(
        {
          view: "profile",
          period: "all",
          season: "all",
          day_type: "all",
          weekday: "all",
          measure: "hourly_panel_energy"
        },
        controller.signal
      )
    ])
      .then(([metaEnv, profEnv]) => {
        setMeta(metaEnv.data);
        const hourly = (profEnv.data.summary ?? [])
          .filter((s) => s.key.hour_bin !== "all")
          .sort((a, b) => String(a.key.hour_bin).localeCompare(String(b.key.hour_bin)));
        setProfile(hourly);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const chartPoints: QuantilePoint[] = profile.map((item) => ({
    label: `${String(item.key.hour_bin)}:00`,
    median: item.median,
    q25: item.q25,
    q75: item.q75,
    iqr: item.iqr,
    n_hours: item.n_hours,
    n_days: item.n_days,
    sparse_cell: item.sparse_cell
  }));

  return (
    <div>
      <div className="page-header">
        <h1>Hindcast London · Trial Energy Analytics &amp; Forecasting</h1>
        <p className="page-subtitle">
          Explore historical smart-meter electricity consumption across the participating London household trial panel
          (Nov 2011–Feb 2014), inspect observational weather covariation, and trace every metric back to source records.
        </p>
      </div>

      <div className="notice" role="note">
        <strong>Panel vs. City Scope:</strong> All energy figures measure{" "}
        <span className="mono">avg_kwh_per_complete_home</span> (<strong>kWh per complete home-hour</strong>) across
        trial households with two valid half-hour readings in that hour. This is a retrospective trial-panel study,{" "}
        <strong>not</strong> an estimate of live or total London city grid demand.
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <strong>{error.code}:</strong> {error.message}
        </div>
      )}

      <section aria-label="Trial scale key metrics" className="kpi-grid">
        <div className="kpi-card" style={{ "--kpi-accent": "#0369a1" } as CSSProperties}>
          <div className="kpi-label">Audited Raw Half-Hour Rows</div>
          <div className="kpi-value">
            {meta ? meta.evidence_counts.audited_raw_half_hour_rows.toLocaleString() : "167,932,474"}
          </div>
          <div className="kpi-note">168 raw source files audited in DE pipeline</div>
        </div>

        <div className="kpi-card" style={{ "--kpi-accent": "#0f766e" } as CSSProperties}>
          <div className="kpi-label">Valid Households (Diagnostics)</div>
          <div className="kpi-value">
            {meta ? meta.evidence_counts.valid_households_in_diagnostics.toLocaleString() : "5,561"}
          </div>
          <div className="kpi-note">Dynamic panel participation varies hour-to-hour</div>
        </div>

        <div className="kpi-card" style={{ "--kpi-accent": "#c2410c" } as CSSProperties}>
          <div className="kpi-label">Observed Date Range</div>
          <div className="kpi-value">Nov 2011–Feb 2014</div>
          <div className="kpi-note">
            {meta
              ? `${meta.evidence_counts.canonical_hourly_rows.toLocaleString()} hourly rows (${meta.evidence_counts.defined_hourly_labels.toLocaleString()} valid labels)`
              : "19,864 hourly rows (19,863 valid labels)"}
          </div>
        </div>

        <div className="kpi-card" style={{ "--kpi-accent": "#9d174d" } as CSSProperties}>
          <div className="kpi-label">Model Families (V2 Scope)</div>
          <div className="kpi-value">4 Trained · 3 Benchmarks</div>
          <div className="kpi-note">ARIMA, SARIMAX, Ridge, XGBoost vs. Yesterday, Weekly, 4-Week</div>
        </div>
      </section>

      <section className="card card-elevated card-accent-top" aria-labelledby="overview-profile-heading">
        <div className="chart-header-row">
          <h2 id="overview-profile-heading">24-Hour Trial Panel Demand Profile (All Periods)</h2>
          <span className="badge badge-ok">827 complete days · 19,863 valid hours</span>
        </div>
        <p className="page-subtitle">
          Panel consumption peaks at 19:00 and troughs at 04:00. Jump directly into a seasonal profile below:
        </p>

        <div className="season-pill-row" aria-label="Explore by season" style={{ marginBottom: "0.75rem" }}>
          {(["DJF", "MAM", "JJA", "SON"] as const).map((code) => {
            const theme = SEASON_THEMES[code];
            return (
              <Link
                key={code}
                to={`/analytics?view=profile&period=all&season=${code}`}
                className="season-pill"
                style={
                  {
                    "--pill-bg": theme.soft,
                    "--pill-border": theme.border,
                    "--pill-ink": theme.ink
                  } as CSSProperties
                }
              >
                <span className="season-dot" style={{ background: theme.accent }} aria-hidden="true" />
                {theme.shortLabel} · {theme.name}
              </Link>
            );
          })}
        </div>

        {loading ? (
          <div className="skeleton-chart" aria-label="Loading diurnal profile chart" />
        ) : (
          <>
            <QuantileChart
              title="24-Hour Panel Demand Profile"
              yLabel="kWh / complete home-hour"
              points={chartPoints}
              mode="line"
            />

            <details>
              <summary className="btn" style={{ marginTop: "0.5rem" }}>
                View tabular data ({chartPoints.length} hours)
              </summary>
              <div className="table-wrap" style={{ marginTop: "0.6rem" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hour</th>
                      <th>Median (kWh/home-hr)</th>
                      <th>Q25</th>
                      <th>Q75</th>
                      <th>IQR</th>
                      <th>n_hours</th>
                      <th>n_days</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartPoints.map((pt) => (
                      <tr key={pt.label}>
                        <td>{pt.label}</td>
                        <td>{fmtNum(pt.median, 4)}</td>
                        <td>{fmtNum(pt.q25, 4)}</td>
                        <td>{fmtNum(pt.q75, 4)}</td>
                        <td>{fmtNum(pt.iqr, 4)}</td>
                        <td>{pt.n_hours.toLocaleString()}</td>
                        <td>{pt.n_days.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}

        <div className="cta-row">
          <Link to="/analytics" className="btn btn-primary">
            Explore Energy &amp; Weather Analytics →
          </Link>
          <Link to="/forecast" className="btn">
            Inspect a Historical Forecast →
          </Link>
          <Link to="/methods" className="btn">
            Read Data &amp; Methodology
          </Link>
        </div>
      </section>
    </div>
  );
}
