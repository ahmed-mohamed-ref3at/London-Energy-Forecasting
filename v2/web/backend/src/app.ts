import express, { NextFunction, Request, Response } from "express";
import { LoadAnalyticsResult, RealAnalyticsStore } from "./analyticsLoader.js";
import { queryRealAnalytics } from "./analyticsQuery.js";
import { serializeScoresToCsv } from "./csv.js";
import { LoadStoreResult, XAI_ABSOLUTE_TOLERANCES } from "./loader.js";
import { buildPlannerDayPayload, getPlannerStrategiesPayload } from "./plannerService.js";
import { buildFullForecastKey } from "./releaseLoader.js";
import {
  ApiEnvelope,
  ApiErrorBody,
  BenchmarkMethodId,
  HistoryPoint,
  LoadedStore,
  LoadReleaseResult,
  MethodId,
  Phase,
  PostRevealContext,
  PredRow,
  ReleaseStore,
  Role,
  ScoreRow,
  TrainedMethodId
} from "./types.js";
import {
  ACF_SERIES,
  addHoursToRecordedTimestamp,
  ADJUSTMENTS,
  ALL_METHODS,
  ANALYTICS_VIEWS,
  assertEnum,
  BENCHMARK_METHODS,
  CASE_REASONS,
  computeFilterHash,
  DAY_TYPES,
  decodeCursor,
  DEFAULT_PAGE_LIMIT,
  encodeCursor,
  ENGINEERING_STAGES,
  FEATURE_GROUPS,
  FEATURE_STAGES,
  FOLD_IDS,
  getSingleQueryParam,
  isMidnightRecordedTimestamp,
  isRecordedTimestamp,
  MAX_PAGE_LIMIT,
  MAX_QUERY_STRING_LENGTH,
  parseBooleanParam,
  parseHorizonParam,
  parseMethodListParam,
  parseOptionalBooleanParam,
  parsePageLimitParam,
  parseRecordedTimestampUtcMs,
  PHASES,
  ROLES,
  sanitizeClientErrorMessage,
  SCO_METRICS,
  SCO_SLICES,
  SEASONS,
  TIME_BANDS,
  TRAINED_METHODS,
  ValidationError,
  WEATHER_FIELDS,
  XAI_SCOPES
} from "./validators.js";

export interface CreateAppOptions {
  corsOrigins?: string[];
  enableRequestLogs?: boolean;
}

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
];

function resolveAllowedOrigins(custom?: string[]): Set<string> {
  if (custom) {
    return new Set(custom.map((o) => o.trim()).filter(Boolean));
  }
  const envRaw = process.env.CORS_ORIGINS;
  if (envRaw !== undefined && envRaw.trim().length > 0) {
    return new Set(
      envRaw
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean)
    );
  }
  return new Set(DEFAULT_CORS_ORIGINS);
}

function sendEnvelope<T>(
  res: Response,
  store: { release: string; synthetic: boolean },
  appliedFilters: Record<string, unknown>,
  data: T,
  status = 200
): void {
  res.setHeader("X-Release", store.release);
  res.setHeader("X-Synthetic", String(store.synthetic));
  const body: ApiEnvelope<T> = {
    release: store.release,
    synthetic: store.synthetic,
    applied_filters: appliedFilters,
    data
  };
  res.status(status).json(body);
}

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  field?: string,
  extra?: Record<string, unknown>
): void {
  const safeMessage = sanitizeClientErrorMessage(message, "Request could not be completed.");
  const body: ApiErrorBody & Record<string, unknown> = field
    ? { code, message: safeMessage, field, ...(extra ?? {}) }
    : { code, message: safeMessage, ...(extra ?? {}) };
  res.status(status).json(body);
}

const ROLE_PRIORITY: ReadonlyArray<Role> = ["finalist", "default", "reference", "candidate", "benchmark"];
const ACTUAL_AGREEMENT_ATOL = 1e-10;
const EXPERIMENT_ROLES = new Set<string>([...Array.from(ROLES), "ineligible"]);

const BENCHMARK_RULE_META: Record<
  BenchmarkMethodId,
  { rule: string; formula: string; lagHours: number[] }
> = {
  yesterday: {
    rule: "yesterday_same_hour",
    formula: "y_pred(t) = y(t - 24h)",
    lagHours: [24]
  },
  weekly: {
    rule: "weekly_same_hour",
    formula: "y_pred(t) = y(t - 168h)",
    lagHours: [168]
  },
  four_week: {
    rule: "four_week_same_hour_mean",
    formula: "y_pred(t) = mean(y(t - 168h), y(t - 336h), y(t - 504h), y(t - 672h))",
    lagHours: [168, 336, 504, 672]
  }
};

function extractOriginScopedHistory(store: LoadedStore, origin: string): HistoryPoint[] {
  const preData = store.dataset.reveal_states?.pre_reveal?.data;
  if (!preData || !Array.isArray(preData.history)) {
    return [];
  }
  if (preData.origin !== undefined && preData.origin !== origin) {
    return [];
  }
  if (preData.origin === undefined && store.dataset.predictions.some((row) => row.origin !== origin)) {
    return [];
  }
  const originMs = parseRecordedTimestampUtcMs(origin);
  if (originMs === null) {
    return [];
  }

  const startMs = originMs - 168 * 3_600_000;
  const observations = new Map<string, HistoryPoint>();
  const conflicts = new Set<string>();
  for (const { target_ts, y } of preData.history) {
    const time = parseRecordedTimestampUtcMs(target_ts);
    if (time === null || time < startMs || time >= originMs || conflicts.has(target_ts)) continue;
    const previous = observations.get(target_ts);
    if (previous && previous.y !== y) {
      observations.delete(target_ts);
      conflicts.add(target_ts);
    } else {
      observations.set(target_ts, { target_ts, y });
    }
  }
  return [...observations.values()].sort((a, b) => a.target_ts.localeCompare(b.target_ts));
}

function extractOriginScopedPostRevealContext(
  store: LoadedStore,
  origin: string,
  targetTimestamps: ReadonlySet<string>
): PostRevealContext | null {
  const postData = store.dataset.reveal_states?.post_reveal?.data;
  if (!postData || !postData.post_reveal_context) {
    return null;
  }
  if (postData.origin !== undefined && postData.origin !== origin) {
    return null;
  }
  const ctx = postData.post_reveal_context;
  if (typeof ctx !== "object" || ctx === null || Array.isArray(ctx)) {
    return null;
  }
  if (!isRecordedTimestamp(ctx.target_ts) || !targetTimestamps.has(ctx.target_ts)) {
    return null;
  }
  return ctx;
}

function areSeriesAligned(modelRows: ReadonlyArray<PredRow>, benchRows: ReadonlyArray<PredRow>): boolean {
  if (modelRows.length !== 24 || benchRows.length !== 24) {
    return false;
  }
  for (let i = 0; i < 24; i++) {
    const m = modelRows[i];
    const b = benchRows[i];
    if (
      m.h !== i + 1 ||
      b.h !== i + 1 ||
      b.phase !== m.phase ||
      b.fold_id !== m.fold_id ||
      b.origin !== m.origin ||
      b.target_ts !== m.target_ts ||
      Math.abs(b.y_true - m.y_true) > ACTUAL_AGREEMENT_ATOL
    ) {
      return false;
    }
  }
  return true;
}

function selectCanonicalPredictionSeries(
  rows: ReadonlyArray<PredRow>,
  origin: string,
  methodId: MethodId,
  phase?: Phase,
  foldId?: string
): PredRow[] {
  const matching = rows.filter(
    (r) =>
      r.origin === origin &&
      r.method_id === methodId &&
      (phase === undefined || r.phase === phase) &&
      (foldId === undefined || r.fold_id === foldId)
  );
  if (matching.length === 0) {
    return [];
  }

  const groups = new Map<string, PredRow[]>();
  for (const row of matching) {
    const key = JSON.stringify([row.phase, row.fold_id, row.config_id, row.fit_id, row.role]);
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }

  const sortedGroups = Array.from(groups.values()).sort((a, b) => {
    const prioA = ROLE_PRIORITY.indexOf(a[0].role);
    const prioB = ROLE_PRIORITY.indexOf(b[0].role);
    if (prioA !== prioB) return prioA - prioB;
    return a[0].config_id.localeCompare(b[0].config_id);
  });

  return sortedGroups[0].slice().sort((a, b) => a.h - b.h);
}

interface ComparisonFilterResult {
  appliedFilters: Record<string, unknown>;
  rows: ScoreRow[];
}

function filterComparisonScores(
  req: Request,
  allScores: ReadonlyArray<ScoreRow>,
  scoresByPhase?: Record<Phase, ScoreRow[]>
): ComparisonFilterResult {
  const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
  const foldId = assertEnum(getSingleQueryParam(req.query.fold_id, "fold_id"), FOLD_IDS, "fold_id");
  const role = assertEnum(getSingleQueryParam(req.query.role, "role"), ROLES, "role");
  const metric = assertEnum(getSingleQueryParam(req.query.metric, "metric"), SCO_METRICS, "metric");
  const slice = assertEnum(getSingleQueryParam(req.query.slice, "slice"), SCO_SLICES, "slice");
  const sliceValue = getSingleQueryParam(req.query.slice_value, "slice_value");
  const configId = getSingleQueryParam(req.query.config_id, "config_id");
  const refIdRaw = getSingleQueryParam(req.query.ref_id, "ref_id");
  const methods = parseMethodListParam(req.query.methods, "methods", false);

  let refId: string | undefined;
  if (refIdRaw !== undefined) {
    if (refIdRaw !== "none" && !ALL_METHODS.has(refIdRaw as MethodId)) {
      throw new ValidationError(
        422,
        "INVALID_PARAMETER",
        `Unsupported value '${refIdRaw}' for 'ref_id'.`,
        "ref_id"
      );
    }
    refId = refIdRaw;
  }

  const appliedFilters: Record<string, unknown> = {};
  if (phase !== undefined) appliedFilters.phase = phase;
  if (foldId !== undefined) appliedFilters.fold_id = foldId;
  if (methods !== undefined) appliedFilters.methods = methods;
  if (configId !== undefined) appliedFilters.config_id = configId;
  if (role !== undefined) appliedFilters.role = role;
  if (metric !== undefined) appliedFilters.metric = metric;
  if (slice !== undefined) appliedFilters.slice = slice;
  if (sliceValue !== undefined) appliedFilters.slice_value = sliceValue;
  if (refId !== undefined) appliedFilters.ref_id = refId;

  const baseList = phase !== undefined && scoresByPhase ? scoresByPhase[phase] : allScores;
  const rows = baseList.filter((row) => {
    if (phase !== undefined && row.phase !== phase) return false;
    if (foldId !== undefined && row.fold_id !== foldId) return false;
    if (methods !== undefined && !methods.includes(row.method_id)) return false;
    if (configId !== undefined && row.config_id !== configId) return false;
    if (role !== undefined && row.role !== role) return false;
    if (metric !== undefined && row.metric !== metric) return false;
    if (slice !== undefined && row.slice !== slice) return false;
    if (sliceValue !== undefined && row.slice_value !== sliceValue) return false;
    if (refId !== undefined && row.ref_id !== refId) return false;
    return true;
  });

  return { appliedFilters, rows };
}

function paginateArray<T>(
  rows: ReadonlyArray<T>,
  release: string,
  filterObj: Record<string, unknown>,
  cursorRaw: string | undefined,
  limit: number
): {
  page: T[];
  total_rows: number;
  returned_rows: number;
  limit: number;
  next_cursor: string | null;
} {
  const filterHash = computeFilterHash(filterObj);
  const offset = cursorRaw !== undefined ? decodeCursor(cursorRaw, release, filterHash, rows.length) : 0;
  const page = rows.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  const nextCursor = nextOffset < rows.length ? encodeCursor(release, filterHash, nextOffset) : null;
  return {
    page,
    total_rows: rows.length,
    returned_rows: page.length,
    limit,
    next_cursor: nextCursor
  };
}

function buildReleaseMetaPayload(store: ReleaseStore): Record<string, unknown> {
  const baseMeta = store.analytics.meta;
  return {
    ...baseMeta,
    protocol_version: store.protocol.version,
    protocol_status: store.protocol.status,
    scientific_checkpoint: store.manifest.scientific_checkpoint,
    source_commit: store.manifest.source_commit,
    manifest_sha256: store.manifestSha256,
    evidence_counts: {
      ...(typeof baseMeta.evidence_counts === "object" && baseMeta.evidence_counts !== null
        ? (baseMeta.evidence_counts as Record<string, unknown>)
        : {}),
      verified_consumer_artifacts: store.counts.verified_artifacts,
      model_rows: store.counts.model_rows,
      eligible_origins: store.counts.eligible_origins,
      primary_prediction_points: store.counts.primary_prediction_points,
      total_prediction_rows: store.counts.total_prediction_rows,
      primary_local_xai_keys: store.counts.primary_local_xai_keys,
      total_local_xai_rows: store.counts.total_local_xai_rows,
      total_global_xai_rows: store.counts.total_global_xai_rows,
      total_score_rows: store.counts.total_score_rows,
      total_case_rows: store.counts.total_case_rows,
      total_fit_rows: store.counts.total_fit_rows,
      total_features: store.counts.total_features
    },
    default_origin: store.defaultOrigin,
    default_origin_rule:
      "Earliest eligible origin with complete 168-hour pre-origin history in BASE, primary XGBoost 24-hour forecast, and validated local XAI across all 24 horizons (independent of error).",
    available_origins: store.availableOrigins,
    origin_catalog: store.originCatalog.map((o) => ({
      origin: o.origin,
      phase: o.phase,
      fold_id: o.fold_id
    })),
    primary_configs: store.primaryConfigs,
    available_configs_by_method: store.availableConfigsByMethod,
    selection_summary: {
      status: store.selection.status,
      decision_date: store.selection.decision_date,
      best_trained: store.selection.best_trained,
      best_benchmark: store.selection.best_benchmark,
      frozen_selection_sha256: store.verifiedArtifactDigests.get("SEL")!.sha256
    },
    headline_metrics: store.headlineMetrics,
    milestones: store.governanceGates
  };
}

function buildReleaseMethodsPayload(store: ReleaseStore): Record<string, unknown> {
  const baseMethods = store.analytics.methods;
  return {
    ...baseMethods,
    protocol_version: store.protocol.version,
    protocol_status: store.protocol.status,
    protocol_tolerances: store.protocol.tolerance ?? null,
    benchmark_rules: store.protocol.benchmark_rules ?? null,
    selection_rules: {
      rule: store.protocol.selection_rule ?? null,
      tie_handling: store.protocol.tie_handling ?? null,
      best_trained: store.selection.best_trained,
      best_benchmark: store.selection.best_benchmark,
      frozen_selection_sha256: store.verifiedArtifactDigests.get("SEL")!.sha256
    },
    paired_bootstrap: store.protocol.paired_bootstrap ?? null,
    governance_gates: store.governanceGates,
    accepted_limitations: [
      {
        id: "V1_TEST_EXPOSURE",
        severity: "mandatory_disclosure",
        status: "permanent_constraint",
        summary:
          "The final historical test period [2013-09-01T00:00:00, 2014-02-28T00:00:00) (180 origins / 4,320 hours) was previously exposed in V1 and is not a genuinely unseen holdout."
      },
      {
        id: "WEATHER_FALLBACK",
        severity: "protocol_rule",
        status: "enforced",
        summary:
          "Predictive weather is excluded under approved A3.weather fallback because ERA5 reanalysis lacks verified historical as-issued release/receipt timestamps; realized weather is retrospective and post-reveal only under assumed_gmt."
      },
      {
        id: "P3-01",
        severity: "high",
        status: "accepted_operational_limitation",
        summary:
          "Operational release (Mode A) serves verified frozen ledgers; clean canonical-inputs-only CLI regeneration of CV/validation outputs remains unavailable (documented in v2/docs/operation_guide.md)."
      },
      {
        id: "P3-02",
        severity: "medium",
        status: "accepted_technical_limitation",
        summary:
          "SARIMAX final refit exhibits tiny numerical sensitivity under single-thread BLAS (+0.000002288 MAE) while matching default MKL reproduces 0.0 difference and persisted bundle replay is verified."
      },
      {
        id: "P3-03",
        severity: "medium",
        status: "enforced_at_serving_boundary",
        summary:
          "Upstream Python validators remain frozen; this Node.js serving layer independently enforces all 7 mandatory XAI, key-equality, timestamp, finite, component-set, and tolerance safeguards before readiness."
      },
      {
        id: "NO_BANK_HOLIDAYS",
        severity: "modeling_scope",
        status: "disclosed",
        summary:
          "No UK bank-holiday indicator is modeled in the frozen 15-feature calendar/lag/history set (e.g., Boxing Day 2013-12-26 appears as the high_error representative case)."
      }
    ],
    reproducibility: {
      operational_mode: "Mode A — Operational serving of SHA-256 verified frozen A4.final ledgers",
      manifest_path: "v2/docs/consumer_artifact_manifest.json",
      manifest_sha256: store.manifestSha256,
      verified_artifacts_count: store.counts.verified_artifacts,
      model_bundles: store.modelMetadata
    }
  };
}

export function createApp(
  loadResult: LoadStoreResult,
  analyticsResult?: LoadAnalyticsResult,
  releaseResult?: LoadReleaseResult,
  options?: CreateAppOptions
): express.Express {
  const app = express();
  app.disable("x-powered-by");

  const allowedOrigins = resolveAllowedOrigins(options?.corsOrigins);
  const enableLogs =
    options?.enableRequestLogs ??
    ((process.env.LOG_LEVEL ?? "").toLowerCase() !== "silent" && process.env.NODE_ENV !== "test");

  // Security headers + query size bound + configured CORS allowlist
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Vary", "Origin");

    const originHeader = req.headers.origin;
    if (typeof originHeader === "string" && originHeader.length > 0) {
      if (allowedOrigins.has(originHeader)) {
        res.setHeader("Access-Control-Allow-Origin", originHeader);
        res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
        res.setHeader(
          "Access-Control-Expose-Headers",
          "X-Release, X-Synthetic, X-Reveal-State, X-Total-Rows, Content-Disposition"
        );
        if (req.method === "OPTIONS") {
          res.status(204).end();
          return;
        }
      } else if (req.method === "OPTIONS") {
        sendError(res, 403, "CORS_ORIGIN_DENIED", "Origin is not permitted by backend CORS policy.");
        return;
      }
    } else if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    if (req.originalUrl.length > MAX_QUERY_STRING_LENGTH) {
      sendError(res, 414, "URI_TOO_LONG", "Request URL exceeds maximum permitted length.");
      return;
    }

    if (enableLogs) {
      const startNs = process.hrtime.bigint();
      res.on("finish", () => {
        const durMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        console.log(
          JSON.stringify({
            ts: new Date().toISOString(),
            level: "info",
            event: "http_request",
            method: req.method,
            path: req.path,
            status: res.statusCode,
            duration_ms: Number(durMs.toFixed(2))
          })
        );
      });
    }

    next();
  });

  app.use(express.json({ limit: "16kb" }));

  const releaseMode = releaseResult !== undefined;
  const releaseStore: ReleaseStore | null = releaseResult?.store ?? null;
  const analyticsMode = !releaseMode && analyticsResult !== undefined;
  const analyticsStore: RealAnalyticsStore | null = analyticsResult?.store ?? null;

  const sendUnavailable = (res: Response, customMsg?: string, extra?: Record<string, unknown>): void => {
    res.setHeader("Cache-Control", "no-store");
    if (releaseMode) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        customMsg ?? releaseResult?.error ?? "Validated serving release is currently unavailable.",
        undefined,
        extra
      );
      return;
    }
    if (analyticsMode) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        customMsg ?? analyticsResult?.error ?? "Real analytical artifacts are currently unavailable.",
        undefined,
        extra
      );
      return;
    }
    sendError(
      res,
      503,
      "RELEASE_UNAVAILABLE",
      customMsg ?? loadResult.error ?? "Serving release is currently unavailable.",
      undefined,
      extra
    );
  };

  const requireStore = (_req: Request, res: Response, next: NextFunction): void => {
    if (releaseMode) {
      if (!releaseStore) {
        sendUnavailable(res);
        return;
      }
      next();
      return;
    }
    if (analyticsMode) {
      if (!analyticsStore) {
        sendUnavailable(res);
        return;
      }
      sendUnavailable(
        res,
        "Forecast and model comparison artifacts are not available in analytics-only mode (J3)."
      );
      return;
    }
    if (!loadResult.store) {
      sendUnavailable(res);
      return;
    }
    next();
  };

  const requireReleaseOnly = (_req: Request, res: Response, next: NextFunction): void => {
    if (releaseMode && releaseStore) {
      next();
      return;
    }
    if (releaseMode) {
      sendUnavailable(res);
      return;
    }
    sendUnavailable(
      res,
      "This endpoint requires full validated release mode (DATA_MODE=release)."
    );
  };

  // =========================================================================
  // 1. Process Liveness (independent of scientific readiness)
  // =========================================================================
  app.get("/api/live", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({ status: "alive" });
  });

  // =========================================================================
  // 2. Readiness / Health
  // =========================================================================
  app.get("/api/health", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    if (releaseMode) {
      if (!releaseStore) {
        sendUnavailable(
          res,
          releaseResult?.error ?? "Validated serving release is currently unavailable.",
          releaseResult?.subsystems ? { subsystems: releaseResult.subsystems } : undefined
        );
        return;
      }
      sendEnvelope(res, releaseStore, {}, {
        status: "ready",
        mode: "release",
        release: releaseStore.release,
        synthetic: false,
        analytics_ready: releaseStore.subsystems.analytics,
        forecast_ready: releaseStore.subsystems.replay,
        xai_ready: releaseStore.subsystems.xai,
        comparison_ready: releaseStore.subsystems.comparison,
        cases_ready: releaseStore.subsystems.cases,
        engineering_ready: releaseStore.subsystems.engineering,
        features_ready: releaseStore.subsystems.features,
        experiments_ready: releaseStore.subsystems.experiments,
        manifest_sha256: releaseStore.manifestSha256,
        verified_artifacts_count: releaseStore.counts.verified_artifacts,
        loaded_at_utc: releaseStore.loadedAtUtc,
        subsystems: releaseStore.subsystems
      });
      return;
    }
    if (analyticsMode) {
      if (!analyticsStore) {
        sendUnavailable(res);
        return;
      }
      sendEnvelope(res, analyticsStore, {}, {
        status: "ready",
        mode: analyticsStore.mode,
        release: analyticsStore.release,
        synthetic: analyticsStore.synthetic,
        analytics_ready: true,
        forecast_ready: false
      });
      return;
    }
    if (!loadResult.store) {
      sendUnavailable(res);
      return;
    }
    const store = loadResult.store;
    sendEnvelope(res, store, {}, {
      status: "ready",
      mode: store.mode,
      release: store.release,
      synthetic: store.synthetic
    });
  });

  // =========================================================================
  // 3. Metadata
  // =========================================================================
  app.get("/api/meta", (_req: Request, res: Response) => {
    if (releaseMode) {
      if (!releaseStore) {
        sendUnavailable(res);
        return;
      }
      res.setHeader("Cache-Control", "public, max-age=300");
      sendEnvelope(res, releaseStore, {}, buildReleaseMetaPayload(releaseStore));
      return;
    }
    if (analyticsMode) {
      if (!analyticsStore) {
        sendUnavailable(res);
        return;
      }
      sendEnvelope(res, analyticsStore, {}, {
        ...analyticsStore.meta,
        protocol_version: analyticsStore.protocol?.version ?? "2.0-draft.2"
      });
      return;
    }
    if (!loadResult.store) {
      sendUnavailable(res);
      return;
    }
    const store = loadResult.store;
    const availableOrigins = Array.from(
      new Set(store.dataset.predictions.map((p) => p.origin))
    ).sort();

    sendEnvelope(res, store, {}, {
      ...store.dataset.meta,
      protocol_version: store.protocol?.version ?? store.dataset.protocol_version,
      available_origins: availableOrigins
    });
  });

  // =========================================================================
  // 4. Methodology, Governance & Scientific Framing
  // =========================================================================
  app.get("/api/methods", (_req: Request, res: Response) => {
    if (releaseMode) {
      if (!releaseStore) {
        sendUnavailable(res);
        return;
      }
      res.setHeader("Cache-Control", "public, max-age=300");
      sendEnvelope(res, releaseStore, {}, buildReleaseMethodsPayload(releaseStore));
      return;
    }
    if (analyticsMode) {
      if (!analyticsStore) {
        sendUnavailable(res);
        return;
      }
      sendEnvelope(res, analyticsStore, {}, analyticsStore.methods);
      return;
    }
    if (!loadResult.store) {
      sendUnavailable(res);
      return;
    }
    const store = loadResult.store;
    const meta = store.dataset.meta;
    const protocol = store.protocol;
    sendEnvelope(res, store, {}, {
      target: protocol?.target ?? meta.target,
      unit: protocol?.unit ?? meta.unit,
      population_note: meta.population_note,
      clock: meta.clock,
      weather: meta.weather,
      exposure_note: protocol?.exposure ?? meta.exposure_note,
      reveal_policy: protocol?.reveal_rule ?? meta.reveal_policy,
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
      sources: meta.sources ?? []
    });
  });

  // =========================================================================
  // 5. Energy Analytics (Unified real Y3/Y4 + J3 tables in release & analytics)
  // =========================================================================
  app.get("/api/analytics", (req: Request, res: Response) => {
    if (releaseMode && !releaseStore) {
      sendUnavailable(res);
      return;
    }
    if (analyticsMode && !analyticsStore) {
      sendUnavailable(res);
      return;
    }
    if (!releaseMode && !analyticsMode && !loadResult.store) {
      sendUnavailable(res);
      return;
    }

    const view = assertEnum(getSingleQueryParam(req.query.view, "view"), ANALYTICS_VIEWS, "view", true)!;
    if (view === "acf" || view === "heatmap" || view === "coverage_details") {
      for (const field of ["date_from", "date_to", "stat"]) {
        if (req.query[field] !== undefined) {
          throw new ValidationError(
            400,
            "UNSUPPORTED_FILTER_COMBINATION",
            `Filter '${field}' is not supported on view='${view}'.`,
            field
          );
        }
      }
    }
    const period = getSingleQueryParam(req.query.period, "period");
    const season = assertEnum(getSingleQueryParam(req.query.season, "season"), SEASONS, "season");
    const dayType = assertEnum(getSingleQueryParam(req.query.day_type, "day_type"), DAY_TYPES, "day_type");
    const weekday = getSingleQueryParam(req.query.weekday, "weekday");
    const hourBin = getSingleQueryParam(req.query.hour_bin, "hour_bin");
    const timeBand = assertEnum(getSingleQueryParam(req.query.time_band, "time_band"), TIME_BANDS, "time_band");
    const field = assertEnum(getSingleQueryParam(req.query.field, "field"), WEATHER_FIELDS, "field");
    const adjustment = assertEnum(
      getSingleQueryParam(req.query.adjustment, "adjustment"),
      ADJUSTMENTS,
      "adjustment"
    );
    const countBand = getSingleQueryParam(req.query.count_band, "count_band");
    const lagHoursRaw = getSingleQueryParam(req.query.lag_hours, "lag_hours");
    const series = assertEnum(getSingleQueryParam(req.query.series, "series"), ACF_SERIES, "series");
    const measure = getSingleQueryParam(req.query.measure, "measure");
    const bin = getSingleQueryParam(req.query.bin, "bin");
    const stat = getSingleQueryParam(req.query.stat, "stat");
    const dateFrom = getSingleQueryParam(req.query.date_from, "date_from");
    const dateTo = getSingleQueryParam(req.query.date_to, "date_to");

    let lagHours: number | undefined;
    if (lagHoursRaw !== undefined) {
      if (view === "acf") {
        if (!/^\d+$/.test(lagHoursRaw) || Number(lagHoursRaw) < 0 || Number(lagHoursRaw) > 336) {
          throw new ValidationError(
            422,
            "INVALID_PARAMETER",
            "Parameter 'lag_hours' on view='acf' must be an integer between 0 and 336.",
            "lag_hours"
          );
        }
        lagHours = Number(lagHoursRaw);
      } else {
        if (lagHoursRaw !== "24" && lagHoursRaw !== "168") {
          throw new ValidationError(422, "INVALID_PARAMETER", "Parameter 'lag_hours' must be 24 or 168.", "lag_hours");
        }
        lagHours = Number(lagHoursRaw);
      }
    }

    const appliedFilters: Record<string, unknown> = { view };
    if (period !== undefined) appliedFilters.period = period;
    if (season !== undefined) appliedFilters.season = season;
    if (dayType !== undefined) appliedFilters.day_type = dayType;
    if (weekday !== undefined) appliedFilters.weekday = weekday;
    if (hourBin !== undefined) appliedFilters.hour_bin = hourBin;
    if (timeBand !== undefined) appliedFilters.time_band = timeBand;
    if (field !== undefined) appliedFilters.field = field;
    if (adjustment !== undefined) appliedFilters.adjustment = adjustment;
    if (countBand !== undefined) appliedFilters.count_band = countBand;
    if (lagHours !== undefined) appliedFilters.lag_hours = lagHours;
    if (series !== undefined) appliedFilters.series = series;
    if (measure !== undefined) appliedFilters.measure = measure;
    if (bin !== undefined) appliedFilters.bin = bin;
    if (stat !== undefined) appliedFilters.stat = stat;
    if (dateFrom !== undefined) appliedFilters.date_from = dateFrom;
    if (dateTo !== undefined) appliedFilters.date_to = dateTo;

    if (releaseMode && releaseStore) {
      const result = queryRealAnalytics(releaseStore.analytics, {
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
      });
      res.setHeader("Cache-Control", "public, max-age=300");
      sendEnvelope(res, releaseStore, appliedFilters, result);
      return;
    }

    if (analyticsMode && analyticsStore) {
      const result = queryRealAnalytics(analyticsStore, {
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
      });
      sendEnvelope(res, analyticsStore, appliedFilters, result);
      return;
    }

    const store = loadResult.store!;

    if (view === "profile" && season && season !== "all" && weekday && weekday !== "all") {
      throw new ValidationError(
        422,
        "UNSUPPORTED_FILTER_COMBINATION",
        "Simultaneous 'season' and 'weekday' filtering is not supported on view='profile'.",
        "weekday"
      );
    }
    if (
      (view === "weather" || view === "weather_bins" || view === "assoc" || view === "weather_assoc") &&
      season &&
      season !== "all" &&
      dayType &&
      dayType !== "all"
    ) {
      throw new ValidationError(
        422,
        "UNSUPPORTED_FILTER_COMBINATION",
        "Simultaneous 'season' and 'day_type' filtering is not supported on weather views.",
        "day_type"
      );
    }

    const viewMatcher = (rowView: unknown): boolean => {
      if (typeof rowView !== "string") return false;
      if (view === "weather" || view === "weather_bins") {
        return rowView === "weather_bins" || rowView === "weather_bins_missing";
      }
      if (view === "assoc" || view === "weather_assoc") {
        return rowView === "weather_assoc";
      }
      if (view === "enriched") {
        return rowView === "enriched_hour" || rowView === "enriched_hour_missing_weather";
      }
      return rowView === view;
    };

    const rows = store.dataset.analytics.filter((row) => {
      if (!viewMatcher(row.view)) return false;
      if (period !== undefined && row.period !== period) return false;
      if (season !== undefined && row.season !== season) return false;
      if (dayType !== undefined && row.day_type !== dayType) return false;
      if (weekday !== undefined && row.weekday !== weekday) return false;
      if (hourBin !== undefined && row.hour_bin !== hourBin) return false;
      if (timeBand !== undefined && row.time_band !== timeBand) return false;
      if (field !== undefined && row.field !== field) return false;
      if (adjustment !== undefined && row.adjustment !== adjustment) return false;
      if (countBand !== undefined && row.count_band !== countBand) return false;
      if (lagHours !== undefined && row.lag_hours !== lagHours) return false;
      if (measure !== undefined && row.measure !== measure) return false;
      if (bin !== undefined && row.bin !== bin) return false;
      if (stat !== undefined && row.stat !== stat) return false;
      return true;
    });

    sendEnvelope(res, store, appliedFilters, {
      view,
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0
        ? { reason: `No analytical rows match the requested filter slice for view='${view}'.` }
        : {}),
      rows
    });
  });

  // =========================================================================
  // 6. Forecast Replay (Single Method — all 7 primary methods + optional controls)
  // =========================================================================
  app.get("/api/forecast", requireStore, (req: Request, res: Response) => {
    const origin = getSingleQueryParam(req.query.origin, "origin");
    if (!origin) {
      throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required.", "origin");
    }
    if (!isMidnightRecordedTimestamp(origin)) {
      throw new ValidationError(
        422,
        "INVALID_TIMESTAMP",
        "Parameter 'origin' must be a timezone-naive midnight recorded timestamp YYYY-MM-DDT00:00:00.",
        "origin"
      );
    }

    const methodId = assertEnum(
      getSingleQueryParam(req.query.method_id, "method_id"),
      ALL_METHODS,
      "method_id",
      true
    )!;

    const configIdParam = getSingleQueryParam(req.query.config_id, "config_id");
    const benchmarkRaw = getSingleQueryParam(req.query.benchmark_id, "benchmark_id");
    let benchmarkId: BenchmarkMethodId | "none" | undefined;
    if (benchmarkRaw !== undefined) {
      if (benchmarkRaw === "none") {
        benchmarkId = "none";
      } else if (BENCHMARK_METHODS.has(benchmarkRaw as BenchmarkMethodId)) {
        benchmarkId = benchmarkRaw as BenchmarkMethodId;
      } else {
        throw new ValidationError(
          422,
          "INVALID_PARAMETER",
          `Unsupported benchmark_id '${benchmarkRaw}'. Allowed: yesterday, weekly, four_week, none.`,
          "benchmark_id"
        );
      }
    }

    const reveal = parseBooleanParam(req.query.reveal, "reveal", false);

    let modelRows: PredRow[];
    let benchRows: PredRow[] | null = null;
    let history: HistoryPoint[];
    let postRevealContext: PostRevealContext | null = null;
    let unit: string;
    let envelopeSource: { release: string; synthetic: boolean };

    if (releaseMode && releaseStore) {
      const resolvedConfig = configIdParam ?? releaseStore.primaryConfigs[methodId];
      modelRows = releaseStore.seriesByOriginMethodConfig.get(`${origin}|${methodId}|${resolvedConfig}`) ?? [];
      if (modelRows.length === 0) {
        sendError(
          res,
          404,
          "FORECAST_NOT_FOUND",
          `No forecast available for origin='${origin}', method_id='${methodId}', config_id='${resolvedConfig}'.`,
          "origin"
        );
        return;
      }
      if (benchmarkId && benchmarkId !== "none") {
        const b = releaseStore.primarySeriesByOriginMethod.get(`${origin}|${benchmarkId}`);
        if (!b || b.length !== 24) {
          sendError(
            res,
            404,
            "BENCHMARK_NOT_FOUND",
            `Benchmark '${benchmarkId}' is unavailable for origin='${origin}'.`,
            "benchmark_id"
          );
          return;
        }
        if (!areSeriesAligned(modelRows, b)) {
          sendUnavailable(res, `Benchmark '${benchmarkId}' is misaligned with model '${methodId}'.`);
          return;
        }
        benchRows = b;
      }
      history = releaseStore.historyByOrigin.get(origin) ?? [];
      if (reveal) {
        postRevealContext = releaseStore.postRevealByOrigin.get(origin) ?? null;
      }
      unit = releaseStore.protocol.unit;
      envelopeSource = releaseStore;
    } else {
      const store = loadResult.store!;
      modelRows = selectCanonicalPredictionSeries(store.dataset.predictions, origin, methodId);
      if (modelRows.length === 0) {
        sendError(
          res,
          404,
          "FORECAST_NOT_FOUND",
          `No forecast available for origin='${origin}' and method_id='${methodId}'.`,
          "origin"
        );
        return;
      }
      if (modelRows.length !== 24 || modelRows.some((r, idx) => r.h !== idx + 1)) {
        sendUnavailable(res, `Forecast for origin='${origin}' and method_id='${methodId}' is incomplete.`);
        return;
      }
      const first = modelRows[0];
      if (benchmarkId && benchmarkId !== "none") {
        const b = selectCanonicalPredictionSeries(
          store.dataset.predictions,
          origin,
          benchmarkId,
          first.phase,
          first.fold_id
        );
        if (b.length === 0) {
          sendError(
            res,
            404,
            "BENCHMARK_NOT_FOUND",
            `Benchmark '${benchmarkId}' is unavailable for origin='${origin}'.`,
            "benchmark_id"
          );
          return;
        }
        if (!areSeriesAligned(modelRows, b)) {
          sendUnavailable(res, `Benchmark '${benchmarkId}' is misaligned with model '${methodId}'.`);
          return;
        }
        benchRows = b;
      }
      history = extractOriginScopedHistory(store, origin);
      if (reveal) {
        const targetSet = new Set(modelRows.map((r) => r.target_ts));
        postRevealContext = extractOriginScopedPostRevealContext(store, origin, targetSet);
      }
      unit = String(store.dataset.meta.unit ?? "kWh per complete home-hour");
      envelopeSource = store;
    }

    const first = modelRows[0];
    const benchByH = new Map<number, number>();
    if (benchRows) {
      for (const b of benchRows) {
        benchByH.set(b.h, b.y_pred);
      }
    }

    const appliedFilters: Record<string, unknown> = {
      origin,
      method_id: methodId,
      ...(configIdParam !== undefined ? { config_id: configIdParam } : {}),
      ...(benchmarkId ? { benchmark_id: benchmarkId } : {}),
      reveal
    };

    if (!reveal) {
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader("X-Reveal-State", "pre_reveal");

      const points = modelRows.map((row) => {
        const pt: Record<string, unknown> = {
          target_ts: row.target_ts,
          h: row.h,
          y_pred: row.y_pred
        };
        if (benchByH.has(row.h)) {
          pt.benchmark_pred = benchByH.get(row.h);
        }
        return pt;
      });

      sendEnvelope(res, envelopeSource, appliedFilters, {
        origin: first.origin,
        method_id: first.method_id,
        config_id: first.config_id,
        fit_id: first.fit_id,
        phase: first.phase,
        fold_id: first.fold_id,
        ...(benchmarkId && benchmarkId !== "none" ? { benchmark_id: benchmarkId } : {}),
        unit,
        revealed: false,
        history,
        points
      });
      return;
    }

    // Post-reveal: private, no-store cache isolation; unchanged y_pred + actuals, errors, and context
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Reveal-State", "post_reveal");

    let absErrorSum = 0;
    let benchAbsErrorSum = 0;
    const points = modelRows.map((row) => {
      const signedError = row.y_pred - row.y_true;
      absErrorSum += Math.abs(signedError);
      const pt: Record<string, unknown> = {
        target_ts: row.target_ts,
        h: row.h,
        y_pred: row.y_pred,
        y_true: row.y_true,
        signed_error: signedError
      };
      if (benchByH.has(row.h)) {
        const bp = benchByH.get(row.h)!;
        pt.benchmark_pred = bp;
        benchAbsErrorSum += Math.abs(bp - row.y_true);
      }
      return pt;
    });

    sendEnvelope(res, envelopeSource, appliedFilters, {
      origin: first.origin,
      method_id: first.method_id,
      config_id: first.config_id,
      fit_id: first.fit_id,
      phase: first.phase,
      fold_id: first.fold_id,
      ...(benchmarkId && benchmarkId !== "none" ? { benchmark_id: benchmarkId } : {}),
      unit,
      revealed: true,
      daily_mae: absErrorSum / 24,
      ...(benchmarkId && benchmarkId !== "none" ? { benchmark_daily_mae: benchAbsErrorSum / 24 } : {}),
      history,
      points,
      ...(postRevealContext ? { post_reveal_context: postRevealContext } : {})
    });
  });

  // =========================================================================
  // 7. Aligned Multi-Model Forecast Comparison (1..7 methods on shared keys)
  // =========================================================================
  app.get("/api/forecast/compare", requireStore, (req: Request, res: Response) => {
    const origin = getSingleQueryParam(req.query.origin, "origin");
    if (!origin) {
      throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required.", "origin");
    }
    if (!isMidnightRecordedTimestamp(origin)) {
      throw new ValidationError(
        422,
        "INVALID_TIMESTAMP",
        "Parameter 'origin' must be a timezone-naive midnight recorded timestamp YYYY-MM-DDT00:00:00.",
        "origin"
      );
    }

    const methods = parseMethodListParam(req.query.methods, "methods", true)!;
    const reveal = parseBooleanParam(req.query.reveal, "reveal", false);

    const seriesMap = new Map<MethodId, PredRow[]>();
    let history: HistoryPoint[];
    let postRevealContext: PostRevealContext | null = null;
    let unit: string;
    let envelopeSource: { release: string; synthetic: boolean };

    if (releaseMode && releaseStore) {
      if (!releaseStore.originByTs.has(origin)) {
        sendError(
          res,
          404,
          "FORECAST_NOT_FOUND",
          `Origin '${origin}' is not in the eligible scoring calendar.`,
          "origin"
        );
        return;
      }
      for (const m of methods) {
        const rows = releaseStore.primarySeriesByOriginMethod.get(`${origin}|${m}`);
        if (!rows || rows.length !== 24) {
          sendError(
            res,
            404,
            "FORECAST_NOT_FOUND",
            `Primary forecast for method_id='${m}' is unavailable at origin='${origin}'.`,
            "methods"
          );
          return;
        }
        seriesMap.set(m, rows);
      }
      history = releaseStore.historyByOrigin.get(origin) ?? [];
      if (reveal) {
        postRevealContext = releaseStore.postRevealByOrigin.get(origin) ?? null;
      }
      unit = releaseStore.protocol.unit;
      envelopeSource = releaseStore;
    } else {
      const store = loadResult.store!;
      for (const m of methods) {
        const rows = selectCanonicalPredictionSeries(store.dataset.predictions, origin, m);
        if (rows.length !== 24) {
          sendError(
            res,
            404,
            "FORECAST_NOT_FOUND",
            `Forecast for method_id='${m}' is unavailable at origin='${origin}'.`,
            "methods"
          );
          return;
        }
        seriesMap.set(m, rows);
      }
      history = extractOriginScopedHistory(store, origin);
      const refRows = seriesMap.get(methods[0])!;
      if (reveal) {
        postRevealContext = extractOriginScopedPostRevealContext(
          store,
          origin,
          new Set(refRows.map((r) => r.target_ts))
        );
      }
      unit = String(store.dataset.meta.unit ?? "kWh per complete home-hour");
      envelopeSource = store;
    }

    const refRows = seriesMap.get(methods[0])!;
    for (let i = 1; i < methods.length; i++) {
      const other = seriesMap.get(methods[i])!;
      if (!areSeriesAligned(refRows, other)) {
        sendUnavailable(
          res,
          `Forecast series for '${methods[i]}' is misaligned with '${methods[0]}' on origin='${origin}'.`
        );
        return;
      }
    }

    const head = refRows[0];
    const targetTimestamps = refRows.map((r) => r.target_ts);
    const appliedFilters = { origin, methods, reveal };

    if (!reveal) {
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader("X-Reveal-State", "pre_reveal");

      const series = methods.map((m) => {
        const rows = seriesMap.get(m)!;
        const first = rows[0];
        return {
          method_id: first.method_id,
          config_id: first.config_id,
          fit_id: first.fit_id,
          role: first.role,
          points: rows.map((r) => ({
            h: r.h,
            target_ts: r.target_ts,
            y_pred: r.y_pred
          }))
        };
      });

      sendEnvelope(res, envelopeSource, appliedFilters, {
        origin: head.origin,
        phase: head.phase,
        fold_id: head.fold_id,
        unit,
        revealed: false,
        history,
        target_timestamps: targetTimestamps,
        series
      });
      return;
    }

    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Reveal-State", "post_reveal");

    const actuals = refRows.map((r) => ({
      h: r.h,
      target_ts: r.target_ts,
      y_true: r.y_true
    }));

    const series = methods.map((m) => {
      const rows = seriesMap.get(m)!;
      const first = rows[0];
      let absSum = 0;
      const points = rows.map((r) => {
        const signedError = r.y_pred - r.y_true;
        absSum += Math.abs(signedError);
        return {
          h: r.h,
          target_ts: r.target_ts,
          y_pred: r.y_pred,
          y_true: r.y_true,
          signed_error: signedError
        };
      });
      return {
        method_id: first.method_id,
        config_id: first.config_id,
        fit_id: first.fit_id,
        role: first.role,
        daily_mae: absSum / 24,
        points
      };
    });

    sendEnvelope(res, envelopeSource, appliedFilters, {
      origin: head.origin,
      phase: head.phase,
      fold_id: head.fold_id,
      unit,
      revealed: true,
      history,
      target_timestamps: targetTimestamps,
      actuals,
      series,
      ...(postRevealContext ? { post_reveal_context: postRevealContext } : {})
    });
  });

  // =========================================================================
  // 8. Local, Global & Benchmark Rule XAI (Strictly blind-safe)
  // =========================================================================
  app.get("/api/xai", requireStore, (req: Request, res: Response) => {
    const scope = assertEnum(getSingleQueryParam(req.query.scope, "scope"), XAI_SCOPES, "scope", true)!;

    // --- Deterministic Benchmark Rule Explanation (scope=rule) ---
    if (scope === "rule") {
      if (!releaseMode || !releaseStore) {
        sendUnavailable(res, "Deterministic benchmark rule explanations require release mode (DATA_MODE=release).");
        return;
      }
      const methodId = assertEnum(
        getSingleQueryParam(req.query.method_id, "method_id"),
        BENCHMARK_METHODS,
        "method_id",
        true
      )! as BenchmarkMethodId;
      const origin = getSingleQueryParam(req.query.origin, "origin");
      if (!origin) {
        throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required for scope=rule.", "origin");
      }
      if (!isMidnightRecordedTimestamp(origin)) {
        throw new ValidationError(
          422,
          "INVALID_TIMESTAMP",
          "Parameter 'origin' must be a timezone-naive midnight recorded timestamp YYYY-MM-DDT00:00:00.",
          "origin"
        );
      }
      const h = parseHorizonParam(req.query.h, "h");

      const series = releaseStore.primarySeriesByOriginMethod.get(`${origin}|${methodId}`);
      const predRow = series?.find((r) => r.h === h);
      if (!predRow) {
        sendError(
          res,
          404,
          "PREDICTION_NOT_FOUND",
          `No benchmark prediction found for method_id='${methodId}', origin='${origin}', h=${h}.`,
          "origin"
        );
        return;
      }

      const meta = BENCHMARK_RULE_META[methodId];
      const inputs = meta.lagHours.map((lagH) => {
        const sourceTs = addHoursToRecordedTimestamp(predRow.target_ts, -lagH)!;
        const baseRow = releaseStore.baseByTs.get(sourceTs);
        return {
          lag_hours: lagH,
          source_ts: sourceTs,
          y: baseRow ? baseRow.avg_kwh_per_complete_home : null
        };
      });

      const validYs = inputs.map((x) => x.y).filter((v): v is number => v !== null);
      const reconstructed =
        validYs.length === inputs.length
          ? validYs.reduce((acc, v) => acc + v, 0) / validYs.length
          : null;

      res.setHeader("Cache-Control", "public, max-age=300");
      sendEnvelope(res, releaseStore, { scope: "rule", method_id: methodId, origin, h }, {
        scope: "rule",
        status: "ok",
        forecast_key: {
          method_id: predRow.method_id,
          config_id: predRow.config_id,
          fit_id: predRow.fit_id,
          phase: predRow.phase,
          fold_id: predRow.fold_id,
          origin: predRow.origin,
          target_ts: predRow.target_ts,
          h: predRow.h
        },
        rule: meta.rule,
        formula: meta.formula,
        point: predRow.y_pred,
        reconstructed_point: reconstructed,
        abs_error: reconstructed !== null ? Math.abs(reconstructed - predRow.y_pred) : null,
        unit: releaseStore.protocol.unit,
        inputs,
        note: "Deterministic lag rule computed strictly from observed pre-origin history; no fitted attribution model."
      });
      return;
    }

    // --- Local Trained-Model XAI (scope=local) ---
    if (scope === "local") {
      const methodRaw = getSingleQueryParam(req.query.method_id, "method_id");
      if (methodRaw !== undefined && BENCHMARK_METHODS.has(methodRaw as BenchmarkMethodId)) {
        throw new ValidationError(
          422,
          "INVALID_PARAMETER",
          `Method '${methodRaw}' is a deterministic benchmark without fitted local XAI; use scope='rule' instead.`,
          "method_id"
        );
      }
      const methodId = assertEnum(methodRaw, TRAINED_METHODS, "method_id", true)! as TrainedMethodId;

      const origin = getSingleQueryParam(req.query.origin, "origin");
      if (!origin) {
        throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required for scope=local.", "origin");
      }
      if (!isMidnightRecordedTimestamp(origin)) {
        throw new ValidationError(
          422,
          "INVALID_TIMESTAMP",
          "Parameter 'origin' must be a timezone-naive midnight recorded timestamp YYYY-MM-DDT00:00:00.",
          "origin"
        );
      }

      const h = parseHorizonParam(req.query.h, "h");
      const phaseParam = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
      const foldIdParam = assertEnum(getSingleQueryParam(req.query.fold_id, "fold_id"), FOLD_IDS, "fold_id");
      const configIdParam = getSingleQueryParam(req.query.config_id, "config_id");

      if (releaseMode && releaseStore) {
        const origMeta = releaseStore.originByTs.get(origin);
        if (!origMeta) {
          sendError(
            res,
            404,
            "PREDICTION_NOT_FOUND",
            `Origin '${origin}' is not in the eligible scoring calendar.`,
            "origin"
          );
          return;
        }
        const phase = phaseParam ?? origMeta.phase;
        const foldId = foldIdParam ?? origMeta.fold_id;
        if (phase !== origMeta.phase || foldId !== origMeta.fold_id) {
          sendError(
            res,
            404,
            "PREDICTION_NOT_FOUND",
            `No prediction found for method_id='${methodId}', phase='${phase}', fold_id='${foldId}', origin='${origin}', h=${h}.`,
            "origin"
          );
          return;
        }

        const resolvedConfig = configIdParam ?? releaseStore.primaryConfigs[methodId];
        const series = releaseStore.seriesByOriginMethodConfig.get(`${origin}|${methodId}|${resolvedConfig}`);
        const predRow = series?.find((r) => r.h === h);
        if (!predRow) {
          sendError(
            res,
            404,
            "PREDICTION_NOT_FOUND",
            `No prediction found for method_id='${methodId}', config_id='${resolvedConfig}', origin='${origin}', h=${h}.`,
            "origin"
          );
          return;
        }

        const forecastKey = {
          method_id: predRow.method_id,
          config_id: predRow.config_id,
          fit_id: predRow.fit_id,
          phase: predRow.phase,
          fold_id: predRow.fold_id,
          origin: predRow.origin,
          target_ts: predRow.target_ts,
          h: predRow.h
        };
        const appliedFilters: Record<string, unknown> = {
          scope: "local",
          method_id: methodId,
          ...(configIdParam !== undefined ? { config_id: configIdParam } : {}),
          phase,
          fold_id: foldId,
          origin,
          h
        };

        res.setHeader("Cache-Control", "public, max-age=300");

        const entry = releaseStore.localXaiByFullKey.get(buildFullForecastKey(forecastKey));
        if (!entry) {
          sendEnvelope(res, releaseStore, appliedFilters, {
            scope: "local",
            status: "unavailable",
            reason: `Local explanation is published for primary finalists only; config_id='${resolvedConfig}' has no published local XAI artifact.`,
            forecast_key: forecastKey,
            unit: releaseStore.protocol.unit,
            components: []
          });
          return;
        }

        const famStats = releaseStore.localXaiScopeStats[methodId];
        const phaseStats = famStats.by_phase[phase];
        const templates = releaseStore.localXaiComponentTemplates[methodId];
        const components = templates.map((tpl, idx) => ({
          component: tpl.component,
          group: tpl.group,
          contribution: entry.contributions[idx],
          source_ts: entry.source_ts ? entry.source_ts[idx] : null,
          source_utc: entry.source_utc ? entry.source_utc[idx] : null
        }));

        sendEnvelope(res, releaseStore, appliedFilters, {
          scope: "local",
          status: "ok",
          forecast_key: forecastKey,
          explanation_method: entry.explanation_method,
          base: entry.base,
          point: entry.point,
          unit: releaseStore.protocol.unit,
          reference: entry.reference,
          components,
          reconciliation: {
            additive_sum: entry.additive_sum,
            additive_abs_error: entry.additive_abs_error,
            prediction_abs_error: entry.prediction_abs_error,
            tolerance: famStats.tolerance,
            scope_label: `${methodId} primary across all 392 origins (CV + validation + test)`,
            scope_count: famStats.count,
            scope_max_additive_error: famStats.max_additive_error,
            scope_max_prediction_error: famStats.max_prediction_error,
            phase_scope_label: `${methodId} primary (${phase})`,
            phase_scope_count: phaseStats.count,
            phase_max_additive_error: phaseStats.max_additive_error,
            phase_max_prediction_error: phaseStats.max_prediction_error,
            artifact_path: famStats.artifact_path,
            artifact_sha256: famStats.artifact_sha256,
            plain_language_note:
              "Each component shows how much that input moved the model's prediction up or down relative to its model-specific reference. Attribution explains model arithmetic, not household causality."
          }
        });
        return;
      }

      // Fixture mode local XAI (100% legacy-compatible)
      const store = loadResult.store!;
      const phase = phaseParam ?? "test";
      const foldId = foldIdParam ?? "none";

      const series = selectCanonicalPredictionSeries(store.dataset.predictions, origin, methodId, phase, foldId);
      const predRow = series.find((r) => r.h === h);
      if (!predRow) {
        sendError(
          res,
          404,
          "PREDICTION_NOT_FOUND",
          `No prediction found for method_id='${methodId}', phase='${phase}', fold_id='${foldId}', origin='${origin}', h=${h}.`,
          "origin"
        );
        return;
      }

      const forecastKey = {
        method_id: predRow.method_id,
        config_id: predRow.config_id,
        fit_id: predRow.fit_id,
        phase: predRow.phase,
        fold_id: predRow.fold_id,
        origin: predRow.origin,
        target_ts: predRow.target_ts,
        h: predRow.h
      };

      const rows = store.dataset.local_xai.filter(
        (r) =>
          r.method_id === predRow.method_id &&
          r.config_id === predRow.config_id &&
          r.fit_id === predRow.fit_id &&
          r.phase === predRow.phase &&
          r.fold_id === predRow.fold_id &&
          r.origin === predRow.origin &&
          r.target_ts === predRow.target_ts &&
          r.h === predRow.h
      );

      const appliedFilters = { scope, method_id: methodId, phase, fold_id: foldId, origin, h };

      if (rows.length === 0) {
        sendEnvelope(res, store, appliedFilters, {
          scope: "local",
          status: "unavailable",
          reason: `Local explanation is not published for origin='${origin}', method_id='${methodId}', h=${h}.`,
          forecast_key: forecastKey,
          unit: store.dataset.meta.unit ?? "kWh per complete home-hour",
          components: []
        });
        return;
      }

      const head = rows[0];
      sendEnvelope(res, store, appliedFilters, {
        scope: "local",
        status: "ok",
        forecast_key: forecastKey,
        explanation_method: head.explanation_method,
        base: head.base,
        point: head.point,
        unit: store.dataset.meta.unit ?? "kWh per complete home-hour",
        reference: head.reference,
        components: rows.map((r) => ({
          component: r.component,
          group: r.group,
          contribution: r.contribution,
          source_ts: r.source_ts,
          source_utc: r.source_utc
        }))
      });
      return;
    }

    // --- Global XAI (scope=global) ---
    const methodId = assertEnum(
      getSingleQueryParam(req.query.method_id, "method_id"),
      TRAINED_METHODS,
      "method_id"
    );
    const configId = getSingleQueryParam(req.query.config_id, "config_id");
    const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
    const foldId = assertEnum(getSingleQueryParam(req.query.fold_id, "fold_id"), FOLD_IDS, "fold_id");
    const fitId = getSingleQueryParam(req.query.fit_id, "fit_id");
    const group = getSingleQueryParam(req.query.group, "group");
    const stat = getSingleQueryParam(req.query.stat, "stat");
    const hOrAll = getSingleQueryParam(req.query.h_or_all, "h_or_all");
    const dayType = assertEnum(getSingleQueryParam(req.query.day_type, "day_type"), DAY_TYPES, "day_type");

    const appliedFilters: Record<string, unknown> = { scope: "global" };
    if (methodId !== undefined) appliedFilters.method_id = methodId;
    if (configId !== undefined) appliedFilters.config_id = configId;
    if (phase !== undefined) appliedFilters.phase = phase;
    if (foldId !== undefined) appliedFilters.fold_id = foldId;
    if (fitId !== undefined) appliedFilters.fit_id = fitId;
    if (group !== undefined) appliedFilters.group = group;
    if (stat !== undefined) appliedFilters.stat = stat;
    if (hOrAll !== undefined) appliedFilters.h_or_all = hOrAll;
    if (dayType !== undefined) appliedFilters.day_type = dayType;

    const sourceRows = releaseMode && releaseStore ? releaseStore.globalXaiRows : loadResult.store!.dataset.global_xai;
    const envelopeSource = releaseMode && releaseStore ? releaseStore : loadResult.store!;

    const filtered = sourceRows.filter((r) => {
      if (methodId !== undefined && r.method_id !== methodId) return false;
      if (configId !== undefined && r.config_id !== configId) return false;
      if (phase !== undefined && r.phase !== phase) return false;
      if (foldId !== undefined && r.fold_id !== foldId) return false;
      if (fitId !== undefined && r.fit_id !== fitId) return false;
      if (group !== undefined && r.group !== group) return false;
      if (stat !== undefined && r.stat !== stat) return false;
      if (hOrAll !== undefined && r.h_or_all !== hOrAll) return false;
      if (dayType !== undefined && r.day_type !== dayType) return false;
      return true;
    });

    if (releaseMode && releaseStore) {
      const cursorRaw = getSingleQueryParam(req.query.cursor, "cursor");
      const limit = parsePageLimitParam(req.query.limit, MAX_PAGE_LIMIT, MAX_PAGE_LIMIT, "limit");
      const paged = paginateArray(filtered, releaseStore.release, appliedFilters, cursorRaw, limit);
      const distinctUnits = Array.from(new Set(filtered.map((r) => r.unit))).sort();
      const distinctStats = Array.from(new Set(filtered.map((r) => r.stat))).sort();

      res.setHeader("Cache-Control", "public, max-age=300");
      sendEnvelope(res, releaseStore, appliedFilters, {
        scope: "global",
        status: filtered.length > 0 ? "ok" : "empty",
        ...(filtered.length === 0 ? { reason: "No global XAI rows match the requested filter scope." } : {}),
        scale_note:
          "Do not plot unit impulse responses, standardized coefficients, and mean absolute attributions on a common axis.",
        homogeneous_scale: distinctUnits.length <= 1 && distinctStats.length <= 1,
        distinct_units: distinctUnits,
        distinct_stats: distinctStats,
        total_rows: paged.total_rows,
        returned_rows: paged.returned_rows,
        limit: paged.limit,
        next_cursor: paged.next_cursor,
        rows: paged.page
      });
      return;
    }

    sendEnvelope(res, envelopeSource, appliedFilters, {
      scope: "global",
      status: filtered.length > 0 ? "ok" : "empty",
      ...(filtered.length === 0 ? { reason: "No global XAI rows match the requested filter scope." } : {}),
      scale_note:
        "Do not plot unit impulse responses, standardized coefficients, and mean absolute attributions on a common axis.",
      rows: filtered
    });
  });

  // =========================================================================
  // 9. Model Comparison Scores (Filter-before-page + opaque cursor in release)
  // =========================================================================
  app.get("/api/comparison", requireStore, (req: Request, res: Response) => {
    const allScores = releaseMode && releaseStore ? releaseStore.scores : loadResult.store!.dataset.scores;
    const envelopeSource = releaseMode && releaseStore ? releaseStore : loadResult.store!;
    const exposureNote =
      releaseMode && releaseStore ? releaseStore.protocol.exposure : loadResult.store!.dataset.meta.exposure_note;

    const { appliedFilters, rows } = filterComparisonScores(
      req,
      allScores,
      releaseMode && releaseStore ? releaseStore.scoresByPhase : undefined
    );

    const cursorRaw = getSingleQueryParam(req.query.cursor, "cursor");
    const limitRaw = getSingleQueryParam(req.query.limit, "limit");

    if (releaseMode && releaseStore) {
      const limit = parsePageLimitParam(limitRaw, DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, "limit");
      const paged = paginateArray(rows, releaseStore.release, appliedFilters, cursorRaw, limit);
      res.setHeader("Cache-Control", "public, max-age=300");
      sendEnvelope(res, releaseStore, appliedFilters, {
        status: rows.length > 0 ? "ok" : "empty",
        ...(rows.length === 0 ? { reason: "No comparison score rows match the active filters." } : {}),
        exposure_note: exposureNote,
        total_rows: paged.total_rows,
        returned_rows: paged.returned_rows,
        limit: paged.limit,
        next_cursor: paged.next_cursor,
        rows: paged.page
      });
      return;
    }

    // Fixture mode: unpaginated by default for legacy test parity, paginated if cursor/limit provided
    if (cursorRaw !== undefined || limitRaw !== undefined) {
      const limit = parsePageLimitParam(limitRaw, DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, "limit");
      const paged = paginateArray(rows, envelopeSource.release, appliedFilters, cursorRaw, limit);
      sendEnvelope(res, envelopeSource, appliedFilters, {
        status: rows.length > 0 ? "ok" : "empty",
        ...(rows.length === 0 ? { reason: "No comparison score rows match the active filters." } : {}),
        exposure_note: exposureNote,
        total_rows: paged.total_rows,
        returned_rows: paged.returned_rows,
        limit: paged.limit,
        next_cursor: paged.next_cursor,
        rows: paged.page
      });
      return;
    }

    sendEnvelope(res, envelopeSource, appliedFilters, {
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No comparison score rows match the active filters." } : {}),
      exposure_note: exposureNote,
      rows
    });
  });

  // =========================================================================
  // 10. Filtered CSV Export (Exact SCO columns, full filter match across pages)
  // =========================================================================
  app.get("/api/comparison/export", requireStore, (req: Request, res: Response) => {
    const allScores = releaseMode && releaseStore ? releaseStore.scores : loadResult.store!.dataset.scores;
    const envelopeSource = releaseMode && releaseStore ? releaseStore : loadResult.store!;
    const { rows } = filterComparisonScores(
      req,
      allScores,
      releaseMode && releaseStore ? releaseStore.scoresByPhase : undefined
    );
    const csv = serializeScoresToCsv(rows);

    res.status(200);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="hindcast-london-comparison.csv"');
    res.setHeader("X-Release", envelopeSource.release);
    res.setHeader("X-Synthetic", String(envelopeSource.synthetic));
    res.setHeader("X-Total-Rows", String(rows.length));
    if (releaseMode) {
      res.setHeader("Cache-Control", "public, max-age=300");
    }
    res.send(csv);
  });

  // =========================================================================
  // 11. Representative Cases (Outcome-selected test dates with replay links)
  // =========================================================================
  app.get("/api/cases", requireStore, (req: Request, res: Response) => {
    const allCases = releaseMode && releaseStore ? releaseStore.cases : loadResult.store!.dataset.cases;
    const envelopeSource = releaseMode && releaseStore ? releaseStore : loadResult.store!;

    const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
    const methodId = assertEnum(getSingleQueryParam(req.query.method_id, "method_id"), ALL_METHODS, "method_id");
    const refIdRaw = getSingleQueryParam(req.query.ref_id, "ref_id");
    const reason = assertEnum(getSingleQueryParam(req.query.reason, "reason"), CASE_REASONS, "reason");

    let refId: string | undefined;
    if (refIdRaw !== undefined) {
      if (refIdRaw !== "none" && !ALL_METHODS.has(refIdRaw as MethodId)) {
        throw new ValidationError(422, "INVALID_PARAMETER", `Unsupported value '${refIdRaw}' for 'ref_id'.`, "ref_id");
      }
      refId = refIdRaw;
    }

    const appliedFilters: Record<string, unknown> = {};
    if (phase !== undefined) appliedFilters.phase = phase;
    if (methodId !== undefined) appliedFilters.method_id = methodId;
    if (refId !== undefined) appliedFilters.ref_id = refId;
    if (reason !== undefined) appliedFilters.reason = reason;

    const rows = allCases
      .filter((row) => {
        if (phase !== undefined && row.phase !== phase) return false;
        if (methodId !== undefined && row.method_id !== methodId) return false;
        if (refId !== undefined && row.ref_id !== refId) return false;
        if (reason !== undefined && row.reason !== reason) return false;
        return true;
      })
      .map((row) => ({
        ...row,
        replay_link: {
          origin: `${row.date}T00:00:00`,
          method_id: row.method_id,
          benchmark_id: row.ref_id,
          outcome_selected: true
        }
      }));

    if (releaseMode) {
      res.setHeader("Cache-Control", "public, max-age=300");
    }

    sendEnvelope(res, envelopeSource, appliedFilters, {
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0 ? { reason: "No representative case matches the requested filter slice." } : {}),
      retrospective_note:
        "Cases are outcome-selected retrospective test dates comparing the frozen finalist against the weekly benchmark; they are illustrative diagnostic cases, not a random sample.",
      rows
    });
  });

  // =========================================================================
  // 12. Data Engineering Lineage, Quality & Documented Aggregate Lookup
  // =========================================================================
  app.get("/api/engineering", requireReleaseOnly, (req: Request, res: Response) => {
    const store = releaseStore!;
    const stage = assertEnum(getSingleQueryParam(req.query.stage, "stage"), ENGINEERING_STAGES, "stage");
    const targetTs = getSingleQueryParam(req.query.target_ts, "target_ts");

    if (targetTs !== undefined && !isRecordedTimestamp(targetTs)) {
      throw new ValidationError(
        422,
        "INVALID_TIMESTAMP",
        "Parameter 'target_ts' must be a timezone-naive recorded timestamp YYYY-MM-DDTHH:MM:SS.",
        "target_ts"
      );
    }

    let documentedAggregate: Record<string, unknown> | undefined;
    if (targetTs !== undefined) {
      const enrichRow = store.enrichByTs.get(targetTs);
      if (!enrichRow) {
        sendError(
          res,
          404,
          "TIMESTAMP_NOT_FOUND",
          `No documented hourly aggregate exists for target_ts='${targetTs}'.`,
          "target_ts"
        );
        return;
      }
      documentedAggregate = {
        ...enrichRow,
        aggregate_note:
          "Documented hourly panel aggregate from canonical BASE/ENRICH. Individual household meter readings and private raw audit logs are unavailable in public serving."
      };
    }

    const stages = stage
      ? store.engineering.stages.filter((s) => s.stage === stage)
      : store.engineering.stages;

    const appliedFilters: Record<string, unknown> = {};
    if (stage !== undefined) appliedFilters.stage = stage;
    if (targetTs !== undefined) appliedFilters.target_ts = targetTs;

    res.setHeader("Cache-Control", "public, max-age=300");
    sendEnvelope(res, store, appliedFilters, {
      target_definition: store.engineering.target_definition,
      construction_illustration: store.engineering.construction_illustration,
      stages,
      quality: store.engineering.quality,
      silver_quarantine_reasons: store.engineering.silver_quarantine_reasons,
      quarantine_overlap_note: store.engineering.quarantine_overlap_note,
      unavailable_private_evidence: store.engineering.unavailable_private_evidence,
      coverage_summary: store.engineering.coverage_summary,
      ...(documentedAggregate ? { documented_aggregate: documentedAggregate } : {})
    });
  });

  // =========================================================================
  // 13. Feature Dictionary, Issue-Time Availability & Fold Screening
  // =========================================================================
  app.get("/api/features", requireReleaseOnly, (req: Request, res: Response) => {
    const store = releaseStore!;
    const group = assertEnum(getSingleQueryParam(req.query.group, "group"), FEATURE_GROUPS, "group");
    const feature = getSingleQueryParam(req.query.feature, "feature");
    const stage = assertEnum(getSingleQueryParam(req.query.stage, "stage"), FEATURE_STAGES, "stage");
    const cursorRaw = getSingleQueryParam(req.query.cursor, "cursor");
    const limit = parsePageLimitParam(req.query.limit, DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, "limit");

    const appliedFilters: Record<string, unknown> = {};
    if (group !== undefined) appliedFilters.group = group;
    if (feature !== undefined) appliedFilters.feature = feature;
    if (stage !== undefined) appliedFilters.stage = stage;

    const filtered = store.features.filter((f) => {
      if (group !== undefined && f.group !== group) return false;
      if (feature !== undefined && f.feature !== feature) return false;
      if (stage !== undefined && f.stage !== stage) return false;
      return true;
    });

    const paged = paginateArray(filtered, store.release, appliedFilters, cursorRaw, limit);

    res.setHeader("Cache-Control", "public, max-age=300");
    sendEnvelope(res, store, appliedFilters, {
      status: filtered.length > 0 ? "ok" : "empty",
      ...(filtered.length === 0 ? { reason: "No feature dictionary entries match the active filters." } : {}),
      total_rows: paged.total_rows,
      returned_rows: paged.returned_rows,
      limit: paged.limit,
      next_cursor: paged.next_cursor,
      group_availability_summary: store.featureGroupAvailability,
      rows: paged.page
    });
  });

  // =========================================================================
  // 14. Experiments, Selection Rationale, Controls & Model Provenance
  // =========================================================================
  app.get("/api/experiments", requireReleaseOnly, (req: Request, res: Response) => {
    const store = releaseStore!;
    const methodId = assertEnum(getSingleQueryParam(req.query.method_id, "method_id"), ALL_METHODS, "method_id");
    const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
    const role = assertEnum(getSingleQueryParam(req.query.role, "role"), EXPERIMENT_ROLES, "role");
    const configId = getSingleQueryParam(req.query.config_id, "config_id");
    const eligible = parseOptionalBooleanParam(req.query.eligible, "eligible");
    const cursorRaw = getSingleQueryParam(req.query.cursor, "cursor");
    const limit = parsePageLimitParam(req.query.limit, DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, "limit");

    const appliedFilters: Record<string, unknown> = {};
    if (methodId !== undefined) appliedFilters.method_id = methodId;
    if (phase !== undefined) appliedFilters.phase = phase;
    if (role !== undefined) appliedFilters.role = role;
    if (configId !== undefined) appliedFilters.config_id = configId;
    if (eligible !== undefined) appliedFilters.eligible = eligible;

    const filtered = store.experiments.filter((exp) => {
      if (methodId !== undefined && exp.method_id !== methodId) return false;
      if (phase !== undefined && exp.phase !== phase) return false;
      if (role !== undefined && exp.role !== role) return false;
      if (configId !== undefined && exp.config_id !== configId) return false;
      if (eligible !== undefined && exp.eligible !== eligible) return false;
      return true;
    });

    const paged = paginateArray(filtered, store.release, appliedFilters, cursorRaw, limit);

    res.setHeader("Cache-Control", "public, max-age=300");
    sendEnvelope(res, store, appliedFilters, {
      status: filtered.length > 0 ? "ok" : "empty",
      ...(filtered.length === 0 ? { reason: "No experiment fit records match the active filters." } : {}),
      total_rows: paged.total_rows,
      returned_rows: paged.returned_rows,
      limit: paged.limit,
      next_cursor: paged.next_cursor,
      selection_summary: {
        status: store.selection.status,
        decision_date: store.selection.decision_date,
        best_trained: store.selection.best_trained,
        best_benchmark: store.selection.best_benchmark,
        chosen_cv: store.selection.chosen_cv,
        declared_final_test_controls: store.selection.declared_final_test_controls,
        eligibility_and_exclusions: store.selection.eligibility_and_exclusions,
        frozen_selection_sha256: store.verifiedArtifactDigests.get("SEL")!.sha256
      },
      model_bundles: store.modelMetadata,
      rows: paged.page
    });
  });

  // =========================================================================
  // 15. Standard Mode Campaign Planner Context (Strictly blind-safe)
  // =========================================================================
  app.get("/api/planner/day", requireReleaseOnly, (req: Request, res: Response) => {
    const store = releaseStore!;
    const origin = getSingleQueryParam(req.query.origin, "origin");
    if (!origin) {
      throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required.", "origin");
    }
    if (!isMidnightRecordedTimestamp(origin)) {
      throw new ValidationError(
        422,
        "INVALID_TIMESTAMP",
        "Parameter 'origin' must be a timezone-naive midnight recorded timestamp YYYY-MM-DDT00:00:00.",
        "origin"
      );
    }

    const payload = buildPlannerDayPayload(store, origin);
    if (!payload) {
      sendError(
        res,
        404,
        "FORECAST_NOT_FOUND",
        `No eligible campaign planner forecast available for origin='${origin}'.`,
        "origin"
      );
      return;
    }

    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("X-Reveal-State", "pre_reveal");
    sendEnvelope(res, store, { origin, method_id: "xgboost", reveal: false }, payload);
  });

  // =========================================================================
  // 16. Standard Mode 180-Day Historical Strategy Comparison
  // =========================================================================
  app.get("/api/planner/strategies", requireReleaseOnly, (_req: Request, res: Response) => {
    const store = releaseStore!;
    const payload = getPlannerStrategiesPayload(store);
    res.setHeader("Cache-Control", "public, max-age=300");
    sendEnvelope(res, store, { phase: "test" }, payload);
  });

  // Unknown API routes -> 404 JSON error
  app.use((_req: Request, res: Response) => {
    sendError(res, 404, "ROUTE_NOT_FOUND", "The requested API endpoint does not exist.");
  });

  // Centralized error handler (strictly redacts internal paths & stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      sendError(res, err.status, err.code, err.message, err.field);
      return;
    }
    const statusErr = err as { status?: number; type?: string };
    if (statusErr?.type === "entity.too.large" || statusErr?.status === 413) {
      sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request payload exceeds the 16 KB size limit.");
      return;
    }
    if (statusErr?.type === "entity.parse.failed" || statusErr?.status === 400) {
      sendError(res, 400, "INVALID_REQUEST_BODY", "Request body is not valid JSON.");
      return;
    }
    if ((process.env.LOG_LEVEL ?? "").toLowerCase() !== "silent") {
      console.error(
        JSON.stringify({
          ts: new Date().toISOString(),
          level: "error",
          event: "unhandled_api_error",
          error: err instanceof Error ? err.message : String(err)
        })
      );
    }
    sendError(res, 500, "INTERNAL_ERROR", "An unexpected internal server error occurred.");
  });

  return app;
}
