import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { LoadAnalyticsResult, RealAnalyticsStore } from "./analyticsLoader.js";
import { queryRealAnalytics } from "./analyticsQuery.js";
import { serializeScoresToCsv } from "./csv.js";
import { LoadStoreResult, XAI_ABSOLUTE_TOLERANCES } from "./loader.js";
import {
  ApiEnvelope,
  ApiErrorBody,
  BenchmarkMethodId,
  HistoryPoint,
  LoadedStore,
  MethodId,
  Phase,
  PostRevealContext,
  PredRow,
  Role,
  ScoreRow,
  TrainedMethodId
} from "./types.js";
import {
  ACF_SERIES,
  ADJUSTMENTS,
  ALL_METHODS,
  ANALYTICS_VIEWS,
  assertEnum,
  BENCHMARK_METHODS,
  CASE_REASONS,
  DAY_TYPES,
  FOLD_IDS,
  getSingleQueryParam,
  isRecordedTimestamp,
  parseBooleanParam,
  parseHorizonParam,
  parseRecordedTimestampUtcMs,
  PHASES,
  ROLES,
  SCO_METRICS,
  SCO_SLICES,
  SEASONS,
  TIME_BANDS,
  TRAINED_METHODS,
  ValidationError,
  WEATHER_FIELDS
} from "./validators.js";

function sendEnvelope<T>(
  res: Response,
  store: { release: string; synthetic: boolean },
  appliedFilters: Record<string, unknown>,
  data: T,
  status = 200
): void {
  const body: ApiEnvelope<T> = {
    release: store.release,
    synthetic: store.synthetic,
    applied_filters: appliedFilters,
    data
  };
  res.status(status).json(body);
}

function sendError(res: Response, status: number, code: string, message: string, field?: string): void {
  const body: ApiErrorBody = field ? { code, message, field } : { code, message };
  res.status(status).json(body);
}

const ROLE_PRIORITY: ReadonlyArray<Role> = ["finalist", "default", "reference", "candidate", "benchmark"];

const ACTUAL_AGREEMENT_ATOL = 1e-10;

function extractOriginScopedHistory(store: LoadedStore, origin: string): HistoryPoint[] {
  const preData = store.dataset.reveal_states?.pre_reveal?.data;
  if (!preData || !Array.isArray(preData.history)) {
    return [];
  }
  if (preData.origin !== undefined && preData.origin !== origin) {
    return [];
  }
  if (preData.origin === undefined && store.dataset.predictions.some(row => row.origin !== origin)) {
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
    // Never substitute post-reveal context from another forecast day.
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

  // Group by (phase, fold_id, config_id, fit_id, role) so phase/config/fit resolve to one series.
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

  const chosen = sortedGroups[0].slice().sort((a, b) => a.h - b.h);
  return chosen;
}

interface ComparisonFilterResult {
  appliedFilters: Record<string, unknown>;
  rows: ScoreRow[];
}

function filterComparisonScores(req: Request, store: LoadedStore): ComparisonFilterResult {
  const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
  const foldId = assertEnum(getSingleQueryParam(req.query.fold_id, "fold_id"), FOLD_IDS, "fold_id");
  const role = assertEnum(getSingleQueryParam(req.query.role, "role"), ROLES, "role");
  const metric = assertEnum(getSingleQueryParam(req.query.metric, "metric"), SCO_METRICS, "metric");
  const slice = assertEnum(getSingleQueryParam(req.query.slice, "slice"), SCO_SLICES, "slice");
  const sliceValue = getSingleQueryParam(req.query.slice_value, "slice_value");
  const refIdRaw = getSingleQueryParam(req.query.ref_id, "ref_id");
  const methodsRaw = getSingleQueryParam(req.query.methods, "methods");

  let methods: MethodId[] | undefined;
  if (methodsRaw !== undefined) {
    const parts = methodsRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (parts.length === 0) {
      throw new ValidationError(422, "INVALID_PARAMETER", "Parameter 'methods' cannot be empty.", "methods");
    }
    for (const m of parts) {
      if (!ALL_METHODS.has(m as MethodId)) {
        throw new ValidationError(
          422,
          "INVALID_PARAMETER",
          `Unsupported method '${m}' in 'methods'. Allowed: ${Array.from(ALL_METHODS).join(", ")}.`,
          "methods"
        );
      }
    }
    methods = parts as MethodId[];
  }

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
  if (role !== undefined) appliedFilters.role = role;
  if (metric !== undefined) appliedFilters.metric = metric;
  if (slice !== undefined) appliedFilters.slice = slice;
  if (sliceValue !== undefined) appliedFilters.slice_value = sliceValue;
  if (refId !== undefined) appliedFilters.ref_id = refId;

  const rows = store.dataset.scores.filter((row) => {
    if (phase !== undefined && row.phase !== phase) return false;
    if (foldId !== undefined && row.fold_id !== foldId) return false;
    if (methods !== undefined && !methods.includes(row.method_id)) return false;
    if (role !== undefined && row.role !== role) return false;
    if (metric !== undefined && row.metric !== metric) return false;
    if (slice !== undefined && row.slice !== slice) return false;
    if (sliceValue !== undefined && row.slice_value !== sliceValue) return false;
    if (refId !== undefined && row.ref_id !== refId) return false;
    return true;
  });

  return { appliedFilters, rows };
}

export function createApp(
  loadResult: LoadStoreResult,
  analyticsResult?: LoadAnalyticsResult
): express.Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const analyticsMode = analyticsResult !== undefined;
  const analyticsStore: RealAnalyticsStore | null = analyticsResult?.store ?? null;

  const requireStore = (_req: Request, res: Response, next: NextFunction): void => {
    if (analyticsMode) {
      if (!analyticsStore) {
        sendError(
          res,
          503,
          "RELEASE_UNAVAILABLE",
          analyticsResult?.error ?? "Real analytical artifacts are currently unavailable."
        );
        return;
      }
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        "Forecast and model comparison artifacts are not available in analytics-only mode (J3)."
      );
      return;
    }
    if (!loadResult.store) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        loadResult.error ?? "Serving release is currently unavailable."
      );
      return;
    }
    next();
  };

  // Health / readiness check
  app.get("/api/health", (_req: Request, res: Response) => {
    if (analyticsMode) {
      if (!analyticsStore) {
        sendError(
          res,
          503,
          "RELEASE_UNAVAILABLE",
          analyticsResult?.error ?? "Real analytical artifacts are currently unavailable."
        );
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
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        loadResult.error ?? "Serving release is currently unavailable."
      );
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

  // Metadata
  app.get("/api/meta", (_req: Request, res: Response) => {
    if (analyticsMode) {
      if (!analyticsStore) {
        sendError(
          res,
          503,
          "RELEASE_UNAVAILABLE",
          analyticsResult?.error ?? "Real analytical artifacts are currently unavailable."
        );
        return;
      }
      sendEnvelope(res, analyticsStore, {}, {
        ...analyticsStore.meta,
        protocol_version: analyticsStore.protocol?.version ?? "2.0-draft.2"
      });
      return;
    }
    if (!loadResult.store) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        loadResult.error ?? "Serving release is currently unavailable."
      );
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

  // Methodology & scientific framing
  app.get("/api/methods", (_req: Request, res: Response) => {
    if (analyticsMode) {
      if (!analyticsStore) {
        sendError(
          res,
          503,
          "RELEASE_UNAVAILABLE",
          analyticsResult?.error ?? "Real analytical artifacts are currently unavailable."
        );
        return;
      }
      sendEnvelope(res, analyticsStore, {}, analyticsStore.methods);
      return;
    }
    if (!loadResult.store) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        loadResult.error ?? "Serving release is currently unavailable."
      );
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

  // Analytics
  app.get("/api/analytics", (req: Request, res: Response) => {
    if (analyticsMode && !analyticsStore) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        analyticsResult?.error ?? "Real analytical artifacts are currently unavailable."
      );
      return;
    }
    if (!analyticsMode && !loadResult.store) {
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        loadResult.error ?? "Serving release is currently unavailable."
      );
      return;
    }

    const view = assertEnum(getSingleQueryParam(req.query.view, "view"), ANALYTICS_VIEWS, "view", true)!;
    if (view === "acf" || view === "heatmap" || view === "coverage_details") {
      for (const field of ["date_from", "date_to", "stat"]) {
        if (req.query[field] !== undefined) {
          throw new ValidationError(
            400, "UNSUPPORTED_FILTER_COMBINATION", `Filter '${field}' is not supported on view='${view}'.`, field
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

    // Reject unsupported filter combinations rather than fabricating aggregates.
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

  // Forecast replay with strict backend reveal enforcement
  app.get("/api/forecast", requireStore, (req: Request, res: Response) => {
    const store = loadResult.store!;
    const origin = getSingleQueryParam(req.query.origin, "origin");
    if (!origin) {
      throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required.", "origin");
    }
    if (!isRecordedTimestamp(origin)) {
      throw new ValidationError(
        422,
        "INVALID_TIMESTAMP",
        "Parameter 'origin' must be a timezone-naive recorded timestamp YYYY-MM-DDTHH:MM:SS.",
        "origin"
      );
    }

    const methodId = assertEnum(
      getSingleQueryParam(req.query.method_id, "method_id"),
      TRAINED_METHODS,
      "method_id",
      true
    )! as TrainedMethodId;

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

    const modelRows = selectCanonicalPredictionSeries(store.dataset.predictions, origin, methodId);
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
      sendError(
        res,
        503,
        "RELEASE_UNAVAILABLE",
        `Forecast for origin='${origin}' and method_id='${methodId}' does not have complete horizons 1..24.`
      );
      return;
    }

    const first = modelRows[0];
    const benchByH = new Map<number, number>();
    if (benchmarkId && benchmarkId !== "none") {
      const benchRows = selectCanonicalPredictionSeries(
        store.dataset.predictions,
        origin,
        benchmarkId,
        first.phase,
        first.fold_id
      );
      if (benchRows.length === 0) {
        sendError(
          res,
          404,
          "BENCHMARK_NOT_FOUND",
          `Benchmark '${benchmarkId}' is unavailable for origin='${origin}'.`,
          "benchmark_id"
        );
        return;
      }
      if (!areSeriesAligned(modelRows, benchRows)) {
        sendError(
          res,
          503,
          "RELEASE_UNAVAILABLE",
          `Benchmark '${benchmarkId}' is misaligned with model '${methodId}' for origin='${origin}'.`
        );
        return;
      }
      for (const b of benchRows) {
        benchByH.set(b.h, b.y_pred);
      }
    }

    const history = extractOriginScopedHistory(store, origin);

    const appliedFilters: Record<string, unknown> = {
      origin,
      method_id: methodId,
      ...(benchmarkId ? { benchmark_id: benchmarkId } : {}),
      reveal
    };

    if (!reveal) {
      // Strictly omit y_true, signed_error, daily_mae, target-day weather, and target-day home counts.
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

      sendEnvelope(res, store, appliedFilters, {
        origin: first.origin,
        method_id: first.method_id,
        config_id: first.config_id,
        fit_id: first.fit_id,
        phase: first.phase,
        fold_id: first.fold_id,
        ...(benchmarkId && benchmarkId !== "none" ? { benchmark_id: benchmarkId } : {}),
        unit: store.dataset.meta.unit ?? "kWh per complete home-hour",
        revealed: false,
        history,
        points
      });
      return;
    }

    // Post-reveal payload: forecast points unchanged, plus y_true, signed error, daily MAE, and context.
    let absErrorSum = 0;
    let benchAbsErrorSum = 0;
    const targetTimestamps = new Set<string>();
    const points = modelRows.map((row) => {
      targetTimestamps.add(row.target_ts);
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

    const postRevealContext = extractOriginScopedPostRevealContext(store, origin, targetTimestamps);

    sendEnvelope(res, store, appliedFilters, {
      origin: first.origin,
      method_id: first.method_id,
      config_id: first.config_id,
      fit_id: first.fit_id,
      phase: first.phase,
      fold_id: first.fold_id,
      ...(benchmarkId && benchmarkId !== "none" ? { benchmark_id: benchmarkId } : {}),
      unit: store.dataset.meta.unit ?? "kWh per complete home-hour",
      revealed: true,
      daily_mae: absErrorSum / 24,
      ...(benchmarkId && benchmarkId !== "none" ? { benchmark_daily_mae: benchAbsErrorSum / 24 } : {}),
      history,
      points,
      ...(postRevealContext ? { post_reveal_context: postRevealContext } : {})
    });
  });

  // Local and Global XAI
  app.get("/api/xai", requireStore, (req: Request, res: Response) => {
    const store = loadResult.store!;
    const scope = assertEnum(
      getSingleQueryParam(req.query.scope, "scope"),
      new Set(["local", "global"]),
      "scope",
      true
    )!;

    if (scope === "local") {
      const methodId = assertEnum(
        getSingleQueryParam(req.query.method_id, "method_id"),
        TRAINED_METHODS,
        "method_id",
        true
      )! as TrainedMethodId;

      const origin = getSingleQueryParam(req.query.origin, "origin");
      if (!origin) {
        throw new ValidationError(422, "MISSING_PARAMETER", "Parameter 'origin' is required for scope=local.", "origin");
      }
      if (!isRecordedTimestamp(origin)) {
        throw new ValidationError(
          422,
          "INVALID_TIMESTAMP",
          "Parameter 'origin' must be a timezone-naive recorded timestamp YYYY-MM-DDTHH:MM:SS.",
          "origin"
        );
      }

      const h = parseHorizonParam(req.query.h, "h");
      const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase") ?? "test";
      const foldId = assertEnum(getSingleQueryParam(req.query.fold_id, "fold_id"), FOLD_IDS, "fold_id") ?? "none";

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

    // Global XAI
    const methodId = assertEnum(
      getSingleQueryParam(req.query.method_id, "method_id"),
      TRAINED_METHODS,
      "method_id"
    );
    const phase = assertEnum(getSingleQueryParam(req.query.phase, "phase"), PHASES, "phase");
    const foldId = assertEnum(getSingleQueryParam(req.query.fold_id, "fold_id"), FOLD_IDS, "fold_id");
    const fitId = getSingleQueryParam(req.query.fit_id, "fit_id");
    const group = getSingleQueryParam(req.query.group, "group");
    const stat = getSingleQueryParam(req.query.stat, "stat");
    const hOrAll = getSingleQueryParam(req.query.h_or_all, "h_or_all");
    const dayType = assertEnum(getSingleQueryParam(req.query.day_type, "day_type"), DAY_TYPES, "day_type");

    const rows = store.dataset.global_xai.filter((r) => {
      if (methodId !== undefined && r.method_id !== methodId) return false;
      if (phase !== undefined && r.phase !== phase) return false;
      if (foldId !== undefined && r.fold_id !== foldId) return false;
      if (fitId !== undefined && r.fit_id !== fitId) return false;
      if (group !== undefined && r.group !== group) return false;
      if (stat !== undefined && r.stat !== stat) return false;
      if (hOrAll !== undefined && r.h_or_all !== hOrAll) return false;
      if (dayType !== undefined && r.day_type !== dayType) return false;
      return true;
    });

    const appliedFilters: Record<string, unknown> = { scope };
    if (methodId !== undefined) appliedFilters.method_id = methodId;
    if (phase !== undefined) appliedFilters.phase = phase;
    if (foldId !== undefined) appliedFilters.fold_id = foldId;
    if (fitId !== undefined) appliedFilters.fit_id = fitId;
    if (group !== undefined) appliedFilters.group = group;
    if (stat !== undefined) appliedFilters.stat = stat;
    if (hOrAll !== undefined) appliedFilters.h_or_all = hOrAll;
    if (dayType !== undefined) appliedFilters.day_type = dayType;

    sendEnvelope(res, store, appliedFilters, {
      scope: "global",
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0
        ? { reason: "No global XAI rows match the requested filter scope." }
        : {}),
      scale_note: "Do not plot unit impulse responses, standardized coefficients, and mean absolute attributions on a common axis.",
      rows
    });
  });

  // Model comparison scores
  app.get("/api/comparison", requireStore, (req: Request, res: Response) => {
    const store = loadResult.store!;
    const { appliedFilters, rows } = filterComparisonScores(req, store);

    sendEnvelope(res, store, appliedFilters, {
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0
        ? { reason: "No comparison score rows match the active filters." }
        : {}),
      exposure_note: store.dataset.meta.exposure_note,
      rows
    });
  });

  // Filtered CSV export (exact SCO columns & precision, shared predicate with /api/comparison)
  app.get("/api/comparison/export", requireStore, (req: Request, res: Response) => {
    const store = loadResult.store!;
    const { rows } = filterComparisonScores(req, store);
    const csv = serializeScoresToCsv(rows);

    res.status(200);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="hindcast-london-comparison.csv"');
    res.setHeader("X-Release", store.release);
    res.setHeader("X-Synthetic", String(store.synthetic));
    res.send(csv);
  });

  // Representative cases with replay links
  app.get("/api/cases", requireStore, (req: Request, res: Response) => {
    const store = loadResult.store!;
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

    const rows = store.dataset.cases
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

    sendEnvelope(res, store, appliedFilters, {
      status: rows.length > 0 ? "ok" : "empty",
      ...(rows.length === 0
        ? { reason: "No representative case matches the requested filter slice." }
        : {}),
      rows
    });
  });

  // Unknown API routes -> 404 JSON error
  app.use((_req: Request, res: Response) => {
    sendError(res, 404, "ROUTE_NOT_FOUND", "The requested API endpoint does not exist.");
  });

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      sendError(res, err.status, err.code, err.message, err.field);
      return;
    }
    const message = err instanceof Error ? err.message : "Unexpected internal server error.";
    sendError(res, 500, "INTERNAL_ERROR", message);
  });

  return app;
}
