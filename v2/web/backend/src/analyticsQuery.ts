import { RealAnalyticsStore, SPARSE_CELL_THRESHOLD } from "./analyticsLoader.js";
import { ValidationError } from "./validators.js";

export interface AnalyticsQueryParams {
  view: string;
  period?: string;
  season?: string;
  dayType?: string;
  weekday?: string;
  hourBin?: string;
  timeBand?: string;
  field?: string;
  adjustment?: string;
  countBand?: string;
  lagHours?: number;
  series?: string;
  measure?: string;
  bin?: string;
  stat?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface AnalyticsSummaryItem {
  key: Record<string, unknown>;
  median: number | null;
  q25: number | null;
  q75: number | null;
  iqr: number | null;
  mean?: number | null;
  n_hours: number;
  n_days: number;
  n_missing?: number;
  unit: string;
  sparse_cell: boolean;
}

export interface RealAnalyticsQueryResult {
  view: string;
  status: "ok" | "empty";
  reason?: string;
  sparse_cell_threshold: number;
  rows: Array<Record<string, unknown>>;
  summary?: AnalyticsSummaryItem[];
}

const NAMED_PERIODS = new Set(["all", "train", "cv", "validation", "test"]);
const YEAR_PERIOD_REGEX = /^\d{4}$/;
const MONTH_PERIOD_REGEX = /^\d{4}-\d{2}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const PERIOD_DATE_RANGES: Record<string, [string, string]> = {
  train: ["2012-07-01", "2013-07-01"],
  cv: ["2013-02-01", "2013-07-01"],
  validation: ["2013-07-01", "2013-09-01"],
  test: ["2013-09-01", "2014-02-28"]
};

function isSpecific(v: string | undefined): boolean {
  return v !== undefined && v !== "all";
}

function unsupported(message: string, field?: string): never {
  throw new ValidationError(400, "UNSUPPORTED_FILTER_COMBINATION", message, field);
}

function buildQuantileSummary(
  rows: Array<Record<string, unknown>>,
  keyFields: ReadonlyArray<string>
): AnalyticsSummaryItem[] {
  const groups = new Map<
    string,
    {
      key: Record<string, unknown>;
      median: number | null;
      q25: number | null;
      q75: number | null;
      mean?: number | null;
      n_hours: number;
      n_days: number;
      n_missing?: number;
      unit: string;
    }
  >();

  for (const row of rows) {
    const stat = row.stat;
    if (stat !== "median" && stat !== "q25" && stat !== "q75" && stat !== "mean") {
      continue;
    }
    const keyObj: Record<string, unknown> = {};
    const keyParts: unknown[] = [];
    for (const k of keyFields) {
      keyObj[k] = row[k];
      keyParts.push(row[k]);
    }
    const mapKey = JSON.stringify(keyParts);
    let entry = groups.get(mapKey);
    if (!entry) {
      entry = {
        key: keyObj,
        median: null,
        q25: null,
        q75: null,
        n_hours: Number(row.n_hours ?? 0),
        n_days: Number(row.n_days ?? 0),
        ...(row.n_missing !== undefined ? { n_missing: Number(row.n_missing) } : {}),
        unit: String(row.unit ?? "")
      };
      groups.set(mapKey, entry);
    }
    const val = typeof row.value === "number" && Number.isFinite(row.value) ? row.value : null;
    if (stat === "median") entry.median = val;
    if (stat === "q25") entry.q25 = val;
    if (stat === "q75") entry.q75 = val;
    if (stat === "mean") entry.mean = val;
  }

  return Array.from(groups.values()).map((entry) => ({
    ...entry,
    iqr: entry.q75 !== null && entry.q25 !== null ? entry.q75 - entry.q25 : null,
    sparse_cell: entry.n_hours < SPARSE_CELL_THRESHOLD
  }));
}

function validateRealFilterMatrix(params: AnalyticsQueryParams): void {
  const {
    view,
    period,
    season,
    dayType,
    weekday,
    hourBin,
    timeBand,
    field,
    adjustment,
    countBand,
    lagHours,
    series,
    measure,
    bin,
    dateFrom,
    dateTo
  } = params;

  if (series !== undefined && view !== "acf") {
    unsupported(`Filter 'series' is not supported on view='${view}'.`, "series");
  }

  if (dateFrom !== undefined && !DATE_REGEX.test(dateFrom)) {
    throw new ValidationError(400, "INVALID_PARAMETER", "Parameter 'date_from' must be YYYY-MM-DD.", "date_from");
  }
  if (dateTo !== undefined && !DATE_REGEX.test(dateTo)) {
    throw new ValidationError(400, "INVALID_PARAMETER", "Parameter 'date_to' must be YYYY-MM-DD.", "date_to");
  }

  if (view === "profile") {
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='profile'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='profile'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='profile'.", "adjustment");
    if (countBand !== undefined) unsupported("Filter 'count_band' is not supported on view='profile'.", "count_band");
    if (lagHours !== undefined) unsupported("Filter 'lag_hours' is not supported on view='profile'.", "lag_hours");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='profile'.", "bin");

    if (isSpecific(season) && isSpecific(weekday)) {
      unsupported("Simultaneous 'season' and 'weekday' filtering is not supported on view='profile'.", "weekday");
    }
    if (isSpecific(dayType) && isSpecific(weekday)) {
      unsupported("Simultaneous 'day_type' and 'weekday' filtering is not supported on view='profile'.", "weekday");
    }
    if (measure === "evening_minus_overnight" && isSpecific(hourBin)) {
      unsupported("Measure 'evening_minus_overnight' requires hour_bin='all' on view='profile'.", "hour_bin");
    }
    if (period !== undefined && MONTH_PERIOD_REGEX.test(period)) {
      if (isSpecific(hourBin)) {
        unsupported("Filter 'hour_bin' is not supported inside monthly periods on view='profile'.", "hour_bin");
      }
      if (isSpecific(season) || isSpecific(weekday)) {
        unsupported("Filters 'season' and 'weekday' are not supported inside monthly periods on view='profile'.", "period");
      }
    }
    if (period !== undefined && YEAR_PERIOD_REGEX.test(period)) {
      if (isSpecific(season) || isSpecific(weekday)) {
        unsupported("Filters 'season' and 'weekday' are not supported inside yearly periods on view='profile'.", "period");
      }
      if (isSpecific(dayType) && isSpecific(hourBin)) {
        unsupported("Simultaneous 'day_type' and 'hour_bin' filtering is not supported inside yearly periods on view='profile'.", "hour_bin");
      }
    }
    return;
  }

  if (view === "days") {
    if (isSpecific(season)) unsupported("Filter 'season' is not supported on view='days'.", "season");
    if (isSpecific(dayType)) unsupported("Filter 'day_type' is not supported on view='days'.", "day_type");
    if (isSpecific(weekday)) unsupported("Filter 'weekday' is not supported on view='days'.", "weekday");
    if (isSpecific(hourBin)) unsupported("Filter 'hour_bin' is not supported on view='days'.", "hour_bin");
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='days'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='days'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='days'.", "adjustment");
    if (countBand !== undefined) unsupported("Filter 'count_band' is not supported on view='days'.", "count_band");
    if (lagHours !== undefined) unsupported("Filter 'lag_hours' is not supported on view='days'.", "lag_hours");
    if (measure !== undefined) unsupported("Filter 'measure' is not supported on view='days'.", "measure");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='days'.", "bin");
    return;
  }

  if (view === "coverage") {
    if (isSpecific(season)) unsupported("Filter 'season' is not supported on view='coverage'.", "season");
    if (isSpecific(dayType)) unsupported("Filter 'day_type' is not supported on view='coverage'.", "day_type");
    if (isSpecific(weekday)) unsupported("Filter 'weekday' is not supported on view='coverage'.", "weekday");
    if (isSpecific(hourBin)) unsupported("Filter 'hour_bin' is not supported on view='coverage'.", "hour_bin");
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='coverage'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='coverage'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='coverage'.", "adjustment");
    if (lagHours !== undefined) unsupported("Filter 'lag_hours' is not supported on view='coverage'.", "lag_hours");
    if (measure !== undefined) unsupported("Filter 'measure' is not supported on view='coverage'.", "measure");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='coverage'.", "bin");
    return;
  }

  if (view === "weather" || view === "weather_bins" || view === "assoc" || view === "weather_assoc") {
    if (period !== undefined && !NAMED_PERIODS.has(period)) {
      unsupported(`Period '${period}' is not supported on view='${view}'. Use one of: all, train, cv, validation, test.`, "period");
    }
    if (isSpecific(weekday)) unsupported(`Filter 'weekday' is not supported on view='${view}'.`, "weekday");
    if (countBand !== undefined) unsupported(`Filter 'count_band' is not supported on view='${view}'.`, "count_band");
    if (lagHours !== undefined) unsupported(`Filter 'lag_hours' is not supported on view='${view}'.`, "lag_hours");
    if (measure !== undefined) unsupported(`Filter 'measure' is not supported on view='${view}'.`, "measure");
    if ((view === "assoc" || view === "weather_assoc") && bin !== undefined) {
      unsupported(`Filter 'bin' is not supported on view='${view}'.`, "bin");
    }
    if (isSpecific(season) && isSpecific(dayType)) {
      unsupported("Simultaneous 'season' and 'day_type' filtering is not supported on weather views.", "day_type");
    }
    if (isSpecific(timeBand) && isSpecific(hourBin)) {
      unsupported("Simultaneous 'time_band' and 'hour_bin' filtering is not supported on weather views.", "hour_bin");
    }
    if (isSpecific(season) && isSpecific(hourBin)) {
      unsupported("Simultaneous 'season' and 'hour_bin' filtering is not supported on weather views.", "hour_bin");
    }
    if (isSpecific(hourBin) && period !== undefined && period !== "all" && period !== "train") {
      unsupported("Filter 'hour_bin' on weather views is only supported for period='all' or period='train'.", "hour_bin");
    }
    return;
  }

  if (view === "recurrence") {
    if (period !== undefined && !NAMED_PERIODS.has(period)) {
      unsupported("Monthly/yearly periods are not supported on view='recurrence'. Use named periods only.", "period");
    }
    if (isSpecific(weekday)) unsupported("Filter 'weekday' is not supported on view='recurrence'.", "weekday");
    if (isSpecific(hourBin)) unsupported("Filter 'hour_bin' is not supported on view='recurrence'.", "hour_bin");
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='recurrence'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='recurrence'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='recurrence'.", "adjustment");
    if (countBand !== undefined) unsupported("Filter 'count_band' is not supported on view='recurrence'.", "count_band");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='recurrence'.", "bin");
    return;
  }

  if (view === "acf") {
    if (period !== undefined && !NAMED_PERIODS.has(period)) {
      unsupported("Autocorrelation requires a contiguous named period (all, train, cv, validation, test).", "period");
    }
    if (isSpecific(season)) {
      unsupported("Filter 'season' breaks hourly grid continuity on view='acf'; use view='recurrence' for seasonal lag checks.", "season");
    }
    if (isSpecific(dayType)) {
      unsupported("Filter 'day_type' breaks hourly grid continuity on view='acf'; use view='recurrence' for weekday/weekend lag checks.", "day_type");
    }
    if (isSpecific(weekday)) unsupported("Filter 'weekday' is not supported on view='acf'.", "weekday");
    if (isSpecific(hourBin)) unsupported("Filter 'hour_bin' is not supported on view='acf'.", "hour_bin");
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='acf'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='acf'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='acf'.", "adjustment");
    if (countBand !== undefined) unsupported("Filter 'count_band' is not supported on view='acf'.", "count_band");
    if (measure !== undefined) unsupported("Filter 'measure' is not supported on view='acf'.", "measure");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='acf'.", "bin");
    return;
  }

  if (view === "heatmap") {
    if (period !== undefined && !NAMED_PERIODS.has(period)) {
      unsupported("Monthly/yearly periods are not supported on view='heatmap'. Use named periods only.", "period");
    }
    if (isSpecific(dayType)) unsupported("Filter 'day_type' is redundant on 7-weekday view='heatmap'.", "day_type");
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='heatmap'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='heatmap'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='heatmap'.", "adjustment");
    if (countBand !== undefined) unsupported("Filter 'count_band' is not supported on view='heatmap'.", "count_band");
    if (lagHours !== undefined) unsupported("Filter 'lag_hours' is not supported on view='heatmap'.", "lag_hours");
    if (measure !== undefined) unsupported("Filter 'measure' is not supported on view='heatmap'.", "measure");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='heatmap'.", "bin");
    return;
  }

  if (view === "coverage_details") {
    if (isSpecific(season)) unsupported("Filter 'season' is not supported on view='coverage_details'.", "season");
    if (isSpecific(dayType)) unsupported("Filter 'day_type' is not supported on view='coverage_details'.", "day_type");
    if (isSpecific(weekday)) unsupported("Filter 'weekday' is not supported on view='coverage_details'.", "weekday");
    if (isSpecific(hourBin)) unsupported("Filter 'hour_bin' is not supported on view='coverage_details'.", "hour_bin");
    if (isSpecific(timeBand)) unsupported("Filter 'time_band' is not supported on view='coverage_details'.", "time_band");
    if (field !== undefined) unsupported("Filter 'field' is not supported on view='coverage_details'.", "field");
    if (adjustment !== undefined) unsupported("Filter 'adjustment' is not supported on view='coverage_details'.", "adjustment");
    if (countBand !== undefined) unsupported("Filter 'count_band' is not supported on view='coverage_details'.", "count_band");
    if (lagHours !== undefined) unsupported("Filter 'lag_hours' is not supported on view='coverage_details'.", "lag_hours");
    if (measure !== undefined) unsupported("Filter 'measure' is not supported on view='coverage_details'.", "measure");
    if (bin !== undefined) unsupported("Filter 'bin' is not supported on view='coverage_details'.", "bin");
    return;
  }

  unsupported(`View '${view}' is not available in real Y4 analytical tables.`, "view");
}

export function queryRealAnalytics(
  store: RealAnalyticsStore,
  params: AnalyticsQueryParams
): RealAnalyticsQueryResult {
  validateRealFilterMatrix(params);

  const {
    view,
    period,
    season,
    dayType,
    weekday,
    hourBin,
    timeBand,
    field,
    adjustment,
    countBand,
    lagHours,
    series,
    measure,
    bin,
    stat,
    dateFrom,
    dateTo
  } = params;

  if (view === "profile") {
    const rows = store.tables.profiles.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      if (season !== undefined && r.season !== season) return false;
      if (dayType !== undefined && r.day_type !== dayType) return false;
      if (weekday !== undefined && r.weekday !== weekday) return false;
      if (hourBin !== undefined && r.hour_bin !== hourBin) return false;
      if (measure !== undefined && r.measure !== measure) return false;
      if (stat !== undefined && r.stat !== stat) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    const summary = buildQuantileSummary(rows, [
      "period",
      "season",
      "day_type",
      "weekday",
      "hour_bin",
      "measure"
    ]);
    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No profile rows match the requested filter slice." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows,
      summary
    };
  }

  if (view === "days") {
    const rows = store.tables.days.filter((r) => {
      if (period !== undefined && period !== "all") {
        if (PERIOD_DATE_RANGES[period]) {
          const [start, endExcl] = PERIOD_DATE_RANGES[period];
          if (r.date < start || r.date >= endExcl) return false;
        } else if (YEAR_PERIOD_REGEX.test(period)) {
          if (!r.date.startsWith(`${period}-`)) return false;
        } else if (MONTH_PERIOD_REGEX.test(period)) {
          if (!r.date.startsWith(`${period}-`)) return false;
        } else {
          return false;
        }
      }
      if (dateFrom !== undefined && r.date < dateFrom) return false;
      if (dateTo !== undefined && r.date > dateTo) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No daily rows match the requested date range." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows
    };
  }

  if (view === "coverage") {
    const rows = store.tables.coverage.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      if (countBand !== undefined && r.count_band !== countBand) return false;
      if (stat !== undefined && r.stat !== stat) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No coverage rows match the requested filter slice." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows
    };
  }

  if (view === "weather" || view === "weather_bins") {
    const rows = store.tables.weather_bins.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      if (season !== undefined && r.season !== season) return false;
      if (dayType !== undefined && r.day_type !== dayType) return false;
      if (timeBand !== undefined && r.time_band !== timeBand) return false;
      if (hourBin !== undefined && r.hour_bin !== hourBin) return false;
      if (field !== undefined && r.field !== field) return false;
      if (bin !== undefined && r.bin !== bin) return false;
      if (adjustment !== undefined && r.adjustment !== adjustment) return false;
      if (stat !== undefined && r.stat !== stat) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    const summary = buildQuantileSummary(rows, [
      "period",
      "season",
      "day_type",
      "time_band",
      "hour_bin",
      "field",
      "bin",
      "adjustment"
    ]);
    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No weather-bin rows match the requested filter slice." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows,
      summary
    };
  }

  if (view === "assoc" || view === "weather_assoc") {
    const rows = store.tables.weather_assoc.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      if (season !== undefined && r.season !== season) return false;
      if (dayType !== undefined && r.day_type !== dayType) return false;
      if (timeBand !== undefined && r.time_band !== timeBand) return false;
      if (hourBin !== undefined && r.hour_bin !== hourBin) return false;
      if (field !== undefined && r.field !== field) return false;
      if (adjustment !== undefined && r.adjustment !== adjustment) return false;
      if (stat !== undefined && r.stat !== stat) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No weather-association rows match the requested filter slice." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows
    };
  }

  if (view === "acf") {
    const rows = store.tables.acf.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      if (series !== undefined && r.series !== series) return false;
      if (lagHours !== undefined && r.lag_hours !== lagHours) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No autocorrelation rows match the requested filter slice." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows
    };
  }

  if (view === "heatmap") {
    const rows = store.tables.heatmap.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      if (season !== undefined && r.season !== season) return false;
      if (weekday !== undefined && weekday !== "all" && r.weekday !== weekday) return false;
      if (hourBin !== undefined && hourBin !== "all" && r.hour_bin !== hourBin) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0
        ? { reason: "No weekday × hour cells exist for this period and season combination." }
        : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows
    };
  }

  if (view === "coverage_details") {
    const rows = store.tables.coverage_details.filter((r) => {
      if (period !== undefined && r.period !== period) return false;
      return true;
    }) as unknown as Array<Record<string, unknown>>;

    return {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No coverage detail rows match the requested period." } : {}),
      sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
      rows
    };
  }

  // recurrence
  const rows = store.tables.recurrence.filter((r) => {
    if (period !== undefined && r.period !== period) return false;
    if (season !== undefined && r.season !== season) return false;
    if (dayType !== undefined && r.day_type !== dayType) return false;
    if (lagHours !== undefined && r.lag_hours !== lagHours) return false;
    if (measure !== undefined && r.measure !== measure) return false;
    if (stat !== undefined && r.stat !== stat) return false;
    return true;
  }) as unknown as Array<Record<string, unknown>>;

  const summary = buildQuantileSummary(rows, [
    "period",
    "season",
    "day_type",
    "lag_hours",
    "measure"
  ]);
  return {
    view,
    status: rows.length > 0 ? "ok" : "empty",
    ...(rows.length === 0 ? { reason: "No recurrence rows match the requested filter slice." } : {}),
    sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
    rows,
    summary
  };
}
