import crypto from "node:crypto";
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
  "coverage_details",
  "weather",
  "weather_bins",
  "assoc",
  "weather_assoc",
  "recurrence",
  "acf",
  "heatmap",
  "enriched",
  "availability"
]);

export const ACF_SERIES = new Set<string>(["raw", "diff24"]);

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

export const XAI_SCOPES = new Set<string>(["local", "global", "rule"]);
export const FEATURE_GROUPS = new Set<string>(["calendar", "interaction", "lag", "history", "weather"]);
export const FEATURE_STAGES = new Set<string>(["selected", "blocked"]);
export const ENGINEERING_STAGES = new Set<string>([
  "raw",
  "bronze",
  "silver",
  "gold",
  "weather_enrich",
  "feature_serving"
]);

export const MAX_PAGE_LIMIT = 500;
export const DEFAULT_PAGE_LIMIT = 100;
export const MAX_QUERY_STRING_LENGTH = 2048;
export const MAX_CURSOR_LENGTH = 512;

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

export function parseRecordedTimestampUtcMs(value: unknown): number | null {
  if (typeof value !== "string" || !RECORDED_TS_REGEX.test(value)) {
    return null;
  }
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart.split(":").map(Number);
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(utcMs);
  const valid =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day &&
    check.getUTCHours() === hour &&
    check.getUTCMinutes() === minute &&
    check.getUTCSeconds() === second;
  return valid ? utcMs : null;
}

export function isRecordedTimestamp(value: unknown): value is string {
  return parseRecordedTimestampUtcMs(value) !== null;
}

export function isMidnightRecordedTimestamp(value: unknown): value is string {
  return isRecordedTimestamp(value) && value.endsWith("T00:00:00");
}

export function addHoursToRecordedTimestamp(origin: string, hours: number): string | null {
  const originMs = parseRecordedTimestampUtcMs(origin);
  if (originMs === null) {
    return null;
  }
  const target = new Date(originMs + hours * 3_600_000);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return (
    `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}` +
    `T${pad(target.getUTCHours())}:${pad(target.getUTCMinutes())}:${pad(target.getUTCSeconds())}`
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

export function parseOptionalBooleanParam(raw: unknown, field: string): boolean | undefined {
  const val = getSingleQueryParam(raw, field);
  if (val === undefined) {
    return undefined;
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

export function parsePageLimitParam(
  raw: unknown,
  defaultValue: number = DEFAULT_PAGE_LIMIT,
  maxLimit: number = MAX_PAGE_LIMIT,
  field = "limit"
): number {
  const val = getSingleQueryParam(raw, field);
  if (val === undefined) {
    return defaultValue;
  }
  if (!/^\d+$/.test(val)) {
    throw new ValidationError(
      422,
      "INVALID_PARAMETER",
      `Parameter '${field}' must be an integer between 1 and ${maxLimit}.`,
      field
    );
  }
  const parsed = Number(val);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maxLimit) {
    throw new ValidationError(
      422,
      "INVALID_PARAMETER",
      `Parameter '${field}' must be between 1 and ${maxLimit}.`,
      field
    );
  }
  return parsed;
}

export function parseMethodListParam(
  raw: unknown,
  field = "methods",
  required = false
): MethodId[] | undefined {
  const val = getSingleQueryParam(raw, field);
  if (val === undefined) {
    if (required) {
      throw new ValidationError(422, "MISSING_PARAMETER", `Parameter '${field}' is required.`, field);
    }
    return undefined;
  }
  const parts = val
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (parts.length === 0) {
    throw new ValidationError(422, "INVALID_PARAMETER", `Parameter '${field}' cannot be empty.`, field);
  }
  if (parts.length > ALL_METHODS.size) {
    throw new ValidationError(
      422,
      "INVALID_PARAMETER",
      `Parameter '${field}' cannot contain more than ${ALL_METHODS.size} methods.`,
      field
    );
  }
  const seen = new Set<string>();
  const out: MethodId[] = [];
  for (const m of parts) {
    if (!ALL_METHODS.has(m as MethodId)) {
      throw new ValidationError(
        422,
        "INVALID_PARAMETER",
        `Unsupported method '${m}' in '${field}'. Allowed: ${Array.from(ALL_METHODS).join(", ")}.`,
        field
      );
    }
    if (seen.has(m)) {
      throw new ValidationError(
        422,
        "INVALID_PARAMETER",
        `Duplicate method '${m}' in '${field}'.`,
        field
      );
    }
    seen.add(m);
    out.push(m as MethodId);
  }
  return out;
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

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

export function computeFilterHash(filters: Record<string, unknown>): string {
  return crypto.createHash("sha256").update(stableStringify(filters)).digest("hex").slice(0, 16);
}

interface CursorPayload {
  v: 1;
  r: string;
  h: string;
  o: number;
}

export function encodeCursor(release: string, filterHash: string, offset: number): string {
  const payload: CursorPayload = { v: 1, r: release, h: filterHash, o: offset };
  return Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
}

export function decodeCursor(
  cursorRaw: string,
  expectedRelease: string,
  expectedFilterHash: string,
  totalRows: number
): number {
  if (cursorRaw.length === 0 || cursorRaw.length > MAX_CURSOR_LENGTH || !/^[A-Za-z0-9_-]+$/.test(cursorRaw)) {
    throw new ValidationError(422, "INVALID_CURSOR", "Pagination cursor is malformed.", "cursor");
  }
  let parsed: unknown;
  try {
    const json = Buffer.from(cursorRaw, "base64url").toString("utf-8");
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw new ValidationError(422, "INVALID_CURSOR", "Pagination cursor could not be decoded.", "cursor");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ValidationError(422, "INVALID_CURSOR", "Pagination cursor payload is invalid.", "cursor");
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1 || typeof obj.r !== "string" || typeof obj.h !== "string" || typeof obj.o !== "number") {
    throw new ValidationError(422, "INVALID_CURSOR", "Pagination cursor schema is invalid.", "cursor");
  }
  if (obj.r !== expectedRelease) {
    throw new ValidationError(
      422,
      "INVALID_CURSOR",
      "Pagination cursor does not match the active serving release.",
      "cursor"
    );
  }
  if (obj.h !== expectedFilterHash) {
    throw new ValidationError(
      422,
      "INVALID_CURSOR",
      "Pagination cursor is bound to a different filter combination.",
      "cursor"
    );
  }
  if (!Number.isSafeInteger(obj.o) || obj.o < 0 || (totalRows > 0 && obj.o >= totalRows) || (totalRows === 0 && obj.o > 0)) {
    throw new ValidationError(
      422,
      "INVALID_CURSOR",
      "Pagination cursor offset is out of range for the active result set.",
      "cursor"
    );
  }
  return obj.o;
}

export function sanitizeClientErrorMessage(raw: string | undefined, fallback: string): string {
  if (!raw || raw.trim().length === 0) {
    return fallback;
  }
  // Never expose OS filesystem paths or stack traces to HTTP clients.
  if (/[A-Za-z]:\\|\/Users\/|\/home\/|\/app\/|\/tmp\/|node_modules|\n\s+at\s/.test(raw)) {
    return fallback;
  }
  return raw;
}
