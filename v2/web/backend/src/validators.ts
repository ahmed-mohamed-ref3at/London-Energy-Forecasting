import { BenchmarkMethodId, MethodId, Phase, Role, TrainedMethodId } from "./types.js";

export const RECORDED_TS_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

export const TRAINED_METHODS = new Set<TrainedMethodId>(["arima", "sarimax", "ridge", "xgboost"]);
export const BENCHMARK_METHODS = new Set<BenchmarkMethodId>(["yesterday", "weekly", "four_week"]);
export const ALL_METHODS = new Set<MethodId>([
  "arima",
  "sarimax",
  "ridge",
  "xgboost",
  "yesterday",
  "weekly",
  "four_week"
]);

export const PHASES = new Set<Phase>(["cv", "validation", "test"]);
export const ROLES = new Set<Role>(["default", "reference", "candidate", "finalist", "benchmark"]);
export const FOLD_IDS = new Set<string>(["F1", "F2", "F3", "F4", "F5", "all", "none"]);

export const ANALYTICS_VIEWS = new Set<string>([
  "profile",
  "days",
  "coverage",
  "weather",
  "weather_bins",
  "assoc",
  "weather_assoc",
  "recurrence",
  "enriched",
  "availability"
]);

export const WEATHER_FIELDS = new Set<string>([
  "wx_temp_c",
  "wx_apparent_c",
  "wx_rh_pct",
  "wx_wind_ms",
  "wx_precip_mm"
]);

export const ADJUSTMENTS = new Set<string>(["raw", "calendar_residual"]);
export const SEASONS = new Set<string>(["DJF", "MAM", "JJA", "SON", "all"]);
export const DAY_TYPES = new Set<string>(["weekday", "weekend", "all"]);
export const TIME_BANDS = new Set<string>(["overnight", "morning", "afternoon", "evening", "late", "all"]);

export const SCO_METRICS = new Set<string>([
  "mae",
  "rmse",
  "bias",
  "r2",
  "skill",
  "peak_hour_abs_error",
  "paired_mae_delta"
]);

export const SCO_SLICES = new Set<string>([
  "all",
  "horizon",
  "weekday",
  "month",
  "season",
  "evening",
  "demand_band",
  "coverage_band",
  "weekday_horizon"
]);

export const CASE_REASONS = new Set<string>([
  "typical",
  "high_error",
  "trained_win",
  "benchmark_win",
  "low_error"
]);

export class ValidationError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly field?: string;

  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export function isRecordedTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !RECORDED_TS_REGEX.test(value)) {
    return false;
  }
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart.split(":").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day &&
    check.getUTCHours() === hour &&
    check.getUTCMinutes() === minute &&
    check.getUTCSeconds() === second
  );
}

export function getSingleQueryParam(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  if (Array.isArray(raw)) {
    throw new ValidationError(422, "INVALID_PARAMETER", `Parameter '${field}' must be a single value.`, field);
  }
  if (typeof raw !== "string") {
    throw new ValidationError(422, "INVALID_PARAMETER", `Parameter '${field}' must be a string.`, field);
  }
  return raw.trim();
}

export function parseBooleanParam(raw: unknown, field: string, defaultValue: boolean): boolean {
  const val = getSingleQueryParam(raw, field);
  if (val === undefined) {
    return defaultValue;
  }
  if (val === "true") return true;
  if (val === "false") return false;
  throw new ValidationError(
    422,
    "INVALID_BOOLEAN",
    `Parameter '${field}' must be 'true' or 'false'.`,
    field
  );
}

export function parseHorizonParam(raw: unknown, field = "h"): number {
  const val = getSingleQueryParam(raw, field);
  if (val === undefined) {
    throw new ValidationError(422, "MISSING_PARAMETER", `Parameter '${field}' is required.`, field);
  }
  if (!/^\d+$/.test(val)) {
    throw new ValidationError(422, "INVALID_HORIZON", `Parameter '${field}' must be an integer between 1 and 24.`, field);
  }
  const parsed = Number(val);
  if (parsed < 1 || parsed > 24) {
    throw new ValidationError(422, "INVALID_HORIZON", `Parameter '${field}' must be between 1 and 24.`, field);
  }
  return parsed;
}

export function assertEnum<T extends string>(
  value: string | undefined,
  allowed: Set<T>,
  field: string,
  required = false
): T | undefined {
  if (value === undefined) {
    if (required) {
      throw new ValidationError(422, "MISSING_PARAMETER", `Parameter '${field}' is required.`, field);
    }
    return undefined;
  }
  if (!allowed.has(value as T)) {
    throw new ValidationError(
      422,
      "INVALID_PARAMETER",
      `Unsupported value '${value}' for '${field}'. Allowed: ${Array.from(allowed).join(", ")}.`,
      field
    );
  }
  return value as T;
}
