import { buildFullForecastKey } from "./releaseLoader.js";
import { PredRow, ReleaseStore } from "./types.js";
import { addHoursToRecordedTimestamp } from "./validators.js";

const ACTUAL_AGREEMENT_ATOL = 1e-10;
const FLOAT_TIE_TOL = 1e-12;

export type CampaignDuration = 1 | 2 | 3 | 4;

export interface DailyPeakPoint {
  date: string;
  peak_hour: number;
  peak_kwh: number;
}

export interface PlannerHourlyXaiItem {
  h: number;
  target_ts: string;
  base: number;
  point: number;
  additive_abs_error: number;
  prediction_abs_error: number;
  contributions: number[];
}

export interface PlannerDayPayload {
  origin: string;
  phase: string;
  fold_id: string;
  method_id: "xgboost";
  config_id: string;
  fit_id: string;
  unit: string;
  revealed: false;
  points: Array<{
    h: number;
    target_ts: string;
    y_pred: number;
  }>;
  past_week_history: Array<{
    target_ts: string;
    y: number | null;
  }>;
  prior_30d_peaks: {
    reference_window_days: number;
    window_start_date: string;
    window_end_exclusive_date: string;
    min_complete_days_required: number;
    complete_days: number;
    incomplete_days_excluded: number;
    daily_peaks: DailyPeakPoint[];
  };
  hourly_local_xai:
    | {
        status: "ok";
        explanation_method: string;
        reference: string;
        tolerance: number;
        component_order: Array<{ component: string; group: string }>;
        hours: PlannerHourlyXaiItem[];
      }
    | {
        status: "unavailable";
        reason: string;
        tolerance: number;
        component_order: Array<{ component: string; group: string }>;
        hours: PlannerHourlyXaiItem[];
      };
}

export interface StrategyEvalMetrics {
  strategy_id: "fixed" | "best_fixed" | "same_day_last_week" | "ridge" | "xgboost";
  label: string;
  rule_summary: string;
  duration: CampaignDuration;
  fixed_start: number | null;
  window_label: string | null;
  eligible_days: number;
  captured_peaks: number;
  missed_peaks: number;
  peak_capture_rate: number | null;
  valid_coverage_days: number;
  mean_coverage: number | null;
}

export interface FixedScheduleEvalRow {
  start: number;
  window_label: string;
  eligible_days: number;
  captured_peaks: number;
  missed_peaks: number;
  peak_capture_rate: number | null;
  valid_coverage_days: number;
  mean_coverage: number | null;
}

export interface BestHistoricalFixedSelection {
  duration: CampaignDuration;
  selected_start: number;
  window_label: string;
  validation_days: number;
  validation_captured_peaks: number;
  validation_peak_capture_rate: number;
  validation_mean_coverage: number;
}

export interface StrategySampleDayAudit {
  origin: string;
  actual_peak_hour: number;
  best_actual_start: number;
  chosen_starts: {
    best_fixed: number;
    same_day_last_week: number;
    ridge: number;
    xgboost: number;
  };
}

export interface DurationStrategyComparison {
  duration: CampaignDuration;
  best_historical_fixed_selection: BestHistoricalFixedSelection;
  strategies: {
    best_fixed: StrategyEvalMetrics;
    same_day_last_week: StrategyEvalMetrics;
    ridge: StrategyEvalMetrics;
    xgboost: StrategyEvalMetrics;
  };
  fixed_by_start: FixedScheduleEvalRow[];
  sample_days: StrategySampleDayAudit[];
}

export type PlannerStrategiesPayload =
  | {
      status: "ok";
      unit: string;
      test_period: {
        phase: "test";
        start_date: string;
        end_date: string;
        n_days: number;
        n_hours: number;
        exposure_note: string;
      };
      validation_selection: {
        phase: "validation";
        start_date: string;
        end_date: string;
        n_days: number;
        n_hours: number;
        objective: string;
      };
      primary_configs: {
        weekly: string;
        ridge: string;
        xgboost: string;
      };
      by_duration: Record<"1" | "2" | "3" | "4", DurationStrategyComparison>;
    }
  | {
      status: "unavailable";
      reason: string;
    };

function formatHour(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

export function formatWindowSpan(start: number, duration: number): string {
  return `${formatHour(start)}–${formatHour(start + duration)}`;
}

export function sumWindowValues(values: ReadonlyArray<number>, start: number, duration: number): number {
  let acc = 0;
  for (let i = start; i < start + duration; i++) {
    acc += values[i];
  }
  return acc;
}

export function findHighestWindowStart(values: ReadonlyArray<number>, duration: number): number {
  let bestStart = 0;
  let bestSum = sumWindowValues(values, 0, duration);
  for (let s = 1; s <= values.length - duration; s++) {
    const sum = sumWindowValues(values, s, duration);
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = s;
    }
  }
  return bestStart;
}

export function findPeakHourIndex(values: ReadonlyArray<number>): number {
  let bestHour = 0;
  let bestVal = values[0];
  for (let h = 1; h < values.length; h++) {
    if (values[h] > bestVal) {
      bestVal = values[h];
      bestHour = h;
    }
  }
  return bestHour;
}

interface DailyEvalOutcome {
  peakIncluded: boolean;
  demandCoverage: number | null;
  actualPeakHour: number;
  bestActualStart: number;
}

function evaluateSelectedWindowOnObserved(
  observed: ReadonlyArray<number>,
  selectedStart: number,
  duration: number
): DailyEvalOutcome {
  const actualPeakHour = findPeakHourIndex(observed);
  const peakIncluded = selectedStart <= actualPeakHour && actualPeakHour < selectedStart + duration;
  const bestActualStart = findHighestWindowStart(observed, duration);
  const denom = sumWindowValues(observed, bestActualStart, duration);
  const numer = sumWindowValues(observed, selectedStart, duration);
  const demandCoverage =
    Number.isFinite(denom) && denom > 0 && Number.isFinite(numer) ? (100 * numer) / denom : null;
  return {
    peakIncluded,
    demandCoverage,
    actualPeakHour,
    bestActualStart
  };
}

function summarizeOutcomes(outcomes: ReadonlyArray<DailyEvalOutcome>): {
  eligible_days: number;
  captured_peaks: number;
  missed_peaks: number;
  peak_capture_rate: number | null;
  valid_coverage_days: number;
  mean_coverage: number | null;
} {
  const eligibleDays = outcomes.length;
  let captured = 0;
  let covSum = 0;
  let covCount = 0;
  for (const o of outcomes) {
    if (o.peakIncluded) captured += 1;
    if (o.demandCoverage !== null && Number.isFinite(o.demandCoverage)) {
      covSum += o.demandCoverage;
      covCount += 1;
    }
  }
  return {
    eligible_days: eligibleDays,
    captured_peaks: captured,
    missed_peaks: eligibleDays - captured,
    peak_capture_rate: eligibleDays > 0 ? (100 * captured) / eligibleDays : null,
    valid_coverage_days: covCount,
    mean_coverage: covCount > 0 ? covSum / covCount : null
  };
}

export function buildPlannerDayPayload(store: ReleaseStore, origin: string): PlannerDayPayload | null {
  const origMeta = store.originByTs.get(origin);
  if (!origMeta || !origMeta.eligible) {
    return null;
  }

  const resolvedConfig = store.primaryConfigs.xgboost;
  const modelRows = store.seriesByOriginMethodConfig.get(`${origin}|xgboost|${resolvedConfig}`);
  if (!modelRows || modelRows.length !== 24) {
    return null;
  }

  for (let i = 0; i < 24; i++) {
    const r = modelRows[i];
    if (r.h !== i + 1 || !Number.isFinite(r.y_pred)) {
      return null;
    }
  }

  const first = modelRows[0];
  const points = modelRows.map((row) => ({
    h: row.h,
    target_ts: row.target_ts,
    y_pred: row.y_pred
  }));

  const pastWeekHistory = (store.historyByOrigin.get(origin) ?? []).filter((pt) => pt.target_ts < origin);

  // Compute complete 24-hour daily peaks across the 30 calendar days strictly before origin: [origin - 30d, origin)
  const REFERENCE_DAYS = 30;
  const MIN_COMPLETE_DAYS = 7;
  const windowStartTs = addHoursToRecordedTimestamp(origin, -24 * REFERENCE_DAYS)!;
  const dailyPeaks: DailyPeakPoint[] = [];
  let incompleteDaysExcluded = 0;

  for (let daysBack = REFERENCE_DAYS; daysBack >= 1; daysBack--) {
    const dayMidnight = addHoursToRecordedTimestamp(origin, -24 * daysBack);
    if (!dayMidnight || dayMidnight >= origin) {
      incompleteDaysExcluded += 1;
      continue;
    }
    const hourlyValues: number[] = [];
    let complete = true;
    for (let hourOffset = 0; hourOffset < 24; hourOffset++) {
      const hourTs = addHoursToRecordedTimestamp(dayMidnight, hourOffset);
      if (!hourTs || hourTs >= origin) {
        complete = false;
        break;
      }
      const baseRow = store.baseByTs.get(hourTs);
      const val = baseRow?.avg_kwh_per_complete_home;
      if (val === undefined || val === null || !Number.isFinite(val)) {
        complete = false;
        break;
      }
      hourlyValues.push(val);
    }
    if (complete && hourlyValues.length === 24) {
      const pHour = findPeakHourIndex(hourlyValues);
      dailyPeaks.push({
        date: dayMidnight.slice(0, 10),
        peak_hour: pHour,
        peak_kwh: hourlyValues[pHour]
      });
    } else {
      incompleteDaysExcluded += 1;
    }
  }

  // Extract and reconcile blind-safe 24-hour local TreeSHAP attributions for primary XGBoost
  const templates = store.localXaiComponentTemplates.xgboost ?? [];
  const famStats = store.localXaiScopeStats.xgboost;
  const tolerance = famStats?.tolerance ?? 1e-5;
  const xaiHours: PlannerHourlyXaiItem[] = [];
  let explanationMethod = "tree_contrib";
  let reference = "";
  let xaiValid = templates.length > 0;

  if (xaiValid) {
    for (const row of modelRows) {
      const fKey = buildFullForecastKey({
        method_id: row.method_id,
        config_id: row.config_id,
        fit_id: row.fit_id,
        phase: row.phase,
        fold_id: row.fold_id,
        origin: row.origin,
        target_ts: row.target_ts,
        h: row.h
      });
      const entry = store.localXaiByFullKey.get(fKey);
      if (
        !entry ||
        entry.contributions.length !== templates.length ||
        !Number.isFinite(entry.base) ||
        !Number.isFinite(entry.point) ||
        entry.additive_abs_error > tolerance ||
        entry.prediction_abs_error > tolerance ||
        Math.abs(entry.point - row.y_pred) > tolerance
      ) {
        xaiValid = false;
        break;
      }
      explanationMethod = entry.explanation_method;
      reference = entry.reference;
      xaiHours.push({
        h: row.h,
        target_ts: row.target_ts,
        base: entry.base,
        point: entry.point,
        additive_abs_error: entry.additive_abs_error,
        prediction_abs_error: entry.prediction_abs_error,
        contributions: Array.from(entry.contributions)
      });
    }
  }

  return {
    origin: first.origin,
    phase: first.phase,
    fold_id: first.fold_id,
    method_id: "xgboost",
    config_id: first.config_id,
    fit_id: first.fit_id,
    unit: store.protocol.unit,
    revealed: false,
    points,
    past_week_history: pastWeekHistory,
    prior_30d_peaks: {
      reference_window_days: REFERENCE_DAYS,
      window_start_date: windowStartTs.slice(0, 10),
      window_end_exclusive_date: origin.slice(0, 10),
      min_complete_days_required: MIN_COMPLETE_DAYS,
      complete_days: dailyPeaks.length,
      incomplete_days_excluded: incompleteDaysExcluded,
      daily_peaks: dailyPeaks
    },
    hourly_local_xai:
      xaiValid && xaiHours.length === 24
        ? {
            status: "ok",
            explanation_method: explanationMethod,
            reference,
            tolerance,
            component_order: templates.map((t) => ({ component: t.component, group: t.group })),
            hours: xaiHours
          }
        : {
            status: "unavailable",
            reason: "Detailed forecast drivers are unavailable for this day.",
            tolerance,
            component_order: [],
            hours: []
          }
  };
}

const strategiesCache = new WeakMap<ReleaseStore, PlannerStrategiesPayload>();

function areAligned24HourSeries(a: ReadonlyArray<PredRow>, b: ReadonlyArray<PredRow>): boolean {
  if (a.length !== 24 || b.length !== 24) return false;
  for (let i = 0; i < 24; i++) {
    if (
      a[i].h !== i + 1 ||
      b[i].h !== i + 1 ||
      a[i].origin !== b[i].origin ||
      a[i].phase !== b[i].phase ||
      a[i].target_ts !== b[i].target_ts ||
      !Number.isFinite(a[i].y_pred) ||
      !Number.isFinite(b[i].y_pred) ||
      !Number.isFinite(a[i].y_true) ||
      !Number.isFinite(b[i].y_true) ||
      Math.abs(a[i].y_true - b[i].y_true) > ACTUAL_AGREEMENT_ATOL
    ) {
      return false;
    }
  }
  return true;
}

export function getPlannerStrategiesPayload(store: ReleaseStore): PlannerStrategiesPayload {
  const cached = strategiesCache.get(store);
  if (cached) {
    return cached;
  }

  const computed = computePlannerStrategiesPayload(store);
  strategiesCache.set(store, computed);
  return computed;
}

function computePlannerStrategiesPayload(store: ReleaseStore): PlannerStrategiesPayload {
  const validationOrigins = store.originCatalog
    .filter((o) => o.eligible && o.phase === "validation")
    .map((o) => o.origin)
    .sort();

  if (validationOrigins.length !== 62) {
    return {
      status: "unavailable",
      reason: `Expected 62 eligible validation origins to freeze the best historical fixed schedule, found ${validationOrigins.length}.`
    };
  }

  const testOrigins = store.originCatalog
    .filter((o) => o.eligible && o.phase === "test")
    .map((o) => o.origin)
    .sort();

  if (
    testOrigins.length !== 180 ||
    testOrigins[0] !== "2013-09-01T00:00:00" ||
    testOrigins[testOrigins.length - 1] !== "2014-02-27T00:00:00"
  ) {
    return {
      status: "unavailable",
      reason: `Expected 180 shared historical test origins (2013-09-01 through 2014-02-27), found ${testOrigins.length}.`
    };
  }

  // Extract observed 24-hour series across the 62 validation days (strictly prior to the 180-day test period)
  const validationObservedByDay: number[][] = [];
  for (const origin of validationOrigins) {
    const rows = store.primarySeriesByOriginMethod.get(`${origin}|xgboost`);
    if (!rows || rows.length !== 24 || rows.some((r, idx) => r.h !== idx + 1 || !Number.isFinite(r.y_true))) {
      return {
        status: "unavailable",
        reason: `Incomplete observed validation series at origin ${origin}.`
      };
    }
    validationObservedByDay.push(rows.map((r) => r.y_true));
  }

  // Extract and strictly align observed, weekly, ridge, and xgboost across all 180 historical test days
  interface AlignedTestDay {
    origin: string;
    observed: number[];
    weekly: number[];
    ridge: number[];
    xgboost: number[];
  }

  const alignedTestDays: AlignedTestDay[] = [];
  const xgbConfig = store.primaryConfigs.xgboost;
  const ridgeConfig = store.primaryConfigs.ridge;
  const weeklyConfig = store.primaryConfigs.weekly;

  for (const origin of testOrigins) {
    const xgbRows = store.seriesByOriginMethodConfig.get(`${origin}|xgboost|${xgbConfig}`);
    const ridgeRows = store.seriesByOriginMethodConfig.get(`${origin}|ridge|${ridgeConfig}`);
    const weeklyRows = store.seriesByOriginMethodConfig.get(`${origin}|weekly|${weeklyConfig}`);

    if (!xgbRows || !ridgeRows || !weeklyRows) {
      return {
        status: "unavailable",
        reason: `Missing primary forecast series on historical test origin ${origin}.`
      };
    }
    if (!areAligned24HourSeries(xgbRows, ridgeRows) || !areAligned24HourSeries(xgbRows, weeklyRows)) {
      return {
        status: "unavailable",
        reason: `Misaligned forecast timestamps or observed values across strategies at test origin ${origin}.`
      };
    }

    // Verify Same day last week matches exact observed consumption 168 hours earlier in canonical BASE
    for (const wRow of weeklyRows) {
      const lagTs = addHoursToRecordedTimestamp(wRow.target_ts, -168);
      const baseLag = lagTs ? store.baseByTs.get(lagTs)?.avg_kwh_per_complete_home : null;
      if (baseLag === null || baseLag === undefined || Math.abs(baseLag - wRow.y_pred) > ACTUAL_AGREEMENT_ATOL) {
        return {
          status: "unavailable",
          reason: `Same day last week series could not be reconciled with 7-day-prior observed demand at ${wRow.target_ts}.`
        };
      }
    }

    alignedTestDays.push({
      origin,
      observed: xgbRows.map((r) => r.y_true),
      weekly: weeklyRows.map((r) => r.y_pred),
      ridge: ridgeRows.map((r) => r.y_pred),
      xgboost: xgbRows.map((r) => r.y_pred)
    });
  }

  const durations: ReadonlyArray<CampaignDuration> = [1, 2, 3, 4];
  const byDuration = {} as Record<"1" | "2" | "3" | "4", DurationStrategyComparison>;

  for (const duration of durations) {
    // 1. Freeze Best historical fixed hours using ONLY the 62-day Validation period
    let bestValStart = 0;
    let bestValCaptured = -1;
    let bestValCaptureRate = -1;
    let bestValMeanCoverage = -1;

    for (let s = 0; s <= 24 - duration; s++) {
      const valOutcomes = validationObservedByDay.map((obs) =>
        evaluateSelectedWindowOnObserved(obs, s, duration)
      );
      const valSummary = summarizeOutcomes(valOutcomes);
      const rate = valSummary.peak_capture_rate ?? -1;
      const cov = valSummary.mean_coverage ?? -1;

      const betterRate = rate > bestValCaptureRate + FLOAT_TIE_TOL;
      const tiedRate = Math.abs(rate - bestValCaptureRate) <= FLOAT_TIE_TOL;
      const betterCov = cov > bestValMeanCoverage + FLOAT_TIE_TOL;

      if (betterRate || (tiedRate && betterCov)) {
        bestValStart = s;
        bestValCaptured = valSummary.captured_peaks;
        bestValCaptureRate = rate;
        bestValMeanCoverage = cov;
      }
    }

    const bestFixedSelection: BestHistoricalFixedSelection = {
      duration,
      selected_start: bestValStart,
      window_label: formatWindowSpan(bestValStart, duration),
      validation_days: validationObservedByDay.length,
      validation_captured_peaks: bestValCaptured,
      validation_peak_capture_rate: bestValCaptureRate,
      validation_mean_coverage: bestValMeanCoverage
    };

    // 2. Evaluate all possible Fixed hours schedules (00:00 .. 24-d:00) on the 180 shared test days
    const fixedByStart: FixedScheduleEvalRow[] = [];
    for (let s = 0; s <= 24 - duration; s++) {
      const outcomes = alignedTestDays.map((day) =>
        evaluateSelectedWindowOnObserved(day.observed, s, duration)
      );
      const summary = summarizeOutcomes(outcomes);
      fixedByStart.push({
        start: s,
        window_label: formatWindowSpan(s, duration),
        ...summary
      });
    }

    // 3. Evaluate Best historical fixed hours, Same day last week, Ridge forecast, and XGBoost forecast
    const bestFixedRow = fixedByStart[bestValStart];
    const weeklyOutcomes: DailyEvalOutcome[] = [];
    const ridgeOutcomes: DailyEvalOutcome[] = [];
    const xgbOutcomes: DailyEvalOutcome[] = [];
    const sampleDays: StrategySampleDayAudit[] = [];

    for (let idx = 0; idx < alignedTestDays.length; idx++) {
      const day = alignedTestDays[idx];
      const weeklyStart = findHighestWindowStart(day.weekly, duration);
      const ridgeStart = findHighestWindowStart(day.ridge, duration);
      const xgbStart = findHighestWindowStart(day.xgboost, duration);

      const wOut = evaluateSelectedWindowOnObserved(day.observed, weeklyStart, duration);
      const rOut = evaluateSelectedWindowOnObserved(day.observed, ridgeStart, duration);
      const xOut = evaluateSelectedWindowOnObserved(day.observed, xgbStart, duration);

      weeklyOutcomes.push(wOut);
      ridgeOutcomes.push(rOut);
      xgbOutcomes.push(xOut);

      if (idx < 5) {
        sampleDays.push({
          origin: day.origin,
          actual_peak_hour: xOut.actualPeakHour,
          best_actual_start: xOut.bestActualStart,
          chosen_starts: {
            best_fixed: bestValStart,
            same_day_last_week: weeklyStart,
            ridge: ridgeStart,
            xgboost: xgbStart
          }
        });
      }
    }

    const weeklySummary = summarizeOutcomes(weeklyOutcomes);
    const ridgeSummary = summarizeOutcomes(ridgeOutcomes);
    const xgbSummary = summarizeOutcomes(xgbOutcomes);

    byDuration[String(duration) as "1" | "2" | "3" | "4"] = {
      duration,
      best_historical_fixed_selection: bestFixedSelection,
      strategies: {
        best_fixed: {
          strategy_id: "best_fixed",
          label: "Best historical fixed hours",
          rule_summary: `Fixed at ${bestFixedSelection.window_label}, chosen on the prior 62-day validation period and frozen before testing`,
          duration,
          fixed_start: bestValStart,
          window_label: bestFixedSelection.window_label,
          eligible_days: bestFixedRow.eligible_days,
          captured_peaks: bestFixedRow.captured_peaks,
          missed_peaks: bestFixedRow.missed_peaks,
          peak_capture_rate: bestFixedRow.peak_capture_rate,
          valid_coverage_days: bestFixedRow.valid_coverage_days,
          mean_coverage: bestFixedRow.mean_coverage
        },
        same_day_last_week: {
          strategy_id: "same_day_last_week",
          label: "Same day last week",
          rule_summary: "Highest-demand window on the corresponding day seven days earlier",
          duration,
          fixed_start: null,
          window_label: null,
          ...weeklySummary
        },
        ridge: {
          strategy_id: "ridge",
          label: "Ridge forecast",
          rule_summary: "Highest combined-demand window in the primary Ridge midnight forecast",
          duration,
          fixed_start: null,
          window_label: null,
          ...ridgeSummary
        },
        xgboost: {
          strategy_id: "xgboost",
          label: "XGBoost forecast",
          rule_summary: "Highest combined-demand window in the primary XGBoost midnight forecast",
          duration,
          fixed_start: null,
          window_label: null,
          ...xgbSummary
        }
      },
      fixed_by_start: fixedByStart,
      sample_days: sampleDays
    };
  }

  return {
    status: "ok",
    unit: store.protocol.unit,
    test_period: {
      phase: "test",
      start_date: testOrigins[0].slice(0, 10),
      end_date: testOrigins[testOrigins.length - 1].slice(0, 10),
      n_days: testOrigins.length,
      n_hours: testOrigins.length * 24,
      exposure_note:
        "Evaluated across 180 shared historical days (4,320 hours, 1 Sep 2013 – 27 Feb 2014 inclusive). This historical period was previously inspected in V1 and is not an unseen future holdout."
    },
    validation_selection: {
      phase: "validation",
      start_date: validationOrigins[0].slice(0, 10),
      end_date: validationOrigins[validationOrigins.length - 1].slice(0, 10),
      n_days: validationOrigins.length,
      n_hours: validationOrigins.length * 24,
      objective:
        "Selected strictly on the 62-day validation period (1 Jul – 31 Aug 2013) prior to test evaluation by maximizing peak capture rate, then average demand coverage, then earliest start hour."
    },
    primary_configs: {
      weekly: weeklyConfig,
      ridge: ridgeConfig,
      xgboost: xgbConfig
    },
    by_duration: byDuration
  };
}
