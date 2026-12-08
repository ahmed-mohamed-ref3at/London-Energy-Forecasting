import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parquetReadObjects } from "hyparquet";
import { loadRealAnalyticsStore } from "./analyticsLoader.js";
import { XAI_ABSOLUTE_TOLERANCES } from "./loader.js";
import {
  BaseHourlyRow,
  BenchmarkMethodId,
  CaseRow,
  CompactLocalXaiEntry,
  ConsumerManifest,
  EngineeringOverview,
  EnrichedFeatureRecord,
  EnrichHourlyRow,
  ExperimentRecord,
  FeatureGroupAvailabilitySummary,
  FeatureScreeningFoldRow,
  FitLedgerRow,
  GlobalXaiRow,
  GovernanceGate,
  HistoryPoint,
  LoadReleaseResult,
  LocalXaiComponentTemplate,
  ManifestArtifactEntry,
  MethodId,
  MetricLedgerRow,
  ModelFeatureDispositionRow,
  ModelMetadataSummary,
  OriginCatalogEntry,
  Phase,
  PostRevealContext,
  PredRow,
  ProtocolSummary,
  ReleaseStore,
  ReleaseSubsystemStatus,
  Role,
  ScoreRow,
  TrainedMethodId
} from "./types.js";
import {
  addHoursToRecordedTimestamp,
  ALL_METHODS,
  BENCHMARK_METHODS,
  CASE_REASONS,
  FOLD_IDS,
  isMidnightRecordedTimestamp,
  isRecordedTimestamp,
  parseRecordedTimestampUtcMs,
  PHASES,
  ROLES,
  SCO_METRICS,
  SCO_SLICES,
  TRAINED_METHODS
} from "./validators.js";

export interface LoadReleaseOptions {
  repoRoot: string;
  manifestPath?: string;
  logger?: (event: Record<string, unknown>) => void;
}

const TARGET_RATIO_ATOL = 1e-10;
const ACTUAL_AGREEMENT_ATOL = 1e-10;

const EXPECTED_EXPLANATION_METHODS: Record<TrainedMethodId, string> = {
  arima: "last_innovation",
  sarimax: "reference_exog",
  ridge: "linear_centered",
  xgboost: "tree_contrib"
};

const PHASE_ORDER: Record<Phase, number> = {
  cv: 0,
  validation: 1,
  test: 2
};

const VALID_CLOCK_STATUS = new Set(["verified_utc", "verified_local", "assumed_gmt", "ambiguous"]);
const VALID_WX_MATCH_STATUS = new Set(["full", "partial", "missing", "ambiguous"]);

export function resolveDefaultRepoRoot(cwd: string): string {
  const candidates = [
    path.resolve(cwd, "../../.."),
    path.resolve(cwd, "."),
    path.resolve(cwd, ".."),
    path.resolve(cwd, "../..")
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "v2/docs/consumer_artifact_manifest.json"))) {
      return dir;
    }
  }
  return candidates[0];
}

export function buildFullForecastKey(key: {
  method_id: string;
  config_id: string;
  fit_id: string;
  phase: string;
  fold_id: string;
  origin: string;
  target_ts: string;
  h: number;
}): string {
  return JSON.stringify([
    key.method_id,
    key.config_id,
    key.fit_id,
    key.phase,
    key.fold_id,
    key.origin,
    key.target_ts,
    key.h
  ]);
}

function defaultLogger(event: Record<string, unknown>): void {
  if ((process.env.LOG_LEVEL ?? "").toLowerCase() === "silent") {
    return;
  }
  const line = JSON.stringify({ ts: new Date().toISOString(), ...event });
  if (event.level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function resolveAllowlistedPath(repoRoot: string, relPath: string): string | null {
  if (
    typeof relPath !== "string" ||
    relPath.length === 0 ||
    relPath.includes("\0") ||
    relPath.includes("\\") ||
    path.isAbsolute(relPath) ||
    relPath.startsWith("/")
  ) {
    return null;
  }
  const segments = relPath.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) {
    return null;
  }
  const rootResolved = path.resolve(repoRoot);
  const full = path.resolve(rootResolved, relPath);
  const relativeCheck = path.relative(rootResolved, full);
  if (relativeCheck.startsWith("..") || path.isAbsolute(relativeCheck)) {
    return null;
  }
  return full;
}

function formatParquetTimestamp(val: unknown): string | null {
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return val.toISOString().slice(0, 19);
  }
  if (typeof val === "string") {
    if (parseRecordedTimestampUtcMs(val) !== null) return val;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(val)) {
      const normalized = val.replace(" ", "T");
      return parseRecordedTimestampUtcMs(normalized) !== null ? normalized : null;
    }
    return null;
  }
  return null;
}

function formatOptionalParquetTimestamp(val: unknown): string | null {
  if (val === null || val === undefined || val === "") {
    return null;
  }
  return formatParquetTimestamp(val);
}

function formatOptionalUtcString(val: unknown): string | null {
  if (val === null || val === undefined || val === "") {
    return null;
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === "string") {
    return val.trim().length > 0 ? val : null;
  }
  return null;
}

function toSafeNonNegInt(val: unknown, field: string, ctx: string): number {
  if (typeof val === "bigint") {
    const n = Number(val);
    if (!Number.isSafeInteger(n) || n < 0) {
      throw new Error(`Invalid nonnegative bigint for ${field} in ${ctx}`);
    }
    return n;
  }
  if (typeof val === "number" && Number.isSafeInteger(val) && val >= 0) {
    return val;
  }
  if (typeof val === "string" && /^\d+$/.test(val.trim())) {
    const n = Number(val.trim());
    if (Number.isSafeInteger(n) && n >= 0) return n;
  }
  throw new Error(`Invalid nonnegative integer for ${field} in ${ctx}: ${String(val)}`);
}

function toFiniteFloat(val: unknown, field: string, ctx: string): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim().length > 0) {
    const n = Number(val.trim());
    if (Number.isFinite(n)) return n;
  }
  throw new Error(`Non-finite float for ${field} in ${ctx}: ${String(val)}`);
}

function toNullableFiniteFloat(val: unknown, field: string, ctx: string): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") {
    if (Number.isNaN(val)) return null;
    if (!Number.isFinite(val)) throw new Error(`Infinite float for ${field} in ${ctx}`);
    return val;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed === "" || trimmed.toLowerCase() === "nan" || trimmed.toLowerCase() === "null") {
      return null;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n)) {
      throw new Error(`Invalid float for ${field} in ${ctx}: '${trimmed}'`);
    }
    return n;
  }
  throw new Error(`Unexpected float type for ${field} in ${ctx}`);
}

function parseBoolCell(raw: string, field: string, ctx: string): boolean {
  const low = raw.trim().toLowerCase();
  if (low === "true" || low === "1") return true;
  if (low === "false" || low === "0") return false;
  throw new Error(`Invalid boolean for ${field} in ${ctx}: '${raw}'`);
}

function parseOptionalBoolCell(raw: string, field: string, ctx: string): boolean | null {
  const low = raw.trim().toLowerCase();
  if (low === "" || low === "null" || low === "none" || low === "nan") return null;
  if (low === "true" || low === "1") return true;
  if (low === "false" || low === "0") return false;
  throw new Error(`Invalid optional boolean for ${field} in ${ctx}: '${raw}'`);
}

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

function parseCsvFile(filePath: string, expectedHeaders: ReadonlyArray<string>): Array<Record<string, string>> {
  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) {
    throw new Error(`Empty CSV file: ${path.basename(filePath)}`);
  }
  const headers = parseCsvLine(lines[0]);
  if (
    headers.length !== expectedHeaders.length ||
    !expectedHeaders.every((h, idx) => headers[idx] === h)
  ) {
    throw new Error(
      `Header mismatch in ${path.basename(filePath)}: got [${headers.join(",")}], expected [${expectedHeaders.join(",")}]`
    );
  }
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length !== headers.length) {
      throw new Error(`Malformed CSV row ${i + 1} in ${path.basename(filePath)}`);
    }
    const rec: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      rec[headers[j]] = cols[j];
    }
    rows.push(rec);
  }
  return rows;
}

async function readParquetFile(filePath: string): Promise<Array<Record<string, unknown>>> {
  const buf = fs.readFileSync(filePath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return (await parquetReadObjects({ file: ab })) as Array<Record<string, unknown>>;
}

function parseGovernanceGatesFromAcceptanceMd(markdown: string): GovernanceGate[] {
  const gates: GovernanceGate[] = [];
  const lines = markdown.split(/\r?\n/);
  let inTable = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\|\s*Checkpoint\s*\|\s*Responsibility\s*\|\s*Status\s*\|$/i.test(trimmed)) {
      inTable = true;
      continue;
    }
    if (inTable) {
      if (!trimmed.startsWith("|")) {
        break;
      }
      if (/^\|[-\s|]+\|$/.test(trimmed)) {
        continue;
      }
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      if (cells.length === 3 && cells[0].length > 0) {
        gates.push({
          checkpoint: cells[0],
          responsibility: cells[1],
          status: cells[2]
        });
      }
    }
  }
  return gates;
}

function buildEngineeringOverview(
  analyticsCoverageDetails: Array<Record<string, unknown>>,
  totalDays: number,
  completeDays: number
): EngineeringOverview {
  return {
    target_definition:
      "avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete (kWh per complete home-hour). A household contributes in an hour if and only if both half-hour readings are valid; zero qualifying homes yields null (never imputed).",
    construction_illustration: {
      illustrative: true,
      note: "Educational illustration of the complete-home aggregation rule (not raw household telemetry).",
      example_hour: "Illustrative hour [HH:00, HH+1:00)",
      households: [
        {
          label: "Home A (complete)",
          readings_in_hour: [0.2, 0.3],
          included_in_complete_home_target: true,
          reason: "Both half-hour readings valid -> contributes 0.50 kWh to numerator and +1 to homes_complete."
        },
        {
          label: "Home B (incomplete)",
          readings_in_hour: [0.25],
          included_in_complete_home_target: false,
          reason: "Only 1 of 2 half-hour readings present -> excluded from both numerator and denominator."
        }
      ],
      numerator_kwh: 0.5,
      denominator_complete_homes: 1,
      resulting_avg_kwh_per_complete_home: 0.5
    },
    stages: [
      {
        stage: "raw",
        label: "Raw Half-Hour Smart Meter CSVs",
        grain: "Half-hour household reading (LCLid × recorded half-hour timestamp)",
        inputs: ["168 raw London smart-meter CSV blocks (external source archive)"],
        outputs: ["Audited raw inventory (167,932,474 half-hour rows across 168 files)"],
        rules: [
          "Audit raw row counts, missing/invalid timestamps, missing/invalid/negative kWh, and household IDs per file.",
          "Retain timezone-naive recorded meter clock without speculative UTC conversion."
        ],
        evidence: ["scripts/01_raw_audit_batched.py", "v2/docs/assets.md"],
        availability: "unavailable_private",
        scripts: ["scripts/01_raw_audit_batched.py", "scripts/02_global_duplicate_audit.py"],
        documented_counts: {
          raw_files: 168,
          audited_raw_half_hour_rows: 167932474
        }
      },
      {
        stage: "bronze",
        label: "Bronze Typed Ingestion",
        grain: "Half-hour household reading (typed Parquet by source file)",
        inputs: ["168 raw smart-meter CSV blocks"],
        outputs: ["168 Bronze Parquet folders (data/bronze/readings_by_file/)"],
        rules: [
          "Preserve exact source row counts with explicit anomaly flag columns.",
          "Zero silent row drops during Bronze landing."
        ],
        evidence: ["scripts/03_bronze_ingestion.py", "scripts/04_bronze_validation.py"],
        availability: "unavailable_private",
        scripts: ["scripts/03_bronze_ingestion.py", "scripts/04_bronze_validation.py"],
        documented_counts: {
          bronze_folders: 168
        }
      },
      {
        stage: "silver",
        label: "Silver Deduplication & Quarantine",
        grain: "Deduplicated valid half-hour household reading",
        inputs: ["Bronze Parquet partitions", "Global duplicate & DST audits"],
        outputs: [
          "Valid deduplicated half-hour readings (167,811,461 valid readings across 5,561 valid households)",
          "Quarantined anomaly rows (private Silver logs)"
        ],
        rules: [
          "Remove 115,453 exact intra-file duplicate keys after verifying 0 conflicting keys and 0 cross-file duplicates.",
          "Quarantine rows with missing household ID, missing/invalid timestamp, missing/invalid kWh, or negative kWh.",
          "Never sum overlapping flag counts as disjoint quarantine totals."
        ],
        evidence: ["scripts/07_full_silver_ingestion.py", "scripts/08_silver_final_validation.py"],
        availability: "unavailable_private",
        scripts: ["scripts/07_full_silver_ingestion.py", "scripts/08_silver_final_validation.py"],
        documented_counts: {
          valid_readings: 167811461,
          valid_households: 5561,
          exact_duplicates_removed: 115453,
          conflicting_keys: 0,
          cross_file_duplicate_keys: 0
        }
      },
      {
        stage: "gold",
        label: "Gold Canonical Hourly Panel (BASE)",
        grain: "Hourly panel aggregate (19,864 contiguous recorded hours)",
        inputs: ["Validated Silver half-hour household readings"],
        outputs: ["Task 2/eda_hourly_history.parquet (19,864 × 18)"],
        rules: [
          "Construct contiguous 1-hour grid from 2011-11-23T09:00:00 to 2014-02-28T00:00:00 (0 gaps).",
          "Compute avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete with 0.0 ratio error.",
          "Preserve terminal boundary null at 2014-02-28T00:00:00 (homes_complete=0, avg_kwh_per_complete_home=null)."
        ],
        evidence: ["Task 2/eda_hourly_history.parquet", "v2/data_prep/README.md"],
        availability: "verified_in_repo",
        scripts: ["scripts/10_gold_hourly_aggregation.py", "v2/data_prep/run_y1_y2_y3.py"],
        documented_counts: {
          canonical_hourly_rows: 19864,
          defined_hourly_labels: 19863,
          terminal_null_hours: 1,
          total_calendar_days: totalDays,
          complete_24h_days: completeDays
        }
      },
      {
        stage: "weather_enrich",
        label: "Retrospective ERA5 Weather Enrichment (ENRICH)",
        grain: "Hourly panel aggregate + Open-Meteo ERA5 weather (19,864 × 26)",
        inputs: ["Task 2/eda_hourly_history.parquet", "v2/data/raw_weather/source_extract.zip"],
        outputs: ["v2/data/derived/energy_weather_hourly.parquet (19,864 × 26)", "v2/docs/weather.md"],
        rules: [
          "Label clock_status='assumed_gmt' (physical UTC unverified); match instantaneous weather at u = hour_start.",
          "Match preceding-hour wx_precip_mm at u + 1h; verify 0 missing weather cells across 19,864 hours.",
          "Block predictive weather under mandatory A3.weather fallback; retain realized weather strictly for retrospective EDA and post-reveal context."
        ],
        evidence: [
          "v2/data/derived/energy_weather_hourly.parquet",
          "v2/data/raw_weather/source_extract.zip",
          "v2/docs/weather.md"
        ],
        availability: "verified_in_repo",
        scripts: ["v2/data_prep/run_y1_y2_y3.py"],
        documented_counts: {
          enriched_hourly_rows: 19864,
          missing_weather_cells: 0
        }
      },
      {
        stage: "feature_serving",
        label: "Issue-Time Modeling Features, Analytics & Frozen Serving Ledgers",
        grain: "Midnight origin × 24 forecast horizons (607 origins / 14,568 model rows; 392 scoring origins)",
        inputs: ["v2/data/derived/energy_weather_hourly.parquet", "v2/config/protocol.json"],
        outputs: [
          "v2/data/derived/model_rows.parquet (14,568 × 25)",
          "v2/data/derived/origins.csv (392 eligible origins)",
          "v2/features/{dictionary,availability,screening}.csv",
          "v2/analytics/* (9 analytical tables)",
          "v2/out/{benchmarks,stat,ml}/* & v2/comparison/{selection.json,scores.csv,cases.csv}"
        ],
        rules: [
          "Enforce strict pre-origin interval-end availability on all 15 active features; 3 predictive weather features remain blocked (100% null, weather_available=false).",
          "Enforce A4.final frozen pretest selection and all 7 P3-03 XAI & prediction integrity safeguards before serving readiness."
        ],
        evidence: [
          "v2/data/derived/model_rows.parquet",
          "v2/data/derived/origins.csv",
          "v2/docs/consumer_artifact_manifest.json",
          "v2/docs/acceptance.md"
        ],
        availability: "verified_in_repo",
        scripts: ["v2/analytics/build_analytics.py", "v2/data_prep/build_features_and_origins.py"],
        documented_counts: {
          model_rows: 14568,
          eligible_scoring_origins: 392,
          active_features: 15,
          blocked_weather_features: 3
        }
      }
    ],
    quality: [
      {
        id: "audited_raw_readings",
        label: "Audited raw half-hour readings",
        value: 167932474,
        unit: "half-hour rows",
        grain: "half-hour × household",
        source: "Documented raw audit (v2/docs/assets.md & Phase 1-3 records)",
        availability: "documented_from_source_audit"
      },
      {
        id: "valid_silver_readings",
        label: "Valid deduplicated half-hour readings",
        value: 167811461,
        unit: "half-hour rows",
        grain: "half-hour × household",
        source: "Documented Silver validation (scripts/07_full_silver_ingestion.py)",
        availability: "documented_from_source_audit"
      },
      {
        id: "valid_households",
        label: "Valid participating trial households",
        value: 5561,
        unit: "households",
        grain: "household",
        source: "Documented household diagnostics (v2/docs/assets.md)",
        availability: "documented_from_source_audit",
        note: "Participating London trial panel, not a London-wide city grid census."
      },
      {
        id: "silver_exact_duplicates",
        label: "Exact intra-file duplicates removed in Silver",
        value: 115453,
        unit: "half-hour rows",
        grain: "half-hour × household",
        source: "scripts/07_full_silver_ingestion.py (0 conflicting keys, 0 cross-file duplicates)",
        availability: "documented_from_source_audit"
      },
      {
        id: "canonical_hourly_grid",
        label: "Canonical hourly panel rows (BASE)",
        value: 19864,
        unit: "hours",
        grain: "hour (2011-11-23T09:00:00..2014-02-28T00:00:00)",
        source: "Task 2/eda_hourly_history.parquet",
        availability: "verified_in_repo"
      },
      {
        id: "defined_hourly_labels",
        label: "Defined hourly target labels (homes_complete > 0)",
        value: 19863,
        unit: "hours",
        grain: "hour",
        source: "Task 2/eda_hourly_history.parquet",
        availability: "verified_in_repo",
        note: "Terminal row 2014-02-28T00:00:00 has homes_complete=0 and preserved null label."
      },
      {
        id: "complete_24h_days",
        label: "Complete 24-hour calendar days",
        value: completeDays,
        unit: "days",
        grain: "calendar day (out of 829 total calendar days)",
        source: "v2/analytics/days.parquet",
        availability: "verified_in_repo",
        note: "Boundary dates 2011-11-23 (15h) and 2014-02-28 (0h) are preserved as incomplete."
      },
      {
        id: "eligible_scoring_origins",
        label: "Eligible midnight scoring origins (CV + Val + Test)",
        value: 392,
        unit: "origins",
        grain: "midnight forecast day (150 CV + 62 validation + 180 test)",
        source: "v2/data/derived/origins.csv",
        availability: "verified_in_repo"
      }
    ],
    silver_quarantine_reasons: [
      {
        code: "duplicate_key",
        flag_column: "extra_key_rows",
        description: "Exact duplicate (household, half-hour timestamp) row removed after confirming zero value conflicts."
      },
      {
        code: "missing_household_id",
        flag_column: "is_missing_household_id",
        description: "Missing or blank household identifier."
      },
      {
        code: "missing_timestamp",
        flag_column: "is_missing_timestamp",
        description: "Missing recorded timestamp."
      },
      {
        code: "invalid_timestamp",
        flag_column: "is_invalid_timestamp",
        description: "Unparseable recorded timestamp."
      },
      {
        code: "missing_kwh",
        flag_column: "is_missing_kwh",
        description: "Missing consumption reading."
      },
      {
        code: "invalid_kwh",
        flag_column: "is_invalid_kwh",
        description: "Non-numeric or non-finite consumption value."
      },
      {
        code: "negative_kwh",
        flag_column: "is_negative_kwh",
        description: "Physically invalid negative energy reading."
      }
    ],
    quarantine_overlap_note:
      "A single malformed raw row may trigger multiple anomaly flags simultaneously; flag counts from scripts/07_full_silver_ingestion.py are never summed as disjoint quarantine totals.",
    unavailable_private_evidence: [
      {
        id: "RAW_HOUSEHOLD_FILES",
        path: "data/raw/ (168 household CSV blocks)",
        status: "unavailable_private",
        reason: "Raw household-level meter files are retained privately outside the public repository."
      },
      {
        id: "AUDIT",
        path: "reports/raw_audit_batched.csv",
        status: "unavailable_private",
        reason: "Per-file raw audit log is retained privately by the custodian (see v2/docs/assets.md)."
      },
      {
        id: "COVERAGE_DIAGNOSTICS",
        path: "v2/legacy/private/household_coverage_diagnostics.csv",
        status: "unavailable_private",
        reason: "Household-level coverage diagnostic file is private and intentionally absent from public serving."
      }
    ],
    coverage_summary: analyticsCoverageDetails.filter((r) =>
      ["all", "train", "cv", "validation", "test"].includes(String(r.period))
    )
  };
}

export async function loadReleaseStore(options: LoadReleaseOptions): Promise<LoadReleaseResult> {
  const logger = options.logger ?? defaultLogger;
  const repoRoot = path.resolve(options.repoRoot);
  const manifestPath = options.manifestPath
    ? path.resolve(options.manifestPath)
    : path.join(repoRoot, "v2/docs/consumer_artifact_manifest.json");

  const subsystems: ReleaseSubsystemStatus = {
    manifest: false,
    analytics: false,
    replay: false,
    xai: false,
    comparison: false,
    cases: false,
    engineering: false,
    features: false,
    experiments: false,
    governance: false
  };

  const fail = (clientMessage: string, internalDetail: string, extra?: Record<string, unknown>): LoadReleaseResult => {
    logger({
      level: "error",
      event: "release_load_failed",
      message: internalDetail,
      subsystems,
      ...(extra ?? {})
    });
    return {
      store: null,
      error: clientMessage,
      subsystems: { ...subsystems }
    };
  };

  // =========================================================================
  // SAFEGUARD 1: Manifest identity, allowlisted paths & full SHA-256 checks
  // =========================================================================
  if (!fs.existsSync(manifestPath)) {
    return fail("Consumer artifact manifest is missing.", `Manifest not found at ${manifestPath}`);
  }

  let manifestRawBuf: Buffer;
  let manifestParsed: unknown;
  try {
    manifestRawBuf = fs.readFileSync(manifestPath);
    manifestParsed = JSON.parse(manifestRawBuf.toString("utf-8")) as unknown;
  } catch (err) {
    return fail(
      "Consumer artifact manifest could not be parsed.",
      `Manifest parse failure: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!isPlainObject(manifestParsed)) {
    return fail("Consumer artifact manifest is malformed.", "Manifest root is not an object.");
  }
  if (manifestParsed.synthetic !== false) {
    return fail(
      "Release mode refuses synthetic or uncertified manifests.",
      `Manifest synthetic=${String(manifestParsed.synthetic)}`
    );
  }
  if (!isNonEmptyString(manifestParsed.release) || !Array.isArray(manifestParsed.artifacts) || manifestParsed.artifacts.length === 0) {
    return fail("Consumer artifact manifest is missing required release metadata.", "Missing release or artifacts array.");
  }

  const manifest = manifestParsed as unknown as ConsumerManifest;
  const manifestSha256 = sha256Buffer(manifestRawBuf);

  const pathById = new Map<string, string>();
  const entryById = new Map<string, ManifestArtifactEntry>();
  const verifiedArtifactDigests = new Map<string, { path: string; sha256: string; size_bytes: number }>();
  const seenPaths = new Set<string>();

  for (let i = 0; i < manifest.artifacts.length; i++) {
    const entry = manifest.artifacts[i] as unknown;
    if (!isPlainObject(entry)) {
      return fail("Consumer artifact manifest contains an invalid entry.", `artifacts[${i}] is not an object`);
    }
    const art = entry as unknown as ManifestArtifactEntry;
    if (
      !isNonEmptyString(art.id) ||
      !isNonEmptyString(art.path) ||
      !isNonEmptyString(art.sha256) ||
      !/^[a-f0-9]{64}$/.test(art.sha256) ||
      !Number.isSafeInteger(art.size_bytes) ||
      art.size_bytes < 0
    ) {
      return fail("Consumer artifact manifest contains invalid artifact metadata.", `Invalid entry metadata at index ${i}`);
    }
    if (entryById.has(art.id) || seenPaths.has(art.path)) {
      return fail("Consumer artifact manifest contains duplicate entries.", `Duplicate id or path: ${art.id} / ${art.path}`);
    }
    const resolved = resolveAllowlistedPath(repoRoot, art.path);
    if (!resolved) {
      return fail(
        "Consumer artifact manifest references a disallowed artifact path.",
        `Disallowed relative path in manifest: ${art.path}`
      );
    }
    if (!fs.existsSync(resolved)) {
      return fail(
        `Required release artifact '${art.id}' is missing.`,
        `Missing manifest artifact ${art.id} (${art.path})`
      );
    }

    let rawBytes: Buffer;
    try {
      rawBytes = fs.readFileSync(resolved);
    } catch (err) {
      return fail(
        `Required release artifact '${art.id}' could not be read.`,
        `Read failure for ${art.id}: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    const actualSha = sha256Buffer(rawBytes);
    const actualSize = rawBytes.length;

    let digestValid = false;
    if (art.line_ending_policy === "binary" || art.line_ending_policy === "lf_locked") {
      digestValid = actualSha === art.sha256 && actualSize === art.size_bytes;
    } else if (art.line_ending_policy === "lf_or_crlf_registered") {
      const matchesLf = actualSha === art.sha256 && actualSize === art.size_bytes;
      const matchesCrlf =
        typeof art.crlf_sha256 === "string" &&
        typeof art.crlf_size_bytes === "number" &&
        actualSha === art.crlf_sha256 &&
        actualSize === art.crlf_size_bytes;
      digestValid = matchesLf || matchesCrlf;
    } else {
      return fail(
        "Consumer artifact manifest declares an unsupported line-ending policy.",
        `Unsupported line_ending_policy for ${art.id}: ${String(art.line_ending_policy)}`
      );
    }

    if (!digestValid) {
      return fail(
        `Release artifact integrity verification failed for '${art.id}'.`,
        `SHA-256/size mismatch for ${art.id} (${art.path}): expected lf=${art.sha256} (${art.size_bytes}B) or crlf=${art.crlf_sha256 ?? "none"}, got ${actualSha} (${actualSize}B)`
      );
    }

    entryById.set(art.id, art);
    pathById.set(art.id, resolved);
    seenPaths.add(art.path);
    verifiedArtifactDigests.set(art.id, { path: art.path, sha256: actualSha, size_bytes: actualSize });
  }

  const requiredArtifactIds = [
    "BASE",
    "WXRAW",
    "ENRICH",
    "FEATURE",
    "ORIG",
    "DICT",
    "AVAIL",
    "SCREEN",
    "ANA_PROFILES",
    "ANA_DAYS",
    "ANA_COVERAGE",
    "ANA_COVERAGE_DETAILS",
    "ANA_WEATHER_BINS",
    "ANA_WEATHER_ASSOC",
    "ANA_RECURRENCE",
    "ANA_ACF",
    "ANA_HEATMAP",
    "BEN",
    "STAT_PRED",
    "STAT_LOCAL_XAI",
    "STAT_GLOBAL_XAI",
    "STAT_FITS",
    "STAT_METRICS",
    "STAT_FEATURES",
    "ML_PRED",
    "ML_LOCAL_XAI",
    "ML_GLOBAL_XAI",
    "ML_FITS",
    "ML_METRICS",
    "ML_FEATURES",
    "SEL",
    "SCO",
    "CAS",
    "MD_ARIMA",
    "MD_SARIMAX",
    "MD_RIDGE",
    "MD_XGBOOST",
    "PROTOCOL",
    "ACCEPTANCE",
    "WEATHER_DOC",
    "OPGUIDE",
    "ASSETS_DOC",
    "DATAPREP_DOC"
  ];
  for (const id of requiredArtifactIds) {
    if (!pathById.has(id)) {
      return fail(
        `Consumer artifact manifest is missing required artifact '${id}'.`,
        `Manifest omits required artifact id '${id}'.`
      );
    }
  }
  subsystems.manifest = true;

  // =========================================================================
  // GOVERNANCE: Protocol, Frozen Selection, Model Metadata & Acceptance Gates
  // =========================================================================
  let protocol: ProtocolSummary;
  let selection: Record<string, unknown>;
  let governanceGates: GovernanceGate[];
  let primaryConfigs: Record<MethodId, string>;
  let modelMetadata: Record<TrainedMethodId, ModelMetadataSummary>;

  try {
    const protoParsed = JSON.parse(fs.readFileSync(pathById.get("PROTOCOL")!, "utf-8")) as unknown;
    if (!isPlainObject(protoParsed) || !isPlainObject(protoParsed.tolerance)) {
      return fail("Scientific protocol configuration is invalid.", "Missing tolerance object in protocol.json");
    }
    const xaiMap = protoParsed.tolerance.xai_absolute;
    if (
      !isPlainObject(xaiMap) ||
      Object.keys(xaiMap).length !== Object.keys(XAI_ABSOLUTE_TOLERANCES).length ||
      !Object.entries(XAI_ABSOLUTE_TOLERANCES).every(([m, v]) => xaiMap[m] === v)
    ) {
      return fail("Scientific protocol XAI tolerances do not match approved thresholds.", "xai_absolute mismatch");
    }
    protocol = protoParsed as unknown as ProtocolSummary;

    const selParsed = JSON.parse(fs.readFileSync(pathById.get("SEL")!, "utf-8")) as unknown;
    if (!isPlainObject(selParsed) || selParsed.status !== "frozen" || !isPlainObject(selParsed.finalists)) {
      return fail("Frozen selection metadata is invalid.", "selection.json missing frozen status or finalists");
    }
    selection = selParsed;

    const finalists = selParsed.finalists as Record<string, unknown>;
    const extractFinalistConfig = (m: TrainedMethodId): string => {
      const entry = finalists[m];
      if (!isPlainObject(entry) || !isNonEmptyString(entry.config_id)) {
        throw new Error(`Missing finalist config_id for ${m} in selection.json`);
      }
      return entry.config_id;
    };

    const benchmarksObj = isPlainObject(selParsed.benchmarks) ? (selParsed.benchmarks as Record<string, unknown>) : {};
    const extractBenchmarkConfig = (b: BenchmarkMethodId): string => {
      const entry = benchmarksObj[b];
      if (isPlainObject(entry) && isNonEmptyString(entry.config_id)) {
        return entry.config_id;
      }
      return "rule_v1";
    };

    primaryConfigs = {
      arima: extractFinalistConfig("arima"),
      sarimax: extractFinalistConfig("sarimax"),
      ridge: extractFinalistConfig("ridge"),
      xgboost: extractFinalistConfig("xgboost"),
      yesterday: extractBenchmarkConfig("yesterday"),
      weekly: extractBenchmarkConfig("weekly"),
      four_week: extractBenchmarkConfig("four_week")
    };

    const loadMeta = (id: string, expectedMethod: TrainedMethodId): ModelMetadataSummary => {
      const raw = JSON.parse(fs.readFileSync(pathById.get(id)!, "utf-8")) as unknown;
      if (!isPlainObject(raw) || raw.method_id !== expectedMethod || raw.config_id !== primaryConfigs[expectedMethod]) {
        throw new Error(`Model metadata ${id} does not match canonical finalist ${expectedMethod}`);
      }
      if (raw.frozen_selection_sha256 !== verifiedArtifactDigests.get("SEL")!.sha256) {
        throw new Error(`Model metadata ${id} frozen_selection_sha256 does not match selection.json`);
      }
      return {
        method_id: expectedMethod,
        config_id: String(raw.config_id),
        fit_id: String(raw.fit_id),
        phase: String(raw.phase),
        train_start: String(raw.train_start),
        train_end: String(raw.train_end),
        state_cutoff: String(raw.state_cutoff),
        n_train: toSafeNonNegInt(raw.n_train, "n_train", id),
        atol: toFiniteFloat(raw.atol, "atol", id),
        ordered_features: Array.isArray(raw.ordered_features) ? raw.ordered_features.map(String) : [],
        transformed_order: Array.isArray(raw.transformed_order) ? raw.transformed_order.map(String) : [],
        frozen_selection_sha256: String(raw.frozen_selection_sha256),
        protocol_version: String(raw.protocol_version),
        bundle_members: Array.isArray(raw.bundle_members) ? raw.bundle_members.map(String) : [],
        member_sha256: isPlainObject(raw.member_sha256)
          ? Object.fromEntries(Object.entries(raw.member_sha256).map(([k, v]) => [k, String(v)]))
          : {},
        dependency_pins: isPlainObject(raw.dependency_pins)
          ? Object.fromEntries(Object.entries(raw.dependency_pins).map(([k, v]) => [k, String(v)]))
          : {},
        preprocessing: raw.preprocessing ?? null,
        history_and_state: String(raw.history_and_state ?? ""),
        reload_command: String(raw.reload_command ?? "")
      };
    };

    modelMetadata = {
      arima: loadMeta("MD_ARIMA", "arima"),
      sarimax: loadMeta("MD_SARIMAX", "sarimax"),
      ridge: loadMeta("MD_RIDGE", "ridge"),
      xgboost: loadMeta("MD_XGBOOST", "xgboost")
    };

    const acceptanceMd = fs.readFileSync(pathById.get("ACCEPTANCE")!, "utf-8");
    governanceGates = parseGovernanceGatesFromAcceptanceMd(acceptanceMd);
    if (governanceGates.length === 0) {
      return fail("Governance acceptance gates could not be parsed.", "No approval gates found in acceptance.md");
    }
    subsystems.governance = true;
  } catch (err) {
    return fail(
      "Governance and model metadata validation failed.",
      `Governance load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // ANALYTICS (Unified Y3/Y4 + J3 Tables — all 9 files already SHA-verified)
  // =========================================================================
  const analyticsDir = path.dirname(pathById.get("ANA_PROFILES")!);
  const analyticsResult = await loadRealAnalyticsStore({
    analyticsDir,
    protocolPath: pathById.get("PROTOCOL")!,
    release: manifest.release
  });
  if (!analyticsResult.store) {
    return fail(
      "Analytical tables failed validation.",
      `Analytics loader failed: ${analyticsResult.error ?? "unknown"}`
    );
  }
  const analytics = analyticsResult.store;
  subsystems.analytics = true;

  // =========================================================================
  // BASE, ENRICH, FEATURE (Anti-leakage check), ORIG
  // =========================================================================
  const baseByTs = new Map<string, BaseHourlyRow>();
  const enrichByTs = new Map<string, EnrichHourlyRow>();
  const originCatalog: OriginCatalogEntry[] = [];
  const originByTs = new Map<string, OriginCatalogEntry>();
  let modelRowsCount = 0;

  try {
    const baseRaw = await readParquetFile(pathById.get("BASE")!);
    if (baseRaw.length === 0) {
      return fail("Canonical hourly history (BASE) is empty.", "BASE parquet has 0 rows");
    }
    let prevMs: number | null = null;
    for (let i = 0; i < baseRaw.length; i++) {
      const r = baseRaw[i];
      const ts = formatParquetTimestamp(r.hour_start);
      if (!ts) {
        return fail("Canonical hourly history contains an invalid timestamp.", `BASE[${i}] invalid hour_start`);
      }
      const ms = parseRecordedTimestampUtcMs(ts)!;
      if (prevMs !== null && ms - prevMs !== 3_600_000) {
        return fail("Canonical hourly history breaks 1-hour continuity.", `BASE[${i}] gap at ${ts}`);
      }
      prevMs = ms;

      const energyObs = toFiniteFloat(r.energy_kwh_observed, "energy_kwh_observed", `BASE[${i}]`);
      const energyComp = toFiniteFloat(r.energy_kwh_complete_homes, "energy_kwh_complete_homes", `BASE[${i}]`);
      const homesRep = toSafeNonNegInt(r.homes_reporting, "homes_reporting", `BASE[${i}]`);
      const homesComp = toSafeNonNegInt(r.homes_complete, "homes_complete", `BASE[${i}]`);
      const readingsObs = toSafeNonNegInt(r.readings_observed, "readings_observed", `BASE[${i}]`);
      const readingsExp = toSafeNonNegInt(r.readings_expected_in_span, "readings_expected_in_span", `BASE[${i}]`);
      const covPct = toFiniteFloat(r.coverage_pct_in_span, "coverage_pct_in_span", `BASE[${i}]`);
      const avgKwh = toNullableFiniteFloat(r.avg_kwh_per_complete_home, "avg_kwh_per_complete_home", `BASE[${i}]`);

      if (energyObs < 0 || energyComp < 0 || homesComp > homesRep || energyComp > energyObs + 1e-9) {
        return fail("Canonical hourly history violates physical bounds.", `BASE[${i}] bounds failure at ${ts}`);
      }
      if (homesComp > 0) {
        if (avgKwh === null || Math.abs(energyComp / homesComp - avgKwh) > TARGET_RATIO_ATOL) {
          return fail("Canonical hourly history violates target ratio identity.", `BASE[${i}] ratio error at ${ts}`);
        }
      } else if (avgKwh !== null) {
        return fail("Canonical hourly history imputed a zero-denominator label.", `BASE[${i}] non-null y with homes_complete=0 at ${ts}`);
      }

      if (baseByTs.has(ts)) {
        return fail("Canonical hourly history contains duplicate timestamps.", `BASE duplicate ${ts}`);
      }

      baseByTs.set(ts, {
        hour_start: ts,
        energy_kwh_observed: energyObs,
        energy_kwh_complete_homes: energyComp,
        homes_reporting: homesRep,
        homes_complete: homesComp,
        readings_observed: readingsObs,
        readings_expected_in_span: readingsExp,
        coverage_pct_in_span: covPct,
        avg_kwh_per_complete_home: avgKwh,
        year: toSafeNonNegInt(r.year, "year", `BASE[${i}]`),
        month: toSafeNonNegInt(r.month, "month", `BASE[${i}]`),
        year_month: String(r.year_month ?? ""),
        day: toSafeNonNegInt(r.day, "day", `BASE[${i}]`),
        hour: toSafeNonNegInt(r.hour, "hour", `BASE[${i}]`),
        day_name: String(r.day_name ?? ""),
        dayofweek: toSafeNonNegInt(r.dayofweek, "dayofweek", `BASE[${i}]`),
        is_weekend: Boolean(r.is_weekend),
        season: String(r.season ?? "")
      });
    }

    const enrichRaw = await readParquetFile(pathById.get("ENRICH")!);
    if (enrichRaw.length !== baseByTs.size) {
      return fail("Enriched hourly dataset length does not match BASE.", `ENRICH=${enrichRaw.length} vs BASE=${baseByTs.size}`);
    }
    for (let i = 0; i < enrichRaw.length; i++) {
      const r = enrichRaw[i];
      const ts = formatParquetTimestamp(r.hour_start);
      if (!ts || !baseByTs.has(ts)) {
        return fail("Enriched hourly dataset timestamps do not align with BASE.", `ENRICH[${i}] timestamp mismatch`);
      }
      const baseRow = baseByTs.get(ts)!;
      const wxTemp = toNullableFiniteFloat(r.wx_temp_c, "wx_temp_c", `ENRICH[${i}]`);
      const wxApparent = toNullableFiniteFloat(r.wx_apparent_c, "wx_apparent_c", `ENRICH[${i}]`);
      const wxRh = toNullableFiniteFloat(r.wx_rh_pct, "wx_rh_pct", `ENRICH[${i}]`);
      const wxWind = toNullableFiniteFloat(r.wx_wind_ms, "wx_wind_ms", `ENRICH[${i}]`);
      const wxPrecip = toNullableFiniteFloat(r.wx_precip_mm, "wx_precip_mm", `ENRICH[${i}]`);
      const clockStatus = String(r.clock_status ?? "");
      const wxMatchStatus = String(r.wx_match_status ?? "");

      if (wxRh !== null && (wxRh < 0 || wxRh > 100)) {
        return fail("Enriched dataset contains out-of-range humidity.", `ENRICH[${i}] wx_rh_pct=${wxRh}`);
      }
      if ((wxWind !== null && wxWind < 0) || (wxPrecip !== null && wxPrecip < 0)) {
        return fail("Enriched dataset contains negative wind or precipitation.", `ENRICH[${i}] negative weather`);
      }
      if (!VALID_CLOCK_STATUS.has(clockStatus) || !VALID_WX_MATCH_STATUS.has(wxMatchStatus)) {
        return fail("Enriched dataset contains invalid weather/clock status.", `ENRICH[${i}] invalid status`);
      }

      enrichByTs.set(ts, {
        ...baseRow,
        wx_temp_c: wxTemp,
        wx_apparent_c: wxApparent,
        wx_rh_pct: wxRh,
        wx_wind_ms: wxWind,
        wx_precip_mm: wxPrecip,
        wx_utc_candidate: String(r.wx_utc_candidate ?? ""),
        clock_status: clockStatus,
        wx_match_status: wxMatchStatus
      });
    }

    // Verify FEATURE anti-leakage assertion (weather_available == false across all model_rows)
    const featureRowsRaw = await readParquetFile(pathById.get("FEATURE")!);
    modelRowsCount = featureRowsRaw.length;
    for (let i = 0; i < featureRowsRaw.length; i++) {
      if (featureRowsRaw[i].weather_available !== false) {
        return fail(
          "Modeling feature table violates blocked predictive-weather policy.",
          `FEATURE[${i}] weather_available=${String(featureRowsRaw[i].weather_available)}`
        );
      }
    }

    // Parse ORIG (392 eligible origins)
    const origRaw = parseCsvFile(pathById.get("ORIG")!, ["origin", "phase", "fold_id", "eligible", "reason"]);
    for (let i = 0; i < origRaw.length; i++) {
      const r = origRaw[i];
      if (!isMidnightRecordedTimestamp(r.origin)) {
        return fail("Eligible origins catalog contains a non-midnight timestamp.", `ORIG[${i}] origin=${r.origin}`);
      }
      if (!PHASES.has(r.phase as Phase) || !FOLD_IDS.has(r.fold_id)) {
        return fail("Eligible origins catalog contains invalid phase or fold_id.", `ORIG[${i}]`);
      }
      const eligible = parseBoolCell(r.eligible, "eligible", `ORIG[${i}]`);
      if (!eligible) {
        continue;
      }
      if (originByTs.has(r.origin)) {
        return fail("Eligible origins catalog contains duplicate origins.", `ORIG duplicate ${r.origin}`);
      }
      const entry: OriginCatalogEntry = {
        origin: r.origin,
        phase: r.phase as Phase,
        fold_id: r.fold_id,
        eligible: true,
        reason: r.reason
      };
      originCatalog.push(entry);
      originByTs.set(r.origin, entry);
    }
    originCatalog.sort((a, b) => a.origin.localeCompare(b.origin));
    if (originCatalog.length === 0) {
      return fail("Eligible origins catalog is empty.", "ORIG has 0 eligible origins");
    }
  } catch (err) {
    return fail(
      "Canonical dataset validation failed.",
      `BASE/ENRICH/FEATURE/ORIG load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // PREDICTIONS (BEN + STAT_PRED + ML_PRED = 174,240 rows)
  // Safeguards 2, 3, 4, 6 (1e-10 actual agreement), 7
  // =========================================================================
  const primarySeriesByOriginMethod = new Map<string, PredRow[]>();
  const seriesByOriginMethodConfig = new Map<string, PredRow[]>();
  const primaryPredByFullKey = new Map<string, PredRow>();
  const availableConfigsSets: Record<MethodId, Set<string>> = {
    arima: new Set(),
    sarimax: new Set(),
    ridge: new Set(),
    xgboost: new Set(),
    yesterday: new Set(),
    weekly: new Set(),
    four_week: new Set()
  };

  let totalPredictionRows = 0;

  try {
    const predFiles = ["BEN", "STAT_PRED", "ML_PRED"] as const;
    const seenPredKeys = new Set<string>();
    const seriesMap = new Map<string, PredRow[]>();
    const refActualsByScope = new Map<string, Map<number, { target_ts: string; y_true: number }>>();

    for (const fileId of predFiles) {
      const rawRows = await readParquetFile(pathById.get(fileId)!);
      totalPredictionRows += rawRows.length;

      for (let i = 0; i < rawRows.length; i++) {
        const raw = rawRows[i];
        const methodId = raw.method_id;
        const configId = raw.config_id;
        const fitId = raw.fit_id;
        const phase = raw.phase;
        const foldId = raw.fold_id;
        const origin = formatParquetTimestamp(raw.origin);
        const targetTs = formatParquetTimestamp(raw.target_ts);
        const h = typeof raw.h === "bigint" ? Number(raw.h) : Number(raw.h);
        const yTrue = raw.y_true;
        const yPred = raw.y_pred;
        const role = raw.role;

        if (typeof methodId !== "string" || !ALL_METHODS.has(methodId as MethodId)) {
          return fail("Prediction ledger contains invalid method_id.", `${fileId}[${i}] method_id=${String(methodId)}`);
        }
        if (!isNonEmptyString(configId) || !isNonEmptyString(fitId)) {
          return fail("Prediction ledger contains empty config_id or fit_id.", `${fileId}[${i}]`);
        }
        if (typeof phase !== "string" || !PHASES.has(phase as Phase)) {
          return fail("Prediction ledger contains invalid phase.", `${fileId}[${i}] phase=${String(phase)}`);
        }
        if (typeof foldId !== "string" || !FOLD_IDS.has(foldId)) {
          return fail("Prediction ledger contains invalid fold_id.", `${fileId}[${i}] fold_id=${String(foldId)}`);
        }
        if (!origin || !isMidnightRecordedTimestamp(origin)) {
          return fail("Prediction ledger contains non-midnight origin.", `${fileId}[${i}] origin=${String(raw.origin)}`);
        }
        if (!Number.isInteger(h) || h < 1 || h > 24) {
          return fail("Prediction ledger contains invalid horizon h.", `${fileId}[${i}] h=${String(raw.h)}`);
        }
        const expectedTargetTs = addHoursToRecordedTimestamp(origin, h - 1);
        if (!targetTs || targetTs !== expectedTargetTs) {
          return fail(
            "Prediction ledger target_ts does not satisfy origin + (h - 1) hours.",
            `${fileId}[${i}] target_ts=${String(targetTs)} vs expected=${String(expectedTargetTs)}`
          );
        }
        if (!isFiniteNumber(yTrue) || !isFiniteNumber(yPred)) {
          return fail("Prediction ledger contains non-finite prediction or actual value.", `${fileId}[${i}]`);
        }
        if (typeof role !== "string" || !ROLES.has(role as Role)) {
          return fail("Prediction ledger contains invalid role.", `${fileId}[${i}] role=${String(role)}`);
        }

        // Verify actual matches canonical BASE within 1e-10
        const baseRow = baseByTs.get(targetTs);
        if (!baseRow || baseRow.avg_kwh_per_complete_home === null || Math.abs(baseRow.avg_kwh_per_complete_home - yTrue) > ACTUAL_AGREEMENT_ATOL) {
          return fail(
            "Prediction actuals do not match canonical hourly history.",
            `${fileId}[${i}] y_true=${yTrue} vs BASE=${String(baseRow?.avg_kwh_per_complete_home)}`
          );
        }

        const row: PredRow = {
          method_id: methodId as MethodId,
          config_id: configId,
          fit_id: fitId,
          phase: phase as Phase,
          fold_id: foldId,
          origin,
          target_ts: targetTs,
          h,
          y_true: yTrue,
          y_pred: yPred,
          role: role as Role
        };

        const fullKey = buildFullForecastKey(row);
        if (seenPredKeys.has(fullKey)) {
          return fail("Duplicate forecast key detected in prediction ledger.", `Duplicate pred key: ${fullKey}`);
        }
        seenPredKeys.add(fullKey);

        const seriesKey = JSON.stringify([row.method_id, row.config_id, row.fit_id, row.phase, row.fold_id, row.origin]);
        let list = seriesMap.get(seriesKey);
        if (!list) {
          list = [];
          seriesMap.set(seriesKey, list);
        }
        list.push(row);
        availableConfigsSets[row.method_id].add(row.config_id);
      }
    }

    // Validate 24h completeness & cross-method actuals agreement on every series
    for (const [seriesKey, rows] of seriesMap.entries()) {
      if (rows.length !== 24) {
        return fail("Prediction series does not have 24 horizons.", `${seriesKey} has ${rows.length} rows`);
      }
      rows.sort((a, b) => a.h - b.h);
      for (let idx = 0; idx < 24; idx++) {
        if (rows[idx].h !== idx + 1) {
          return fail("Prediction series is missing or duplicating a horizon.", `${seriesKey} expected h=${idx + 1}, got ${rows[idx].h}`);
        }
      }

      const head = rows[0];
      const origMeta = originByTs.get(head.origin);
      if (!origMeta || origMeta.phase !== head.phase || origMeta.fold_id !== head.fold_id) {
        return fail(
          "Prediction origin/phase/fold does not match eligible origins catalog.",
          `${seriesKey} mismatch against ORIG`
        );
      }

      const scopeKey = `${head.phase}|${head.fold_id}|${head.origin}`;
      let refMap = refActualsByScope.get(scopeKey);
      if (!refMap) {
        refMap = new Map();
        for (const r of rows) {
          refMap.set(r.h, { target_ts: r.target_ts, y_true: r.y_true });
        }
        refActualsByScope.set(scopeKey, refMap);
      } else {
        for (const r of rows) {
          const ref = refMap.get(r.h)!;
          if (r.target_ts !== ref.target_ts || Math.abs(r.y_true - ref.y_true) > ACTUAL_AGREEMENT_ATOL) {
            return fail(
              "Cross-method actuals alignment check failed.",
              `${seriesKey} misaligned at h=${r.h}: ${r.y_true} vs ${ref.y_true}`
            );
          }
        }
      }

      const omcKey = `${head.origin}|${head.method_id}|${head.config_id}`;
      if (seriesByOriginMethodConfig.has(omcKey)) {
        return fail("Duplicate (origin, method_id, config_id) series detected.", `Duplicate ${omcKey}`);
      }
      seriesByOriginMethodConfig.set(omcKey, rows);

      if (primaryConfigs[head.method_id] === head.config_id) {
        const omKey = `${head.origin}|${head.method_id}`;
        if (primarySeriesByOriginMethod.has(omKey)) {
          return fail("Duplicate primary series detected.", `Duplicate primary ${omKey}`);
        }
        primarySeriesByOriginMethod.set(omKey, rows);

        if (TRAINED_METHODS.has(head.method_id as TrainedMethodId)) {
          for (const r of rows) {
            primaryPredByFullKey.set(buildFullForecastKey(r), r);
          }
        }
      }
    }

    // Declare & enforce complete primary spine: ALL 392 origins x 7 primary methods x 24h
    for (const orig of originCatalog) {
      for (const methodId of ALL_METHODS) {
        const series = primarySeriesByOriginMethod.get(`${orig.origin}|${methodId}`);
        if (!series || series.length !== 24) {
          return fail(
            "Primary prediction scope is incomplete.",
            `Missing primary series for origin=${orig.origin}, method_id=${methodId}`
          );
        }
      }
    }
    seenPredKeys.clear();
    seriesMap.clear();
    refActualsByScope.clear();
  } catch (err) {
    return fail(
      "Prediction ledger validation failed.",
      `Prediction load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // PRE-INDEX 168h PRE-ORIGIN HISTORY & 24h POST-REVEAL CONTEXT PER ORIGIN
  // =========================================================================
  const historyByOrigin = new Map<string, HistoryPoint[]>();
  const postRevealByOrigin = new Map<string, PostRevealContext>();

  for (const orig of originCatalog) {
    const history: HistoryPoint[] = [];
    for (let offset = -168; offset <= -1; offset++) {
      const ts = addHoursToRecordedTimestamp(orig.origin, offset)!;
      const baseRow = baseByTs.get(ts);
      history.push({
        target_ts: ts,
        y: baseRow ? baseRow.avg_kwh_per_complete_home : null
      });
    }
    historyByOrigin.set(orig.origin, history);

    const hourly: NonNullable<PostRevealContext["hourly"]> = [];
    let peakIdx = 0;
    let peakVal = -Infinity;
    let tempSum = 0;
    let tempCount = 0;
    let minTemp = Infinity;
    let maxTemp = -Infinity;
    let precipSum = 0;
    let precipCount = 0;
    let rhSum = 0;
    let rhCount = 0;
    let windSum = 0;
    let windCount = 0;
    let homesSum = 0;
    let homesCount = 0;
    let minHomes = Infinity;
    let maxHomes = -Infinity;

    for (let h = 1; h <= 24; h++) {
      const ts = addHoursToRecordedTimestamp(orig.origin, h - 1)!;
      const e = enrichByTs.get(ts);
      if (!e) {
        return fail("Enriched post-reveal context is missing a target-day hour.", `Missing ENRICH at ${ts}`);
      }
      const yVal = e.avg_kwh_per_complete_home ?? -Infinity;
      if (yVal > peakVal) {
        peakVal = yVal;
        peakIdx = h - 1;
      }
      if (e.wx_temp_c !== null) {
        tempSum += e.wx_temp_c;
        tempCount++;
        if (e.wx_temp_c < minTemp) minTemp = e.wx_temp_c;
        if (e.wx_temp_c > maxTemp) maxTemp = e.wx_temp_c;
      }
      if (e.wx_precip_mm !== null) {
        precipSum += e.wx_precip_mm;
        precipCount++;
      }
      if (e.wx_rh_pct !== null) {
        rhSum += e.wx_rh_pct;
        rhCount++;
      }
      if (e.wx_wind_ms !== null) {
        windSum += e.wx_wind_ms;
        windCount++;
      }
      homesSum += e.homes_complete;
      homesCount++;
      if (e.homes_complete < minHomes) minHomes = e.homes_complete;
      if (e.homes_complete > maxHomes) maxHomes = e.homes_complete;

      hourly.push({
        h,
        target_ts: ts,
        homes_reporting: e.homes_reporting,
        homes_complete: e.homes_complete,
        wx_temp_c: e.wx_temp_c,
        wx_apparent_c: e.wx_apparent_c,
        wx_rh_pct: e.wx_rh_pct,
        wx_wind_ms: e.wx_wind_ms,
        wx_precip_mm: e.wx_precip_mm,
        clock_status: e.clock_status,
        wx_match_status: e.wx_match_status
      });
    }

    const peakHour = hourly[peakIdx];
    postRevealByOrigin.set(orig.origin, {
      target_ts: peakHour.target_ts,
      homes_reporting: peakHour.homes_reporting,
      homes_complete: peakHour.homes_complete,
      wx_temp_c: peakHour.wx_temp_c,
      wx_apparent_c: peakHour.wx_apparent_c,
      wx_rh_pct: peakHour.wx_rh_pct,
      wx_wind_ms: peakHour.wx_wind_ms,
      wx_precip_mm: peakHour.wx_precip_mm,
      clock_status: peakHour.clock_status,
      wx_match_status: peakHour.wx_match_status,
      daily_summary: {
        mean_temp_c: tempCount > 0 ? tempSum / tempCount : null,
        min_temp_c: tempCount > 0 ? minTemp : null,
        max_temp_c: tempCount > 0 ? maxTemp : null,
        total_precip_mm: precipCount > 0 ? precipSum : null,
        mean_rh_pct: rhCount > 0 ? rhSum / rhCount : null,
        mean_wind_ms: windCount > 0 ? windSum / windCount : null,
        min_homes_complete: homesCount > 0 ? minHomes : null,
        max_homes_complete: homesCount > 0 ? maxHomes : null,
        mean_homes_complete: homesCount > 0 ? homesSum / homesCount : null
      },
      hourly
    });
  }
  subsystems.replay = true;

  // =========================================================================
  // LOCAL XAI (STAT_LOCAL_XAI + ML_LOCAL_XAI = 385,728 rows / 37,632 keys)
  // ALL 7 MANDATORY P3-03 SAFEGUARDS ENFORCED STRICTLY (compact Float64Array)
  // =========================================================================
  const localXaiByFullKey = new Map<string, CompactLocalXaiEntry>();
  const expectedComponentOrder: Record<TrainedMethodId, string[]> = {
    arima: ["state"],
    sarimax: modelMetadata.sarimax.ordered_features.slice(),
    ridge: modelMetadata.ridge.transformed_order.slice(),
    xgboost: modelMetadata.xgboost.ordered_features.slice()
  };
  const expectedComponentRank: Record<TrainedMethodId, Map<string, number>> = {
    arima: new Map(expectedComponentOrder.arima.map((c, idx) => [c, idx])),
    sarimax: new Map(expectedComponentOrder.sarimax.map((c, idx) => [c, idx])),
    ridge: new Map(expectedComponentOrder.ridge.map((c, idx) => [c, idx])),
    xgboost: new Map(expectedComponentOrder.xgboost.map((c, idx) => [c, idx]))
  };
  const observedGroupByMethodComp: Record<TrainedMethodId, Array<string | null>> = {
    arima: new Array(expectedComponentOrder.arima.length).fill(null),
    sarimax: new Array(expectedComponentOrder.sarimax.length).fill(null),
    ridge: new Array(expectedComponentOrder.ridge.length).fill(null),
    xgboost: new Array(expectedComponentOrder.xgboost.length).fill(null)
  };

  const makeScopeStat = (m: TrainedMethodId, artifactId: "STAT_LOCAL_XAI" | "ML_LOCAL_XAI") => ({
    count: 0,
    max_additive_error: 0,
    max_prediction_error: 0,
    tolerance: XAI_ABSOLUTE_TOLERANCES[m],
    artifact_path: verifiedArtifactDigests.get(artifactId)!.path,
    artifact_sha256: verifiedArtifactDigests.get(artifactId)!.sha256,
    by_phase: {
      cv: { count: 0, max_additive_error: 0, max_prediction_error: 0 },
      validation: { count: 0, max_additive_error: 0, max_prediction_error: 0 },
      test: { count: 0, max_additive_error: 0, max_prediction_error: 0 }
    }
  });

  const localXaiScopeStats: ReleaseStore["localXaiScopeStats"] = {
    arima: makeScopeStat("arima", "STAT_LOCAL_XAI"),
    sarimax: makeScopeStat("sarimax", "STAT_LOCAL_XAI"),
    ridge: makeScopeStat("ridge", "ML_LOCAL_XAI"),
    xgboost: makeScopeStat("xgboost", "ML_LOCAL_XAI")
  };

  let totalLocalXaiRows = 0;

  try {
    interface AccumGroup {
      method_id: TrainedMethodId;
      phase: Phase;
      explanation_method: string;
      base: number;
      point: number;
      reference: string;
      contributionSum: number;
      seenMask: number;
      seenCount: number;
      contributions: Float64Array;
      source_ts: Array<string | null> | null;
      source_utc: Array<string | null> | null;
    }

    const accum = new Map<string, AccumGroup>();
    const localFiles = ["STAT_LOCAL_XAI", "ML_LOCAL_XAI"] as const;

    for (const fileId of localFiles) {
      const rawRows = await readParquetFile(pathById.get(fileId)!);
      totalLocalXaiRows += rawRows.length;

      for (let i = 0; i < rawRows.length; i++) {
        const raw = rawRows[i];
        const methodId = raw.method_id;
        const configId = raw.config_id;
        const fitId = raw.fit_id;
        const phase = raw.phase;
        const foldId = raw.fold_id;
        const origin = formatParquetTimestamp(raw.origin);
        const targetTs = formatParquetTimestamp(raw.target_ts);
        const h = typeof raw.h === "bigint" ? Number(raw.h) : Number(raw.h);
        const explanationMethod = raw.explanation_method;
        const component = raw.component;
        const group = raw.group;
        const base = raw.base;
        const contribution = raw.contribution;
        const point = raw.point;
        const reference = raw.reference;

        if (typeof methodId !== "string" || !TRAINED_METHODS.has(methodId as TrainedMethodId)) {
          return fail("Local XAI contains an invalid trained method_id.", `${fileId}[${i}] method_id=${String(methodId)}`);
        }
        const trainedMethod = methodId as TrainedMethodId;

        if (!isNonEmptyString(configId) || !isNonEmptyString(fitId) || !isNonEmptyString(component) || !isNonEmptyString(group) || !isNonEmptyString(reference)) {
          return fail("Local XAI contains empty required text fields.", `${fileId}[${i}]`);
        }
        if (typeof phase !== "string" || !PHASES.has(phase as Phase)) {
          return fail("Local XAI contains invalid phase.", `${fileId}[${i}] phase=${String(phase)}`);
        }
        if (typeof foldId !== "string" || !FOLD_IDS.has(foldId)) {
          return fail("Local XAI contains invalid fold_id.", `${fileId}[${i}] fold_id=${String(foldId)}`);
        }
        if (!origin || !isMidnightRecordedTimestamp(origin)) {
          return fail("Local XAI contains non-midnight origin.", `${fileId}[${i}] origin=${String(raw.origin)}`);
        }
        if (!Number.isInteger(h) || h < 1 || h > 24) {
          return fail("Local XAI contains invalid horizon h.", `${fileId}[${i}] h=${String(raw.h)}`);
        }
        const expectedTargetTs = addHoursToRecordedTimestamp(origin, h - 1);
        if (!targetTs || targetTs !== expectedTargetTs) {
          return fail(
            "Local XAI target_ts does not satisfy origin + (h - 1) hours.",
            `${fileId}[${i}] target_ts=${String(targetTs)} vs ${String(expectedTargetTs)}`
          );
        }
        if (!isFiniteNumber(base) || !isFiniteNumber(contribution) || !isFiniteNumber(point)) {
          return fail("Local XAI contains non-finite base, contribution, or point.", `${fileId}[${i}]`);
        }
        if (explanationMethod !== EXPECTED_EXPLANATION_METHODS[trainedMethod]) {
          return fail(
            "Local XAI explanation_method does not match approved family contract.",
            `${fileId}[${i}] ${trainedMethod}: got '${String(explanationMethod)}', expected '${EXPECTED_EXPLANATION_METHODS[trainedMethod]}'`
          );
        }
        const compIdx = expectedComponentRank[trainedMethod].get(component);
        if (compIdx === undefined) {
          return fail(
            "Local XAI component name is not in the approved fitted feature set.",
            `${fileId}[${i}] ${trainedMethod}: unexpected component '${component}'`
          );
        }

        const existingGroup = observedGroupByMethodComp[trainedMethod][compIdx];
        if (existingGroup === null) {
          observedGroupByMethodComp[trainedMethod][compIdx] = group;
        } else if (existingGroup !== group) {
          return fail(
            "Local XAI component group assignment is inconsistent across records.",
            `${fileId}[${i}] ${trainedMethod}.${component}: '${group}' vs '${existingGroup}'`
          );
        }

        const fullKey = buildFullForecastKey({
          method_id: trainedMethod,
          config_id: configId,
          fit_id: fitId,
          phase,
          fold_id: foldId,
          origin,
          target_ts: targetTs,
          h
        });

        if (!primaryPredByFullKey.has(fullKey)) {
          return fail(
            "Local XAI row does not match any declared primary forecast key.",
            `${fileId}[${i}] orphan local XAI key ${fullKey}`
          );
        }

        const nComps = expectedComponentOrder[trainedMethod].length;
        let entry = accum.get(fullKey);
        if (!entry) {
          entry = {
            method_id: trainedMethod,
            phase: phase as Phase,
            explanation_method: explanationMethod,
            base,
            point,
            reference,
            contributionSum: 0,
            seenMask: 0,
            seenCount: 0,
            contributions: new Float64Array(nComps),
            source_ts: null,
            source_utc: null
          };
          accum.set(fullKey, entry);
        } else {
          if (entry.base !== base || entry.point !== point || entry.explanation_method !== explanationMethod || entry.reference !== reference) {
            return fail(
              "Local XAI rows for a forecast key disagree on base, point, method, or reference.",
              `${fileId}[${i}] inconsistent group metadata at ${fullKey}`
            );
          }
        }

        const bit = 1 << compIdx;
        if ((entry.seenMask & bit) !== 0) {
          return fail(
            "Duplicate local XAI component detected for a single forecast key.",
            `${fileId}[${i}] duplicate component '${component}' at ${fullKey}`
          );
        }
        entry.seenMask |= bit;
        entry.seenCount += 1;
        entry.contributionSum += contribution;
        entry.contributions[compIdx] = contribution;

        const sTs = formatOptionalParquetTimestamp(raw.source_ts);
        if (sTs !== null) {
          if (entry.source_ts === null) entry.source_ts = new Array<string | null>(nComps).fill(null);
          entry.source_ts[compIdx] = sTs;
        }
        const sUtc = formatOptionalUtcString(raw.source_utc);
        if (sUtc !== null) {
          if (entry.source_utc === null) entry.source_utc = new Array<string | null>(nComps).fill(null);
          entry.source_utc[compIdx] = sUtc;
        }
      }
    }

    // Bidirectional equality of full 8-field key sets (primary trained predictions <-> local XAI)
    if (accum.size !== primaryPredByFullKey.size) {
      return fail(
        "Local XAI key set does not match declared primary trained prediction scope.",
        `Local XAI keys=${accum.size} vs primary trained prediction keys=${primaryPredByFullKey.size}`
      );
    }

    for (const [fullKey, pred] of primaryPredByFullKey.entries()) {
      const grp = accum.get(fullKey);
      if (!grp) {
        return fail("Required primary forecast is missing local XAI coverage.", `Missing local XAI for ${fullKey}`);
      }
      const method = grp.method_id;
      const expectedCount = expectedComponentOrder[method].length;
      if (grp.seenCount !== expectedCount) {
        return fail(
          "Local XAI component set is incomplete for a forecast key.",
          `${fullKey}: got ${grp.seenCount} components, expected ${expectedCount}`
        );
      }

      const tol = XAI_ABSOLUTE_TOLERANCES[method];
      const additiveSum = grp.base + grp.contributionSum;
      const additiveAbsErr = Math.abs(additiveSum - grp.point);
      const predAbsErr = Math.abs(grp.point - pred.y_pred);
      const directAbsErr = Math.abs(additiveSum - pred.y_pred);

      if (!Number.isFinite(additiveSum) || additiveAbsErr > tol || predAbsErr > tol || directAbsErr > tol) {
        return fail(
          "Local XAI failed additive or prediction reconciliation tolerance.",
          `${fullKey}: additiveErr=${additiveAbsErr}, predErr=${predAbsErr}, directErr=${directAbsErr}, tol=${tol}`
        );
      }

      const stats = localXaiScopeStats[method];
      stats.count += 1;
      if (additiveAbsErr > stats.max_additive_error) stats.max_additive_error = additiveAbsErr;
      if (predAbsErr > stats.max_prediction_error) stats.max_prediction_error = predAbsErr;

      const phaseStats = stats.by_phase[grp.phase];
      phaseStats.count += 1;
      if (additiveAbsErr > phaseStats.max_additive_error) phaseStats.max_additive_error = additiveAbsErr;
      if (predAbsErr > phaseStats.max_prediction_error) phaseStats.max_prediction_error = predAbsErr;

      localXaiByFullKey.set(fullKey, {
        explanation_method: grp.explanation_method,
        base: grp.base,
        point: grp.point,
        y_pred: pred.y_pred,
        additive_sum: additiveSum,
        additive_abs_error: additiveAbsErr,
        prediction_abs_error: predAbsErr,
        reference: grp.reference,
        contributions: grp.contributions,
        source_ts: grp.source_ts,
        source_utc: grp.source_utc
      });
    }
    accum.clear();
    primaryPredByFullKey.clear();
  } catch (err) {
    return fail(
      "Local XAI validation failed.",
      `Local XAI load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const localXaiComponentTemplates: Record<TrainedMethodId, LocalXaiComponentTemplate[]> = {
    arima: expectedComponentOrder.arima.map((component, idx) => ({
      component,
      group: observedGroupByMethodComp.arima[idx] ?? "state"
    })),
    sarimax: expectedComponentOrder.sarimax.map((component, idx) => ({
      component,
      group: observedGroupByMethodComp.sarimax[idx] ?? "unknown"
    })),
    ridge: expectedComponentOrder.ridge.map((component, idx) => ({
      component,
      group: observedGroupByMethodComp.ridge[idx] ?? "unknown"
    })),
    xgboost: expectedComponentOrder.xgboost.map((component, idx) => ({
      component,
      group: observedGroupByMethodComp.xgboost[idx] ?? "unknown"
    }))
  };

  // =========================================================================
  // GLOBAL XAI (STAT_GLOBAL_XAI + ML_GLOBAL_XAI = 13,160 rows)
  // =========================================================================
  const globalXaiRows: GlobalXaiRow[] = [];
  try {
    const globalHeaders = [
      "method_id",
      "config_id",
      "fit_id",
      "phase",
      "fold_id",
      "group",
      "stat",
      "value",
      "unit",
      "n_forecasts",
      "h_or_all",
      "day_type",
      "reference",
      "interpretation"
    ];
    for (const fileId of ["STAT_GLOBAL_XAI", "ML_GLOBAL_XAI"] as const) {
      const raw = parseCsvFile(pathById.get(fileId)!, globalHeaders);
      for (let i = 0; i < raw.length; i++) {
        const r = raw[i];
        if (!TRAINED_METHODS.has(r.method_id as TrainedMethodId) || !PHASES.has(r.phase as Phase)) {
          return fail("Global XAI ledger contains invalid method_id or phase.", `${fileId}[${i}]`);
        }
        globalXaiRows.push({
          method_id: r.method_id as TrainedMethodId,
          config_id: r.config_id,
          fit_id: r.fit_id,
          phase: r.phase as Phase,
          fold_id: r.fold_id,
          group: r.group,
          stat: r.stat,
          value: toFiniteFloat(r.value, "value", `${fileId}[${i}]`),
          unit: r.unit,
          n_forecasts: toSafeNonNegInt(r.n_forecasts, "n_forecasts", `${fileId}[${i}]`),
          h_or_all: r.h_or_all,
          day_type: r.day_type,
          reference: r.reference,
          interpretation: r.interpretation
        });
      }
    }
    subsystems.xai = true;
  } catch (err) {
    return fail(
      "Global XAI validation failed.",
      `Global XAI load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // DEFAULT FIRST REPLAY ORIGIN (Data completeness rule, independent of error)
  // =========================================================================
  let defaultOrigin: string | null = null;
  for (const orig of originCatalog) {
    const hist = historyByOrigin.get(orig.origin);
    const xgbSeries = primarySeriesByOriginMethod.get(`${orig.origin}|xgboost`);
    if (!hist || hist.length !== 168 || hist.some((pt) => pt.y === null) || !xgbSeries || xgbSeries.length !== 24) {
      continue;
    }
    const allXaiPresent = xgbSeries.every((pt) => localXaiByFullKey.has(buildFullForecastKey(pt)));
    if (allXaiPresent) {
      defaultOrigin = orig.origin;
      break;
    }
  }
  if (!defaultOrigin) {
    return fail("Unable to select a complete default replay origin.", "No origin satisfied 168h history + xgboost + 24h local XAI");
  }

  // =========================================================================
  // COMPARISON SCORES (SCO = 67,639 rows) & REPRESENTATIVE CASES (CAS = 5 rows)
  // =========================================================================
  const scores: ScoreRow[] = [];
  const cases: CaseRow[] = [];

  try {
    const scoRaw = parseCsvFile(pathById.get("SCO")!, [
      "phase",
      "fold_id",
      "method_id",
      "config_id",
      "role",
      "ref_id",
      "slice",
      "slice_value",
      "metric",
      "value",
      "n_days",
      "n_hours",
      "interval_low",
      "interval_high",
      "unit"
    ]);
    for (let i = 0; i < scoRaw.length; i++) {
      const r = scoRaw[i];
      if (
        !PHASES.has(r.phase as Phase) ||
        !FOLD_IDS.has(r.fold_id) ||
        !ALL_METHODS.has(r.method_id as MethodId) ||
        !ROLES.has(r.role as Role) ||
        !SCO_SLICES.has(r.slice) ||
        !SCO_METRICS.has(r.metric) ||
        !isNonEmptyString(r.unit)
      ) {
        return fail("Comparison scores table contains invalid schema values.", `SCO[${i}] invalid enum/unit`);
      }
      scores.push({
        phase: r.phase as Phase,
        fold_id: r.fold_id,
        method_id: r.method_id as MethodId,
        config_id: r.config_id,
        role: r.role as Role,
        ref_id: r.ref_id,
        slice: r.slice,
        slice_value: r.slice_value,
        metric: r.metric,
        value: toNullableFiniteFloat(r.value, "value", `SCO[${i}]`),
        n_days: toSafeNonNegInt(r.n_days, "n_days", `SCO[${i}]`),
        n_hours: toSafeNonNegInt(r.n_hours, "n_hours", `SCO[${i}]`),
        interval_low: toNullableFiniteFloat(r.interval_low, "interval_low", `SCO[${i}]`),
        interval_high: toNullableFiniteFloat(r.interval_high, "interval_high", `SCO[${i}]`),
        unit: r.unit
      });
    }

    // Deterministic canonical sort over source score key
    scores.sort((a, b) => {
      if (a.phase !== b.phase) return PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
      if (a.fold_id !== b.fold_id) return a.fold_id.localeCompare(b.fold_id);
      if (a.method_id !== b.method_id) return a.method_id.localeCompare(b.method_id);
      if (a.config_id !== b.config_id) return a.config_id.localeCompare(b.config_id);
      if (a.role !== b.role) return a.role.localeCompare(b.role);
      if (a.ref_id !== b.ref_id) return a.ref_id.localeCompare(b.ref_id);
      if (a.slice !== b.slice) return a.slice.localeCompare(b.slice);
      if (a.slice_value !== b.slice_value) return a.slice_value.localeCompare(b.slice_value);
      return a.metric.localeCompare(b.metric);
    });
    subsystems.comparison = true;

    const casRaw = parseCsvFile(pathById.get("CAS")!, [
      "date",
      "method_id",
      "ref_id",
      "phase",
      "reason",
      "day_mae",
      "ref_mae",
      "n_hours"
    ]);
    for (let i = 0; i < casRaw.length; i++) {
      const r = casRaw[i];
      const caseOrigin = `${r.date}T00:00:00`;
      if (
        !isMidnightRecordedTimestamp(caseOrigin) ||
        !originByTs.has(caseOrigin) ||
        !ALL_METHODS.has(r.method_id as MethodId) ||
        !PHASES.has(r.phase as Phase) ||
        !CASE_REASONS.has(r.reason)
      ) {
        return fail("Representative cases table contains invalid record or unknown date.", `CAS[${i}] date=${r.date}`);
      }
      const dayMae = toFiniteFloat(r.day_mae, "day_mae", `CAS[${i}]`);
      const refMae = toFiniteFloat(r.ref_mae, "ref_mae", `CAS[${i}]`);
      if (dayMae < 0 || refMae < 0) {
        return fail("Representative cases table contains negative MAE.", `CAS[${i}]`);
      }
      cases.push({
        date: r.date,
        method_id: r.method_id as MethodId,
        ref_id: r.ref_id,
        phase: r.phase as Phase,
        reason: r.reason,
        day_mae: dayMae,
        ref_mae: refMae,
        n_hours: toSafeNonNegInt(r.n_hours, "n_hours", `CAS[${i}]`)
      });
    }
    subsystems.cases = true;
  } catch (err) {
    return fail(
      "Comparison scores or cases validation failed.",
      `SCO/CAS load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // FEATURES (DICT + AVAIL + SCREEN + STAT_FEATURES + ML_FEATURES)
  // =========================================================================
  const features: EnrichedFeatureRecord[] = [];
  const featureGroupAvailability: FeatureGroupAvailabilitySummary[] = [];

  try {
    const dictRaw = parseCsvFile(pathById.get("DICT")!, [
      "feature",
      "source",
      "formula",
      "unit",
      "dtype",
      "latest_allowed",
      "missing_rule",
      "model_candidates"
    ]);
    const availRaw = parseCsvFile(pathById.get("AVAIL")!, [
      "origin",
      "feature_group",
      "latest_source_time",
      "latest_source_utc",
      "available_utc",
      "known_at_issue",
      "n_valid_bins",
      "evidence",
      "cutoff_utc"
    ]);
    const screenRaw = parseCsvFile(pathById.get("SCREEN")!, [
      "fold_id",
      "feature",
      "n_fit",
      "missing_n",
      "constant",
      "redundant_with",
      "proposed_action",
      "reason"
    ]);
    const featHeaders = [
      "method_id",
      "config_id",
      "stage",
      "group",
      "ordered_features",
      "chosen",
      "evidence_window",
      "reason"
    ];
    const modelFeats: ModelFeatureDispositionRow[] = [];
    for (const fileId of ["STAT_FEATURES", "ML_FEATURES"] as const) {
      const rows = parseCsvFile(pathById.get(fileId)!, featHeaders);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        let parsedList: string[] = [];
        if (r.ordered_features.trim().length > 0) {
          try {
            const p = JSON.parse(r.ordered_features) as unknown;
            if (Array.isArray(p)) parsedList = p.map(String);
          } catch {
            parsedList = r.ordered_features.split(",").map((s) => s.trim()).filter(Boolean);
          }
        }
        modelFeats.push({
          method_id: r.method_id as TrainedMethodId,
          config_id: r.config_id,
          stage: r.stage,
          group: r.group,
          ordered_features: parsedList,
          chosen: parseOptionalBoolCell(r.chosen, "chosen", `${fileId}[${i}]`),
          evidence_window: r.evidence_window.trim() || null,
          reason: r.reason
        });
      }
    }

    // Aggregate availability.csv per feature_group
    const availMap = new Map<
      string,
      { total: number; known: number; evidence: string; sampleLatest: string | null; sampleCutoff: string | null }
    >();
    for (let i = 0; i < availRaw.length; i++) {
      const r = availRaw[i];
      const known = parseBoolCell(r.known_at_issue, "known_at_issue", `AVAIL[${i}]`);
      let agg = availMap.get(r.feature_group);
      if (!agg) {
        agg = {
          total: 0,
          known: 0,
          evidence: r.evidence,
          sampleLatest: r.latest_source_time.trim() || null,
          sampleCutoff: r.cutoff_utc.trim() || null
        };
        availMap.set(r.feature_group, agg);
      }
      agg.total += 1;
      if (known) agg.known += 1;
    }

    const availSummaryByGroup = new Map<string, FeatureGroupAvailabilitySummary>();
    for (const [grp, agg] of Array.from(availMap.entries()).sort(([a], [b]) => a.localeCompare(b))) {
      const summary: FeatureGroupAvailabilitySummary = {
        feature_group: grp,
        total_origins: agg.total,
        known_at_issue_count: agg.known,
        blocked_count: agg.total - agg.known,
        known_at_issue_pct: agg.total > 0 ? (agg.known / agg.total) * 100 : 0,
        status: agg.known === agg.total && agg.total > 0 ? "available" : "blocked",
        sample_evidence: agg.evidence,
        sample_latest_source_time: agg.sampleLatest,
        sample_cutoff_utc: agg.sampleCutoff
      };
      featureGroupAvailability.push(summary);
      availSummaryByGroup.set(grp, summary);
    }

    // Group screening rows by feature
    const screenByFeature = new Map<string, FeatureScreeningFoldRow[]>();
    for (let i = 0; i < screenRaw.length; i++) {
      const r = screenRaw[i];
      const list = screenByFeature.get(r.feature) ?? [];
      list.push({
        fold_id: r.fold_id,
        n_fit: toSafeNonNegInt(r.n_fit, "n_fit", `SCREEN[${i}]`),
        missing_n: toSafeNonNegInt(r.missing_n, "missing_n", `SCREEN[${i}]`),
        constant: parseBoolCell(r.constant, "constant", `SCREEN[${i}]`),
        redundant_with: r.redundant_with.trim() || null,
        proposed_action: r.proposed_action,
        reason: r.reason
      });
      screenByFeature.set(r.feature, list);
    }

    for (const r of dictRaw) {
      let candidates: string[] = [];
      try {
        const parsed = JSON.parse(r.model_candidates) as unknown;
        if (Array.isArray(parsed)) candidates = parsed.map(String);
      } catch {
        candidates = r.model_candidates.split(",").map((s) => s.trim()).filter(Boolean);
      }
      const avail = availSummaryByGroup.get(r.source) ?? {
        feature_group: r.source,
        total_origins: 0,
        known_at_issue_count: 0,
        blocked_count: 0,
        known_at_issue_pct: 0,
        status: "blocked" as const,
        sample_evidence: "Unavailable",
        sample_latest_source_time: null,
        sample_cutoff_utc: null
      };

      const usedInFinalists: TrainedMethodId[] = [];
      for (const m of ["arima", "sarimax", "ridge", "xgboost"] as const) {
        if (modelMetadata[m].ordered_features.includes(r.feature)) {
          usedInFinalists.push(m);
        }
      }

      const dispositions = modelFeats
        .filter((mf) => mf.group === r.source || mf.ordered_features.includes(r.feature))
        .map((mf) => ({
          method_id: mf.method_id,
          config_id: mf.config_id,
          stage: mf.stage,
          chosen: mf.chosen,
          reason: mf.reason
        }));

      const foldRows = (screenByFeature.get(r.feature) ?? []).slice().sort((a, b) => a.fold_id.localeCompare(b.fold_id));

      features.push({
        feature: r.feature,
        group: r.source,
        formula: r.formula,
        unit: r.unit,
        dtype: r.dtype,
        latest_allowed: r.latest_allowed,
        missing_rule: r.missing_rule,
        model_candidates: candidates,
        issue_time_status: avail.status,
        stage: avail.status === "available" ? "selected" : "blocked",
        availability: avail,
        screening_by_fold: foldRows,
        used_in_finalists: usedInFinalists,
        model_dispositions: dispositions
      });
    }
    subsystems.features = true;
  } catch (err) {
    return fail(
      "Feature catalog validation failed.",
      `Features load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // EXPERIMENTS (STAT_FITS + ML_FITS + STAT_METRICS + ML_METRICS)
  // =========================================================================
  const experiments: ExperimentRecord[] = [];
  let totalFitRows = 0;
  let totalMetricRows = 0;

  try {
    const fitHeaders = [
      "method_id",
      "config_id",
      "fit_id",
      "phase",
      "fold_id",
      "train_start",
      "train_end",
      "n_train",
      "params",
      "warnings",
      "converged",
      "eligible",
      "elapsed_s",
      "reason"
    ];
    const metricHeaders = [
      "method_id",
      "config_id",
      "phase",
      "fold_id",
      "role",
      "n_origins",
      "n_hours",
      "mae",
      "rmse",
      "bias",
      "r2"
    ];

    const fits: FitLedgerRow[] = [];
    for (const fileId of ["STAT_FITS", "ML_FITS"] as const) {
      const raw = parseCsvFile(pathById.get(fileId)!, fitHeaders);
      totalFitRows += raw.length;
      for (let i = 0; i < raw.length; i++) {
        const r = raw[i];
        let paramsVal: Record<string, unknown> | string = r.params;
        if (r.params.trim().startsWith("{")) {
          try {
            paramsVal = JSON.parse(r.params) as Record<string, unknown>;
          } catch {
            paramsVal = r.params;
          }
        }
        fits.push({
          method_id: r.method_id as TrainedMethodId,
          config_id: r.config_id,
          fit_id: r.fit_id,
          phase: r.phase as Phase,
          fold_id: r.fold_id,
          train_start: r.train_start,
          train_end: r.train_end,
          n_train: toSafeNonNegInt(r.n_train, "n_train", `${fileId}[${i}]`),
          params: paramsVal,
          warnings: r.warnings.trim() || null,
          converged: parseOptionalBoolCell(r.converged, "converged", `${fileId}[${i}]`),
          eligible: parseBoolCell(r.eligible, "eligible", `${fileId}[${i}]`),
          elapsed_s: toNullableFiniteFloat(r.elapsed_s, "elapsed_s", `${fileId}[${i}]`),
          reason: r.reason.trim() || null
        });
      }
    }

    const metricsByKey = new Map<string, MetricLedgerRow>();
    for (const fileId of ["STAT_METRICS", "ML_METRICS"] as const) {
      const raw = parseCsvFile(pathById.get(fileId)!, metricHeaders);
      totalMetricRows += raw.length;
      for (let i = 0; i < raw.length; i++) {
        const r = raw[i];
        const mRow: MetricLedgerRow = {
          method_id: r.method_id as TrainedMethodId,
          config_id: r.config_id,
          phase: r.phase as Phase,
          fold_id: r.fold_id,
          role: r.role as Role,
          n_origins: toSafeNonNegInt(r.n_origins, "n_origins", `${fileId}[${i}]`),
          n_hours: toSafeNonNegInt(r.n_hours, "n_hours", `${fileId}[${i}]`),
          mae: toNullableFiniteFloat(r.mae, "mae", `${fileId}[${i}]`),
          rmse: toNullableFiniteFloat(r.rmse, "rmse", `${fileId}[${i}]`),
          bias: toNullableFiniteFloat(r.bias, "bias", `${fileId}[${i}]`),
          r2: toNullableFiniteFloat(r.r2, "r2", `${fileId}[${i}]`)
        };
        metricsByKey.set(`${mRow.method_id}|${mRow.config_id}|${mRow.phase}|${mRow.fold_id}`, mRow);
      }
    }

    for (const f of fits) {
      const m = metricsByKey.get(`${f.method_id}|${f.config_id}|${f.phase}|${f.fold_id}`) ?? null;
      experiments.push({
        method_id: f.method_id,
        config_id: f.config_id,
        fit_id: f.fit_id,
        phase: f.phase,
        fold_id: f.fold_id,
        role: m ? m.role : "ineligible",
        train_start: f.train_start,
        train_end: f.train_end,
        n_train: f.n_train,
        converged: f.converged,
        eligible: f.eligible,
        elapsed_s: f.elapsed_s,
        warnings: f.warnings,
        reason: f.reason,
        params: f.params,
        is_primary_finalist: primaryConfigs[f.method_id] === f.config_id,
        metrics: m
          ? {
              n_origins: m.n_origins,
              n_hours: m.n_hours,
              mae: m.mae,
              rmse: m.rmse,
              bias: m.bias,
              r2: m.r2
            }
          : null
      });
    }

    experiments.sort((a, b) => {
      if (a.phase !== b.phase) return PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
      if (a.method_id !== b.method_id) return a.method_id.localeCompare(b.method_id);
      if (a.config_id !== b.config_id) return a.config_id.localeCompare(b.config_id);
      return a.fold_id.localeCompare(b.fold_id);
    });
    subsystems.experiments = true;
  } catch (err) {
    return fail(
      "Experiment ledgers failed validation.",
      `Fits/metrics load error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // =========================================================================
  // ENGINEERING OVERVIEW & HEADLINE METRICS (Derived strictly from SCO/SEL)
  // =========================================================================
  const totalCalendarDays = analytics.tables.days.length;
  const complete24hDays = analytics.tables.days.filter((d) => d.is_complete_day).length;
  const engineering = buildEngineeringOverview(
    analytics.tables.coverage_details as unknown as Array<Record<string, unknown>>,
    totalCalendarDays,
    complete24hDays
  );
  subsystems.engineering = true;

  const findTestAllScore = (methodId: MethodId, metric: string, refId = "none"): ScoreRow | undefined =>
    scores.find(
      (s) =>
        s.phase === "test" &&
        s.fold_id === "none" &&
        s.method_id === methodId &&
        s.config_id === primaryConfigs[methodId] &&
        s.ref_id === refId &&
        s.slice === "all" &&
        s.slice_value === "all" &&
        s.metric === metric
    );

  const headlineMethods: ReleaseStore["headlineMetrics"]["methods"] = [];
  for (const methodId of ALL_METHODS) {
    const maeRow = findTestAllScore(methodId, "mae", "none");
    if (!maeRow || maeRow.value === null) {
      return fail("Final test headline MAE is missing from comparison scores.", `Missing test/all MAE for ${methodId}`);
    }
    const rmseRow = findTestAllScore(methodId, "rmse", "none");
    const biasRow = findTestAllScore(methodId, "bias", "none");
    const r2Row = findTestAllScore(methodId, "r2", "none");
    const skillRow = methodId === "weekly" ? undefined : findTestAllScore(methodId, "skill", "weekly");
    headlineMethods.push({
      method_id: methodId,
      config_id: primaryConfigs[methodId],
      role: maeRow.role,
      mae: maeRow.value,
      rmse: rmseRow?.value ?? null,
      bias: biasRow?.value ?? null,
      r2: r2Row?.value ?? null,
      skill_vs_weekly: skillRow?.value ?? null,
      n_days: maeRow.n_days,
      n_hours: maeRow.n_hours
    });
  }
  headlineMethods.sort((a, b) => a.mae - b.mae);

  const xgbMae = headlineMethods.find((m) => m.method_id === "xgboost")!.mae;
  const weeklyMae = headlineMethods.find((m) => m.method_id === "weekly")!.mae;
  const reductionPct = ((weeklyMae - xgbMae) / weeklyMae) * 100;

  const bootRow = findTestAllScore("xgboost", "paired_mae_delta", "weekly");
  const pairedBootstrap7d =
    bootRow && bootRow.value !== null && bootRow.interval_low !== null && bootRow.interval_high !== null
      ? {
          method_id: bootRow.method_id,
          ref_id: bootRow.ref_id,
          metric: bootRow.metric,
          value: bootRow.value,
          interval_low: bootRow.interval_low,
          interval_high: bootRow.interval_high,
          n_days: bootRow.n_days,
          n_hours: bootRow.n_hours,
          unit: bootRow.unit
        }
      : null;

  const availableConfigsByMethod = Object.fromEntries(
    Array.from(ALL_METHODS).map((m) => [m, Array.from(availableConfigsSets[m]).sort()])
  ) as Record<MethodId, string[]>;

  const store: ReleaseStore = {
    mode: "release",
    release: manifest.release,
    synthetic: false,
    loadedAtUtc: new Date().toISOString(),
    manifestSha256,
    manifest,
    verifiedArtifactDigests,
    subsystems,
    protocol,
    selection,
    governanceGates,
    analytics,
    primaryConfigs,
    defaultOrigin,
    availableOrigins: originCatalog.map((o) => o.origin),
    originCatalog,
    originByTs,
    baseByTs,
    enrichByTs,
    historyByOrigin,
    postRevealByOrigin,
    primarySeriesByOriginMethod,
    seriesByOriginMethodConfig,
    availableConfigsByMethod,
    localXaiByFullKey,
    localXaiComponentTemplates,
    localXaiScopeStats,
    globalXaiRows,
    modelMetadata,
    scores,
    scoresByPhase: {
      cv: scores.filter((s) => s.phase === "cv"),
      validation: scores.filter((s) => s.phase === "validation"),
      test: scores.filter((s) => s.phase === "test")
    },
    cases,
    features,
    featureGroupAvailability,
    experiments,
    engineering,
    counts: {
      verified_artifacts: verifiedArtifactDigests.size,
      base_hourly_rows: baseByTs.size,
      enrich_hourly_rows: enrichByTs.size,
      model_rows: modelRowsCount,
      eligible_origins: originCatalog.length,
      primary_prediction_points: originCatalog.length * ALL_METHODS.size * 24,
      total_prediction_rows: totalPredictionRows,
      primary_local_xai_keys: localXaiByFullKey.size,
      total_local_xai_rows: totalLocalXaiRows,
      total_global_xai_rows: globalXaiRows.length,
      total_score_rows: scores.length,
      total_case_rows: cases.length,
      total_fit_rows: totalFitRows,
      total_metric_rows: totalMetricRows,
      total_features: features.length
    },
    headlineMetrics: {
      phase: "test",
      n_origins: 180,
      n_hours: 4320,
      best_trained: String(selection.best_trained) as TrainedMethodId,
      best_benchmark: String(selection.best_benchmark) as BenchmarkMethodId,
      xgboost_vs_weekly_mae_reduction_pct: reductionPct,
      methods: headlineMethods,
      paired_bootstrap_7d: pairedBootstrap7d
    }
  };

  logger({
    level: "info",
    event: "release_store_ready",
    release: store.release,
    manifest_sha256: store.manifestSha256,
    verified_artifacts: store.counts.verified_artifacts,
    eligible_origins: store.counts.eligible_origins,
    primary_prediction_points: store.counts.primary_prediction_points,
    local_xai_keys: store.counts.primary_local_xai_keys,
    score_rows: store.counts.total_score_rows
  });

  return { store, subsystems };
}
