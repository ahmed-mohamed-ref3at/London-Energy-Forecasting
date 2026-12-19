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
  subsystems?: Record<string, boolean>;
}

export interface LiveData {
  status: "alive";
}

export interface HealthData {
  status: string;
  mode: "fixture" | "analytics" | "release";
  release: string;
  synthetic: boolean;
  analytics_ready?: boolean;
  forecast_ready?: boolean;
  xai_ready?: boolean;
  comparison_ready?: boolean;
  cases_ready?: boolean;
  engineering_ready?: boolean;
  features_ready?: boolean;
  experiments_ready?: boolean;
  manifest_sha256?: string;
  verified_artifacts_count?: number;
  loaded_at_utc?: string;
  subsystems?: Record<string, boolean>;
}

export interface GovernanceGate {
  checkpoint: string;
  responsibility: string;
  status: string;
}

export interface OriginCatalogItem {
  origin: string;
  phase: Phase;
  fold_id: string;
}

export interface HeadlineMethodMetric {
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
}

export interface MetaData {
  product_title: string;
  header_label: string;
  target: string;
  unit: string;
  population_note: string;
  protocol_version?: string;
  protocol_status?: string;
  scientific_checkpoint?: string;
  source_commit?: string;
  manifest_sha256?: string;
  historical_range: {
    start: string;
    end: string;
  };
  evidence_counts: {
    audited_raw_half_hour_rows: number;
    valid_readings_in_diagnostics: number;
    valid_households_in_diagnostics: number;
    canonical_hourly_rows: number;
    defined_hourly_labels: number;
    total_calendar_days?: number;
    complete_24h_days?: number;
    verified_consumer_artifacts?: number;
    model_rows?: number;
    eligible_origins?: number;
    primary_prediction_points?: number;
    total_prediction_rows?: number;
    primary_local_xai_keys?: number;
    total_local_xai_rows?: number;
    total_global_xai_rows?: number;
    total_score_rows?: number;
    total_case_rows?: number;
    total_fit_rows?: number;
    total_features?: number;
  };
  clock: {
    recorded_clock: string;
    clock_status: string;
    physical_utc_note: string;
  };
  weather: {
    provider: string;
    attribution: string;
    grid_proxy?: {
      requested_lat: number;
      requested_lon: number;
      returned_lat: number;
      returned_lon: number;
      elevation_m: number;
    };
    predictive_status: string;
    predictive_note: string;
  };
  exposure_note: string;
  reveal_policy: string;
  model_ids: TrainedMethodId[];
  benchmark_ids: BenchmarkMethodId[];
  primary_configs?: Record<MethodId, string>;
  available_configs_by_method?: Record<MethodId, string[]>;
  default_origin?: string;
  default_origin_rule?: string;
  available_origins: string[];
  origin_catalog?: OriginCatalogItem[];
  selection_summary?: {
    status: string;
    decision_date: string;
    best_trained: TrainedMethodId;
    best_benchmark: BenchmarkMethodId;
    frozen_selection_sha256: string;
  };
  headline_metrics?: {
    phase: "test";
    n_origins: number;
    n_hours: number;
    best_trained: TrainedMethodId;
    best_benchmark: BenchmarkMethodId;
    xgboost_vs_weekly_mae_reduction_pct: number;
    methods: HeadlineMethodMetric[];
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
  milestones?: GovernanceGate[];
  sources: Array<{ label: string; url: string }>;
}

export interface AcceptedLimitation {
  id: string;
  severity: string;
  status: string;
  summary: string;
}

export interface ModelBundleMetadata {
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

export interface MethodsData {
  target: string;
  target_definition?: string;
  unit: string;
  population_note: string;
  protocol_version?: string;
  protocol_status?: string;
  clock: MetaData["clock"];
  weather: MetaData["weather"];
  weather_alignment?: {
    instantaneous_fields: string[];
    instantaneous_rule: string;
    precipitation_field: string;
    precipitation_rule: string;
    missing_weather_cells: number;
    bst_sensitivity_note: string;
  };
  frozen_f1_cutpoints?: {
    fit_window: [string, string];
    n_hours: number;
    homes_complete: { q25: number; q50: number; q75: number; unit: string };
    wx_rh_pct: { q25: number; q50: number; q75: number; unit: string };
    wx_wind_ms: { q25: number; q50: number; q75: number; unit: string };
    wx_temp_c: { bin_width: number; closure: string; unit: string };
    wx_apparent_c: { bin_width: number; closure: string; unit: string };
    wx_precip_mm: { dry: string; wet: string; missing: string; unit: string };
  };
  feature_exclusions?: Array<{
    feature_group: string;
    columns: string[];
    reason: string;
  }>;
  sparse_cell_threshold?: number;
  exposure_note: string;
  reveal_policy: string;
  windows: {
    train_start: string;
    train_end_exclusive?: string;
    cv_windows: string[][];
    validation_window: string[];
    test_window: string[];
  } | null;
  xai_tolerances: Record<string, number>;
  protocol_tolerances?: Record<string, unknown> | null;
  benchmark_rules?: Record<string, string> | null;
  selection_rules?: {
    rule: string | null;
    tie_handling: Record<string, unknown> | null;
    best_trained: TrainedMethodId;
    best_benchmark: BenchmarkMethodId;
    frozen_selection_sha256: string;
  };
  paired_bootstrap?: Record<string, unknown> | null;
  governance_gates?: GovernanceGate[];
  accepted_limitations?: AcceptedLimitation[];
  reproducibility?: {
    operational_mode: string;
    manifest_path: string;
    manifest_sha256: string;
    verified_artifacts_count: number;
    model_bundles: Record<TrainedMethodId, ModelBundleMetadata>;
  };
  documentation_paths?: Record<string, string>;
  sources: Array<{ label: string; url: string }>;
}

// --- Analytics (Preserved J3 Contracts) ---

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

export interface AnalyticsResponseData {
  view: string;
  status: "ok" | "empty";
  reason?: string;
  sparse_cell_threshold?: number;
  rows: Array<Record<string, unknown>>;
  summary?: AnalyticsSummaryItem[];
}

export interface DayAnalyticsRow {
  view: "days";
  date: string;
  daily_panel_sum: number | null;
  peak_hour: number | null;
  peak_level: number | null;
  evening_mean: number | null;
  offpeak_mean: number | null;
  n_hours: number;
  is_complete_day: boolean;
  unit: string;
}

export interface CoverageAnalyticsRow {
  view: "coverage";
  period: string;
  count_band: string;
  stat: string;
  value: number | null;
  n_hours: number;
  n_days: number;
  unit: string;
  sparse_cell: boolean;
}

export interface CoverageDetailAnalyticsRow {
  view: "coverage_details";
  period: string;
  grid_hours: number;
  valid_y_hours: number;
  null_y_hours: number;
  n_days: number;
  median_homes_reporting: number | null;
  median_homes_complete: number | null;
  min_homes_complete: number;
  max_homes_complete: number;
  median_incomplete_homes: number | null;
  hours_with_incomplete_homes: number;
  sum_readings_observed: number;
  sum_readings_expected: number;
  missing_readings_in_span: number;
  pooled_coverage_pct: number | null;
  median_y: number | null;
  q25_y: number | null;
  q75_y: number | null;
  sparse_cell: boolean;
}

export interface WeatherAssocAnalyticsRow {
  view: "weather_assoc";
  period: string;
  season: string;
  day_type: string;
  time_band: string;
  hour_bin: string;
  field: string;
  adjustment: string;
  stat: string;
  value: number | null;
  n_hours: number;
  n_days: number;
  n_missing: number;
  unit: string;
  sparse_cell: boolean;
}

export interface RecurrenceAnalyticsRow {
  view: "recurrence";
  period: string;
  season: string;
  day_type: string;
  lag_hours: number;
  measure: string;
  stat: string;
  value: number | null;
  n_hours: number;
  n_days: number;
  unit: string;
  sparse_cell: boolean;
}

export interface AcfAnalyticsRow {
  view: "acf";
  period: string;
  series: "raw" | "diff24";
  lag_hours: number;
  acf: number | null;
  ci95_bound: number | null;
  n_hours: number;
  n_days: number;
  unit: string;
  sparse_cell: boolean;
}

export interface WeekdayHeatmapAnalyticsRow {
  view: "heatmap";
  period: string;
  season: string;
  weekday: string;
  day_index: number;
  hour_bin: string;
  median: number | null;
  q25: number | null;
  q75: number | null;
  iqr: number | null;
  mean: number | null;
  n_hours: number;
  n_days: number;
  unit: string;
  sparse_cell: boolean;
}

// --- Forecast Replay & Aligned Multi-Model Compare ---

export interface HistoryPoint {
  target_ts: string;
  y: number | null;
}

export interface BlindForecastPoint {
  h: number;
  target_ts: string;
  y_pred: number;
  benchmark_pred?: number;
}

export interface RevealedForecastPoint extends BlindForecastPoint {
  y_true: number;
  signed_error: number;
}

export interface PostRevealHourlyRow {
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
  hourly?: PostRevealHourlyRow[];
}

export interface BlindForecastData {
  origin: string;
  method_id: MethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  benchmark_id?: BenchmarkMethodId;
  unit: string;
  revealed: false;
  history: HistoryPoint[];
  points: BlindForecastPoint[];
}

export interface RevealedForecastData {
  origin: string;
  method_id: MethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  benchmark_id?: BenchmarkMethodId;
  unit: string;
  revealed: true;
  daily_mae: number;
  benchmark_daily_mae?: number;
  history: HistoryPoint[];
  points: RevealedForecastPoint[];
  post_reveal_context?: PostRevealContext | null;
}

export type ForecastResponseData = BlindForecastData | RevealedForecastData;

export interface CompareSeriesItem {
  method_id: MethodId;
  config_id: string;
  fit_id: string;
  role: Role;
  daily_mae?: number;
  points: Array<{
    h: number;
    target_ts: string;
    y_pred: number;
    y_true?: number;
    signed_error?: number;
  }>;
}

export interface ForecastCompareData {
  origin: string;
  phase: Phase;
  fold_id: string;
  unit: string;
  revealed: boolean;
  history: HistoryPoint[];
  target_timestamps: string[];
  actuals?: Array<{ h: number; target_ts: string; y_true: number }>;
  series: CompareSeriesItem[];
  post_reveal_context?: PostRevealContext | null;
}

// --- Explainable AI (Local, Rule & Global) ---

export interface ForecastKey {
  method_id: MethodId;
  config_id: string;
  fit_id: string;
  phase: Phase;
  fold_id: string;
  origin: string;
  target_ts: string;
  h: number;
}

export interface XaiComponent {
  component: string;
  group: string;
  contribution: number;
  source_ts: string | null;
  source_utc: string | null;
}

export interface XaiReconciliation {
  additive_sum: number;
  additive_abs_error: number;
  prediction_abs_error: number;
  tolerance: number;
  scope_label: string;
  scope_count: number;
  scope_max_additive_error: number;
  scope_max_prediction_error: number;
  phase_scope_label: string;
  phase_scope_count: number;
  phase_max_additive_error: number;
  phase_max_prediction_error: number;
  artifact_path: string;
  artifact_sha256: string;
  plain_language_note: string;
}

export interface LocalXaiOkData {
  scope: "local";
  status: "ok";
  forecast_key: ForecastKey;
  explanation_method: "last_innovation" | "reference_exog" | "linear_centered" | "tree_contrib";
  base: number;
  point: number;
  unit: string;
  reference: string;
  components: XaiComponent[];
  reconciliation?: XaiReconciliation;
}

export interface LocalXaiUnavailableData {
  scope: "local";
  status: "unavailable";
  reason: string;
  forecast_key: ForecastKey;
  unit: string;
  components: [];
}

export type LocalXaiData = LocalXaiOkData | LocalXaiUnavailableData;

export interface RuleXaiData {
  scope: "rule";
  status: "ok";
  forecast_key: ForecastKey;
  rule: string;
  formula: string;
  point: number;
  reconstructed_point: number | null;
  abs_error: number | null;
  unit: string;
  inputs: Array<{
    lag_hours: number;
    source_ts: string;
    y: number | null;
  }>;
  note: string;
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

export interface GlobalXaiData {
  scope: "global";
  status: "ok" | "empty";
  reason?: string;
  scale_note: string;
  homogeneous_scale?: boolean;
  distinct_units?: string[];
  distinct_stats?: string[];
  total_rows?: number;
  returned_rows?: number;
  limit?: number;
  next_cursor?: string | null;
  rows: GlobalXaiRow[];
}

// --- Comparison Scores, Representative Cases & Experiments ---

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

export interface ComparisonData {
  status: "ok" | "empty";
  reason?: string;
  exposure_note: string;
  total_rows?: number;
  returned_rows?: number;
  limit?: number;
  next_cursor?: string | null;
  rows: ScoreRow[];
}

export interface CaseItem {
  date: string;
  method_id: MethodId;
  ref_id: string;
  phase: Phase;
  reason: string;
  day_mae: number;
  ref_mae: number;
  n_hours: number;
  replay_link: {
    origin: string;
    method_id: MethodId;
    benchmark_id: string;
    outcome_selected: boolean;
  };
}

export interface CasesData {
  status: "ok" | "empty";
  reason?: string;
  retrospective_note?: string;
  rows: CaseItem[];
}

export interface ExperimentRow {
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

export interface ExperimentsData {
  status: "ok" | "empty";
  reason?: string;
  total_rows: number;
  returned_rows: number;
  limit: number;
  next_cursor: string | null;
  selection_summary: {
    status: string;
    decision_date: string;
    best_trained: TrainedMethodId;
    best_benchmark: BenchmarkMethodId;
    chosen_cv: Record<string, {
      eligible_mean_maes: Record<string, number>;
      excluded: Record<string, string[]>;
      min_mean_fold_mae: number;
      threshold_1pct: number;
      winner: string;
      within_1pct: string[];
    }>;
    declared_final_test_controls: Record<string, unknown>;
    eligibility_and_exclusions: Record<string, unknown>;
    frozen_selection_sha256: string;
  };
  model_bundles: Record<TrainedMethodId, ModelBundleMetadata>;
  rows: ExperimentRow[];
}

// --- Data Engineering & Feature Dictionary ---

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

export interface DocumentedAggregateRow {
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
  wx_temp_c: number | null;
  wx_apparent_c: number | null;
  wx_rh_pct: number | null;
  wx_wind_ms: number | null;
  wx_precip_mm: number | null;
  wx_utc_candidate: string;
  clock_status: string;
  wx_match_status: string;
  aggregate_note: string;
}

export interface EngineeringData {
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
  documented_aggregate?: DocumentedAggregateRow;
}

export interface FeatureGroupAvailability {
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

export interface FeatureRecord {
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
  availability: FeatureGroupAvailability;
  screening_by_fold: Array<{
    fold_id: string;
    n_fit: number;
    missing_n: number;
    constant: boolean;
    redundant_with: string | null;
    proposed_action: string;
    reason: string;
  }>;
  used_in_finalists: TrainedMethodId[];
  model_dispositions: Array<{
    method_id: TrainedMethodId;
    config_id: string;
    stage: string;
    chosen: boolean | null;
    reason: string;
  }>;
}

export interface FeaturesData {
  status: "ok" | "empty";
  reason?: string;
  total_rows: number;
  returned_rows: number;
  limit: number;
  next_cursor: string | null;
  group_availability_summary: FeatureGroupAvailability[];
  rows: FeatureRecord[];
}

// --- Standard Mode Campaign Planner & 180-Day Strategy Comparison ---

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

export interface PlannerDayData {
  origin: string;
  phase: Phase;
  fold_id: string;
  method_id: "xgboost";
  config_id: string;
  fit_id: string;
  unit: string;
  revealed: false;
  points: BlindForecastPoint[];
  past_week_history: HistoryPoint[];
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

export type PlannerStrategiesData =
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
