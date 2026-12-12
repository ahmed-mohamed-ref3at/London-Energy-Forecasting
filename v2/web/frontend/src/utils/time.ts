import { BenchmarkMethodId, MethodId, TrainedMethodId } from "../types/api";

// Timezone-naive recorded meter-clock helpers (YYYY-MM-DDTHH:MM:SS).
// NEVER convert recorded timestamps through browser-local Date formatting!

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isRecordedTs(value: string | null | undefined): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value);
}

export function isMidnightOrigin(value: string | null | undefined): value is string {
  return isRecordedTs(value) && value.endsWith("T00:00:00");
}

export function formatRecordedDate(ts: string): string {
  if (!ts || ts.length < 10) return ts;
  const [y, m, d] = ts.slice(0, 10).split("-");
  const monthIdx = Number(m) - 1;
  if (monthIdx < 0 || monthIdx > 11) return ts.slice(0, 10);
  return `${Number(d)} ${MONTH_NAMES[monthIdx]} ${y}`;
}

export function formatRecordedShortDate(ts: string): string {
  if (!ts || ts.length < 10) return ts;
  const [, m, d] = ts.slice(0, 10).split("-");
  const monthIdx = Number(m) - 1;
  if (monthIdx < 0 || monthIdx > 11) return ts.slice(0, 10);
  return `${Number(d)} ${MONTH_NAMES[monthIdx]}`;
}

export function formatRecordedHour(ts: string): string {
  if (!ts || ts.length < 16) return ts;
  return ts.slice(11, 16);
}

export function formatRecordedDateTime(ts: string): string {
  if (!ts || ts.length < 16) return ts;
  return `${ts.slice(0, 10)} ${ts.slice(11, 16)}`;
}

export function formatSigned(val: number | null | undefined, digits = 4): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : val < 0 ? "−" : "";
  return `${sign}${Math.abs(val).toFixed(digits)}`;
}

export function formatFixed(val: number | null | undefined, digits = 4): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

export function formatSci(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (val === 0) return "0";
  if (Math.abs(val) < 1e-3) return val.toExponential(2);
  return val.toFixed(6);
}

export const TRAINED_METHOD_LIST: TrainedMethodId[] = ["xgboost", "sarimax", "ridge", "arima"];
export const BENCHMARK_METHOD_LIST: BenchmarkMethodId[] = ["weekly", "yesterday", "four_week"];
export const ALL_METHOD_LIST: MethodId[] = [...TRAINED_METHOD_LIST, ...BENCHMARK_METHOD_LIST];

export const METHOD_LABELS: Record<MethodId, string> = {
  xgboost: "XGBoost",
  sarimax: "SARIMAX",
  ridge: "Ridge",
  arima: "ARIMA",
  weekly: "Weekly (t−168h)",
  yesterday: "Yesterday (t−24h)",
  four_week: "Four-Week Mean"
};

export const METHOD_COLORS: Record<MethodId, string> = {
  xgboost: "#22B8CF",
  sarimax: "#FFD45A",
  ridge: "#A78BFA",
  arima: "#E87979",
  weekly: "#91A9BD",
  yesterday: "#7592A8",
  four_week: "#5B7890"
};

export const PHASE_LABELS: Record<string, string> = {
  cv: "Cross-Validation (F1–F5)",
  validation: "Validation",
  test: "Exposed Final Test"
};

export function isTrainedMethod(m: string): m is TrainedMethodId {
  return (TRAINED_METHOD_LIST as string[]).includes(m);
}

export function isBenchmarkMethod(m: string): m is BenchmarkMethodId {
  return (BENCHMARK_METHOD_LIST as string[]).includes(m);
}

export function isValidMethod(m: string | null | undefined): m is MethodId {
  return typeof m === "string" && (ALL_METHOD_LIST as string[]).includes(m);
}
