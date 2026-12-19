import type {
  CampaignDuration,
  DailyPeakPoint,
  HistoryPoint,
  PlannerDayData
} from "./types/api";

export const hours = Array.from({ length: 24 }, (_, i) => i);

export const time = (i: number): string => `${String(i).padStart(2, "0")}:00`;

export const span = (start: number, duration: number): string =>
  `${time(start)}–${time(start + duration)}`;

export const stamp = (day: string, short = false): string =>
  new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: short ? undefined : "numeric",
    timeZone: "UTC"
  });

export type CampaignChoice = "awareness" | "incentive" | "none";
export type DecisionCampaignType = CampaignChoice | "legacy";
export type EvaluationStatus = "evaluated" | "skipped" | "incomplete";

export const CAMPAIGN_TYPE_LABELS: Record<DecisionCampaignType, string> = {
  awareness: "Awareness Campaign",
  incentive: "Incentive Campaign",
  none: "No Campaign",
  legacy: "Legacy replay"
};

export function isValidDuration(d: unknown): d is CampaignDuration {
  return d === 1 || d === 2 || d === 3 || d === 4;
}

export function isComplete24HourSeries(values: ReadonlyArray<unknown>): values is number[] {
  return (
    Array.isArray(values) &&
    values.length === 24 &&
    values.every((v) => typeof v === "number" && Number.isFinite(v))
  );
}

/**
 * Sum hourly demand over end-exclusive window [start, start + duration).
 * For example, start=18, duration=2 sums slots 18 and 19 (18:00–20:00).
 */
export function sumWindow(
  values: ReadonlyArray<number>,
  start: number,
  duration: number
): number {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 4 ||
    start < 0 ||
    start + duration > values.length
  ) {
    return Number.NaN;
  }
  let acc = 0;
  for (let i = start; i < start + duration; i++) {
    const v = values[i];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      return Number.NaN;
    }
    acc += v;
  }
  return acc;
}

export const total = sumWindow;

/**
 * Recommend the valid starting hour s in [0 .. 24 - duration] maximizing sumWindow(values, s, duration).
 * Ties break deterministically to the earliest start hour.
 */
export function suggestedWindowStart(
  values: ReadonlyArray<number>,
  duration: number
): number {
  let bestStart = 0;
  let bestSum = sumWindow(values, 0, duration);
  const maxStart = values.length - duration;
  for (let s = 1; s <= maxStart; s++) {
    const candidate = sumWindow(values, s, duration);
    if (candidate > bestSum) {
      bestSum = candidate;
      bestStart = s;
    }
  }
  return bestStart;
}

export const busiest = suggestedWindowStart;

/**
 * Return the hour index h in [0..23] with the highest hourly value.
 * Ties break deterministically to the earliest hour.
 */
export function peakHour(values: ReadonlyArray<number>): number {
  let bestHour = 0;
  let bestVal = values[0] ?? Number.NEGATIVE_INFINITY;
  for (let h = 1; h < values.length; h++) {
    if (values[h] > bestVal) {
      bestVal = values[h];
      bestHour = h;
    }
  }
  return bestHour;
}

/**
 * End-exclusive peak inclusion: selectedStart <= actualPeak < selectedStart + duration.
 * A peak at 20:00 is outside 18:00–20:00.
 */
export function isPeakIncluded(
  selectedStart: number,
  duration: number,
  actualPeak: number
): boolean {
  return selectedStart <= actualPeak && actualPeak < selectedStart + duration;
}

export function forecastSharePct(
  forecast: ReadonlyArray<number>,
  selectedStart: number,
  suggestedStart: number,
  duration: number
): number | null {
  if (!isComplete24HourSeries(forecast)) return null;
  const denom = sumWindow(forecast, suggestedStart, duration);
  const numer = sumWindow(forecast, selectedStart, duration);
  if (!Number.isFinite(denom) || denom <= 0 || !Number.isFinite(numer)) {
    return null;
  }
  return (100 * numer) / denom;
}

export function demandCoveragePct(
  observed: ReadonlyArray<number>,
  selectedStart: number,
  bestActualStart: number,
  duration: number
): number | null {
  if (!isComplete24HourSeries(observed)) return null;
  const denom = sumWindow(observed, bestActualStart, duration);
  const numer = sumWindow(observed, selectedStart, duration);
  if (!Number.isFinite(denom) || denom <= 0 || !Number.isFinite(numer)) {
    return null;
  }
  return (100 * numer) / denom;
}

// --- Historical Demand Percentile (30 preceding calendar days, strict '<') ---

export interface HistoricalPercentileResult {
  status: "ok" | "insufficient_history" | "unavailable";
  completeDays: number;
  referenceWindowDays: number;
  minCompleteDaysRequired: number;
  lowerDays: number;
  percentile: number | null;
  roundedPercentile: number | null;
  headlineText: string;
  detailText: string;
}

export function computeHistoricalPercentile(
  targetPeakKwh: number | null | undefined,
  priorDailyPeaks: ReadonlyArray<DailyPeakPoint | number>,
  options?: {
    referenceWindowDays?: number;
    minCompleteDaysRequired?: number;
    originDate?: string;
  }
): HistoricalPercentileResult {
  const referenceWindowDays = options?.referenceWindowDays ?? 30;
  const minCompleteDaysRequired = options?.minCompleteDaysRequired ?? 7;
  const originDay = options?.originDate?.slice(0, 10);

  const validPeaks: number[] = [];
  for (const item of priorDailyPeaks) {
    if (typeof item === "number") {
      if (Number.isFinite(item)) validPeaks.push(item);
    } else if (item && typeof item === "object") {
      if (originDay && item.date >= originDay) continue;
      if (typeof item.peak_kwh === "number" && Number.isFinite(item.peak_kwh)) {
        validPeaks.push(item.peak_kwh);
      }
    }
  }

  if (typeof targetPeakKwh !== "number" || !Number.isFinite(targetPeakKwh)) {
    return {
      status: "unavailable",
      completeDays: validPeaks.length,
      referenceWindowDays,
      minCompleteDaysRequired,
      lowerDays: 0,
      percentile: null,
      roundedPercentile: null,
      headlineText: "Comparison unavailable",
      detailText: "Peak electricity demand is unavailable for comparison on this date."
    };
  }

  if (validPeaks.length < minCompleteDaysRequired) {
    return {
      status: "insufficient_history",
      completeDays: validPeaks.length,
      referenceWindowDays,
      minCompleteDaysRequired,
      lowerDays: 0,
      percentile: null,
      roundedPercentile: null,
      headlineText: "Not enough recent days to compare",
      detailText: `Only ${validPeaks.length} complete day${validPeaks.length === 1 ? "" : "s"} available in the previous ${referenceWindowDays} calendar days (at least ${minCompleteDaysRequired} required).`
    };
  }

  const lowerDays = validPeaks.filter((v) => v < targetPeakKwh).length;
  const percentile = (100 * lowerDays) / validPeaks.length;
  const roundedPercentile = Math.round(percentile);

  return {
    status: "ok",
    completeDays: validPeaks.length,
    referenceWindowDays,
    minCompleteDaysRequired,
    lowerDays,
    percentile,
    roundedPercentile,
    headlineText: `Higher than ${roundedPercentile}% of recent daily peaks`,
    detailText: `Exceeds ${lowerDays} of ${validPeaks.length} complete daily peaks from the previous ${referenceWindowDays} calendar days (${percentile.toFixed(1)}% using strict inequality).`
  };
}

// --- Previous 7 Calendar Days Insights ---

export interface PastDaySummary {
  day: string;
  values: Array<number | null>;
  peak: number | null;
  peakKwh: number | null;
}

export function past(history: ReadonlyArray<HistoryPoint>, origin: string): PastDaySummary[] {
  const originDay = origin.slice(0, 10);
  const days = new Map<string, Array<number | null>>();
  for (const { target_ts, y } of history) {
    const day = target_ts.slice(0, 10);
    if (day >= originDay) continue;
    if (!days.has(day)) {
      days.set(day, Array<number | null>(24).fill(null));
    }
    const hourIdx = Number(target_ts.slice(11, 13));
    if (Number.isInteger(hourIdx) && hourIdx >= 0 && hourIdx < 24) {
      days.get(day)![hourIdx] = typeof y === "number" && Number.isFinite(y) ? y : null;
    }
  }
  return Array.from(days.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([day, values]) => {
      const complete = values.every((v): v is number => v !== null && Number.isFinite(v));
      const pHour = complete ? peakHour(values) : null;
      return {
        day,
        values,
        peak: pHour,
        peakKwh: pHour !== null ? (values[pHour] as number) : null
      };
    });
}

export interface PastWeekInsights {
  calendarDaysRequested: number;
  observedDaysPresent: number;
  completeDaysCount: number;
  mostCommonPeakHours: number[];
  mostCommonPeakCount: number;
  averagePeakKwh: number | null;
  windowPeakHits: number | null;
}

export function summarizePastWeek(
  days: ReadonlyArray<PastDaySummary>,
  selectedStart: number | null,
  duration: CampaignDuration | null,
  includeWindowHits: boolean
): PastWeekInsights {
  const complete = days.filter(
    (d): d is PastDaySummary & { peak: number; peakKwh: number } =>
      d.peak !== null && d.peakKwh !== null && Number.isFinite(d.peakKwh)
  );

  const countsByHour = Array<number>(24).fill(0);
  let peakSum = 0;
  for (const d of complete) {
    countsByHour[d.peak] += 1;
    peakSum += d.peakKwh;
  }

  const maxCount = complete.length > 0 ? Math.max(...countsByHour) : 0;
  const mostCommonPeakHours =
    maxCount > 0
      ? hours.filter((h) => countsByHour[h] === maxCount)
      : [];

  const windowPeakHits =
    includeWindowHits && selectedStart !== null && duration !== null
      ? complete.filter((d) => isPeakIncluded(selectedStart, duration, d.peak)).length
      : null;

  return {
    calendarDaysRequested: 7,
    observedDaysPresent: days.length,
    completeDaysCount: complete.length,
    mostCommonPeakHours,
    mostCommonPeakCount: maxCount,
    averagePeakKwh: complete.length > 0 ? peakSum / complete.length : null,
    windowPeakHits
  };
}

// --- Option C Human-Centered Local Explainable AI ---

export type BusinessDriverGroupId =
  | "yesterday_use"
  | "last_week_use"
  | "time_of_day"
  | "day_of_week"
  | "weekend_patterns"
  | "seasonal_patterns"
  | "recent_trends";

interface BusinessGroupMeta {
  id: BusinessDriverGroupId;
  label: string;
  sentenceName: string;
  priority: number;
  raisedDesc: string;
  loweredDesc: string;
}

const BUSINESS_GROUPS: Record<BusinessDriverGroupId, BusinessGroupMeta> = {
  yesterday_use: {
    id: "yesterday_use",
    label: "Yesterday’s electricity use",
    sentenceName: "yesterday’s electricity use",
    priority: 1,
    raisedDesc: "Demand recorded yesterday at these hours pushed today’s forecast above baseline.",
    loweredDesc: "Demand recorded yesterday at these hours pulled today’s forecast below baseline."
  },
  last_week_use: {
    id: "last_week_use",
    label: "Last week’s electricity use",
    sentenceName: "last week’s electricity use",
    priority: 2,
    raisedDesc: "Demand recorded on the same day last week pushed today’s forecast above baseline.",
    loweredDesc: "Demand recorded on the same day last week pulled today’s forecast below baseline."
  },
  time_of_day: {
    id: "time_of_day",
    label: "Time of day",
    sentenceName: "the time of day",
    priority: 3,
    raisedDesc: "The model’s typical daily curve for these hours pushed the forecast above baseline.",
    loweredDesc: "The model’s typical daily curve for these hours pulled the forecast below baseline."
  },
  day_of_week: {
    id: "day_of_week",
    label: "Day of the week",
    sentenceName: "the day of the week",
    priority: 4,
    raisedDesc: "Typical patterns for this day of the week pushed the forecast above baseline.",
    loweredDesc: "Typical patterns for this day of the week pulled the forecast below baseline."
  },
  weekend_patterns: {
    id: "weekend_patterns",
    label: "Weekend patterns",
    sentenceName: "weekend patterns",
    priority: 5,
    raisedDesc: "Weekend-specific hourly patterns in the model pushed the forecast above baseline.",
    loweredDesc: "Weekend-specific hourly patterns in the model pulled the forecast below baseline."
  },
  seasonal_patterns: {
    id: "seasonal_patterns",
    label: "Seasonal patterns",
    sentenceName: "seasonal patterns",
    priority: 6,
    raisedDesc: "The time-of-year demand pattern pushed the forecast above baseline.",
    loweredDesc: "The time-of-year demand pattern pulled the forecast below baseline."
  },
  recent_trends: {
    id: "recent_trends",
    label: "Recent consumption trends",
    sentenceName: "recent consumption trends",
    priority: 7,
    raisedDesc: "Multi-day recent consumption levels pushed today’s forecast above baseline.",
    loweredDesc: "Multi-day recent consumption levels pulled today’s forecast below baseline."
  }
};

export const XAI_FEATURE_TO_BUSINESS_GROUP: Readonly<Record<string, BusinessDriverGroupId>> = {
  y_lag24: "yesterday_use",
  y_lag168: "last_week_use",
  hour_sin: "time_of_day",
  hour_cos: "time_of_day",
  dow_sin: "day_of_week",
  dow_cos: "day_of_week",
  is_weekend: "weekend_patterns",
  weekend_hour_sin: "weekend_patterns",
  weekend_hour_cos: "weekend_patterns",
  month_sin: "seasonal_patterns",
  month_cos: "seasonal_patterns",
  y_lag48: "recent_trends",
  y_samehour_4w: "recent_trends",
  y_prevday_mean: "recent_trends",
  y_prevday_max: "recent_trends"
};

export interface PlainLanguageDriver {
  groupId: BusinessDriverGroupId;
  label: string;
  sentenceName: string;
  netContribution: number;
  absContribution: number;
  direction: "raised" | "lowered";
  directionLabel: "Raised the forecast" | "Lowered the forecast";
  description: string;
}

export interface SuggestedWindowExplanation {
  status: "ok" | "fallback";
  suggestedStart: number;
  duration: CampaignDuration;
  suggestedSpan: string;
  deepLinkHorizon: number;
  level1Text: string;
  driverSummaryText: string | null;
  unavailableReason: string | null;
  drivers: PlainLanguageDriver[];
  reconciliation: {
    windowBase: number;
    windowNetContributions: number;
    reconstructedSum: number;
    forecastWindowSum: number;
    absError: number;
  } | null;
}

const DURATION_NOUNS: Record<CampaignDuration, string> = {
  1: "This hour has",
  2: "These two hours have",
  3: "These three hours have",
  4: "These four hours have"
};

function capitalizeFirst(text: string): string {
  return text.length > 0 ? text[0].toUpperCase() + text.slice(1) : text;
}

export function buildSuggestedWindowExplanation(params: {
  forecast: ReadonlyArray<number>;
  suggestedStart: number;
  duration: CampaignDuration;
  hourlyXai: PlannerDayData["hourly_local_xai"] | null | undefined;
  negligibilityThreshold?: number;
}): SuggestedWindowExplanation {
  const { forecast, suggestedStart, duration, hourlyXai } = params;
  const negligibilityThreshold = params.negligibilityThreshold ?? 1e-4;
  const suggestedSpan = span(suggestedStart, duration);

  // Pick the 1-based horizon inside [suggestedStart + 1 .. suggestedStart + duration] with highest forecast
  let peakSlotInWindow = suggestedStart;
  for (let s = suggestedStart + 1; s < suggestedStart + duration; s++) {
    if ((forecast[s] ?? Number.NEGATIVE_INFINITY) > (forecast[peakSlotInWindow] ?? Number.NEGATIVE_INFINITY)) {
      peakSlotInWindow = s;
    }
  }
  const deepLinkHorizon = peakSlotInWindow + 1;

  const level1Text =
    duration === 1
      ? `${DURATION_NOUNS[1]} the highest forecast electricity demand today (${suggestedSpan}).`
      : `${DURATION_NOUNS[duration]} the highest combined forecast electricity demand today for a ${duration}-hour window (${suggestedSpan}).`;

  const makeFallback = (reason = "Detailed forecast drivers are unavailable for this day."): SuggestedWindowExplanation => ({
    status: "fallback",
    suggestedStart,
    duration,
    suggestedSpan,
    deepLinkHorizon,
    level1Text,
    driverSummaryText: null,
    unavailableReason: reason,
    drivers: [],
    reconciliation: null
  });

  if (
    !isComplete24HourSeries(forecast) ||
    !hourlyXai ||
    hourlyXai.status !== "ok" ||
    hourlyXai.hours.length !== 24 ||
    hourlyXai.component_order.length === 0
  ) {
    return makeFallback();
  }

  // Verify every model component maps to a known business group without dropping any contribution
  const mappedGroups: BusinessDriverGroupId[] = [];
  for (const item of hourlyXai.component_order) {
    const groupId = XAI_FEATURE_TO_BUSINESS_GROUP[item.component];
    if (!groupId) {
      return makeFallback();
    }
    mappedGroups.push(groupId);
  }

  const hourlyTol = Math.max(hourlyXai.tolerance ?? 1e-5, 1e-5);
  const netByGroup = new Map<BusinessDriverGroupId, number>();
  for (const id of Object.keys(BUSINESS_GROUPS) as BusinessDriverGroupId[]) {
    netByGroup.set(id, 0);
  }

  let windowBase = 0;
  let forecastWindowSum = 0;

  for (let slot = suggestedStart; slot < suggestedStart + duration; slot++) {
    const expectedH = slot + 1;
    const xaiHour = hourlyXai.hours[slot];
    if (
      !xaiHour ||
      xaiHour.h !== expectedH ||
      !Number.isFinite(xaiHour.base) ||
      !Number.isFinite(xaiHour.point) ||
      xaiHour.contributions.length !== mappedGroups.length
    ) {
      return makeFallback();
    }

    let hourContribSum = 0;
    for (let c = 0; c < mappedGroups.length; c++) {
      const val = xaiHour.contributions[c];
      if (typeof val !== "number" || !Number.isFinite(val)) {
        return makeFallback();
      }
      hourContribSum += val;
      const gId = mappedGroups[c];
      netByGroup.set(gId, (netByGroup.get(gId) ?? 0) + val);
    }

    const hourReconstructed = xaiHour.base + hourContribSum;
    if (
      Math.abs(hourReconstructed - xaiHour.point) > hourlyTol * 1.5 ||
      Math.abs(xaiHour.point - forecast[slot]) > hourlyTol * 1.5
    ) {
      return makeFallback();
    }

    windowBase += xaiHour.base;
    forecastWindowSum += forecast[slot];
  }

  let windowNetContributions = 0;
  for (const val of netByGroup.values()) {
    windowNetContributions += val;
  }

  const reconstructedSum = windowBase + windowNetContributions;
  const absError = Math.abs(reconstructedSum - forecastWindowSum);
  if (absError > duration * hourlyTol * 1.5) {
    return makeFallback();
  }

  // Rank non-negligible groups by |netContribution|, breaking ties by fixed priority
  const ranked: PlainLanguageDriver[] = [];
  for (const [groupId, net] of netByGroup.entries()) {
    const absVal = Math.abs(net);
    if (absVal < negligibilityThreshold) continue;
    const meta = BUSINESS_GROUPS[groupId];
    const raised = net > 0;
    ranked.push({
      groupId,
      label: meta.label,
      sentenceName: meta.sentenceName,
      netContribution: net,
      absContribution: absVal,
      direction: raised ? "raised" : "lowered",
      directionLabel: raised ? "Raised the forecast" : "Lowered the forecast",
      description: raised ? meta.raisedDesc : meta.loweredDesc
    });
  }

  ranked.sort((a, b) => {
    const diff = b.absContribution - a.absContribution;
    if (Math.abs(diff) > 1e-12) return diff;
    return BUSINESS_GROUPS[a.groupId].priority - BUSINESS_GROUPS[b.groupId].priority;
  });

  const topDrivers = ranked.slice(0, 3);
  let driverSummaryText: string;

  if (topDrivers.length === 0) {
    driverSummaryText =
      "Forecast demand during these hours stayed close to the model’s baseline level, with no single historical factor shifting it strongly.";
  } else if (topDrivers.length === 1) {
    const d0 = topDrivers[0];
    driverSummaryText = `${capitalizeFirst(d0.sentenceName)} had the largest influence on the forecast for these hours, ${
      d0.direction === "raised" ? "raising" : "lowering"
    } it compared with the model’s baseline.`;
  } else if (topDrivers.length === 2) {
    driverSummaryText = `${capitalizeFirst(topDrivers[0].sentenceName)} and ${topDrivers[1].sentenceName} had the biggest influence on the forecast for these hours.`;
  } else {
    driverSummaryText = `${capitalizeFirst(topDrivers[0].sentenceName)}, ${topDrivers[1].sentenceName}, and ${topDrivers[2].sentenceName} had the biggest influence on the forecast for these hours.`;
  }

  return {
    status: "ok",
    suggestedStart,
    duration,
    suggestedSpan,
    deepLinkHorizon,
    level1Text,
    driverSummaryText,
    unavailableReason: null,
    drivers: topDrivers,
    reconciliation: {
      windowBase,
      windowNetContributions,
      reconstructedSum,
      forecastWindowSum,
      absError
    }
  };
}

// --- Decision Evaluation, Persistence, Legacy Migration & Aggregation ---

export interface DecisionEntry {
  day: string;
  campaignType: DecisionCampaignType;
  evaluationStatus: EvaluationStatus;
  start: number | null;
  length: CampaignDuration | null;
  suggestedStart: number | null;
  peak: number | null;
  peakKwh: number | null;
  best: number | null;
  share: number | null;
  actualPercentile: number | null;
  priorCompleteDays: number | null;
  note: string;
}

export type Entry = DecisionEntry;

export function entryCoversPeak(entry: Pick<DecisionEntry, "campaignType" | "evaluationStatus" | "start" | "length" | "peak">): boolean {
  if (
    entry.campaignType === "none" ||
    entry.evaluationStatus !== "evaluated" ||
    entry.start === null ||
    entry.length === null ||
    entry.peak === null
  ) {
    return false;
  }
  return isPeakIncluded(entry.start, entry.length, entry.peak);
}

export const covers = entryCoversPeak;

export function evaluateRevealedDecision(params: {
  day: string;
  campaignType: CampaignChoice;
  observed: ReadonlyArray<unknown>;
  selectedStart: number | null;
  duration: CampaignDuration | null;
  suggestedStart: number | null;
  priorDailyPeaks?: ReadonlyArray<DailyPeakPoint | number>;
  note: string;
}): DecisionEntry {
  const {
    day,
    campaignType,
    observed,
    selectedStart,
    duration,
    suggestedStart,
    priorDailyPeaks = [],
    note
  } = params;

  const complete = isComplete24HourSeries(observed);
  const actualPeak = complete ? peakHour(observed) : null;
  const actualPeakKwh = complete && actualPeak !== null ? observed[actualPeak] : null;
  const actualPctResult =
    actualPeakKwh !== null
      ? computeHistoricalPercentile(actualPeakKwh, priorDailyPeaks, { originDate: day })
      : null;

  if (campaignType === "none") {
    return {
      day,
      campaignType: "none",
      evaluationStatus: complete ? "skipped" : "incomplete",
      start: null,
      length: null,
      suggestedStart: null,
      peak: actualPeak,
      peakKwh: actualPeakKwh,
      best: null,
      share: null,
      actualPercentile: actualPctResult?.percentile ?? null,
      priorCompleteDays: actualPctResult?.completeDays ?? null,
      note
    };
  }

  const validTiming =
    duration !== null &&
    isValidDuration(duration) &&
    selectedStart !== null &&
    Number.isInteger(selectedStart) &&
    selectedStart >= 0 &&
    selectedStart <= 24 - duration;

  if (!complete || !validTiming || actualPeak === null) {
    return {
      day,
      campaignType,
      evaluationStatus: "incomplete",
      start: validTiming ? selectedStart : null,
      length: duration && isValidDuration(duration) ? duration : null,
      suggestedStart: suggestedStart !== null && Number.isInteger(suggestedStart) ? suggestedStart : null,
      peak: actualPeak,
      peakKwh: actualPeakKwh,
      best: null,
      share: null,
      actualPercentile: actualPctResult?.percentile ?? null,
      priorCompleteDays: actualPctResult?.completeDays ?? null,
      note
    };
  }

  const bestActual = suggestedWindowStart(observed, duration);
  const coverage = demandCoveragePct(observed, selectedStart, bestActual, duration);

  return {
    day,
    campaignType,
    evaluationStatus: coverage !== null ? "evaluated" : "incomplete",
    start: selectedStart,
    length: duration,
    suggestedStart: suggestedStart !== null && Number.isInteger(suggestedStart) ? suggestedStart : null,
    peak: actualPeak,
    peakKwh: actualPeakKwh,
    best: bestActual,
    share: coverage,
    actualPercentile: actualPctResult?.percentile ?? null,
    priorCompleteDays: actualPctResult?.completeDays ?? null,
    note
  };
}

/**
 * Legacy helper preserved for backward compatibility with pure timed evaluations.
 */
export function outcome(
  day: string,
  values: number[],
  start: number,
  length: CampaignDuration,
  note: string,
  campaignType: "awareness" | "incentive" = "awareness",
  suggestedStart: number | null = null
): DecisionEntry {
  return evaluateRevealedDecision({
    day,
    campaignType,
    observed: values,
    selectedStart: start,
    duration: length,
    suggestedStart,
    note
  });
}

/**
 * Backward-compatible parser & migrator for browser-stored decision logs.
 * Never fabricates Awareness or Incentive for legacy pre-type entries.
 */
export function parseStoredDecisions(
  rawJson: string | null | undefined,
  allowedOrigins?: ReadonlyArray<string>
): DecisionEntry[] {
  if (!rawJson) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const allowedSet = allowedOrigins && allowedOrigins.length > 0 ? new Set(allowedOrigins) : null;
  const seenDays = new Set<string>();
  const results: DecisionEntry[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.day !== "string" || (allowedSet && !allowedSet.has(rec.day))) continue;
    if (seenDays.has(rec.day)) continue;
    const note = typeof rec.note === "string" ? rec.note.slice(0, 360) : "";

    const rawType = rec.campaignType;
    if (rawType === "none") {
      seenDays.add(rec.day);
      results.push({
        day: rec.day,
        campaignType: "none",
        evaluationStatus: rec.evaluationStatus === "incomplete" ? "incomplete" : "skipped",
        start: null,
        length: null,
        suggestedStart: null,
        peak: typeof rec.peak === "number" && Number.isFinite(rec.peak) ? rec.peak : null,
        peakKwh: typeof rec.peakKwh === "number" && Number.isFinite(rec.peakKwh) ? rec.peakKwh : null,
        best: null,
        share: null,
        actualPercentile:
          typeof rec.actualPercentile === "number" && Number.isFinite(rec.actualPercentile)
            ? rec.actualPercentile
            : null,
        priorCompleteDays:
          typeof rec.priorCompleteDays === "number" && Number.isFinite(rec.priorCompleteDays)
            ? rec.priorCompleteDays
            : null,
        note
      });
      continue;
    }

    const campaignType: DecisionCampaignType =
      rawType === "awareness" || rawType === "incentive" || rawType === "legacy"
        ? rawType
        : "legacy";

    const lengthVal = Number(rec.length);
    const startVal = Number(rec.start);
    if (!isValidDuration(lengthVal) || !Number.isInteger(startVal) || startVal < 0 || startVal > 24 - lengthVal) {
      continue;
    }

    const peakVal = typeof rec.peak === "number" && Number.isFinite(rec.peak) ? rec.peak : null;
    const bestVal = typeof rec.best === "number" && Number.isFinite(rec.best) ? rec.best : null;
    const shareVal = typeof rec.share === "number" && Number.isFinite(rec.share) ? rec.share : null;

    const evalStatus: EvaluationStatus =
      rec.evaluationStatus === "incomplete" || peakVal === null || bestVal === null || shareVal === null
        ? "incomplete"
        : "evaluated";

    seenDays.add(rec.day);
    results.push({
      day: rec.day,
      campaignType,
      evaluationStatus: evalStatus,
      start: startVal,
      length: lengthVal,
      suggestedStart:
        typeof rec.suggestedStart === "number" &&
        Number.isInteger(rec.suggestedStart) &&
        rec.suggestedStart >= 0 &&
        rec.suggestedStart <= 24 - lengthVal
          ? rec.suggestedStart
          : null,
      peak: peakVal,
      peakKwh: typeof rec.peakKwh === "number" && Number.isFinite(rec.peakKwh) ? rec.peakKwh : null,
      best: bestVal,
      share: shareVal,
      actualPercentile:
        typeof rec.actualPercentile === "number" && Number.isFinite(rec.actualPercentile)
          ? rec.actualPercentile
          : null,
      priorCompleteDays:
        typeof rec.priorCompleteDays === "number" && Number.isFinite(rec.priorCompleteDays)
          ? rec.priorCompleteDays
          : null,
      note
    });
  }

  return results;
}

export interface DecisionLogSummary {
  daysReviewed: number;
  campaignsPlanned: number;
  skippedDays: number;
  evaluableCampaigns: number;
  peaksCoveredCount: number;
  peaksCoveredPct: number | null;
  validCoverageCount: number;
  averageDemandCoverage: number | null;
  hasLegacyEntries: boolean;
}

/**
 * Aggregate personal decision log metrics.
 * No Campaign entries count ONLY in daysReviewed and never enter timing metrics.
 * Empty denominators return null (never 0%).
 */
export function summarizeDecisionLog(entries: ReadonlyArray<DecisionEntry>): DecisionLogSummary {
  const uniqueByDay = new Map<string, DecisionEntry>();
  for (const e of entries) {
    if (!uniqueByDay.has(e.day)) {
      uniqueByDay.set(e.day, e);
    }
  }
  const deduped = Array.from(uniqueByDay.values());

  let campaignsPlanned = 0;
  let skippedDays = 0;
  let evaluableCampaigns = 0;
  let peaksCoveredCount = 0;
  let coverageSum = 0;
  let validCoverageCount = 0;
  let hasLegacyEntries = false;

  for (const e of deduped) {
    if (e.campaignType === "legacy") {
      hasLegacyEntries = true;
    }
    if (e.campaignType === "none") {
      skippedDays += 1;
      continue;
    }
    campaignsPlanned += 1;
    if (e.evaluationStatus === "evaluated" && e.start !== null && e.length !== null && e.peak !== null) {
      evaluableCampaigns += 1;
      if (isPeakIncluded(e.start, e.length, e.peak)) {
        peaksCoveredCount += 1;
      }
    }
    if (e.evaluationStatus === "evaluated" && e.share !== null && Number.isFinite(e.share)) {
      coverageSum += e.share;
      validCoverageCount += 1;
    }
  }

  return {
    daysReviewed: deduped.length,
    campaignsPlanned,
    skippedDays,
    evaluableCampaigns,
    peaksCoveredCount,
    peaksCoveredPct: evaluableCampaigns > 0 ? (100 * peaksCoveredCount) / evaluableCampaigns : null,
    validCoverageCount,
    averageDemandCoverage: validCoverageCount > 0 ? coverageSum / validCoverageCount : null,
    hasLegacyEntries
  };
}

function sanitizeCsvNote(note: string): string {
  return note.replace(/^([\s]*[=+@-])/, "'$1");
}

function csvCell(val: string): string {
  return `"${val.replaceAll('"', '""')}"`;
}

export function serializeDecisionsToCsv(entries: ReadonlyArray<DecisionEntry>): string {
  const header = [
    "Replay date",
    "Campaign type",
    "Evaluation status",
    "Duration (hours)",
    "Suggested hours",
    "Selected hours",
    "Start",
    "End",
    "Observed peak",
    "Busiest start",
    "Peak included",
    "Usage vs busiest window (%)",
    "Note"
  ];

  const rows = entries.map((e) => {
    // Do not fabricate a campaign type for legacy records
    const typeCell =
      e.campaignType === "legacy"
        ? ""
        : CAMPAIGN_TYPE_LABELS[e.campaignType];
    const isTimed = e.campaignType !== "none" && e.start !== null && e.length !== null;
    const suggestedCell =
      isTimed && e.suggestedStart !== null && e.length !== null ? span(e.suggestedStart, e.length) : "";
    const selectedCell = isTimed ? span(e.start!, e.length!) : "";
    const startCell = isTimed ? time(e.start!) : "";
    const endCell = isTimed ? time(e.start! + e.length!) : "";
    const peakCell = e.peak !== null ? time(e.peak) : "";
    const busiestStartCell = isTimed && e.best !== null ? time(e.best) : "";
    const peakIncludedCell =
      isTimed && e.evaluationStatus === "evaluated" ? (entryCoversPeak(e) ? "Yes" : "No") : "";
    const shareCell =
      isTimed && e.evaluationStatus === "evaluated" && e.share !== null ? e.share.toFixed(2) : "";

    return [
      e.day.slice(0, 10),
      typeCell,
      e.evaluationStatus,
      isTimed ? String(e.length!) : "",
      suggestedCell,
      selectedCell,
      startCell,
      endCell,
      peakCell,
      busiestStartCell,
      peakIncludedCell,
      shareCell,
      sanitizeCsvNote(e.note)
    ];
  });

  return [header, ...rows].map((line) => line.map(csvCell).join(",")).join("\r\n");
}
