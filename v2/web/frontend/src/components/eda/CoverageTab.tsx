import { CSSProperties, useEffect, useMemo, useState } from "react";
import { ApiClientError, fetchAnalytics } from "../../api/client";
import { CoverageAnalyticsRow, CoverageDetailAnalyticsRow } from "../../types/api";
import { COUNT_BAND_LABELS, fmtInt, fmtVal, PERIOD_LABELS } from "./edaConstants";
import { CoverageAuditDualChart } from "./WeatherCoverageDiagCharts";

const COUNT_BANDS = ["all", "Q1", "Q2", "Q3", "Q4", "missing"] as const;
const DETAIL_PERIODS = ["all", "train", "cv", "validation", "test", "2011", "2012", "2013", "2014"] as const;

export function CoverageTab({
  period,
  countBand,
  onUpdateParams,
  onResetFilters
}: {
  period: string;
  countBand: string;
  onUpdateParams: (patch: Record<string, string | null>) => void;
  onResetFilters: () => void;
}) {
  const safePeriod = (DETAIL_PERIODS as ReadonlyArray<string>).includes(period) ? period : "all";
  const safeBand = (COUNT_BANDS as ReadonlyArray<string>).includes(countBand) ? countBand : "all";

  const [detailRows, setDetailRows] = useState<CoverageDetailAnalyticsRow[]>([]);
  const [bandRows, setBandRows] = useState<CoverageAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchAnalytics({ view: "coverage_details" }, controller.signal),
      fetchAnalytics({ view: "coverage" }, controller.signal)
    ])
      .then(([detEnv, covEnv]) => {
        setDetailRows((detEnv.data.rows ?? []) as unknown as CoverageDetailAnalyticsRow[]);
        setBandRows((covEnv.data.rows ?? []) as unknown as CoverageAnalyticsRow[]);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [retryToken]);

  const activeDetail = useMemo(
    () => detailRows.find((r) => r.period === safePeriod) ?? detailRows.find((r) => r.period === "all") ?? null,
    [detailRows, safePeriod]
  );

  const monthlyDetails = useMemo(
    () =>
      detailRows
        .filter((r) => /^\d{4}-\d{2}$/.test(r.period))
        .sort((a, b) => a.period.localeCompare(b.period)),
    [detailRows]
  );

  const peakHomesMonth = useMemo(() => {
    if (monthlyDetails.length === 0) return null;
    return monthlyDetails.reduce(
      (a, b) => ((b.median_homes_complete ?? 0) > (a.median_homes_complete ?? 0) ? b : a),
      monthlyDetails[0]
    );
  }, [monthlyDetails]);

  const minCovMonth = useMemo(() => {
    if (monthlyDetails.length === 0) return null;
    return monthlyDetails.reduce(
      (a, b) => ((b.pooled_coverage_pct ?? 100) < (a.pooled_coverage_pct ?? 100) ? b : a),
      monthlyDetails[0]
    );
  }, [monthlyDetails]);

  // Pivoted F1 participation bands for the selected period
  const bandComparison = useMemo(() => {
    const sub = bandRows.filter((r) => r.period === safePeriod);
    return COUNT_BANDS.map((band) => {
      const bRows = sub.filter((r) => r.count_band === band);
      if (bRows.length === 0) return null;
      const getStat = (st: string) => bRows.find((r) => r.stat === st);
      const rep = getStat("median_homes_reporting");
      const comp = getStat("median_homes_complete");
      const cov = getStat("pooled_coverage_pct");
      const medy = getStat("median_y");
      return {
        band,
        label: COUNT_BAND_LABELS[band] ?? band,
        gridHours: rep?.n_hours ?? 0,
        gridDays: rep?.n_days ?? 0,
        validYHours: medy?.n_hours ?? 0,
        medianReporting: rep?.value ?? null,
        medianComplete: comp?.value ?? null,
        pooledCov: cov?.value ?? null,
        medianY: medy?.value ?? null
      };
    }).filter((x): x is NonNullable<typeof x> => x !== null);
  }, [bandRows, safePeriod]);

  // Pivoted monthly rows for selected countBand from Youssef's coverage.csv
  const monthlyBandTable = useMemo(() => {
    const sub = bandRows.filter((r) => /^\d{4}-\d{2}$/.test(r.period) && r.count_band === safeBand);
    const periods = Array.from(new Set(sub.map((r) => r.period))).sort();
    return periods.map((ym) => {
      const mRows = sub.filter((r) => r.period === ym);
      const getStat = (st: string) => mRows.find((r) => r.stat === st);
      const rep = getStat("median_homes_reporting");
      const comp = getStat("median_homes_complete");
      const cov = getStat("pooled_coverage_pct");
      const medy = getStat("median_y");
      return {
        ym,
        gridHours: rep?.n_hours ?? 0,
        validYHours: medy?.n_hours ?? 0,
        reporting: rep?.value ?? null,
        complete: comp?.value ?? null,
        covPct: cov?.value ?? null,
        medianY: medy?.value ?? null
      };
    });
  }, [bandRows, safeBand]);

  return (
    <div className="eda-root">
      {/* Controls */}
      <div className="eda-control-bar" role="region" aria-label="Coverage and participation filters">
        <div className="eda-control-row">
          <div className="eda-control-group eda-control-group-wide">
            <label htmlFor="cov-period" className="eda-control-label">
              Summary Window (KPIs &amp; Participation Strata)
            </label>
            <select
              id="cov-period"
              className="eda-select"
              value={safePeriod}
              onChange={(e) => onUpdateParams({ period: e.target.value })}
            >
              {DETAIL_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABELS[p] ?? p}
                </option>
              ))}
            </select>
          </div>

          <div className="eda-control-group eda-control-group-wide">
            <label htmlFor="cov-band" className="eda-control-label">
              Monthly Participation Band Filter (Y4 COVER)
            </label>
            <select
              id="cov-band"
              className="eda-select"
              value={safeBand}
              onChange={(e) => onUpdateParams({ count_band: e.target.value })}
            >
              {COUNT_BANDS.map((cb) => (
                <option key={cb} value={cb}>
                  {COUNT_BAND_LABELS[cb] ?? cb}
                </option>
              ))}
            </select>
          </div>

          {(safePeriod !== "all" || safeBand !== "all") && (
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

      {loading ? (
        <div className="skeleton-chart" aria-label="Loading coverage diagnostics" />
      ) : (
        <>
          {/* Dynamic KPI Strip */}
          <section className="eda-kpi-grid" aria-label="Data quality and coverage metrics">
            <div className="eda-kpi-card" style={{ "--kpi-accent": "#79C9F2" } as CSSProperties}>
              <span className="eda-kpi-label">Grid Continuity &amp; Valid Labels</span>
              <span className="eda-kpi-value">
                {fmtInt(activeDetail?.valid_y_hours)} / {fmtInt(activeDetail?.grid_hours)}h
              </span>
              <span className="eda-kpi-sub">
                {activeDetail?.null_y_hours === 1
                  ? "0 internal gaps · 1 terminal cut-off null (2014-02-28 00:00)"
                  : `${fmtInt(activeDetail?.null_y_hours)} null target hours in window`}
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#64D8AD" } as CSSProperties}>
              <span className="eda-kpi-label">Median Complete vs. Reporting</span>
              <span className="eda-kpi-value">
                {fmtInt(activeDetail?.median_homes_complete)} / {fmtInt(activeDetail?.median_homes_reporting)}
              </span>
              <span className="eda-kpi-sub">
                Range {fmtInt(activeDetail?.min_homes_complete)}–{fmtInt(activeDetail?.max_homes_complete)} complete homes
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#B6A0E1" } as CSSProperties}>
              <span className="eda-kpi-label">Recomputed Pooled Span Coverage</span>
              <span className="eda-kpi-value">{fmtVal(activeDetail?.pooled_coverage_pct, 3)}%</span>
              <span className="eda-kpi-sub">
                {fmtInt(activeDetail?.missing_readings_in_span)} missing of{" "}
                {fmtInt(activeDetail?.sum_readings_expected)} expected half-hours
              </span>
            </div>

            <div className="eda-kpi-card" style={{ "--kpi-accent": "#EDBE70" } as CSSProperties}>
              <span className="eda-kpi-label">Trial Rollout Extremes (28m)</span>
              <span className="eda-kpi-value">
                {peakHomesMonth ? `${fmtInt(peakHomesMonth.median_homes_complete)} peak` : "—"}
              </span>
              <span className="eda-kpi-sub">
                {peakHomesMonth && minCovMonth
                  ? `Peak ${peakHomesMonth.period} · Lowest cov ${minCovMonth.period} (${fmtVal(minCovMonth.pooled_coverage_pct, 2)}%)`
                  : "—"}
              </span>
            </div>
          </section>

          {/* SECTION 4A & 4B: Notebook A7 — Participation Rollout & Recomputed Span Coverage */}
          <article className="eda-section" aria-labelledby="sec-a7-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Notebook Analysis A7 · Cohort Rollout &amp; Span Coverage</span>
                <h2 id="sec-a7-heading">Active Household Participation &amp; Recomputed Observed-Span Coverage</h2>
                <p className="eda-question">
                  When do reporting household counts or observed-span completeness shift across the 28-month trial, and
                  why must multi-hour coverage be recomputed from summed numerators and denominators?
                </p>
              </div>
              <span className="badge badge-ok">28 calendar months · 0-anchored homes axis</span>
            </div>

            <div className="eda-insight-box" style={{ "--insight-accent": "#B6A0E1" } as CSSProperties}>
              <div>
                <span className="eda-insight-title">Three-Phase Trial Rollout &amp; Onboarding Dip:</span>
                Household participation progressed through <strong>Pilot Onboarding</strong> (Nov 2011–Apr 2012:{" "}
                <span className="mono">41 → 1,498</span> complete homes), <strong>Rapid Scaling</strong> (May–Dec 2012,
                peaking at <strong>5,526 complete homes</strong> in <span className="mono">2012-11</span>), and a{" "}
                <strong>Mature Stable Cohort</strong> (Jan 2013–Feb 2014: <span className="mono">5,501 → 5,014</span>{" "}
                homes). Recomputed observed-span coverage stayed above <span className="mono">99.3%</span> in 27 of 28
                months, dipping to <strong>97.71%</strong> only during the <span className="mono">2012-06</span> mass
                onboarding surge.
              </div>
              <div className="eda-insight-limit">
                <strong>Aggregation Contract:</strong> Multi-hour span coverage is strictly recomputed as{" "}
                <span className="mono">100 × Σ readings_observed / Σ readings_expected_in_span</span> — never by taking
                an unweighted average of hourly percentages across vastly different cohort sizes.
              </div>
            </div>

            <CoverageAuditDualChart monthlyRows={monthlyDetails} />

            <details className="eda-details">
              <summary>
                <span>Complete 28-Month Participation &amp; Span-Coverage Audit Table (Notebook A7)</span>
                <span className="mono">coverage_details.csv</span>
              </summary>
              <div className="eda-details-body">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Year-Month</th>
                        <th>Grid Hours</th>
                        <th>Valid y Hours</th>
                        <th>Median Reporting Homes</th>
                        <th>Median Complete Homes</th>
                        <th>Hours w/ Partial Homes</th>
                        <th>Missing Readings in Span</th>
                        <th>Recomputed Coverage (%)</th>
                        <th>Median y (kWh)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthlyDetails.map((r) => (
                        <tr key={r.period}>
                          <td className="mono">{r.period}</td>
                          <td>{fmtInt(r.grid_hours)}</td>
                          <td>{fmtInt(r.valid_y_hours)}</td>
                          <td>{fmtInt(r.median_homes_reporting)}</td>
                          <td>{fmtInt(r.median_homes_complete)}</td>
                          <td>{fmtInt(r.hours_with_incomplete_homes)}</td>
                          <td>{fmtInt(r.missing_readings_in_span)}</td>
                          <td>
                            <strong>{fmtVal(r.pooled_coverage_pct, 4)}%</strong>
                          </td>
                          <td>{fmtVal(r.median_y)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </article>

          {/* SECTION 4C: Conceptual & Numerical Disambiguation */}
          <article className="eda-section" aria-labelledby="sec-disambig-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Data Contract Clarity</span>
                <h2 id="sec-disambig-heading">
                  Disambiguating Reporting Homes, Complete Homes, Missing Readings &amp; Target Energy
                </h2>
              </div>
            </div>

            <div className="eda-concept-grid">
              <div className="eda-concept-card">
                <h3>1. Homes Reporting (homes_reporting)</h3>
                Households contributing <strong>at least 1</strong> valid half-hour reading during the recorded hour.
                Includes single-reading partial-hour homes that cannot form a complete 60-minute kWh total.
              </div>

              <div className="eda-concept-card">
                <h3>2. Homes Complete (homes_complete)</h3>
                Households with <strong>both half-hour readings (2/2)</strong> present in the hour. Sole denominator of{" "}
                <span className="mono">avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete</span>.
              </div>

              <div className="eda-concept-card">
                <h3>3. Missing Readings in Span</h3>
                Half-hour gaps inside each household&apos;s active enrollment window (
                <span className="mono">readings_expected_in_span − readings_observed</span> ={" "}
                <strong>{fmtInt(activeDetail?.missing_readings_in_span)}</strong> half-hours in{" "}
                <span className="mono">{safePeriod}</span>).
              </div>

              <div className="eda-concept-card">
                <h3>4. Terminal Cut-off (2014-02-28 00:00)</h3>
                At dataset cut-off, <strong>4,987 homes</strong> reported their single <span className="mono">00:00</span>{" "}
                reading (<span className="mono">100.0%</span> span coverage), yet{" "}
                <span className="mono">homes_complete = 0</span>, yielding <span className="mono">0.0 / 0 = null</span>{" "}
                (<span className="mono">n_hours = 0</span> for <span className="mono">median_y</span>).
              </div>
            </div>
          </article>

          {/* SECTION 4D: Youssef's Frozen F1 Participation Band Stratification */}
          <article className="eda-section" aria-labelledby="sec-covbands-heading">
            <div className="eda-section-header">
              <div>
                <span className="eda-section-tag">Youssef Y4 · Participation Quartile Strata</span>
                <h2 id="sec-covbands-heading">
                  Frozen F1 Participation Band Diagnostics ({PERIOD_LABELS[safePeriod] ?? safePeriod})
                </h2>
                <p className="eda-question">
                  How are hourly observations distributed across Youssef&apos;s frozen F1 complete-home quartile bands
                  (Q1 ≤ 4,758 · Q2 ≤ 5,262.5 · Q3 ≤ 5,512 · Q4 &gt; 5,512 · missing = 0)?
                </p>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Participation Band</th>
                    <th>Grid Hours</th>
                    <th>Valid y Hours</th>
                    <th>Calendar Days</th>
                    <th>Median Reporting Homes</th>
                    <th>Median Complete Homes</th>
                    <th>Pooled Span Coverage (%)</th>
                    <th>Median y (kWh/home-hr)</th>
                  </tr>
                </thead>
                <tbody>
                  {bandComparison.map((b) => (
                    <tr key={b.band}>
                      <td>
                        <strong>{b.label}</strong>
                      </td>
                      <td>{fmtInt(b.gridHours)}</td>
                      <td>{fmtInt(b.validYHours)}</td>
                      <td>{fmtInt(b.gridDays)}</td>
                      <td>{fmtInt(b.medianReporting)}</td>
                      <td>{fmtInt(b.medianComplete)}</td>
                      <td>{fmtVal(b.pooledCov, 3)}%</td>
                      <td>
                        {b.medianY === null ? (
                          <span className="badge badge-warn">null (0 complete homes)</span>
                        ) : (
                          fmtVal(b.medianY)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <details className="eda-details">
              <summary>
                <span>
                  Monthly Breakdown for Band &quot;{COUNT_BAND_LABELS[safeBand] ?? safeBand}&quot; ({monthlyBandTable.length}{" "}
                  non-empty months)
                </span>
                <span className="mono">coverage.csv</span>
              </summary>
              <div className="eda-details-body">
                {monthlyBandTable.length === 0 ? (
                  <div className="notice" style={{ marginBottom: 0 }}>
                    <strong>Valid Empty Band Slice:</strong> No months contain observations in band{" "}
                    <span className="mono">{safeBand}</span>.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Month</th>
                          <th>Grid Hours</th>
                          <th>Valid y Hours</th>
                          <th>Median Reporting</th>
                          <th>Median Complete</th>
                          <th>Span Coverage (%)</th>
                          <th>Median y (kWh)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyBandTable.map((m) => (
                          <tr key={m.ym}>
                            <td className="mono">{m.ym}</td>
                            <td>{fmtInt(m.gridHours)}</td>
                            <td>{fmtInt(m.validYHours)}</td>
                            <td>{fmtInt(m.reporting)}</td>
                            <td>{fmtInt(m.complete)}</td>
                            <td>{fmtVal(m.covPct, 3)}%</td>
                            <td>{m.medianY === null ? "null" : fmtVal(m.medianY)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
