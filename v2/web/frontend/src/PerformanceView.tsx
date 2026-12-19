import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, fetchPlannerStrategies } from "./api/client";
import { PageHero } from "./components/PageHero";
import { Reveal } from "./components/Reveal";
import { UiIcon } from "./components/UiIcon";
import { usePlannerSession } from "./context/PlannerSessionContext";
import {
  CAMPAIGN_TYPE_LABELS,
  DecisionEntry,
  entryCoversPeak,
  hours,
  isPeakIncluded,
  serializeDecisionsToCsv,
  span,
  stamp,
  summarizeDecisionLog,
  time
} from "./plan";
import type {
  CampaignDuration,
  PlannerStrategiesData,
  StrategyEvalMetrics
} from "./types/api";

type PerfTab = "decisions" | "strategies";

function downloadDecisionsCsv(entries: ReadonlyArray<DecisionEntry>): void {
  const csv = serializeDecisionsToCsv(entries);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "hindcast-decisions.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function strategyLabel(row: StrategyEvalMetrics): string {
  if (row.strategy_id === "fixed") return "Your fixed hours";
  if (row.strategy_id === "best_fixed") return "Fixed from summer data";
  return row.label;
}

function formatStrategyList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function buildPlannerUrl(origin: string): string {
  return origin ? `/?day=${origin.slice(0, 10)}` : "/";
}

export function PerformanceView({ origin }: { origin: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab");
  const activeTab: PerfTab = rawTab === "strategies" ? "strategies" : "decisions";

  const switchTab = (tab: PerfTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === "decisions") {
      next.delete("tab");
    } else {
      next.set("tab", tab);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="perfPage">
      <PageHero
        eyebrow="Campaign Timing & Benchmarks"
        title={
          <>
            Performance <em>Overview</em>
          </>
        }
        subtitle="Track your historical campaign decisions and compare forecast-driven targeting against fixed-hour strategies across 180 trial days."
        heroVariant="performance"
      />

      <div
        className="perfTabs"
        role="tablist"
        aria-label="Performance views"
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? "decisions" : event.key === "End" ? "strategies"
            : activeTab === "decisions" ? "strategies" : "decisions";
          document.getElementById(`tab-${next}`)?.focus();
          switchTab(next);
        }}
      >
        <button
          type="button"
          role="tab"
          id="tab-decisions"
          tabIndex={activeTab === "decisions" ? 0 : -1}
          aria-controls="panel-decisions"
          aria-selected={activeTab === "decisions"}
          className={`perfTabBtn ${activeTab === "decisions" ? "active" : ""}`}
          onClick={() => switchTab("decisions")}
        >
          <UiIcon name="layers" size={18} tone={activeTab === "decisions" ? "inherit" : "cyan"} />
          My Decisions
        </button>
        <button
          type="button"
          role="tab"
          id="tab-strategies"
          tabIndex={activeTab === "strategies" ? 0 : -1}
          aria-controls="panel-strategies"
          aria-selected={activeTab === "strategies"}
          className={`perfTabBtn ${activeTab === "strategies" ? "active" : ""}`}
          onClick={() => switchTab("strategies")}
        >
          <UiIcon name="compare" size={18} tone={activeTab === "strategies" ? "inherit" : "cyan"} />
          Compare Strategies
        </button>
      </div>

      {activeTab === "decisions" ? (
        <Reveal>
          <div
            role="tabpanel"
            id="panel-decisions"
            aria-labelledby="tab-decisions"
            className="perfPanel"
          >
            <MyDecisionsTab origin={origin} />
          </div>
        </Reveal>
      ) : (
        <Reveal>
          <div
            role="tabpanel"
            id="panel-strategies"
            aria-labelledby="tab-strategies"
            className="perfPanel"
          >
            <CompareStrategiesTab />
          </div>
        </Reveal>
      )}
    </div>
  );
}

function MyDecisionsTab({ origin }: { origin: string }) {
  const { entries, temporaryStorage, startFreshReplay } = usePlannerSession();
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [resultFilter, setResultFilter] = useState<string>("all");

  const summary = useMemo(() => summarizeDecisionLog(entries), [entries]);
  const hasIncompleteEntries = useMemo(
    () => entries.some((e) => e.evaluationStatus === "incomplete"),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (typeFilter !== "all" && e.campaignType !== typeFilter) {
        return false;
      }
      if (resultFilter === "covered") {
        return e.campaignType !== "none" && e.evaluationStatus === "evaluated" && entryCoversPeak(e);
      }
      if (resultFilter === "missed") {
        return e.campaignType !== "none" && e.evaluationStatus === "evaluated" && !entryCoversPeak(e);
      }
      if (resultFilter === "skipped") {
        return e.campaignType === "none";
      }
      if (resultFilter === "incomplete") {
        return e.evaluationStatus === "incomplete";
      }
      return true;
    });
  }, [entries, typeFilter, resultFilter]);

  return (
    <div className="decisionsStack">
      {temporaryStorage && (
        <div role="alert" className="alertBanner">
          Persistent browser storage is unavailable. Your decisions are held temporarily for this
          session only — export your CSV log before closing this tab.
        </div>
      )}

      {/* Four approved summary metrics only */}
      {entries.length > 0 && (
        <section className="kpiGrid fourCols" aria-label="Personal decision summary">
          <div className="kpiCard">
            <span className="kpiLabel">Days reviewed</span>
            <strong className="kpiValue">{summary.daysReviewed}</strong>
            <span className="kpiMeta">
              {summary.skippedDays > 0
                ? `Unique dates (${summary.skippedDays} skipped)`
                : "Distinct trial dates"}
            </span>
          </div>

          <div className="kpiCard">
            <span className="kpiLabel">Campaigns planned</span>
            <strong className="kpiValue">{summary.campaignsPlanned}</strong>
            <span className="kpiMeta">Excludes skipped days</span>
          </div>

          <div className="kpiCard">
            <span className="kpiLabel">Peaks covered</span>
            <strong className="kpiValue">
              {summary.peaksCoveredPct !== null ? `${summary.peaksCoveredPct.toFixed(1)}%` : "—"}
            </strong>
            <span className="kpiMeta">
              {summary.evaluableCampaigns > 0
                ? `${summary.peaksCoveredCount} of ${summary.evaluableCampaigns} evaluated campaign${summary.evaluableCampaigns === 1 ? "" : "s"}`
                : "No scores yet"}
            </span>
          </div>

          <div className="kpiCard">
            <span className="kpiLabel">Average demand coverage</span>
            <strong className="kpiValue">
              {summary.averageDemandCoverage !== null
                ? `${summary.averageDemandCoverage.toFixed(1)}%`
                : "—"}
            </strong>
            <span className="kpiMeta">
              {summary.validCoverageCount > 0
                ? `vs. busiest hours of equal length (${summary.validCoverageCount} day${
                    summary.validCoverageCount === 1 ? "" : "s"
                  })`
                : "No scores yet"}
            </span>
          </div>
        </section>
      )}

      {entries.length === 0 ? (
        <section className="box emptyStateBox">
          <h2>No decisions recorded yet</h2>
          <p>
            Reveal demand in Campaign Planner to save your first decision here.
          </p>
          <Link
            className="primary inlinePrimary"
            to={buildPlannerUrl(origin)}
            onClick={() => {
              if (origin) startFreshReplay(origin);
            }}
          >
            Start a simulation <UiIcon name="arrow_right" size={16} tone="inherit" />
          </Link>
        </section>
      ) : (
        <>


          <section className="box log">
            <div className="row spread logTopBar">
              <div>
                <h2>Decision history</h2>
                <p className="subtleNote">
                  Your latest decision per date, saved in this browser. Replay starts with demand hidden.
                </p>
              </div>
              <div className="exportGroup">
                <button
                  type="button"
                  className="secondaryBtn"
                  onClick={() => downloadDecisionsCsv(entries)}
                >
                  <UiIcon name="export" size={18} tone="cyan" />
                  Export CSV ({entries.length})
                </button>
              </div>
            </div>

            <div className="filterBar row" role="group" aria-label="Filter decision history">
              <span className="filterIconLabel">
                <UiIcon name="filter" size={16} tone="cyan" /> Filter
              </span>
              <label className="inlineField">
                <span>Campaign type</span>
                <select
                  aria-label="Filter by campaign type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                >
                  <option value="all">All types</option>
                  <option value="awareness">Awareness Campaign</option>
                  <option value="incentive">Incentive Campaign</option>
                  <option value="none">No Campaign</option>
                  {summary.hasLegacyEntries && (
                    <option value="legacy">Legacy replay (unspecified)</option>
                  )}
                </select>
              </label>

              <label className="inlineField">
                <span>Result</span>
                <select
                  aria-label="Filter by result"
                  value={resultFilter}
                  onChange={(e) => setResultFilter(e.target.value)}
                >
                  <option value="all">All results</option>
                  <option value="covered">Peak covered</option>
                  <option value="missed">Peak missed</option>
                  <option value="skipped">No Campaign (skipped)</option>
                  {hasIncompleteEntries && <option value="incomplete">Incomplete data</option>}
                </select>
              </label>
            </div>

            {filteredEntries.length === 0 ? (
              <p className="emptyFilterMsg">No logged decisions match the selected filters.</p>
            ) : (
              <div className="decisionList">
                {filteredEntries.map((e) => {
                  const isSkipped = e.campaignType === "none";
                  const isIncomplete = e.evaluationStatus === "incomplete";
                  const covered = entryCoversPeak(e);

                  return (
                    <article key={e.day} className="decisionCard">
                      <div className="row spread decisionCardHead">
                        <div className="row wrapGap">
                          <h3>{stamp(e.day)}</h3>
                          <span className={`pillBadge type-${e.campaignType}`}>
                            {e.campaignType === "legacy"
                              ? "Legacy replay (type not recorded)"
                              : CAMPAIGN_TYPE_LABELS[e.campaignType]}
                          </span>
                          <span
                            className={`pillBadge ${
                              isSkipped
                                ? "outcome-skipped"
                                : isIncomplete
                                ? "outcome-incomplete"
                                : covered
                                ? "outcome-covered"
                                : "outcome-missed"
                            }`}
                          >
                            {isSkipped
                              ? "Decision recorded · No campaign"
                              : isIncomplete
                              ? "Evaluation unavailable"
                              : covered
                              ? "Peak covered"
                              : "Peak missed"}
                          </span>
                        </div>

                        <Link
                          className="replayLink"
                          to={buildPlannerUrl(e.day)}
                          onClick={() => startFreshReplay(e.day)}
                        >
                          <UiIcon name="replay" size={16} tone="cyan" />
                          Replay
                        </Link>
                      </div>

                      {isSkipped ? (
                        <p className="decisionMetricsLine">
                          Campaign skipped · Actual peak{" "}
                          <b>{e.peak !== null ? time(e.peak) : "Unavailable"}</b>
                          {e.peakKwh !== null ? ` (${e.peakKwh.toFixed(3)} kWh per home)` : ""}
                          {e.actualPercentile !== null
                            ? ` · Higher than ${Math.round(e.actualPercentile)}% of recent daily peaks`
                            : ""}
                        </p>
                      ) : (
                        <p className="decisionMetricsLine">
                          Selected hours{" "}
                          <b>{e.start !== null && e.length !== null ? span(e.start, e.length) : "—"}</b>
                          {e.suggestedStart !== null &&
                          e.length !== null &&
                          e.suggestedStart !== e.start ? (
                            <>
                              {" "}
                              (suggested <b>{span(e.suggestedStart, e.length)}</b>)
                            </>
                          ) : null}{" "}
                          · Actual peak <b>{e.peak !== null ? time(e.peak) : "Unavailable"}</b>
                          {e.peakKwh !== null ? ` (${e.peakKwh.toFixed(3)} kWh)` : ""} · Best{" "}
                          {e.length ?? ""}h window{" "}
                          <b>{e.best !== null && e.length !== null ? span(e.best, e.length) : "—"}</b>{" "}
                          · Demand coverage{" "}
                          <b>{e.share !== null ? `${e.share.toFixed(1)}%` : "Unavailable"}</b>
                        </p>
                      )}

                      {e.note && <blockquote className="decisionNote">{e.note}</blockquote>}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
          <PersonalFixedScheduleCheck entries={entries} />
        </>
      )}
    </div>
  );
}

function PersonalFixedScheduleCheck({ entries }: { entries: ReadonlyArray<DecisionEntry> }) {
  const timedEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.campaignType !== "none" &&
          e.evaluationStatus === "evaluated" &&
          e.length !== null &&
          e.start !== null &&
          e.peak !== null
      ),
    [entries]
  );

  const initialDuration: CampaignDuration = timedEntries[0]?.length ?? 2;
  const [duration, setDuration] = useState<CampaignDuration>(initialDuration);
  const [fixedStart, setFixedStart] = useState<number>(18);

  const clampedStart = Math.min(fixedStart, 24 - duration);
  const eligible = useMemo(
    () => timedEntries.filter((e) => e.length === duration),
    [timedEntries, duration]
  );

  const fixedCovered = useMemo(
    () => eligible.filter((e) => isPeakIncluded(clampedStart, duration, e.peak!)).length,
    [eligible, clampedStart, duration]
  );
  const personalCovered = useMemo(
    () => eligible.filter((e) => entryCoversPeak(e)).length,
    [eligible]
  );

  return (
    <details className="personalCheckBox">
      <summary>How would fixed hours compare on my days?</summary>
      <div className="row controlPair">
        <label className="inlineField">
          <span>Duration</span>
          <select
            aria-label="Personal comparison duration"
            value={duration}
            onChange={(e) => {
              const nextD = Number(e.target.value) as CampaignDuration;
              setDuration(nextD);
              setFixedStart((s) => Math.min(s, 24 - nextD));
            }}
          >
            {[1, 2, 3, 4].map((d) => (
              <option key={d} value={d}>
                {d} {d === 1 ? "hour" : "hours"}
              </option>
            ))}
          </select>
        </label>

        <label className="inlineField">
          <span>Fixed hours</span>
          <select
            aria-label="Personal comparison fixed hours"
            value={clampedStart}
            onChange={(e) => setFixedStart(Number(e.target.value))}
          >
            {hours.slice(0, 25 - duration).map((h) => (
              <option key={h} value={h}>
                {span(h, duration)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p role="status" className="personalCheckOutcome">
        {eligible.length > 0 ? (
          <>
            Across <b>{eligible.length}</b> logged {duration}-hour campaign{" "}
            {eligible.length === 1 ? "day" : "days"}, fixed hours{" "}
            <b>{span(clampedStart, duration)}</b> covered{" "}
            <b>
              {fixedCovered} of {eligible.length}
            </b>{" "}
            peaks, while your chosen hours covered{" "}
            <b>
              {personalCovered} of {eligible.length}
            </b>{" "}
            peaks.
          </>
        ) : (
          <>
            No evaluated {duration}-hour timed campaigns in your browser log yet. Select another
            duration or complete a {duration}-hour simulation.
          </>
        )}
      </p>
    </details>
  );
}

function CompareStrategiesTab() {
  const [data, setData] = useState<PlannerStrategiesData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [attempt, setAttempt] = useState<number>(0);

  const [duration, setDuration] = useState<CampaignDuration>(2);
  const [fixedStart, setFixedStart] = useState<number>(18);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchPlannerStrategies(controller.signal)
      .then((env) => {
        if (cancelled) return;
        if (env.synthetic) {
          throw new ApiClientError(
            503,
            "SYNTHETIC_REJECTED",
            "Strategy comparison requires authentic historical release data."
          );
        }
        setData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(
          err instanceof ApiClientError
            ? err
            : new ApiClientError(0, "FETCH_FAILED", "Could not load historical strategy comparison.")
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [attempt]);

  const clampedStart = Math.min(fixedStart, 24 - duration);

  const activeRows = useMemo((): StrategyEvalMetrics[] => {
    if (!data || data.status !== "ok") return [];
    const slice = data.by_duration[String(duration) as "1" | "2" | "3" | "4"];
    const fixedRow = slice.fixed_by_start[clampedStart];
    const userFixedMetric: StrategyEvalMetrics = {
      strategy_id: "fixed",
      label: "Fixed hours",
      rule_summary: `Same user-chosen hours (${fixedRow.window_label}) applied on every day`,
      duration,
      fixed_start: fixedRow.start,
      window_label: fixedRow.window_label,
      eligible_days: fixedRow.eligible_days,
      captured_peaks: fixedRow.captured_peaks,
      missed_peaks: fixedRow.missed_peaks,
      peak_capture_rate: fixedRow.peak_capture_rate,
      valid_coverage_days: fixedRow.valid_coverage_days,
      mean_coverage: fixedRow.mean_coverage
    };
    return [
      userFixedMetric,
      slice.strategies.best_fixed,
      slice.strategies.same_day_last_week,
      slice.strategies.ridge,
      slice.strategies.xgboost
    ];
  }, [data, duration, clampedStart]);

  if (loading) {
    return (
      <div className="box" role="status">
        Loading 180-day historical strategy evaluation…
      </div>
    );
  }

  if (error) {
    return (
      <div className="box" role="alert">
        <h2>Strategy comparison unavailable</h2>
        <p>{error.message}</p>
        <button type="button" className="secondaryBtn" onClick={() => setAttempt((a) => a + 1)}>
          Retry
        </button>
      </div>
    );
  }

  if (!data || data.status !== "ok") {
    return (
      <div className="box" role="alert">
        <h2>Strategy comparison unavailable</h2>
        <p>{data?.reason ?? "Required aligned historical prediction artifacts are unavailable."}</p>
      </div>
    );
  }

  const slice = data.by_duration[String(duration) as "1" | "2" | "3" | "4"];
  const userFixed = activeRows[0];
  const bestFixed = slice.strategies.best_fixed;
  const xgb = slice.strategies.xgboost;

  // Build dynamic, strictly factual summary without assuming ML beats fixed schedules
  const validRateRows = activeRows.filter((r) => r.peak_capture_rate !== null);
  const highestRate = validRateRows.length
    ? Math.max(...validRateRows.map((r) => r.peak_capture_rate!))
    : null;
  const leaders =
    highestRate !== null
      ? validRateRows.filter((r) => Math.abs(r.peak_capture_rate! - highestRate) < 1e-9)
      : [];
  const difference = xgb.captured_peaks - userFixed.captured_peaks;
  const short = data.by_duration["1"];
  const long = data.by_duration["4"];
  return (
    <section className="box strategiesBox">
      <div className="strategiesHead">
        <h2>Would the same hours work every day?</h2>
        <p>
          Each strategy chose hours before demand was revealed on <b>{data.test_period.n_days} shared historical days</b> from September 2013 to February 2014.
        </p>
      </div>

      <div className="strategyControls row">
        <fieldset className="durationFieldset">
          <legend>Campaign duration</legend>
          <div className="row segments">
            {([1, 2, 3, 4] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={duration === d}
                onClick={() => {
                  setDuration(d);
                  setFixedStart((s) => Math.min(s, 24 - d));
                }}
              >
                {d} hr
              </button>
            ))}
          </div>
        </fieldset>

        <label className="fixedSelectField">
          <span>Your fixed hours</span>
          <select
            aria-label="Fixed schedule hours"
            value={clampedStart}
            onChange={(e) => setFixedStart(Number(e.target.value))}
          >
            {hours.slice(0, 25 - duration).map((h) => (
              <option key={h} value={h}>
                {span(h, duration)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Horizontal Peak Capture Rate Bar Chart */}
      <div className="strategyChartSection" aria-label="Peak capture rate by strategy">
        <div className="row spread chartSubhead">
          <h3>Days the campaign covered the peak hour</h3>
        </div>

        <div className="barList">
          {activeRows.map((row) => {
            const pct = row.peak_capture_rate ?? 0;
            const isLeader =
              highestRate !== null &&
              row.peak_capture_rate !== null &&
              Math.abs(row.peak_capture_rate - highestRate) < 1e-9;
            return (
              <div key={row.strategy_id} className={`barRow ${isLeader ? "leaderRow" : ""}`}>
                <div className="barLabelCol">
                  <div className="barStrategyName">
                    {strategyLabel(row)}
                    {row.window_label ? (
                      <span className="barWindowTag">{row.window_label}</span>
                    ) : null}
                  </div>
                </div>

                <div className="barTrackCol">
                  <div className="barTrack" aria-hidden="true">
                    <div
                      className={`barFill strat-${row.strategy_id}`}
                      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                    />
                  </div>
                </div>

                <div className="barValueCol">
                  <strong>
                    {row.peak_capture_rate !== null ? `${row.peak_capture_rate.toFixed(1)}%` : "—"}
                  </strong>
                  <span>
                    {row.captured_peaks} / {row.eligible_days} days
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dynamic observed summary */}
      <div className="strategySummaryNote" role="status">
        <UiIcon name="check_circle" size={20} tone="emerald" />
        <div>
          {leaders.length > 0 && (
            <b>
              {formatStrategyList(leaders.map(strategyLabel))}{" "}
              {leaders.length > 1 ? "tied for the most peaks" : "covered the most peaks"}.{" "}
            </b>
          )}
          {xgb.peak_capture_rate !== null && userFixed.peak_capture_rate !== null && (
            <>The planner’s XGBoost forecast covered {difference === 0
              ? "as many peaks as your fixed hours"
              : `${Math.abs(difference)} ${difference > 0 ? "more" : "fewer"} ${Math.abs(difference) === 1 ? "peak" : "peaks"} than your fixed hours`}.</>
          )}
          <p>
            Duration matters. In a one-hour campaign, XGBoost covered {short.strategies.xgboost.captured_peaks} peaks
            compared with {short.fixed_by_start[18].captured_peaks} for a fixed 18:00 start. With four hours,{" "}
            {long.strategies.xgboost.captured_peaks === long.fixed_by_start[18].captured_peaks
              ? `both covered ${long.strategies.xgboost.captured_peaks} peaks.`
              : `XGBoost covered ${long.strategies.xgboost.captured_peaks} and the fixed start covered ${long.fixed_by_start[18].captured_peaks}.`}
          </p>
        </div>
      </div>

      {/* Detailed Metrics Table */}
      <details>
        <summary>All results and metric definitions</summary>
        <div className="tableWrap strategyTableWrap">
          <table className="strategyTable">
            <caption className="srOnly">
              180-day historical comparison for {duration}-hour campaign windows (1 Sep 2013 – 27 Feb
              2014)
            </caption>
            <thead>
              <tr>
                <th scope="col">Strategy</th>
                <th scope="col">Pre-reveal selection rule</th>
                <th scope="col">Captured peaks</th>
                <th scope="col">Days compared</th>
                <th scope="col">Missed peaks</th>
                <th scope="col">Peak capture rate</th>
                <th scope="col">Avg. demand coverage</th>
              </tr>
            </thead>
            <tbody>
              {activeRows.map((row) => (
                <tr key={row.strategy_id}>
                  <th scope="row">
                    {row.label}
                    {row.window_label ? ` (${row.window_label})` : ""}
                  </th>
                  <td>{row.rule_summary}</td>
                  <td>{row.captured_peaks}</td>
                  <td>{row.eligible_days} days</td>
                  <td>{row.missed_peaks}</td>
                  <td>
                    {row.peak_capture_rate !== null ? `${row.peak_capture_rate.toFixed(1)}%` : "Unavailable"}
                  </td>
                  <td>
                    {row.mean_coverage !== null ? `${row.mean_coverage.toFixed(1)}%` : "Unavailable"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="tableFootnote">
          Peak capture rate counts the share of days whose single highest
          actual demand hour fell inside the strategy’s window. Average demand coverage compares actual
          electricity demand inside the strategy’s window against the highest-demand actual{" "}
          {duration}-hour window on that same day (used strictly as a post-reveal benchmark). Neither
          metric estimates household response, load reduction, or financial savings.
        </p>

      </details>
      <details className="methodDetails">
        <summary>
          <UiIcon name="info" size={16} tone="cyan" /> How this comparison is calculated
        </summary>
        <div className="methodDetailsBody">
          <ul>
            <li>
              <b>Shared historical evaluation period.</b> {data.test_period.exposure_note}
            </li>
            <li>
              <b>Fixed hours chosen on summer data ({bestFixed.window_label}).</b>{" "}
              {data.validation_selection.objective} On the{" "}
              {slice.best_historical_fixed_selection.validation_days} validation days (
              {data.validation_selection.start_date} to {data.validation_selection.end_date}),{" "}
              {bestFixed.window_label} captured{" "}
              {slice.best_historical_fixed_selection.validation_captured_peaks} of{" "}
              {slice.best_historical_fixed_selection.validation_days} peaks (
              {slice.best_historical_fixed_selection.validation_peak_capture_rate.toFixed(1)}%,{" "}
              {slice.best_historical_fixed_selection.validation_mean_coverage.toFixed(1)}% average
              coverage) and was frozen before evaluating on the 180 test days.
            </li>
            <li>
              <b>Forecasts and timing rules.</b> Compares the approved primary Ridge
              and XGBoost midnight forecasts alongside the 7-day-prior observed baseline (Same day
              last week) and fixed schedules. Every window is end-exclusive and breaks equal-sum
              ties toward the earliest start hour. Full model configurations are documented in{" "}
              <Link to="/methods">Sources &amp; methodology</Link>.
            </li>
          </ul>
        </div>
      </details>
    </section>
  );
}
