import fs from "node:fs";
import path from "node:path";
import { parquetReadObjects } from "hyparquet";
import { ProtocolSummary } from "./types.js";
import { XAI_ABSOLUTE_TOLERANCES } from "./loader.js";

export interface ProfileRow {
  view: "profile";
  period: string;
  season: string;
  day_type: string;
  weekday: string;
  hour_bin: string;
  measure: string;
  stat: string;
  value: number | null;
  n_hours: number;
  n_days: number;
  unit: string;
  sparse_cell: boolean;
}

export interface DayRow {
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

export interface CoverageRow {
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

export interface WeatherBinRow {
  view: "weather_bins";
  period: string;
  season: string;
  day_type: string;
  time_band: string;
  hour_bin: string;
  field: string;
  bin: string;
  adjustment: string;
  stat: string;
  value: number | null;
  n_hours: number;
  n_days: number;
  n_missing: number;
  unit: string;
  sparse_cell: boolean;
}

export interface WeatherAssocRow {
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

export interface RecurrenceRow {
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

export interface AcfRow {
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

export interface WeekdayHeatmapRow {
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

export interface CoverageDetailRow {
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

export interface RealAnalyticsTables {
  profiles: ProfileRow[];
  days: DayRow[];
  coverage: CoverageRow[];
  coverage_details: CoverageDetailRow[];
  weather_bins: WeatherBinRow[];
  weather_assoc: WeatherAssocRow[];
  recurrence: RecurrenceRow[];
  acf: AcfRow[];
  heatmap: WeekdayHeatmapRow[];
}

export interface RealAnalyticsStore {
  mode: "analytics";
  release: string;
  synthetic: false;
  tables: RealAnalyticsTables;
  protocol: ProtocolSummary | null;
  meta: Record<string, unknown>;
  methods: Record<string, unknown>;
}

export interface LoadAnalyticsResult {
  store: RealAnalyticsStore | null;
  error?: string;
}

export interface LoadAnalyticsOptions {
  analyticsDir: string;
  protocolPath?: string;
  weatherDocPath?: string;
  release?: string;
}

export const SPARSE_CELL_THRESHOLD = 30;

function parseCsvLine(line: string): string[] {
  if (!line.includes('"')) {
    return line.split(",");
  }
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseCsvRecords(filePath: string, expectedHeaders: ReadonlyArray<string>): Array<Record<string, string>> {
  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) {
    throw new Error(`CSV file is empty: ${filePath}`);
  }
  const headers = parseCsvLine(lines[0]);
  if (
    headers.length !== expectedHeaders.length ||
    !expectedHeaders.every((h, idx) => headers[idx] === h)
  ) {
    throw new Error(
      `Unexpected CSV headers in ${path.basename(filePath)}: got [${headers.join(", ")}], expected [${expectedHeaders.join(", ")}].`
    );
  }
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length !== headers.length) {
      throw new Error(`Malformed CSV row ${i + 1} in ${path.basename(filePath)}: expected ${headers.length} columns, got ${cols.length}.`);
    }
    const rec: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      rec[headers[j]] = cols[j];
    }
    rows.push(rec);
  }
  return rows;
}

function parseNullableFloat(raw: string, field: string, context: string): number | null {
  if (raw === "" || raw.toLowerCase() === "nan" || raw.toLowerCase() === "null") {
    return null;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid float for ${field} in ${context}: '${raw}'.`);
  }
  return n;
}

function parseNonNegInt(raw: string, field: string, context: string): number {
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error(`Invalid nonnegative integer for ${field} in ${context}: '${raw}'.`);
  }
  return n;
}

function toNullableFinite(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function formatParquetDate(val: unknown): string {
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val)) {
    return val.slice(0, 10);
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    return new Date(val * 86_400_000).toISOString().slice(0, 10);
  }
  throw new Error(`Invalid parquet date value: ${String(val)}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildAuthenticMeta(days: DayRow[], protocol: ProtocolSummary | null): Record<string, unknown> {
  const completeDays = days.filter((d) => d.is_complete_day).length;
  return {
    product_title: "Hindcast London · Energy Analytics & Explainable Forecasting Platform",
    header_label: "Historical London trial · Nov 2011–Feb 2014",
    target: protocol?.target ?? "avg_kwh_per_complete_home",
    unit: protocol?.unit ?? "kWh per complete home-hour",
    population_note:
      "Aggregate mean across participating London trial households with two valid half-hour readings in the recorded hour (homes_complete). Not a London-wide city grid demand estimate.",
    historical_range: {
      start: "2011-11-23T09:00:00",
      end: "2014-02-28T00:00:00"
    },
    evidence_counts: {
      audited_raw_half_hour_rows: 167932474,
      valid_readings_in_diagnostics: 167811461,
      valid_households_in_diagnostics: 5561,
      canonical_hourly_rows: 19864,
      defined_hourly_labels: 19863,
      total_calendar_days: days.length,
      complete_24h_days: completeDays
    },
    clock: {
      recorded_clock: "timezone-naive recorded meter clock (YYYY-MM-DDTHH:MM:SS)",
      clock_status: "assumed_gmt",
      physical_utc_note:
        "No separate authoritative meter-clock metadata accompanies BASE; recorded timestamps are mapped as assumed_gmt and not certified as physically verified UTC."
    },
    weather: {
      provider: "Open-Meteo Historical Weather API (ERA5)",
      attribution:
        "Weather data by Open-Meteo.com (CC-BY-4.0), derived from Copernicus Climate Change Service (C3S) ERA5 reanalysis.",
      grid_proxy: {
        requested_lat: 51.5074,
        requested_lon: -0.1278,
        returned_lat: 51.5,
        returned_lon: -0.25,
        elevation_m: 16.0
      },
      predictive_status: "blocked_unverified_release",
      predictive_note:
        "All five realized weather fields are retained for retrospective EDA (Y4) and post-reveal context only; predictive weather features are blocked because historical as-issued release/receipt timestamps cannot be substantiated."
    },
    exposure_note:
      protocol?.exposure ??
      "The final historical test period [2013-09-01T00:00:00, 2014-02-28T00:00:00) was previously exposed in V1. It is not a genuinely unseen test set.",
    reveal_policy:
      protocol?.reveal_rule ??
      "Do not expose forecast-day actuals, realized weather or observed home counts before reveal.",
    model_ids: ["arima", "sarimax", "ridge", "xgboost"],
    benchmark_ids: ["yesterday", "weekly", "four_week"],
    available_origins: [],
    sources: [
      {
        label: "SmartMeter Energy Consumption Data in London Households",
        url: "https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d"
      },
      {
        label: "Open-Meteo Historical Weather API",
        url: "https://open-meteo.com/en/docs/historical-weather-api"
      },
      {
        label: "Open-Meteo Attribution (CC-BY-4.0)",
        url: "https://open-meteo.com/en/licence"
      }
    ]
  };
}

function buildAuthenticMethods(
  meta: Record<string, unknown>,
  protocol: ProtocolSummary | null
): Record<string, unknown> {
  return {
    target: protocol?.target ?? "avg_kwh_per_complete_home",
    target_definition: "energy_kwh_complete_homes / homes_complete; null when homes_complete is zero",
    unit: protocol?.unit ?? "kWh per complete home-hour",
    population_note: meta.population_note,
    clock: meta.clock,
    weather: meta.weather,
    weather_alignment: {
      instantaneous_fields: ["wx_temp_c", "wx_apparent_c", "wx_rh_pct", "wx_wind_ms"],
      instantaneous_rule: "Matched at UTC timestamp u = hour_start under assumed_gmt.",
      precipitation_field: "wx_precip_mm",
      precipitation_rule:
        "Open-Meteo precipitation covers the preceding hour; energy hour [u, u+1h) is matched to Open-Meteo timestamp u + 1h.",
      missing_weather_cells: 0,
      bst_sensitivity_note:
        "JJA (n = 4,416) -1h BST shift moves calendar-residual temperature Spearman from -0.5882 to -0.5997 and humidity from +0.6119 to +0.6147."
    },
    frozen_f1_cutpoints: {
      fit_window: ["2012-07-01T00:00:00", "2013-02-01T00:00:00"],
      n_hours: 5160,
      homes_complete: { q25: 4758.0, q50: 5262.5, q75: 5512.0, unit: "homes" },
      wx_rh_pct: { q25: 78.0, q50: 87.0, q75: 93.0, unit: "%" },
      wx_wind_ms: { q25: 2.66, q50: 3.89, q75: 5.13, unit: "m/s" },
      wx_temp_c: { bin_width: 5, closure: "left-closed [a, a+5)", unit: "°C" },
      wx_apparent_c: { bin_width: 5, closure: "left-closed [a, a+5)", unit: "°C" },
      wx_precip_mm: { dry: "== 0.0", wet: "> 0.0", missing: "NaN (never coerced to 0)", unit: "mm" }
    },
    feature_exclusions: [
      {
        feature_group: "predictive_weather",
        columns: ["wx_hist_temp_mean_c", "wx_hist_cold_c", "wx_hist_temp_evening"],
        reason:
          "Blocked under mandatory fallback: ERA5 reanalysis lacks verified historical as-issued release/receipt timestamps before the conservative midnight issue cutoff."
      },
      {
        feature_group: "target_day_leakage",
        columns: ["target_day_y_true", "target_day_realized_weather", "target_day_homes_complete"],
        reason: "Strictly forbidden before reveal; excluded from issue-time features and unrevealed API payloads."
      }
    ],
    sparse_cell_threshold: SPARSE_CELL_THRESHOLD,
    exposure_note: meta.exposure_note,
    reveal_policy: meta.reveal_policy,
    windows: protocol
      ? {
          train_start: protocol.train_start,
          train_end_exclusive: protocol.train_end_exclusive,
          cv_windows: protocol.cv_windows,
          validation_window: protocol.validation_window,
          test_window: protocol.test_window
        }
      : null,
    xai_tolerances: protocol?.tolerance?.xai_absolute ?? XAI_ABSOLUTE_TOLERANCES,
    documentation_paths: {
      readme: "README.md",
      legacy_index: "v2/legacy/README.md",
      data_prep: "v2/data_prep/README.md",
      weather_report: "v2/docs/weather.md",
      analytics_readme: "v2/analytics/README.md",
      protocol: "v2/config/protocol.json"
    },
    sources: meta.sources
  };
}

export async function loadRealAnalyticsStore(options: LoadAnalyticsOptions): Promise<LoadAnalyticsResult> {
  const { analyticsDir, protocolPath, release = "j3-analytics-y3-y4" } = options;
  const requiredFiles = [
    "profiles.csv",
    "coverage.csv",
    "coverage_details.csv",
    "weather_bins.csv",
    "weather_assoc.csv",
    "recurrence.csv",
    "acf.csv",
    "weekday_heatmap.csv",
    "days.parquet"
  ];

  for (const fname of requiredFiles) {
    const full = path.join(analyticsDir, fname);
    if (!fs.existsSync(full)) {
      return {
        store: null,
        error: `Required analytical artifact not found: ${full}`
      };
    }
  }

  let protocol: ProtocolSummary | null = null;
  if (protocolPath && fs.existsSync(protocolPath)) {
    try {
      const candidate: unknown = JSON.parse(fs.readFileSync(protocolPath, "utf-8"));
      if (!isPlainObject(candidate) || !isPlainObject(candidate.tolerance)) {
        return { store: null, error: "Present protocol is missing its tolerance configuration." };
      }
      const map = candidate.tolerance.xai_absolute;
      if (
        !isPlainObject(map) ||
        Object.keys(map).length !== Object.keys(XAI_ABSOLUTE_TOLERANCES).length ||
        !Object.entries(XAI_ABSOLUTE_TOLERANCES).every(([method, value]) => map[method] === value)
      ) {
        return { store: null, error: "Protocol tolerance.xai_absolute must match the four approved model thresholds." };
      }
      protocol = candidate as unknown as ProtocolSummary;
    } catch {
      return { store: null, error: "Failed to read or parse the supplied protocol file." };
    }
  }

  try {
    const profileRaw = parseCsvRecords(path.join(analyticsDir, "profiles.csv"), [
      "period",
      "season",
      "day_type",
      "weekday",
      "hour_bin",
      "measure",
      "stat",
      "value",
      "n_hours",
      "n_days",
      "unit"
    ]);
    const profiles: ProfileRow[] = profileRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `profiles.csv[${idx}]`);
      return {
        view: "profile",
        period: r.period,
        season: r.season,
        day_type: r.day_type,
        weekday: r.weekday,
        hour_bin: r.hour_bin,
        measure: r.measure,
        stat: r.stat,
        value: parseNullableFloat(r.value, "value", `profiles.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `profiles.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const coverageRaw = parseCsvRecords(path.join(analyticsDir, "coverage.csv"), [
      "period",
      "count_band",
      "stat",
      "value",
      "n_hours",
      "n_days",
      "unit"
    ]);
    const coverage: CoverageRow[] = coverageRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `coverage.csv[${idx}]`);
      return {
        view: "coverage",
        period: r.period,
        count_band: r.count_band,
        stat: r.stat,
        value: parseNullableFloat(r.value, "value", `coverage.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `coverage.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const binsRaw = parseCsvRecords(path.join(analyticsDir, "weather_bins.csv"), [
      "period",
      "season",
      "day_type",
      "time_band",
      "hour_bin",
      "field",
      "bin",
      "adjustment",
      "stat",
      "value",
      "n_hours",
      "n_days",
      "n_missing",
      "unit"
    ]);
    const weather_bins: WeatherBinRow[] = binsRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `weather_bins.csv[${idx}]`);
      return {
        view: "weather_bins",
        period: r.period,
        season: r.season,
        day_type: r.day_type,
        time_band: r.time_band,
        hour_bin: r.hour_bin,
        field: r.field,
        bin: r.bin,
        adjustment: r.adjustment,
        stat: r.stat,
        value: parseNullableFloat(r.value, "value", `weather_bins.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `weather_bins.csv[${idx}]`),
        n_missing: parseNonNegInt(r.n_missing, "n_missing", `weather_bins.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const assocRaw = parseCsvRecords(path.join(analyticsDir, "weather_assoc.csv"), [
      "period",
      "season",
      "day_type",
      "time_band",
      "hour_bin",
      "field",
      "adjustment",
      "stat",
      "value",
      "n_hours",
      "n_days",
      "n_missing",
      "unit"
    ]);
    const weather_assoc: WeatherAssocRow[] = assocRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `weather_assoc.csv[${idx}]`);
      return {
        view: "weather_assoc",
        period: r.period,
        season: r.season,
        day_type: r.day_type,
        time_band: r.time_band,
        hour_bin: r.hour_bin,
        field: r.field,
        adjustment: r.adjustment,
        stat: r.stat,
        value: parseNullableFloat(r.value, "value", `weather_assoc.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `weather_assoc.csv[${idx}]`),
        n_missing: parseNonNegInt(r.n_missing, "n_missing", `weather_assoc.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const recurRaw = parseCsvRecords(path.join(analyticsDir, "recurrence.csv"), [
      "period",
      "season",
      "day_type",
      "lag_hours",
      "measure",
      "stat",
      "value",
      "n_hours",
      "n_days",
      "unit"
    ]);
    const recurrence: RecurrenceRow[] = recurRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `recurrence.csv[${idx}]`);
      return {
        view: "recurrence",
        period: r.period,
        season: r.season,
        day_type: r.day_type,
        lag_hours: parseNonNegInt(r.lag_hours, "lag_hours", `recurrence.csv[${idx}]`),
        measure: r.measure,
        stat: r.stat,
        value: parseNullableFloat(r.value, "value", `recurrence.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `recurrence.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const daysBuf = fs.readFileSync(path.join(analyticsDir, "days.parquet"));
    const ab = daysBuf.buffer.slice(daysBuf.byteOffset, daysBuf.byteOffset + daysBuf.byteLength);
    const daysRaw = (await parquetReadObjects({ file: ab })) as Array<Record<string, unknown>>;
    const days: DayRow[] = daysRaw.map((r) => {
      const nHours = Number(r.n_hours);
      if (!Number.isSafeInteger(nHours) || nHours < 0 || nHours > 24) {
        throw new Error(`Invalid n_hours in days.parquet: ${String(r.n_hours)}`);
      }
      return {
        view: "days",
        date: formatParquetDate(r.date),
        daily_panel_sum: toNullableFinite(r.daily_panel_sum),
        peak_hour: r.peak_hour === null || r.peak_hour === undefined ? null : Number(r.peak_hour),
        peak_level: toNullableFinite(r.peak_level),
        evening_mean: toNullableFinite(r.evening_mean),
        offpeak_mean: toNullableFinite(r.offpeak_mean),
        n_hours: nHours,
        is_complete_day: nHours === 24,
        unit: "kWh per complete home-hour"
      };
    });

    const acfRaw = parseCsvRecords(path.join(analyticsDir, "acf.csv"), [
      "period",
      "series",
      "lag_hours",
      "acf",
      "ci95_bound",
      "n_hours",
      "n_days",
      "unit"
    ]);
    const acf: AcfRow[] = acfRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `acf.csv[${idx}]`);
      if (r.series !== "raw" && r.series !== "diff24") {
        throw new Error(`Invalid series '${r.series}' in acf.csv[${idx}].`);
      }
      return {
        view: "acf",
        period: r.period,
        series: r.series,
        lag_hours: parseNonNegInt(r.lag_hours, "lag_hours", `acf.csv[${idx}]`),
        acf: parseNullableFloat(r.acf, "acf", `acf.csv[${idx}]`),
        ci95_bound: parseNullableFloat(r.ci95_bound, "ci95_bound", `acf.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `acf.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const heatmapRaw = parseCsvRecords(path.join(analyticsDir, "weekday_heatmap.csv"), [
      "period",
      "season",
      "weekday",
      "day_index",
      "hour_bin",
      "median",
      "q25",
      "q75",
      "iqr",
      "mean",
      "n_hours",
      "n_days",
      "unit"
    ]);
    const heatmap: WeekdayHeatmapRow[] = heatmapRaw.map((r, idx) => {
      const nHours = parseNonNegInt(r.n_hours, "n_hours", `weekday_heatmap.csv[${idx}]`);
      return {
        view: "heatmap",
        period: r.period,
        season: r.season,
        weekday: r.weekday,
        day_index: parseNonNegInt(r.day_index, "day_index", `weekday_heatmap.csv[${idx}]`),
        hour_bin: r.hour_bin,
        median: parseNullableFloat(r.median, "median", `weekday_heatmap.csv[${idx}]`),
        q25: parseNullableFloat(r.q25, "q25", `weekday_heatmap.csv[${idx}]`),
        q75: parseNullableFloat(r.q75, "q75", `weekday_heatmap.csv[${idx}]`),
        iqr: parseNullableFloat(r.iqr, "iqr", `weekday_heatmap.csv[${idx}]`),
        mean: parseNullableFloat(r.mean, "mean", `weekday_heatmap.csv[${idx}]`),
        n_hours: nHours,
        n_days: parseNonNegInt(r.n_days, "n_days", `weekday_heatmap.csv[${idx}]`),
        unit: r.unit,
        sparse_cell: nHours < SPARSE_CELL_THRESHOLD
      };
    });

    const covDetRaw = parseCsvRecords(path.join(analyticsDir, "coverage_details.csv"), [
      "period",
      "grid_hours",
      "valid_y_hours",
      "null_y_hours",
      "n_days",
      "median_homes_reporting",
      "median_homes_complete",
      "min_homes_complete",
      "max_homes_complete",
      "median_incomplete_homes",
      "hours_with_incomplete_homes",
      "sum_readings_observed",
      "sum_readings_expected",
      "missing_readings_in_span",
      "pooled_coverage_pct",
      "median_y",
      "q25_y",
      "q75_y"
    ]);
    const coverage_details: CoverageDetailRow[] = covDetRaw.map((r, idx) => {
      const gridHours = parseNonNegInt(r.grid_hours, "grid_hours", `coverage_details.csv[${idx}]`);
      return {
        view: "coverage_details",
        period: r.period,
        grid_hours: gridHours,
        valid_y_hours: parseNonNegInt(r.valid_y_hours, "valid_y_hours", `coverage_details.csv[${idx}]`),
        null_y_hours: parseNonNegInt(r.null_y_hours, "null_y_hours", `coverage_details.csv[${idx}]`),
        n_days: parseNonNegInt(r.n_days, "n_days", `coverage_details.csv[${idx}]`),
        median_homes_reporting: parseNullableFloat(
          r.median_homes_reporting,
          "median_homes_reporting",
          `coverage_details.csv[${idx}]`
        ),
        median_homes_complete: parseNullableFloat(
          r.median_homes_complete,
          "median_homes_complete",
          `coverage_details.csv[${idx}]`
        ),
        min_homes_complete: parseNonNegInt(r.min_homes_complete, "min_homes_complete", `coverage_details.csv[${idx}]`),
        max_homes_complete: parseNonNegInt(r.max_homes_complete, "max_homes_complete", `coverage_details.csv[${idx}]`),
        median_incomplete_homes: parseNullableFloat(
          r.median_incomplete_homes,
          "median_incomplete_homes",
          `coverage_details.csv[${idx}]`
        ),
        hours_with_incomplete_homes: parseNonNegInt(
          r.hours_with_incomplete_homes,
          "hours_with_incomplete_homes",
          `coverage_details.csv[${idx}]`
        ),
        sum_readings_observed: parseNonNegInt(
          r.sum_readings_observed,
          "sum_readings_observed",
          `coverage_details.csv[${idx}]`
        ),
        sum_readings_expected: parseNonNegInt(
          r.sum_readings_expected,
          "sum_readings_expected",
          `coverage_details.csv[${idx}]`
        ),
        missing_readings_in_span: parseNonNegInt(
          r.missing_readings_in_span,
          "missing_readings_in_span",
          `coverage_details.csv[${idx}]`
        ),
        pooled_coverage_pct: parseNullableFloat(
          r.pooled_coverage_pct,
          "pooled_coverage_pct",
          `coverage_details.csv[${idx}]`
        ),
        median_y: parseNullableFloat(r.median_y, "median_y", `coverage_details.csv[${idx}]`),
        q25_y: parseNullableFloat(r.q25_y, "q25_y", `coverage_details.csv[${idx}]`),
        q75_y: parseNullableFloat(r.q75_y, "q75_y", `coverage_details.csv[${idx}]`),
        sparse_cell: gridHours < SPARSE_CELL_THRESHOLD
      };
    });

    const meta = buildAuthenticMeta(days, protocol);
    const methods = buildAuthenticMethods(meta, protocol);

    return {
      store: {
        mode: "analytics",
        release,
        synthetic: false,
        tables: {
          profiles,
          days,
          coverage,
          coverage_details,
          weather_bins,
          weather_assoc,
          recurrence,
          acf,
          heatmap
        },
        protocol,
        meta,
        methods
      }
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      store: null,
      error: `Failed to load real analytical tables: ${message}`
    };
  }
}

export function resolveDefaultAnalyticsDir(cwd: string): string {
  const candidates = [
    path.resolve(cwd, "../../analytics"),
    path.resolve(cwd, "v2/analytics")
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
}
