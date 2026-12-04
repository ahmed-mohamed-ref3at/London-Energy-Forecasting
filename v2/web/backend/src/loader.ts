import fs from "node:fs";
import path from "node:path";
import { DataMode, LoadedStore, PredRow, ProductFixture, ProtocolSummary } from "./types.js";
import {
  addHoursToRecordedTimestamp,
  ALL_METHODS,
  FOLD_IDS,
  isMidnightRecordedTimestamp,
  isRecordedTimestamp,
  PHASES,
  ROLES,
  TRAINED_METHODS
} from "./validators.js";

export interface LoadStoreOptions {
  mode: DataMode;
  dataPath: string;
  protocolPath?: string;
}

export interface LoadStoreResult {
  store: LoadedStore | null;
  error?: string;
}

const ACTUAL_AGREEMENT_ATOL = 1e-10;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function buildPredictionKey(row: {
  method_id: string;
  config_id: string;
  fit_id: string;
  phase: string;
  fold_id: string;
  origin: string;
  target_ts: string;
  h: number;
}): string {
  return [
    row.method_id,
    row.config_id,
    row.fit_id,
    row.phase,
    row.fold_id,
    row.origin,
    row.target_ts,
    row.h
  ].join("|");
}

function validateRevealStates(revealStates: unknown): string | null {
  if (revealStates === undefined) {
    return null;
  }
  if (!isPlainObject(revealStates)) {
    return "Dataset reveal_states must be an object when present.";
  }

  for (const branchName of ["pre_reveal", "post_reveal"] as const) {
    const branch = revealStates[branchName];
    if (branch === undefined) continue;
    if (!isPlainObject(branch)) {
      return `Dataset reveal_states.${branchName} must be an object.`;
    }
    const data = branch.data;
    if (data === undefined) continue;
    if (!isPlainObject(data)) {
      return `Dataset reveal_states.${branchName}.data must be an object.`;
    }
    if (data.origin !== undefined && !isMidnightRecordedTimestamp(data.origin)) {
      return `Dataset reveal_states.${branchName}.data.origin must be a valid midnight recorded timestamp.`;
    }
    if (data.history !== undefined) {
      if (!Array.isArray(data.history)) {
        return `Dataset reveal_states.${branchName}.data.history must be an array.`;
      }
      for (let i = 0; i < data.history.length; i++) {
        const item = data.history[i];
        if (!isPlainObject(item)) {
          return `Dataset reveal_states.${branchName}.data.history[${i}] must be a non-null object.`;
        }
        if (!isRecordedTimestamp(item.target_ts)) {
          return `Dataset reveal_states.${branchName}.data.history[${i}].target_ts must be a valid recorded timestamp.`;
        }
        if (item.y !== null && !isFiniteNumber(item.y)) {
          return `Dataset reveal_states.${branchName}.data.history[${i}].y must be a finite number or null.`;
        }
      }
    }
    if (branchName === "post_reveal" && data.post_reveal_context !== undefined && data.post_reveal_context !== null) {
      const ctx = data.post_reveal_context;
      if (!isPlainObject(ctx)) {
        return "Dataset reveal_states.post_reveal.data.post_reveal_context must be an object.";
      }
      if (!isRecordedTimestamp(ctx.target_ts)) {
        return "Dataset reveal_states.post_reveal.data.post_reveal_context.target_ts must be a valid recorded timestamp.";
      }
    }
  }

  return null;
}

export function validateDatasetIntegrity(dataset: unknown, mode: DataMode): string | null {
  if (!isPlainObject(dataset)) {
    return "Dataset root must be a JSON object.";
  }
  if (typeof dataset.synthetic !== "boolean") {
    return "Dataset must declare a boolean synthetic flag.";
  }
  if (mode === "release" && dataset.synthetic === true) {
    return "Release mode refuses synthetic fixture data (synthetic=true).";
  }
  if (mode === "fixture" && dataset.synthetic !== true) {
    return "Fixture mode expects synthetic=true.";
  }
  if (!isNonEmptyString(dataset.release)) {
    return "Dataset must declare a non-empty release string.";
  }

  // Validate required serving sections before accessing nested properties.
  if (!isPlainObject(dataset.meta)) {
    return "Dataset meta section must be a non-null object.";
  }
  for (const section of ["analytics", "predictions", "local_xai", "global_xai", "scores", "cases"] as const) {
    const value = dataset[section];
    if (!Array.isArray(value)) {
      return `Dataset ${section} section is required and must be an array.`;
    }
    for (let i = 0; i < value.length; i++) {
      if (!isPlainObject(value[i])) {
        return `Dataset ${section}[${i}] must be a non-null object.`;
      }
    }
  }

  const revealError = validateRevealStates(dataset.reveal_states);
  if (revealError) {
    return revealError;
  }

  const predictions = dataset.predictions as Array<Record<string, unknown>>;
  if (predictions.length === 0) {
    return "Dataset predictions must contain at least one forecast series.";
  }

  // Validate every prediction record, full-key uniqueness, and series 1..24 completeness.
  const predByKey = new Map<string, PredRow>();
  const seriesMap = new Map<string, PredRow[]>();

  for (let i = 0; i < predictions.length; i++) {
    const raw = predictions[i];
    if (!isPlainObject(raw)) {
      return `Prediction record at index ${i} must be a non-null object.`;
    }

    const methodId = raw.method_id;
    const configId = raw.config_id;
    const fitId = raw.fit_id;
    const phase = raw.phase;
    const foldId = raw.fold_id;
    const origin = raw.origin;
    const targetTs = raw.target_ts;
    const h = raw.h;
    const yTrue = raw.y_true;
    const yPred = raw.y_pred;
    const role = raw.role;

    if (typeof methodId !== "string" || !ALL_METHODS.has(methodId as PredRow["method_id"])) {
      return `Prediction[${i}] has invalid method_id: ${String(methodId)}.`;
    }
    if (!isNonEmptyString(configId)) {
      return `Prediction[${i}] must have a non-empty config_id.`;
    }
    if (!isNonEmptyString(fitId)) {
      return `Prediction[${i}] must have a non-empty fit_id.`;
    }
    if (typeof phase !== "string" || !PHASES.has(phase as PredRow["phase"])) {
      return `Prediction[${i}] has invalid phase: ${String(phase)}.`;
    }
    if (typeof foldId !== "string" || !FOLD_IDS.has(foldId)) {
      return `Prediction[${i}] has invalid fold_id: ${String(foldId)}.`;
    }
    if (!isMidnightRecordedTimestamp(origin)) {
      return `Prediction[${i}] origin must be a valid midnight recorded timestamp (YYYY-MM-DDT00:00:00): ${String(origin)}.`;
    }
    if (typeof h !== "number" || !Number.isInteger(h) || h < 1 || h > 24) {
      return `Prediction[${i}] horizon h must be an integer from 1 through 24: ${String(h)}.`;
    }
    if (!isRecordedTimestamp(targetTs)) {
      return `Prediction[${i}] target_ts must be a valid recorded timestamp: ${String(targetTs)}.`;
    }
    const expectedTargetTs = addHoursToRecordedTimestamp(origin, h - 1);
    if (targetTs !== expectedTargetTs) {
      return `Prediction[${i}] target_ts=${targetTs} does not align with origin=${origin} + (h-1)=${h - 1}h (expected ${expectedTargetTs}).`;
    }
    if (!isFiniteNumber(yPred)) {
      return `Prediction[${i}] y_pred must be a finite number.`;
    }
    if (!isFiniteNumber(yTrue)) {
      return `Prediction[${i}] y_true must be a finite number.`;
    }
    if (typeof role !== "string" || !ROLES.has(role as PredRow["role"])) {
      return `Prediction[${i}] has invalid role: ${String(role)}.`;
    }

    const row = raw as unknown as PredRow;
    const fullKey = buildPredictionKey(row);
    if (predByKey.has(fullKey)) {
      return `Duplicate prediction key detected: ${fullKey}.`;
    }
    predByKey.set(fullKey, row);

    const seriesKey = `${row.method_id}|${row.config_id}|${row.fit_id}|${row.phase}|${row.fold_id}|${row.origin}`;
    const list = seriesMap.get(seriesKey) ?? [];
    list.push(row);
    seriesMap.set(seriesKey, list);
  }

  // Ensure every published model and benchmark series contains each horizon 1..24 exactly once,
  // and that all series for the same (phase, fold_id, origin) agree on target_ts and y_true.
  const referenceActualsByOrigin = new Map<string, Map<number, { target_ts: string; y_true: number }>>();

  for (const [seriesKey, rows] of seriesMap.entries()) {
    if (rows.length !== 24) {
      return `Prediction series '${seriesKey}' has ${rows.length} rows; expected exactly 24 horizons (1..24).`;
    }
    const seenHorizons = new Set<number>();
    for (const r of rows) {
      if (seenHorizons.has(r.h)) {
        return `Prediction series '${seriesKey}' repeats horizon h=${r.h}.`;
      }
      seenHorizons.add(r.h);
    }
    for (let h = 1; h <= 24; h++) {
      if (!seenHorizons.has(h)) {
        return `Prediction series '${seriesKey}' is missing horizon h=${h}.`;
      }
    }

    const first = rows[0];
    const originScopeKey = `${first.phase}|${first.fold_id}|${first.origin}`;
    let refMap = referenceActualsByOrigin.get(originScopeKey);
    if (!refMap) {
      refMap = new Map();
      for (const r of rows) {
        refMap.set(r.h, { target_ts: r.target_ts, y_true: r.y_true });
      }
      referenceActualsByOrigin.set(originScopeKey, refMap);
    } else {
      for (const r of rows) {
        const ref = refMap.get(r.h)!;
        if (r.target_ts !== ref.target_ts) {
          return `Prediction series '${seriesKey}' has misaligned target_ts at h=${r.h} (${r.target_ts} vs ${ref.target_ts}).`;
        }
        if (Math.abs(r.y_true - ref.y_true) > ACTUAL_AGREEMENT_ATOL) {
          return `Prediction series '${seriesKey}' has mismatched y_true at h=${r.h} (${r.y_true} vs ${ref.y_true}).`;
        }
      }
    }
  }

  // Validate every published local XAI component resolves to an existing prediction on the same full key.
  const localXai = dataset.local_xai as Array<Record<string, unknown>>;
  const localComponentKeys = new Set<string>();

  for (let i = 0; i < localXai.length; i++) {
    const raw = localXai[i];
    const methodId = raw.method_id;
    const configId = raw.config_id;
    const fitId = raw.fit_id;
    const phase = raw.phase;
    const foldId = raw.fold_id;
    const origin = raw.origin;
    const targetTs = raw.target_ts;
    const h = raw.h;
    const component = raw.component;

    if (typeof methodId !== "string" || !TRAINED_METHODS.has(methodId as never)) {
      return `local_xai[${i}] has invalid trained method_id: ${String(methodId)}.`;
    }
    if (!isNonEmptyString(configId) || !isNonEmptyString(fitId) || !isNonEmptyString(component)) {
      return `local_xai[${i}] must have non-empty config_id, fit_id, and component.`;
    }
    if (typeof phase !== "string" || !PHASES.has(phase as PredRow["phase"])) {
      return `local_xai[${i}] has invalid phase: ${String(phase)}.`;
    }
    if (typeof foldId !== "string" || !FOLD_IDS.has(foldId)) {
      return `local_xai[${i}] has invalid fold_id: ${String(foldId)}.`;
    }
    if (!isMidnightRecordedTimestamp(origin) || !isRecordedTimestamp(targetTs)) {
      return `local_xai[${i}] has invalid origin or target_ts.`;
    }
    if (typeof h !== "number" || !Number.isInteger(h) || h < 1 || h > 24) {
      return `local_xai[${i}] has invalid horizon h: ${String(h)}.`;
    }
    if (!isFiniteNumber(raw.base) || !isFiniteNumber(raw.contribution) || !isFiniteNumber(raw.point)) {
      return `local_xai[${i}] base, contribution, and point must be finite numbers.`;
    }

    const fullKey = buildPredictionKey({
      method_id: methodId,
      config_id: configId,
      fit_id: fitId,
      phase,
      fold_id: foldId,
      origin,
      target_ts: targetTs,
      h
    });

    if (!predByKey.has(fullKey)) {
      return `local_xai[${i}] component '${component}' does not resolve to any published prediction key (${fullKey}).`;
    }

    const compKey = `${fullKey}|${component}`;
    if (localComponentKeys.has(compKey)) {
      return `Duplicate local_xai component key detected: ${compKey}.`;
    }
    localComponentKeys.add(compKey);
  }

  return null;
}

export function loadStore(options: LoadStoreOptions): LoadStoreResult {
  const { mode, dataPath, protocolPath } = options;

  if (!fs.existsSync(dataPath)) {
    return {
      store: null,
      error: `Serving data file not found at ${dataPath} (mode=${mode}).`
    };
  }

  let parsed: unknown;
  try {
    const raw = fs.readFileSync(dataPath, "utf-8");
    parsed = JSON.parse(raw) as unknown;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      store: null,
      error: `Failed to parse serving data file: ${message}`
    };
  }

  let validationError: string | null;
  try {
    validationError = validateDatasetIntegrity(parsed, mode);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      store: null,
      error: `Serving dataset validation failed unexpectedly: ${message}`
    };
  }

  if (validationError) {
    return { store: null, error: validationError };
  }

  const dataset = parsed as ProductFixture;

  let protocol: ProtocolSummary | null = null;
  if (protocolPath && fs.existsSync(protocolPath)) {
    try {
      protocol = JSON.parse(fs.readFileSync(protocolPath, "utf-8")) as ProtocolSummary;
    } catch {
      protocol = null;
    }
  }

  return {
    store: {
      mode,
      release: dataset.release,
      synthetic: dataset.synthetic,
      dataset,
      protocol
    }
  };
}

export function resolveDefaultPaths(cwd: string): { fixturePath: string; protocolPath: string } {
  const candidates = [
    path.resolve(cwd, "../fixtures/product.json"),
    path.resolve(cwd, "v2/web/fixtures/product.json")
  ];
  const fixturePath = candidates.find((p) => fs.existsSync(p)) ?? candidates[0];

  const protocolCandidates = [
    path.resolve(cwd, "../../config/protocol.json"),
    path.resolve(cwd, "v2/config/protocol.json")
  ];
  const protocolPath = protocolCandidates.find((p) => fs.existsSync(p)) ?? protocolCandidates[0];

  return { fixturePath, protocolPath };
}
