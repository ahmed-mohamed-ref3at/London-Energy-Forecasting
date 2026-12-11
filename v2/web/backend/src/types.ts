import type { RealAnalyticsStore } from "./analyticsLoader.js";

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
  daily_summary?: {
    mean_temp_c: number | null;
    min_temp_c: number | null;
    max_temp_c: number | null;
    total_precip_mm: number | null;
    mean_rh_pct: number | null;
    mean_wind_ms: number | null;
    min_homes_complete: number | null;
    max_homes_complete: number | null;
    mean_homes_complete: number | null;
  };
  hourly?: Array<{
    h: number;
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
  }>;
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
  target_definition?: string;
  clock: string;
  train_start: string;
  train_end_exclusive?: string;
  cv_windows: string[][];
  validation_window: string[];
  test_window: string[];
  weather_rule: string;
  exposure: string;
  reveal_rule?: string;
  benchmark_rules?: Record<string, string>;
  selection_rule?: string;
  tie_handling?: Record<string, unknown>;
  paired_bootstrap?: Record<string, unknown>;
  tolerance?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface LoadedStore {
  mode: DataMode;
  release: string;
  synthetic: boolean;
  dataset: ProductFixture;
  protocol: ProtocolSummary | null;
}

// --- Release Mode & Product Service Types (B1-B4) ---

export type LineEndingPolicy = "binary" | "lf_locked" | "lf_or_crlf_registered";

export interface ManifestArtifactEntry {
  id: string;
  role: string;
  subsystem: string;
  release: string;
  path: string;
  format: string;
  schema_id: string;
  line_ending_policy: LineEndingPolicy;
  size_bytes: number;
  sha256: string;
  crlf_size_bytes?: number;
  crlf_sha256?: string;
  approval_evidence: string;
}

export interface ConsumerManifest {
  schema_version: string;
  release: string;
  synthetic: boolean;
  scientific_checkpoint: string;
  source_commit: string;
  source_tree: string;
  frozen_selection_sha256: string;
  protocol_version: string;
  line_ending_policy_note?: string;
  expected_counts?: Record<string, number>;
  artifacts: ManifestArtifactEntry[];
}

export interface OriginCatalogEntry {
  origin: string;
  phase: Phase;
  fold_id: string;
  eligible: boolean;
  reason: string;
}

export interface BaseHourlyRow {
  hour_start: string;
  energy_kwh_observed: number;
  energy_kwh_complete_homes: number;
  homes_reporting: number;
  homes_complete: number;
  readings_observed: number;
  readings_expected_in_span: number;
  coverage_pct_in_span: number;
  avg_kwh_per_complete_home: number | null;
  year: number;
  month: number;
  year_month: string;
  day: number;
  hour: number;
  day_name: string;
  dayofweek: number;
  is_weekend: boolean;
  season: string;
}

export interface EnrichHourlyRow extends BaseHourlyRow {
  wx_temp_c: number | null;
  wx_apparent_c: number | null;
  wx_rh_pct: number | null;
  wx_wind_ms: number | null;
  wx_precip_mm: number | null;
  wx_utc_candidate: string;
  clock_status: string;
  wx_match_status: string;
}

export interface LocalXaiComponentItem {
  component: string;
  group: string;
  contribution: number;
  source_ts: string | null;
  source_utc: string | null;
}

export interface CompactLocalXaiEntry {
  explanation_method: string;
  base: number;
  point: number;
  y_pred: number;
  additive_sum: number;
  additive_abs_error: number;
  prediction_abs_error: number;
  reference: string;
  contributions: Float64Array;
  source_ts: Array<string | null> | null;
  source_utc: Array<string | null> | null;
}

export interface LocalXaiComponentTemplate {
  component: string;
  group: string;
}

export interface GovernanceGate {
  checkpoint: string;
  responsibility: string;
  status: string;
}

export interface ModelMetadataSummary {
  method_id: TrainedMethodId;
  config_id: string;
  fit_id: string;
  phase: string;
  train_start: string;
  train_end: string;
  state_cutoff: string;
  n_train: number;
  atol: number;
  ordered_features: string[];
  transformed_order: string[];
  frozen_selection_sha256: string;
  protocol_version: string;
  bundle_members: string[];
  member_sha256: Record<string, string>;
  dependency_pins: Record<string, string>;
  preprocessing: unknown;
  history_and_state: string;
  reload_command: string;
}

export interface FeatureGroupAvailabilitySummary {
  feature_group: string;
  total_origins: number;
  known_at_issue_count: number;
  blocked_count: number;
  known_at_issue_pct: number;
  status: "available" | "blocked";
  sample_evidence: string;
  sample_latest_source_time: string | null;
  sample_cutoff_utc: string | null;
}

export interface FeatureScreeningFoldRow {
  fold_id: string;
  n_fit: number;
  missing_n: number;
  constant: boolean;
  redundant_with: string | null;
  proposed_action: string;
  reason: string;
}

export interface ModelFeatureDispositionRow {
  method_id: TrainedMethodId;
  config_id: string;
  stage: string;
  group: string;
  ordered_features: string[];
  chosen: boolean | null;
  evidence_window: string | null;
  reason: string;
}

export interface EnrichedFeatureRecord {
  feature: string;
  group: string;
  formula: string;
  unit: string;
  dtype: string;
  latest_allowed: string;
  missing_rule: string;
  model_candidates: string[];
  issue_time_status: "available" | "blocked";
  stage: "selected" | "blocked";
  availability: FeatureGroupAvailabilitySummary;
  screening_by_fold: FeatureScreeningFoldRow[];
  used_in_finalists: TrainedMethodId[];
  model_dispositions: Array<{
    method_id: TrainedMethodId;
    config_id: string;
    stage: string;
    chosen: boolean | null;
    reason: string;
  }>;
}

export interface FitLedgerRow {
  method_id: TrainedMethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  train_start: string;
  train_end: string;
  n_train: number;
  params: Record<string, unknown> | string;
  warnings: string | null;
  converged: boolean | null;
  eligible: boolean;
  elapsed_s: number | null;
  reason: string | null;
}

export interface MetricLedgerRow {
  method_id: TrainedMethodId;
  config_id: string;
  phase: Phase;
  fold_id: string;
  role: Role;
  n_origins: number;
  n_hours: number;
  mae: number | null;
  rmse: number | null;
  bias: number | null;
  r2: number | null;
}

export interface ExperimentRecord {
  method_id: TrainedMethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  role: Role | "ineligible";
  train_start: string;
  train_end: string;
  n_train: number;
  converged: boolean | null;
  eligible: boolean;
  elapsed_s: number | null;
  warnings: string | null;
  reason: string | null;
  params: Record<string, unknown> | string;
  is_primary_finalist: boolean;
  metrics: {
    n_origins: number;
    n_hours: number;
    mae: number | null;
    rmse: number | null;
    bias: number | null;
    r2: number | null;
  } | null;
}

export interface EngineeringStage {
  stage: string;
  label: string;
  grain: string;
  inputs: string[];
  outputs: string[];
  rules: string[];
  evidence: string[];
  availability: string;
  scripts?: string[];
  documented_counts?: Record<string, number | string | null>;
}

export interface EngineeringQualityMetric {
  id: string;
  label: string;
  value: number | string | null;
  unit: string;
  grain: string;
  source: string;
  availability: "verified_in_repo" | "documented_from_source_audit" | "unavailable_private";
  note?: string;
}

export interface EngineeringOverview {
  target_definition: string;
  construction_illustration: {
    illustrative: true;
    note: string;
    example_hour: string;
    households: Array<{
      label: string;
      readings_in_hour: number[];
      included_in_complete_home_target: boolean;
      reason: string;
    }>;
    numerator_kwh: number;
    denominator_complete_homes: number;
    resulting_avg_kwh_per_complete_home: number;
  };
  stages: EngineeringStage[];
  quality: EngineeringQualityMetric[];
  silver_quarantine_reasons: Array<{
    code: string;
    flag_column: string;
    description: string;
  }>;
  quarantine_overlap_note: string;
  unavailable_private_evidence: Array<{
    id: string;
    path: string;
    status: "unavailable_private";
    reason: string;
  }>;
  coverage_summary: Array<Record<string, unknown>>;
}

export interface ReleaseSubsystemStatus {
  manifest: boolean;
  analytics: boolean;
  replay: boolean;
  xai: boolean;
  comparison: boolean;
  cases: boolean;
  engineering: boolean;
  features: boolean;
  experiments: boolean;
  governance: boolean;
}

export interface ReleaseStore {
  mode: "release";
  release: string;
  synthetic: false;
  loadedAtUtc: string;
  manifestSha256: string;
  manifest: ConsumerManifest;
  verifiedArtifactDigests: Map<string, { path: string; sha256: string; size_bytes: number }>;
  subsystems: ReleaseSubsystemStatus;
  protocol: ProtocolSummary;
  selection: Record<string, unknown>;
  governanceGates: GovernanceGate[];
  analytics: RealAnalyticsStore;

  // Canonical replay & indexing
  primaryConfigs: Record<MethodId, string>;
  defaultOrigin: string;
  availableOrigins: string[];
  originCatalog: OriginCatalogEntry[];
  originByTs: Map<string, OriginCatalogEntry>;
  baseByTs: Map<string, BaseHourlyRow>;
  enrichByTs: Map<string, EnrichHourlyRow>;
  historyByOrigin: Map<string, HistoryPoint[]>;
  postRevealByOrigin: Map<string, PostRevealContext>;
  primarySeriesByOriginMethod: Map<string, PredRow[]>;
  seriesByOriginMethodConfig: Map<string, PredRow[]>;
  availableConfigsByMethod: Record<MethodId, string[]>;

  // XAI
  localXaiByFullKey: Map<string, CompactLocalXaiEntry>;
  localXaiComponentTemplates: Record<TrainedMethodId, LocalXaiComponentTemplate[]>;
  localXaiScopeStats: Record<
    TrainedMethodId,
    {
      count: number;
      max_additive_error: number;
      max_prediction_error: number;
      tolerance: number;
      artifact_path: string;
      artifact_sha256: string;
      by_phase: Record<Phase, { count: number; max_additive_error: number; max_prediction_error: number }>;
    }
  >;
  globalXaiRows: GlobalXaiRow[];
  modelMetadata: Record<TrainedMethodId, ModelMetadataSummary>;

  // Performance, Cases, Features, Experiments, Engineering
  scores: ScoreRow[];
  scoresByPhase: Record<Phase, ScoreRow[]>;
  cases: CaseRow[];
  features: EnrichedFeatureRecord[];
  featureGroupAvailability: FeatureGroupAvailabilitySummary[];
  experiments: ExperimentRecord[];
  engineering: EngineeringOverview;
  counts: {
    verified_artifacts: number;
    base_hourly_rows: number;
    enrich_hourly_rows: number;
    model_rows: number;
    eligible_origins: number;
    primary_prediction_points: number;
    total_prediction_rows: number;
    primary_local_xai_keys: number;
    total_local_xai_rows: number;
    total_global_xai_rows: number;
    total_score_rows: number;
    total_case_rows: number;
    total_fit_rows: number;
    total_metric_rows: number;
    total_features: number;
  };
  headlineMetrics: {
    phase: "test";
    n_origins: number;
    n_hours: number;
    best_trained: TrainedMethodId;
    best_benchmark: BenchmarkMethodId;
    xgboost_vs_weekly_mae_reduction_pct: number;
    methods: Array<{
      method_id: MethodId;
      config_id: string;
      role: Role;
      mae: number;
      rmse: number | null;
      bias: number | null;
      r2: number | null;
      skill_vs_weekly: number | null;
      n_days: number;
      n_hours: number;
    }>;
    paired_bootstrap_7d: {
      method_id: string;
      ref_id: string;
      metric: string;
      value: number;
      interval_low: number;
      interval_high: number;
      n_days: number;
      n_hours: number;
      unit: string;
    } | null;
  };
}

export interface LoadReleaseResult {
  store: ReleaseStore | null;
  error?: string;
  subsystems?: ReleaseSubsystemStatus;
}
