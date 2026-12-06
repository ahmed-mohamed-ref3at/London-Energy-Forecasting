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

export interface HealthData {
  status: string;
  mode: "fixture" | "analytics" | "release";
  release: string;
  synthetic: boolean;
  analytics_ready?: boolean;
  forecast_ready?: boolean;
}

export interface MetaData {
  product_title: string;
  header_label: string;
  target: string;
  unit: string;
  population_note: string;
  protocol_version?: string;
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
  model_ids: string[];
  benchmark_ids: string[];
  available_origins: string[];
  sources: Array<{ label: string; url: string }>;
}

export interface MethodsData {
  target: string;
  target_definition?: string;
  unit: string;
  population_note: string;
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
  documentation_paths?: Record<string, string>;
  sources: Array<{ label: string; url: string }>;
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
