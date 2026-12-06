export type DataMode = "fixture" | "analytics" | "release";

export type TrainedMethodId = "arima" | "sarimax" | "ridge" | "xgboost";
export type BenchmarkMethodId = "yesterday" | "weekly" | "four_week";
export type MethodId = TrainedMethodId | BenchmarkMethodId;
export type Phase = "cv" | "validation" | "test";
export type Role = "default" | "reference" | "candidate" | "finalist" | "benchmark";

export interface ApiEnvelope<T> {
  release: string;
  synthetic: boolean;
  applied_filters: Record<string, unknown>;
  data: T;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  field?: string;
}

export interface PredRow {
  method_id: MethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  origin: string;
  target_ts: string;
  h: number;
  y_true: number;
  y_pred: number;
  role: Role;
}

export interface LocalXaiRow {
  method_id: TrainedMethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  origin: string;
  target_ts: string;
  h: number;
  explanation_method: string;
  component: string;
  group: string;
  base: number;
  contribution: number;
  point: number;
  source_ts: string | null;
  source_utc: string | null;
  reference: string;
}

export interface GlobalXaiRow {
  method_id: TrainedMethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  group: string;
  stat: string;
  value: number;
  unit: string;
  n_forecasts: number;
  h_or_all: string;
  day_type: string;
  reference: string;
  interpretation: string;
}

export interface ScoreRow {
  phase: Phase;
  fold_id: string;
  method_id: MethodId;
  config_id: string;
  role: Role;
  ref_id: string;
  slice: string;
  slice_value: string;
  metric: string;
  value: number | null;
  n_days: number;
  n_hours: number;
  interval_low: number | null;
  interval_high: number | null;
  unit: string;
}

export interface CaseRow {
  date: string;
  method_id: MethodId;
  ref_id: string;
  phase: Phase;
  reason: string;
  day_mae: number;
  ref_mae: number;
  n_hours: number;
}

export interface HistoryPoint {
  target_ts: string;
  y: number | null;
}

export interface PostRevealContext {
  target_ts: string;
  homes_reporting: number | null;
  homes_complete: number | null;
  wx_temp_c: number | null;
  wx_apparent_c: number | null;
  wx_rh_pct: number | null;
  wx_wind_ms: number | null;
  wx_precip_mm: number | null;
  clock_status: string;
  wx_match_status: string;
}

export interface ProductFixture {
  synthetic: boolean;
  release: string;
  protocol_version: string;
  meta: Record<string, unknown>;
  analytics: Array<Record<string, unknown>>;
  predictions: PredRow[];
  local_xai: LocalXaiRow[];
  global_xai: GlobalXaiRow[];
  scores: ScoreRow[];
  cases: CaseRow[];
  reveal_states?: {
    pre_reveal?: { data?: { origin?: string; history?: HistoryPoint[] } };
    post_reveal?: { data?: { origin?: string; history?: HistoryPoint[]; post_reveal_context?: PostRevealContext } };
  };
  missing_case?: Record<string, unknown>;
}

export interface ProtocolSummary {
  version: string;
  status: string;
  target: string;
  unit: string;
  clock: string;
  train_start: string;
  train_end_exclusive?: string;
  cv_windows: string[][];
  validation_window: string[];
  test_window: string[];
  weather_rule: string;
  exposure: string;
  reveal_rule?: string;
  tolerance?: Record<string, unknown>;
}

export interface LoadedStore {
  mode: DataMode;
  release: string;
  synthetic: boolean;
  dataset: ProductFixture;
  protocol: ProtocolSummary | null;
}
