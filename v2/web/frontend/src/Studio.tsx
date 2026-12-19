import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiClientError, fetchForecast, fetchPlannerDay } from "./api/client";
import { PageHero } from "./components/PageHero";
import { Reveal } from "./components/Reveal";
import { ThemeToggle } from "./components/ThemeToggle";
import { SiteFooter } from "./components/SiteFooter";
import { UiIcon } from "./components/UiIcon";
import { BrandLogo } from "./components/WestminsterBrand";
import { usePlannerSession } from "./context/PlannerSessionContext";
import { useRelease } from "./context/ReleaseContext";
import { useTheme } from "./context/ThemeContext";
import { DemandChart } from "./DemandChart";
import { PerformanceView } from "./PerformanceView";
import { getHeroBackground } from "./utils/uiAssets";
import {
  buildSuggestedWindowExplanation,
  CAMPAIGN_TYPE_LABELS,
  CampaignChoice,
  computeHistoricalPercentile,
  entryCoversPeak,
  evaluateRevealedDecision,
  forecastSharePct,
  hours,
  past,
  PastDaySummary,
  peakHour,
  span,
  stamp,
  suggestedWindowStart,
  summarizePastWeek,
  time
} from "./plan";
import { River } from "./River";
import type {
  CampaignDuration,
  PlannerDayData,
  RevealedForecastData
} from "./types/api";

const buildPageUrl = (path: "/" | "/performance", origin: string): string =>
  origin ? `${path}?day=${origin.slice(0, 10)}` : path;

function HowItWorksDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const openDialog = () => {
    dialogRef.current?.showModal();
  };

  const closeDialog = () => {
    dialogRef.current?.close();
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="helpBtn" aria-label="How it works"
        aria-haspopup="dialog"
        onClick={openDialog}
      >
        <UiIcon name="help" size={18} tone="cyan" />
        <span>How it works</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="howItWorksTitle"
        onClose={() => triggerRef.current?.focus()}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closeDialog();
          }
        }}
      >
        <div className="row spread dialogHeader">
          <h2 id="howItWorksTitle">How it works</h2>
          <button
            type="button"
            className="iconCloseBtn"
            aria-label="Close dialog"
            onClick={closeDialog}
          >
            <UiIcon name="close" size={18} tone="muted" />
          </button>
        </div>

        <ol className="dialogSteps">
          <li><b>Read the forecast.</b> Pick a day from the London trial. The AI uses information available at midnight to suggest the busiest consecutive hours.</li>
          <li><b>Choose a campaign.</b> Ask households to shift their electricity use, offer a reward, or skip the day. Set a duration of 1–4 hours and adjust the start on the chart or in the menu.</li>
          <li><b>Reveal actual demand.</b> See whether you covered the peak hour. Demand coverage compares the electricity used in your hours with the busiest stretch of the same length. Skipped days receive no score.</li>
        </ol>

        <div className="dialogNotes">
          <p>
            Hourly demand averages kWh per participating home with complete readings in that hour. The sample can vary by hour. Times follow the trial clock.
          </p>
          <p>We evaluate timing only. The replay cannot measure household responses, savings, emissions or live London grid demand.</p>
          <p>This browser keeps the latest completed decision for each date.</p>
        </div>

        <div className="row spread dialogFooter">
          <Link to="/methods" onClick={() => dialogRef.current?.close()}>
            Sources &amp; methodology <UiIcon name="external_link" size={14} tone="cyan" />
          </Link>
          <button type="button" className="primary dialogDoneBtn" onClick={closeDialog}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}

export function Studio() {
  const { meta, loading, error, synthetic, retry, release } = useRelease();
  const { theme } = useTheme();
  const { activeOrigin, syncOrigin, startFreshReplay } = usePlannerSession();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  const isPerformance = pathname === "/performance";
  const dates = meta?.available_origins ?? [];

  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const dayParam = searchParams.get("day");
  const openWeekParam = searchParams.get("week") === "1" || searchParams.get("week") === "open";

  const resolvedIndex = useMemo(() => {
    if (!dates.length) return -1;
    if (dayParam) {
      return dates.findIndex((d) => d.slice(0, 10) === dayParam);
    }
    if (activeOrigin) {
      const activeIdx = dates.indexOf(activeOrigin);
      if (activeIdx >= 0) return activeIdx;
    }
    return 0;
  }, [dates, dayParam, activeOrigin]);

  const invalidRequestedDay = Boolean(dayParam) && dates.length > 0 && resolvedIndex === -1;
  const origin = resolvedIndex >= 0 ? dates[resolvedIndex] : "";

  useEffect(() => {
    if (origin) {
      syncOrigin(origin, { openWeek: openWeekParam });
    }
  }, [origin, openWeekParam, syncOrigin]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname, origin]);

  const selectDateByIndex = (nextIdx: number) => {
    const nextOrigin = dates[nextIdx];
    if (!nextOrigin) return;
    startFreshReplay(nextOrigin);
    navigate(buildPageUrl("/", nextOrigin));
  };

  const studioBackdrop = getHeroBackground("planner", theme);

  return (
    <div className="peak">
      <div className="studioBackdrop" aria-hidden="true">
        <img
          key={`studio-waves-${theme}`}
          src={studioBackdrop}
          alt=""
          loading="eager"
          decoding="async"
          className="studioBackdropImg"
        />
        <div className="studioBackdropScrim" />
      </div>

      <a className="jump" href="#studio-main">
        Skip to main workspace
      </a>

      <header className="topHeader">
        <div className="wrap row spread headerInner">
          <Link className="brand" to={buildPageUrl("/", origin)} aria-label="Hindcast London — Campaign Planner">
            <BrandLogo height={46} />
          </Link>

          <nav className="row mainNav" aria-label="Primary navigation">
            <Link
              to={buildPageUrl("/", origin)}
              aria-current={!isPerformance ? "page" : undefined}
            >
              <UiIcon name="campaign" size={20} tone={!isPerformance ? "gold" : "cyan"} />
              <span>Campaign Planner</span>
            </Link>
            <Link
              to={buildPageUrl("/performance", origin)}
              aria-current={isPerformance ? "page" : undefined}
            >
              <UiIcon name="analytics_nav" size={20} tone={isPerformance ? "gold" : "cyan"} />
              <span>Performance</span>
            </Link>
          </nav>

          <div className="row actions">
            <HowItWorksDialog />
            <ThemeToggle />
            <Link className="advanced" aria-label="Advanced Mode" to="/advanced">
              <span>Advanced<span className="modeSuffix"> Mode</span></span>{" "}
              <UiIcon name="external_link" size={16} tone="gold" />
            </Link>
          </div>
        </div>
      </header>

      <main id="studio-main" tabIndex={-1} className="wrap mainContent">
        {loading ? (
          <div className="box statusBox" role="status">
            Loading London trial data…
          </div>
        ) : error || synthetic || !dates.length ? (
          <div role="alert" className="box statusBox">
            <h2>Historical simulation unavailable</h2>
            <p>
              We couldn’t connect to the London trial data. Please try again.
            </p>
            <button type="button" className="secondaryBtn" onClick={retry}>
              Retry connection
            </button>
          </div>
        ) : invalidRequestedDay || !origin ? (
          <div className="box statusBox" role="alert">
            <h2>This date is outside the trial</h2>
            <p>
              Choose a day with a recorded forecast.
            </p>
            <Link
              className="primary inlinePrimary"
              to={buildPageUrl("/", dates[0])}
              onClick={() => startFreshReplay(dates[0])}
            >
              Open first available date ({stamp(dates[0])})
            </Link>
          </div>
        ) : isPerformance ? (
          <PerformanceView origin={origin} />
        ) : (
          <CampaignPlannerPage
            key={release}
            release={release!}
            origin={origin}
            dates={dates}
            index={resolvedIndex}
            onSelectIndex={selectDateByIndex}
          />
        )}
      </main>

      <SiteFooter homeTo={buildPageUrl("/", origin)} />
    </div>
  );
}

interface CampaignPlannerPageProps {
  release: string;
  origin: string;
  dates: string[];
  index: number;
  onSelectIndex: (nextIndex: number) => void;
}

function CampaignPlannerPage({
  release,
  origin,
  dates,
  index,
  onSelectIndex
}: CampaignPlannerPageProps) {
  const {
    draft,
    revealedSnapshot,
    temporaryStorage,
    setCampaignType,
    setDuration,
    setManualStart,
    restoreSuggestedTiming,
    setNote,
    setWeekExpanded,
    setXaiExpanded,
    setPercentileExpanded,
    recordReveal
  } = usePlannerSession();

  const [dayData, setDayData] = useState<PlannerDayData | null>(null);
  const [dayLoading, setDayLoading] = useState<boolean>(true);
  const [dayError, setDayError] = useState<string | null>(null);
  const [dayAttempt, setDayAttempt] = useState<number>(0);

  const [revealPending, setRevealPending] = useState<boolean>(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  const revealHeadingRef = useRef<HTMLHeadingElement>(null);
  const revealControllerRef = useRef<AbortController | null>(null);

  // Load blind-safe day preparation payload (ignores late responses from previous dates)
  useEffect(() => {
    revealControllerRef.current?.abort();
    setRevealPending(false);
    setRevealError(null);

    const controller = new AbortController();
    let cancelled = false;
    setDayLoading(true);
    setDayError(null);

    fetchPlannerDay({ origin }, controller.signal)
      .then((env) => {
        if (cancelled || controller.signal.aborted) return;
        const d = env.data;
        if (
          env.synthetic ||
          env.release !== release ||
          d.origin !== origin ||
          d.revealed !== false ||
          d.points.length !== 24 ||
          d.points.some((p, i) => p.h !== i + 1 || !Number.isFinite(p.y_pred))
        ) {
          throw new ApiClientError(500, "ALIGNMENT_ERROR", "Forecast payload failed validation.");
        }
        setDayData(d);
      })
      .catch((err) => {
        if (cancelled || controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setDayData(null);
        setDayError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load the midnight forecast for this date."
        );
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setDayLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
      revealControllerRef.current?.abort();
    };
  }, [origin, release, dayAttempt]);

  const activeReveal =
    revealedSnapshot && revealedSnapshot.origin === origin ? revealedSnapshot : null;
  const isRevealed = activeReveal !== null;

  const duration: CampaignDuration = draft.origin === origin ? draft.duration : 2;
  const campaignType: CampaignChoice | null =
    draft.origin === origin ? draft.campaignType : null;
  const isNoCampaign = isRevealed
    ? activeReveal.entry.campaignType === "none"
    : campaignType === "none";

  const forecast = useMemo(
    () => (dayData && dayData.origin === origin ? dayData.points.map((p) => p.y_pred) : []),
    [dayData, origin]
  );

  const suggestedStart = useMemo(
    () => (forecast.length === 24 ? suggestedWindowStart(forecast, duration) : 18),
    [forecast, duration]
  );

  const activeStart = useMemo(() => {
    if (isRevealed) {
      return activeReveal.entry.start;
    }
    if (isNoCampaign) {
      return null;
    }
    if (draft.origin === origin && draft.manualStart !== null) {
      return Math.min(Math.max(0, draft.manualStart), 24 - duration);
    }
    return suggestedStart;
  }, [isRevealed, activeReveal, isNoCampaign, draft, origin, duration, suggestedStart]);

  const effectiveDuration: CampaignDuration =
    isRevealed && activeReveal.entry.length ? activeReveal.entry.length : duration;

  const effectiveSuggestedStart = useMemo(() => {
    if (isRevealed && activeReveal.entry.suggestedStart !== null) {
      return activeReveal.entry.suggestedStart;
    }
    return forecast.length === 24 ? suggestedWindowStart(forecast, effectiveDuration) : 18;
  }, [isRevealed, activeReveal, forecast, effectiveDuration]);

  const forecastPeak = useMemo(
    () => (forecast.length === 24 ? peakHour(forecast) : 0),
    [forecast]
  );

  const percentileInfo = useMemo(() => {
    if (!dayData || dayData.origin !== origin || forecast.length !== 24) {
      return null;
    }
    return computeHistoricalPercentile(
      forecast[forecastPeak],
      dayData.prior_30d_peaks.daily_peaks,
      {
        referenceWindowDays: dayData.prior_30d_peaks.reference_window_days,
        minCompleteDaysRequired: dayData.prior_30d_peaks.min_complete_days_required,
        originDate: origin
      }
    );
  }, [dayData, origin, forecast, forecastPeak]);

  const xaiExplanation = useMemo(() => {
    if (!dayData || dayData.origin !== origin || forecast.length !== 24) {
      return null;
    }
    return buildSuggestedWindowExplanation({
      forecast,
      suggestedStart: effectiveSuggestedStart,
      duration: effectiveDuration,
      hourlyXai: dayData.hourly_local_xai
    });
  }, [dayData, origin, forecast, effectiveSuggestedStart, effectiveDuration]);

  const pastWeekDays = useMemo(
    () => (dayData && dayData.origin === origin ? past(dayData.past_week_history, origin) : []),
    [dayData, origin]
  );

  const pastWeekStats = useMemo(
    () =>
      summarizePastWeek(
        pastWeekDays,
        activeStart,
        isNoCampaign ? null : effectiveDuration,
        !isNoCampaign && activeStart !== null
      ),
    [pastWeekDays, activeStart, effectiveDuration, isNoCampaign]
  );

  const manualForecastShare = useMemo(() => {
    if (isNoCampaign || activeStart === null || forecast.length !== 24) return null;
    return forecastSharePct(forecast, activeStart, effectiveSuggestedStart, effectiveDuration);
  }, [isNoCampaign, activeStart, forecast, effectiveSuggestedStart, effectiveDuration]);

  const actualValues = useMemo(() => {
    if (!activeReveal) return undefined;
    const pts = activeReveal.revealedData.points;
    if (pts.length !== 24 || pts.some((p) => typeof p.y_true !== "number" || !Number.isFinite(p.y_true))) {
      return undefined;
    }
    return pts.map((p) => p.y_true);
  }, [activeReveal]);

  const handleReveal = async () => {
    if (revealPending || !dayData || dayData.origin !== origin || !campaignType) {
      return;
    }
    // Snapshot user decision at the exact moment Reveal is clicked
    const snapshotOrigin = origin;
    const snapshotType = campaignType;
    const snapshotDuration = duration;
    const snapshotStart = snapshotType === "none" ? null : activeStart;
    const snapshotSuggested = snapshotType === "none" ? null : suggestedStart;
    const snapshotNote = draft.origin === origin ? draft.note : "";
    const snapshotPriorPeaks = dayData.prior_30d_peaks.daily_peaks;

    revealControllerRef.current?.abort();
    const controller = new AbortController();
    revealControllerRef.current = controller;

    setRevealError(null);
    setRevealPending(true);

    try {
      const response = await fetchForecast(
        {
          origin: snapshotOrigin,
          method_id: "xgboost",
          reveal: true
        },
        controller.signal
      );
      if (controller.signal.aborted) return;

      const d = response.data;
      if (
        response.synthetic ||
        response.release !== release ||
        d.origin !== snapshotOrigin ||
        d.method_id !== "xgboost" ||
        d.revealed !== true ||
        d.points.length !== 24
      ) {
        throw new Error("Invalid post-reveal response.");
      }

      const rawObserved = d.points.map((p) => (p as RevealedForecastData["points"][number]).y_true);
      const entry = evaluateRevealedDecision({
        day: snapshotOrigin,
        campaignType: snapshotType,
        observed: rawObserved,
        selectedStart: snapshotStart,
        duration: snapshotType === "none" ? null : snapshotDuration,
        suggestedStart: snapshotSuggested,
        priorDailyPeaks: snapshotPriorPeaks,
        note: snapshotNote
      });

      setXaiExpanded(false);
      recordReveal(snapshotOrigin, d as RevealedForecastData, entry);
      requestAnimationFrame(() => {
        revealHeadingRef.current?.focus({ preventScroll: true });
        revealHeadingRef.current?.closest("aside")?.scrollIntoView({ block: "nearest" });
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setRevealError("Could not reveal actual demand. Your selection is preserved — try again.");
    } finally {
      if (!controller.signal.aborted) {
        setRevealPending(false);
      }
    }
  };

  const goNextDay = () => onSelectIndex((index + 1) % dates.length);
  const goRandomDay = () => {
    if (dates.length < 2) return;
    const nextIdx = (index + 1 + Math.floor(Math.random() * (dates.length - 1))) % dates.length;
    onSelectIndex(nextIdx);
  };

  return (
    <div className="plannerStack">
      {temporaryStorage && (
        <div role="alert" className="alertBanner">
          Browser storage is unavailable. Decisions will stay in this tab only — export your CSV on
          the Performance page before leaving.
        </div>
      )}

      <PageHero
        eyebrow="London Energy Forecasting Platform"
        title={
          <>
            Smarter Energy <em>Campaigns</em>
          </>
        }
        subtitle="Plan a campaign to help households shift electricity use from peak hours to quieter times. Based on nearly 168 million smart-meter readings from 5,561 London trial households."
        heroVariant="planner"
        rightSlot={
          <div className="replayDate" aria-label="Historical simulation date controls">
            <span className="simBadge row">
              <UiIcon name="clock_history" size={16} tone="cyan" /> Historical simulation
            </span>
            <div className="row dateControlsGroup">
              <div className="row dates">
                <button
                  type="button"
                  aria-label="Previous day"
                  disabled={index <= 0}
                  onClick={() => onSelectIndex(index - 1)}
                >
                  <UiIcon name="chevron_down" size={16} tone="cyan" className="ui-icon-rot-left" />
                </button>
                <label className="row dateSelectLabel">
                  <UiIcon name="calendar" size={16} tone="cyan" />
                  <span>{stamp(origin)}</span>
                  <UiIcon name="chevron_down" size={14} tone="muted" />
                  <select
                    aria-label="Simulation date"
                    value={index}
                    onChange={(e) => onSelectIndex(Number(e.target.value))}
                  >
                    {dates.map((d, i) => (
                      <option key={d} value={i}>
                        {stamp(d)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  aria-label="Next day"
                  disabled={index >= dates.length - 1}
                  onClick={goNextDay}
                >
                  <UiIcon name="chevron_down" size={16} tone="cyan" className="ui-icon-rot-right" />
                </button>
              </div>

              <button
                type="button"
                className="shuffle"
                aria-label="Random day"
                title="Pick a random historical day"
                disabled={dates.length < 2}
                onClick={goRandomDay}
              >
                <UiIcon name="replay" size={18} tone="cyan" />
              </button>
            </div>
          </div>
        }
      />

      {dayLoading || !dayData || dayData.origin !== origin ? (
        dayError ? (
          <div role="alert" className="box statusBox">
            <h2>Could not load this day’s forecast</h2>
            <p>{dayError}</p>
            <button
              type="button"
              className="secondaryBtn"
              onClick={() => setDayAttempt((a) => a + 1)}
            >
              Retry
            </button>
          </div>
        ) : (
          <div role="status" className="box statusBox">
            Loading the day’s forecast…
          </div>
        )
      ) : (
        <>
          <section className="desk summaryStrip" aria-label="Forecast and campaign timing">
            {isNoCampaign ? (
              <div className="recommendation skipped">
                <River />
                <div className="recCopy">
                  <span className="row"><UiIcon name="close" size={16} tone="muted" /> Your decision</span>
                  <strong>No campaign</strong>
                  <p>See when electricity use was expected to peak.</p>
                </div>
              </div>
            ) : (
              <div className="xaiCard">
                <div className="recommendation">
                  <River />
                  <div className="recCopy">
                    <span className="row"><UiIcon name="insight" size={16} tone="gold" /> AI-suggested hours</span>
                    <strong aria-live="polite">
                      {time(effectiveSuggestedStart)} – {time(effectiveSuggestedStart + effectiveDuration)}
                    </strong>
                    <p>
                      {effectiveDuration === 1
                        ? "The busiest hour in the forecast."
                        : `The busiest ${effectiveDuration}-hour stretch in the forecast.`}
                      {xaiExplanation?.drivers[0] && (
                        <> {xaiExplanation.drivers[0].label} mattered most.</>
                      )}
                    </p>
                  </div>
                </div>
                {xaiExplanation && (
                  <details className="xaiExpandDetails" open={draft.xaiExpanded}
                    onToggle={(e) => setXaiExpanded(e.currentTarget.open)}>
                    <summary>Why these hours? <UiIcon name="chevron_down" size={14} tone="cyan" /></summary>
                    <div className="xaiDriversBody">
                      {isRevealed && activeStart !== null && activeStart !== effectiveSuggestedStart && manualForecastShare !== null && (
                        <p>Your choice ({span(activeStart, effectiveDuration)}) had {manualForecastShare.toFixed(1)}% of the forecast demand in the suggested hours.</p>
                      )}
                      {xaiExplanation.status === "ok" ? (
                        xaiExplanation.drivers.length > 0 ? (
                          <div className="driversGrid">
                            <p>These patterns raised or lowered the forecast for {xaiExplanation.suggestedSpan} from the model’s starting estimate.</p>
                            {xaiExplanation.drivers.map((driver) => (
                              <div key={driver.groupId} className="driverItem">
                                <div className="row spread driverTop">
                                  <strong>{driver.label}</strong>
                                  <span className={`directionTag dir-${driver.direction}`}>
                                    {driver.direction === "raised" ? (
                                      <UiIcon name="trend_up" size={15} tone="cyan" />
                                    ) : (
                                      <UiIcon name="trend_up" size={15} tone="muted" className="ui-icon-flip-y" />
                                    )}
                                    {driver.directionLabel}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="subtleNote">
                            No single pattern had a strong influence on these hours.
                          </p>
                        )
                      ) : (
                        <p className="subtleNote">{xaiExplanation.unavailableReason}</p>
                      )}

                      <div className="row spread xaiFooterBar">
                        <span className="xaiBoundaryNote">
                          These patterns show how the model used past readings and dates. They cannot tell us why people used electricity.
                        </span>
                        <Link
                          className="techXaiLink"
                          to={`/xai?scope=local&method_id=xgboost&origin=${encodeURIComponent(
                            origin
                          )}&h=${xaiExplanation.deepLinkHorizon}&returnTo=${encodeURIComponent(
                            buildPageUrl("/", origin)
                          )}`}
                        >
                          Advanced Mode · {time(xaiExplanation.deepLinkHorizon - 1)} <UiIcon name="external_link" size={14} tone="cyan" />
                        </Link>
                      </div>
                    </div>
                  </details>
                )}
              </div>
            )}

            <aside aria-label={isRevealed ? "Historical evaluation" : "Campaign planning controls"}>
              {isRevealed && activeReveal ? (
                <PostRevealEvaluationPanel
                  headingRef={revealHeadingRef}
                  entry={activeReveal.entry}
                  priorPeaks={dayData.prior_30d_peaks.daily_peaks}
                  origin={origin}
                  onNextDay={goNextDay}
                />
              ) : (
                <div className="planningControls">
                  {/* Explicit human campaign type choice (never pre-selected) */}
                  <fieldset className="campaignChoiceFieldset" disabled={revealPending}>
                    <legend>Choose your campaign</legend>
                    <div className="choiceStack" role="radiogroup" aria-label="Campaign type">
                      <label
                        className={`choiceCard ${campaignType === "awareness" ? "selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name="campaignType"
                          value="awareness"
                          checked={campaignType === "awareness"}
                          onChange={() => setCampaignType("awareness")}
                        />
                        <UiIcon name="campaign" size={24} tone="cyan" className="choiceIcon" />
                        <div className="choiceText">
                          <strong>Awareness</strong>
                          <span>Ask people to shift usage.</span>
                        </div>
                      </label>

                      <label
                        className={`choiceCard ${campaignType === "incentive" ? "selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name="campaignType"
                          value="incentive"
                          checked={campaignType === "incentive"}
                          onChange={() => setCampaignType("incentive")}
                        />
                        <UiIcon name="trophy" size={24} tone="gold" className="choiceIcon" />
                        <div className="choiceText">
                          <strong>Incentive</strong>
                          <span>Offer a reward for shifting.</span>
                        </div>
                      </label>

                      <label className={`choiceCard ${campaignType === "none" ? "selected" : ""}`}>
                        <input
                          type="radio"
                          name="campaignType"
                          value="none"
                          checked={campaignType === "none"}
                          onChange={() => setCampaignType("none")}
                        />
                        <UiIcon name="close" size={22} tone="muted" className="choiceIcon" />
                        <div className="choiceText">
                          <strong>No Campaign</strong>
                          <span>Review demand only.</span>
                        </div>
                      </label>
                    </div>
                  </fieldset>

                  {/* Timing controls — hidden when No Campaign is selected */}
                  {isNoCampaign ? (
                    <div className="skipNoticeCard" role="status">
                      This day will appear in your history and won’t affect timing scores.
                    </div>
                  ) : (
                    <fieldset className="timingFieldset" disabled={revealPending}>
                      <legend className="srOnly">Campaign timing</legend>
                      <div>
                        <span className="fieldLabel">Duration</span>
                        <div className="row segments" role="group" aria-label="Campaign duration">
                          {([1, 2, 3, 4] as const).map((n) => (
                            <button
                              key={n}
                              type="button"
                              aria-pressed={duration === n}
                              onClick={() => setDuration(n)}
                            >
                              {n} h
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="windowSelectLabel">
                        <span>Your hours</span>
                        <span className="timeInput">
                          <span className="compactTime" aria-hidden="true">
                            {span(activeStart ?? suggestedStart, duration)} <UiIcon name="chevron_down" size={15} tone="muted" />
                          </span>
                          <select
                            aria-label="Time window"
                            value={activeStart ?? suggestedStart}
                            onChange={(e) => {
                              const nextS = Number(e.target.value);
                              setManualStart(nextS === suggestedStart ? null : nextS);
                            }}
                          >
                            {hours.slice(0, 25 - duration).map((i) => (
                              <option key={i} value={i}>
                                {span(i, duration)}
                                {i === suggestedStart ? " (Suggested)" : ""}
                              </option>
                            ))}
                          </select>
                        </span>
                      </label>

                      {activeStart !== null && activeStart !== suggestedStart ? (
                        <div className="manualOverrideBox" role="status">
                          <p>
                            {manualForecastShare !== null
                              ? `Forecast demand for your hours is ${manualForecastShare.toFixed(1)}% of the suggested window’s total.`
                              : "Forecast comparison unavailable."}
                          </p>
                          <button
                            type="button"
                            className="restoreBtn"
                            disabled={revealPending}
                            onClick={restoreSuggestedTiming}
                          >
                            <UiIcon name="replay" size={16} tone="cyan" />
                            Use suggested hours ({span(suggestedStart, duration)})
                          </button>
                        </div>
                      ) : null}
                    </fieldset>
                  )}

                  <details
                    className="noteDetails"
                    open={Boolean(draft.origin === origin && draft.note) || undefined}
                  >
                    <summary><UiIcon name="document" size={16} tone="cyan" /> {draft.note ? "Edit note" : "Add a note"}</summary>
                    <textarea
                      maxLength={360}
                      aria-label="Decision note"
                      disabled={revealPending}
                      value={draft.origin === origin ? draft.note : ""}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Why did you choose this plan?"
                    />
                  </details>

                  {revealError && (
                    <p role="alert" className="inlineError">
                      {revealError}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={revealPending || campaignType === null}
                    className="primary revealBtn"
                    onClick={handleReveal}
                  >
                    <span>{revealPending ? "Revealing…" : "Reveal actual demand"}</span>
                    <UiIcon name="arrow_right" size={16} tone="inherit" />
                  </button>

                  <small className="revealHelper">
                    {campaignType === null
                      ? "Choose an option to reveal the result."
                      : "Saves your latest decision for this day in this browser."}
                  </small>
                </div>
              )}
            </aside>

            <div className="demandPanel">
              <DemandChart
                forecast={forecast}
                actual={actualValues}
                selectedStart={isNoCampaign ? null : activeStart}
                suggestedStart={effectiveSuggestedStart}
                duration={effectiveDuration}
                showWindow={!isNoCampaign}
                interactive={!isRevealed && !revealPending && !isNoCampaign}
                onPickStart={(picked) => {
                  if (!revealPending && !isRevealed) {
                    setManualStart(picked === suggestedStart ? null : picked);
                  }
                }}
              />

              <div className="forecastSummary">
                <div className="row">
                  <UiIcon name="chart_bars" size={18} tone="cyan" />
                  <span>Expected peak <b>{time(forecastPeak)}</b></span>
                  <span className="percentile">{percentileInfo?.headlineText ?? "Comparison unavailable"}</span>
                  <button type="button" className="textInfoBtn" aria-label="How the peak compares with recent days"
                    aria-expanded={draft.percentileExpanded}
                    onClick={() => setPercentileExpanded(!draft.percentileExpanded)}>
                    <UiIcon name="info" size={16} tone="cyan" />
                  </button>
                </div>
                {draft.percentileExpanded && percentileInfo && (
                  <p>{percentileInfo.status === "ok"
                    ? `The forecast peak of ${forecast[forecastPeak].toFixed(3)} kWh per home is higher than ${percentileInfo.lowerDays} of ${percentileInfo.completeDays} complete daily peaks in the previous 30 days. Equal peaks don’t count as lower.`
                    : percentileInfo.detailText}</p>
                )}
              </div>
            </div>
          </section>

          <details className="box pastWeekDetails"
            open={draft.weekExpanded}
            onToggle={(e) => setWeekExpanded(e.currentTarget.open)}>
            <summary className="row">
              <UiIcon name="calendar" size={18} tone="cyan" /> Previous 7 days
              <span>{pastWeekStats.completeDaysCount} complete days before {stamp(origin, true)}</span>
              <UiIcon name="chevron_down" size={16} tone="muted" className="pastWeekChevron" />
            </summary>
            <div
              className={`pastWeekSummaryGrid ${isNoCampaign ? "twoCols" : "threeCols"}`}
              aria-label="Previous week summary"
            >
              <div className="miniStat">
                <span>Most common recent peak</span>
                <strong>
                  {pastWeekStats.mostCommonPeakHours.length > 0
                    ? pastWeekStats.mostCommonPeakHours.slice(0, 2).map(time).join(" / ")
                    : "Unavailable"}
                </strong>
                <small>
                  {pastWeekStats.completeDaysCount > 0
                    ? `Peaked on ${pastWeekStats.mostCommonPeakCount} of ${pastWeekStats.completeDaysCount} complete days`
                    : "No complete recent days"}
                </small>
              </div>

              <div className="miniStat">
                <span>Average recent peak demand</span>
                <strong>
                  {pastWeekStats.averagePeakKwh !== null
                    ? `${pastWeekStats.averagePeakKwh.toFixed(3)} kWh`
                    : "Unavailable"}
                </strong>
                <small>Per participating home across complete days</small>
              </div>

              {!isNoCampaign && activeStart !== null && (
                <div className="miniStat">
                  <span>Recent peaks in selected hours</span>
                  <strong>
                    {pastWeekStats.windowPeakHits !== null
                      ? `${pastWeekStats.windowPeakHits} of ${pastWeekStats.completeDaysCount} days`
                      : "Unavailable"}
                  </strong>
                  <small>
                    Had their daily peak inside {span(activeStart, effectiveDuration)}
                  </small>
                </div>
              )}
            </div>

            <PastWeekHeatmapDetail history={pastWeekDays} />
          </details>

          <Reveal>
            <section className="impactCard row">
              <UiIcon name="households" size={28} tone="gold" />
              <div>
                <h2>Small changes. Collective impact.</h2>
                <p>A reminder or reward could help households move laundry to quieter hours, making demand easier for providers to manage and easing pressure on local grids.</p>
              </div>
            </section>
          </Reveal>
        </>
      )}
    </div>
  );
}

function PostRevealEvaluationPanel({
  headingRef,
  entry,
  priorPeaks,
  origin,
  onNextDay
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  entry: ReturnType<typeof evaluateRevealedDecision>;
  priorPeaks: PlannerDayData["prior_30d_peaks"]["daily_peaks"];
  origin: string;
  onNextDay: () => void;
}) {
  const isSkipped = entry.campaignType === "none";
  const isIncomplete = entry.evaluationStatus === "incomplete";
  const covered = entryCoversPeak(entry);

  const actualPercentile = useMemo(() => {
    if (entry.peakKwh === null) return null;
    return computeHistoricalPercentile(entry.peakKwh, priorPeaks, { originDate: origin });
  }, [entry.peakKwh, priorPeaks, origin]);

  return (
    <div role="status" aria-live="polite" className="review">
      <div className="eyebrow row">
        <UiIcon name="eye" size={16} tone="cyan" />
        <span>
          {isSkipped
            ? "No Campaign · Decision recorded"
            : `${CAMPAIGN_TYPE_LABELS[entry.campaignType]} · Historical evaluation`}
        </span>
      </div>

      <h2 ref={headingRef} tabIndex={-1}>
        {isSkipped
          ? "No campaign run on this day"
          : isIncomplete
          ? "Evaluation unavailable for this day"
          : covered
          ? "Selected hours covered the actual peak"
          : "Actual peak occurred outside selected hours"}
      </h2>

      {isSkipped ? (
        <>
          <div className="evalMetricsCard">
            <div className="evalRow">
              <span>Actual peak hour</span>
              <b>{entry.peak !== null ? time(entry.peak) : "Unavailable"}</b>
            </div>
            <div className="evalRow">
              <span>Actual peak demand</span>
              <b>
                {entry.peakKwh !== null ? `${entry.peakKwh.toFixed(3)} kWh per home` : "Unavailable"}
              </b>
            </div>
            <div className="evalRow">
              <span>Compared with recent days</span>
              <b>{actualPercentile?.headlineText ?? "Unavailable"}</b>
            </div>
          </div>
          <p className="reviewFeedback">
            This day is in your history. It won’t affect timing scores.
          </p>
        </>
      ) : isIncomplete ? (
        <p className="reviewFeedback">
          There isn’t enough usable demand data to score these hours.
        </p>
      ) : (
        <>
          <div className="evalMetricsCard">
            <div className="evalRow">
              <span>Selected hours</span>
              <b>{span(entry.start!, entry.length!)}</b>
            </div>
            <div className="evalRow">
              <span>Actual peak</span>
              <b>
                {time(entry.peak!)} ({entry.peakKwh!.toFixed(3)} kWh)
              </b>
            </div>
            <div className="evalRow">
              <span>Best actual {entry.length}h window</span>
              <b>{span(entry.best!, entry.length!)}</b>
            </div>
            <div className="evalRow">
              <span>Demand coverage</span>
              <b>{entry.share !== null ? `${entry.share.toFixed(1)}%` : "Unavailable"}</b>
            </div>
          </div>

          <p className="reviewFeedback">
            Demand coverage compares electricity used in your hours with the busiest {entry.length}-hour stretch that day.{" "}
            {entry.start === entry.best
              ? "Your timing matched the busiest actual window of that duration."
              : `The busiest stretch started ${Math.abs(
                  entry.start! - entry.best!
                )} ${Math.abs(entry.start! - entry.best!) === 1 ? "hour" : "hours"} ${
                  entry.start! > entry.best! ? "earlier" : "later"
                }.`}
          </p>
        </>
      )}

      <div className="postRevealActions">
        <button type="button" className="primary" onClick={onNextDay}>
          <span>Try another day</span>
          <UiIcon name="arrow_right" size={16} tone="inherit" />
        </button>
        <Link className="secondaryActionLink" to={buildPageUrl("/performance", origin)}>
          <span>Review performance</span>
          <UiIcon name="arrow_right" size={16} tone="inherit" />
        </Link>
      </div>
    </div>
  );
}

function PastWeekHeatmapDetail({ history }: { history: ReadonlyArray<PastDaySummary> }) {
  const [inspectedHour, setInspectedHour] = useState<number>(19);

  const high = useMemo(
    () => Math.max(...history.flatMap((d) => d.values.map((v) => v ?? 0)), 0.001),
    [history]
  );
  const completeCount = useMemo(() => history.filter((d) => d.peak !== null).length, [history]);
  const hourPeakCount = useMemo(
    () => history.filter((d) => d.peak === inspectedHour).length,
    [history, inspectedHour]
  );

  return (
    <div className="patternsDetail">
      <p className="subtleNote">
        Darker blue squares represent higher average consumption per home. A dot (●) marks the
        highest-demand hour on each complete day. Missing readings are shown in grey.
      </p>

      <div className="heat" role="region" aria-label="Previous seven days hourly demand heatmap">
        <div>
          <b>Hour</b>
          {hours.map((h) => (
            <button
              key={h}
              type="button"
              aria-label={`Inspect ${time(h)}`}
              aria-pressed={inspectedHour === h}
              onClick={() => setInspectedHour(h)}
            >
              {String(h).padStart(2, "0")}
            </button>
          ))}
        </div>
        {history.map((d) => (
          <div key={d.day}>
            <b>{stamp(d.day, true)}</b>
            {d.values.map((v, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onClick={() => setInspectedHour(i)}
                style={{
                  background:
                    v === null
                      ? "var(--heat-empty)"
                      : `rgba(var(--heat-rgb), ${(0.08 + 0.9 * (v / high)).toFixed(3)})`
                }}
                aria-pressed={i === inspectedHour}
                aria-label={`${stamp(d.day, true)} ${time(i)}: ${
                  v === null ? "Unavailable" : `${v.toFixed(3)} kWh`
                }${d.peak === i ? " (Daily peak)" : ""}`}
              >
                {d.peak === i ? "●" : ""}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="row spread heatInspectBar">
        <h3 aria-live="polite">
          {time(inspectedHour)} was the daily peak on {hourPeakCount} of {completeCount} complete
          days.
        </h3>
        <label className="inlineField">
          <span>Inspect hour</span>
          <select
            aria-label="Inspect past week hour"
            value={inspectedHour}
            onChange={(e) => setInspectedHour(Number(e.target.value))}
          >
            {hours.map((h) => (
              <option key={h} value={h}>
                {time(h)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Demand at {time(inspectedHour)}</th>
              <th scope="col">Daily peak hour</th>
            </tr>
          </thead>
          <tbody>
            {history.map((d) => (
              <tr key={d.day}>
                <th scope="row">{stamp(d.day, true)}</th>
                <td>{d.values[inspectedHour] !== null ? `${d.values[inspectedHour]!.toFixed(3)} kWh` : "—"}</td>
                <td>{d.peak === null ? "Incomplete day" : time(d.peak)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
