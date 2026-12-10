import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { build } from "esbuild";

const rootDir = path.resolve(import.meta.dirname, "..");

async function loadScaleModule() {
  const outDir = mkdtempSync(path.join(tmpdir(), "hindcast-mp-scale-"));
  const outFile = path.join(outDir, "modelPerformanceScale.mjs");
  await build({
    entryPoints: [path.join(rootDir, "src", "utils", "modelPerformanceScale.ts")],
    outfile: outFile,
    bundle: true,
    format: "esm",
    platform: "node"
  });
  const mod = await import(pathToFileURL(outFile).href);
  return { mod, cleanup: () => rmSync(outDir, { recursive: true, force: true }) };
}

test("negative R² switches cleanly to zero-anchored diverging linear scale without clamping", async () => {
  const { mod, cleanup } = await loadScaleModule();
  try {
    const scale = mod.computeMetricScale("r2", [0.974, 0.947, -0.38]);
    assert.equal(scale.mode, "diverging");
    assert.ok(scale.min < 0, `Expected min < 0, got ${scale.min}`);
    assert.equal(scale.max, 1);
    assert.ok(scale.zeroPct > 0 && scale.zeroPct < 100);

    const negGeom = mod.computeBarGeometry(-0.38, scale);
    const posGeom = mod.computeBarGeometry(0.974, scale);

    assert.equal(negGeom.direction, "negative");
    assert.ok(negGeom.widthPct > 15, `Expected visible negative R² bar width, got ${negGeom.widthPct}`);
    assert.ok(
      Math.abs(negGeom.leftPct + negGeom.widthPct - scale.zeroPct) < 1e-6,
      "Negative R² bar must anchor its right edge exactly at zero"
    );

    assert.equal(posGeom.direction, "positive");
    assert.ok(Math.abs(posGeom.leftPct - scale.zeroPct) < 1e-6, "Positive R² bar must start at zero");
    assert.ok(posGeom.widthPct > negGeom.widthPct);
  } finally {
    cleanup();
  }
});

test("all-positive R² uses clean [0, 1] linear scale", async () => {
  const { mod, cleanup } = await loadScaleModule();
  try {
    const scale = mod.computeMetricScale("r2", [0.974217, 0.049437]);
    assert.equal(scale.mode, "positive");
    assert.equal(scale.min, 0);
    assert.equal(scale.max, 1);
    const xgbGeom = mod.computeBarGeometry(0.974217, scale);
    const arimaGeom = mod.computeBarGeometry(0.049437, scale);
    assert.ok(Math.abs(xgbGeom.widthPct - 97.4217) < 1e-3);
    assert.ok(Math.abs(arimaGeom.widthPct - 4.9437) < 1e-3);
  } finally {
    cleanup();
  }
});

test("signed Bias centers 0 at 50%, positions negative left & positive right, and ranks strictly by |bias|", async () => {
  const { mod, cleanup } = await loadScaleModule();
  try {
    const bundles = [
      { method_id: "arima", config_id: "arima_101", role: "finalist", mae: 0.11657, rmse: 0.149529, mse: 0.022359, r2: 0.049437, bias: -0.043197 },
      { method_id: "sarimax", config_id: "sarimax_lag168", role: "finalist", mae: 0.018827, rmse: 0.028612, mse: 0.000819, r2: 0.965196, bias: 0.000538 },
      { method_id: "yesterday", config_id: "rule_v1", role: "benchmark", mae: 0.024478, rmse: 0.03953, mse: 0.001563, r2: 0.933568, bias: -0.000562 },
      { method_id: "xgboost", config_id: "xgb_cal_int_lag_hist_default", role: "finalist", mae: 0.016501, rmse: 0.024626, mse: 0.000606, r2: 0.974217, bias: 0.001926 }
    ];

    const rankedBias = mod.rankBundlesForMetric(bundles, "bias");
    assert.deepEqual(
      rankedBias.map((r) => r.bundle.method_id),
      ["sarimax", "yesterday", "xgboost", "arima"]
    );

    const scale = mod.computeMetricScale("bias", rankedBias.map((r) => r.value));
    assert.equal(scale.mode, "diverging");
    assert.equal(scale.zeroPct, 50);
    assert.equal(scale.min, -scale.max);

    const posGeom = mod.computeBarGeometry(0.001926, scale);
    const negGeom = mod.computeBarGeometry(-0.043197, scale);
    assert.equal(posGeom.direction, "positive");
    assert.equal(posGeom.leftPct, 50);
    assert.ok(posGeom.widthPct > 0);

    assert.equal(negGeom.direction, "negative");
    assert.ok(negGeom.leftPct < 50);
    assert.ok(Math.abs(negGeom.leftPct + negGeom.widthPct - 50) < 1e-6);
  } finally {
    cleanup();
  }
});
