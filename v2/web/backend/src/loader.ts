import fs from "node:fs";
import path from "node:path";
import { DataMode, LoadedStore, ProductFixture, ProtocolSummary } from "./types.js";
import { isRecordedTimestamp } from "./validators.js";

export interface LoadStoreOptions {
  mode: DataMode;
  dataPath: string;
  protocolPath?: string;
}

export interface LoadStoreResult {
  store: LoadedStore | null;
  error?: string;
}

function validateDatasetIntegrity(dataset: ProductFixture, mode: DataMode): string | null {
  if (typeof dataset !== "object" || dataset === null) {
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
  if (typeof dataset.release !== "string" || dataset.release.trim().length === 0) {
    return "Dataset must declare a non-empty release string.";
  }
  if (!Array.isArray(dataset.predictions)) {
    return "Dataset predictions must be an array.";
  }

  for (const row of dataset.predictions) {
    if (!isRecordedTimestamp(row.origin) || !isRecordedTimestamp(row.target_ts)) {
      return `Invalid recorded timestamp in predictions (must be YYYY-MM-DDTHH:MM:SS without offset): origin=${row.origin}, target_ts=${row.target_ts}`;
    }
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

  let parsed: ProductFixture;
  try {
    const raw = fs.readFileSync(dataPath, "utf-8");
    parsed = JSON.parse(raw) as ProductFixture;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      store: null,
      error: `Failed to parse serving data file: ${message}`
    };
  }

  const validationError = validateDatasetIntegrity(parsed, mode);
  if (validationError) {
    return { store: null, error: validationError };
  }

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
      release: parsed.release,
      synthetic: parsed.synthetic,
      dataset: parsed,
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
