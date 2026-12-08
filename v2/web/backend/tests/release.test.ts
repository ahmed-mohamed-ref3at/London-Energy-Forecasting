import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { SCO_COLUMNS } from "../src/csv.js";
import { buildFullForecastKey, loadReleaseStore, resolveDefaultRepoRoot } from "../src/releaseLoader.js";
import { LoadReleaseResult, ReleaseStore } from "../src/types.js";
import { ALL_METHODS, isMidnightRecordedTimestamp, isRecordedTimestamp } from "../src/validators.js";

const REPO_ROOT = resolveDefaultRepoRoot(process.cwd());

async function startTestServer(app: ReturnType<typeof createApp>): Promise<{
  server: http.Server;
  baseUrl: string;
}> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Failed to bind ephemeral port.");
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` });
    });
  });
}

async function stopTestServer(server: http.Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

function sha256File(filePath: string): { sha256: string; size_bytes: number } {
  const buf = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    size_bytes: buf.length
  };
}

describe("Phase 5 Unified Release Backend (A4.final) — Acceptance, Scientific Reconciliation & Security", () => {
  let releaseResult: LoadReleaseResult;
  let store: ReleaseStore;
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    process.env.LOG_LEVEL = "silent";
    releaseResult = await loadReleaseStore({
      repoRoot: REPO_ROOT,
      logger: () => {}
    });
    assert.ok(releaseResult.store, `Expected A4.final release store to load cleanly: ${releaseResult.error}`);
    store = releaseResult.store;

    const started = await startTestServer(
      createApp({ store: null }, undefined, releaseResult, { enableRequestLogs: false })
    );
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopTestServer(server);
  });

  it("1. Exposes /api/live and /api/health with full 43-artifact verified subsystem readiness", async () => {
    const liveRes = await fetch(`${baseUrl}/api/live`);
    assert.equal(liveRes.status, 200);
    assert.equal(liveRes.headers.get("cache-control"), "no-store");
    assert.deepEqual(await liveRes.json(), { status: "alive" });

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("cache-control"), "no-store");
    const health = (await healthRes.json()) as any;
    assert.equal(health.release, "a4-final-v2");
    assert.equal(health.synthetic, false);
    assert.equal(health.data.status, "ready");
    assert.equal(health.data.mode, "release");
    assert.equal(health.data.analytics_ready, true);
    assert.equal(health.data.forecast_ready, true);
    assert.equal(health.data.xai_ready, true);
    assert.equal(health.data.comparison_ready, true);
    assert.equal(health.data.engineering_ready, true);
    assert.equal(health.data.features_ready, true);
    assert.equal(health.data.experiments_ready, true);
    assert.equal(health.data.verified_artifacts_count, 43);
    assert.match(health.data.manifest_sha256, /^[a-f0-9]{64}$/);
  });

  it("2. Serves authentic /api/meta and /api/methods reconciled with A4.final & live acceptance gates", async () => {
    const metaRes = await fetch(`${baseUrl}/api/meta`);
    assert.equal(metaRes.status, 200);
    const meta = (await metaRes.json()) as any;
    assert.equal(meta.synthetic, false);
    assert.equal(meta.data.protocol_version, "2.0");
    assert.equal(meta.data.default_origin, "2013-02-01T00:00:00");
    assert.equal(meta.data.available_origins.length, 392);
    assert.equal(meta.data.origin_catalog.length, 392);
    assert.equal(meta.data.evidence_counts.eligible_origins, 392);
    assert.equal(meta.data.evidence_counts.primary_prediction_points, 65856);
    assert.equal(meta.data.evidence_counts.total_prediction_rows, 174240);
    assert.equal(meta.data.evidence_counts.primary_local_xai_keys, 37632);
    assert.equal(meta.data.evidence_counts.total_local_xai_rows, 385728);
    assert.equal(meta.data.evidence_counts.total_global_xai_rows, 13160);
    assert.equal(meta.data.evidence_counts.total_score_rows, 67639);
    assert.equal(meta.data.evidence_counts.total_case_rows, 5);

    // Verify all 7 A4.final final test MAEs (4,320 hours)
    const expectedMaes: Record<string, number> = {
      xgboost: 0.016501,
      sarimax: 0.018827,
      ridge: 0.019305,
      weekly: 0.02358,
      yesterday: 0.024478,
      four_week: 0.027476,
      arima: 0.11657
    };
    const byMethod = new Map<string, any>(meta.data.headline_metrics.methods.map((m: any) => [m.method_id, m]));
    for (const [m, expected] of Object.entries(expectedMaes)) {
      const got = byMethod.get(m);
      assert.ok(got, `Missing headline metric for ${m}`);
      assert.equal(got.n_hours, 4320);
      assert.ok(Math.abs(got.mae - expected) < 1e-6, `${m}: expected ${expected}, got ${got.mae}`);
    }
    assert.ok(Math.abs(meta.data.headline_metrics.xgboost_vs_weekly_mae_reduction_pct - 30.02) < 0.02);
    assert.ok(Math.abs(meta.data.headline_metrics.paired_bootstrap_7d.interval_low - -0.010377) < 1e-6);
    assert.ok(Math.abs(meta.data.headline_metrics.paired_bootstrap_7d.interval_high - -0.004045) < 1e-6);

    const methodsRes = await fetch(`${baseUrl}/api/methods`);
    assert.equal(methodsRes.status, 200);
    const methods = (await methodsRes.json()) as any;
    const gateById = new Map<string, string>(
      methods.data.governance_gates.map((g: any) => [g.checkpoint, g.status])
    );
    assert.equal(gateById.get("A4.final"), "Approved");
    assert.equal(gateById.get("A5.slice"), "Pending");
    assert.equal(gateById.get("A5.candidate"), "Pending");
    assert.equal(gateById.get("A6"), "Pending");
    assert.ok(methods.data.accepted_limitations.some((l: any) => l.id === "P3-03"));
    assert.ok(methods.data.accepted_limitations.some((l: any) => l.id === "V1_TEST_EXPOSURE"));
  });

  it("3. Reconciles complete 392 origins x 7 primary methods x 24h spine, CV finalists & 37,632 local XAI keys", () => {
    assert.equal(store.originCatalog.length, 392);
    let primaryPoints = 0;
    let cvOrigins = 0;
    let valOrigins = 0;
    let testOrigins = 0;

    for (const orig of store.originCatalog) {
      if (orig.phase === "cv") cvOrigins++;
      if (orig.phase === "validation") valOrigins++;
      if (orig.phase === "test") testOrigins++;

      const hist = store.historyByOrigin.get(orig.origin);
      assert.ok(hist && hist.length === 168);
      assert.ok(hist.every((pt) => pt.target_ts < orig.origin));

      const xgbRows = store.primarySeriesByOriginMethod.get(`${orig.origin}|xgboost`)!;
      for (const methodId of ALL_METHODS) {
        const series = store.primarySeriesByOriginMethod.get(`${orig.origin}|${methodId}`)!;
        assert.equal(series.length, 24);
        assert.equal(series[0].config_id, store.primaryConfigs[methodId]);
        for (let i = 0; i < 24; i++) {
          assert.equal(series[i].h, i + 1);
          assert.equal(series[i].target_ts, xgbRows[i].target_ts);
          assert.ok(Math.abs(series[i].y_true - xgbRows[i].y_true) <= 1e-10);
          primaryPoints++;
        }
      }
    }

    assert.equal(cvOrigins, 150);
    assert.equal(valOrigins, 62);
    assert.equal(testOrigins, 180);
    assert.equal(primaryPoints, 65856);
    assert.equal(store.localXaiByFullKey.size, 37632);
    assert.ok(store.localXaiScopeStats.arima.max_additive_error <= 1e-6);
    assert.ok(store.localXaiScopeStats.sarimax.max_additive_error <= 1e-6);
    assert.ok(store.localXaiScopeStats.ridge.max_additive_error <= 1e-6);
    assert.ok(store.localXaiScopeStats.xgboost.max_additive_error <= 1e-5);
  });

  it("4. Enforces strict blind vs post-reveal isolation, pinned 2013-02-04 h=20 anchor & CV finalist resolution", async () => {
    // 2013-02-04 is a CV F1 origin (verifies CV finalist resolution bug is fixed!)
    const preRes = await fetch(
      `${baseUrl}/api/forecast?origin=2013-02-04T00:00:00&method_id=xgboost&benchmark_id=weekly&reveal=false`
    );
    assert.equal(preRes.status, 200);
    assert.equal(preRes.headers.get("x-reveal-state"), "pre_reveal");
    assert.match(preRes.headers.get("cache-control") ?? "", /public/);
    const pre = (await preRes.json()) as any;
    assert.equal(pre.data.phase, "cv");
    assert.equal(pre.data.fold_id, "F1");
    assert.equal(pre.data.config_id, "xgb_cal_int_lag_hist_default");
    assert.equal(pre.data.revealed, false);
    assert.equal(pre.data.history.length, 168);
    assert.equal(pre.data.history[0].target_ts, "2013-01-28T00:00:00");
    assert.equal(pre.data.history[167].target_ts, "2013-02-03T23:00:00");
    assert.equal(pre.data.points.length, 24);
    assert.equal("daily_mae" in pre.data, false);
    assert.equal("post_reveal_context" in pre.data, false);
    for (const pt of pre.data.points) {
      assert.deepEqual(Object.keys(pt).sort(), ["benchmark_pred", "h", "target_ts", "y_pred"]);
    }
    for (const hPt of pre.data.history) {
      assert.deepEqual(Object.keys(hPt).sort(), ["target_ts", "y"]);
      assert.ok(hPt.target_ts < "2013-02-04T00:00:00");
    }

    // Post-reveal check + pinned 2013-02-04 h=20 reference anchor
    const postRes = await fetch(
      `${baseUrl}/api/forecast?origin=2013-02-04T00:00:00&method_id=xgboost&benchmark_id=weekly&reveal=true`
    );
    assert.equal(postRes.status, 200);
    assert.equal(postRes.headers.get("x-reveal-state"), "post_reveal");
    assert.equal(postRes.headers.get("cache-control"), "private, no-store");
    const post = (await postRes.json()) as any;
    assert.equal(post.data.revealed, true);
    assert.deepEqual(post.data.history, pre.data.history);
    assert.ok(post.data.post_reveal_context);
    assert.equal(post.data.post_reveal_context.hourly.length, 24);
    assert.ok(post.data.post_reveal_context.daily_summary);

    for (let i = 0; i < 24; i++) {
      assert.equal(post.data.points[i].y_pred, pre.data.points[i].y_pred);
      assert.equal(post.data.points[i].benchmark_pred, pre.data.points[i].benchmark_pred);
    }

    const h20 = post.data.points[19];
    assert.equal(h20.h, 20);
    assert.equal(h20.target_ts, "2013-02-04T19:00:00");
    assert.ok(Math.abs(h20.y_true - 0.802572132099) < 1e-11);
    assert.ok(Math.abs(h20.benchmark_pred - 0.830417486193) < 1e-11);
    assert.ok(Math.abs(h20.benchmark_pred - h20.y_true - 0.027845354094) < 1e-11);

    // Standalone benchmark replay + explicit experimental control replay
    const benchRes = await fetch(`${baseUrl}/api/forecast?origin=2013-02-04T00:00:00&method_id=weekly&reveal=true`);
    assert.equal(benchRes.status, 200);
    const bench = (await benchRes.json()) as any;
    assert.equal(bench.data.config_id, "rule_v1");
    assert.ok(Math.abs(bench.data.points[19].y_pred - 0.830417486193) < 1e-11);

    const ctrlRes = await fetch(
      `${baseUrl}/api/forecast?origin=2013-09-10T00:00:00&method_id=xgboost&config_id=xgb_cal_reference&reveal=false`
    );
    assert.equal(ctrlRes.status, 200);
    const ctrl = (await ctrlRes.json()) as any;
    assert.equal(ctrl.data.config_id, "xgb_cal_reference");
  });

  it("5. Serves aligned multi-model comparison (/api/forecast/compare) with strict reveal isolation", async () => {
    const preRes = await fetch(
      `${baseUrl}/api/forecast/compare?origin=2013-09-10T00:00:00&methods=xgboost,sarimax,ridge,weekly&reveal=false`
    );
    assert.equal(preRes.status, 200);
    assert.equal(preRes.headers.get("x-reveal-state"), "pre_reveal");
    const pre = (await preRes.json()) as any;
    assert.equal(pre.data.revealed, false);
    assert.equal(pre.data.series.length, 4);
    assert.equal(pre.data.target_timestamps.length, 24);
    assert.equal("actuals" in pre.data, false);
    assert.equal("post_reveal_context" in pre.data, false);
    for (const s of pre.data.series) {
      assert.equal("daily_mae" in s, false);
      assert.equal(s.points.length, 24);
      for (const pt of s.points) {
        assert.deepEqual(Object.keys(pt).sort(), ["h", "target_ts", "y_pred"]);
      }
    }

    const postRes = await fetch(
      `${baseUrl}/api/forecast/compare?origin=2013-09-10T00:00:00&methods=xgboost,sarimax,ridge,weekly&reveal=true`
    );
    assert.equal(postRes.status, 200);
    assert.equal(postRes.headers.get("cache-control"), "private, no-store");
    const post = (await postRes.json()) as any;
    assert.equal(post.data.revealed, true);
    assert.equal(post.data.actuals.length, 24);
    assert.ok(post.data.post_reveal_context);
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      assert.equal(typeof post.data.series[sIdx].daily_mae, "number");
      for (let h = 0; h < 24; h++) {
        assert.equal(post.data.series[sIdx].points[h].y_pred, pre.data.series[sIdx].points[h].y_pred);
        assert.equal(post.data.series[sIdx].points[h].y_true, post.data.actuals[h].y_true);
      }
    }

    // Duplicate methods rejected with 422
    const dupRes = await fetch(`${baseUrl}/api/forecast/compare?origin=2013-09-10T00:00:00&methods=xgboost,xgboost`);
    assert.equal(dupRes.status, 422);
  });

  it("6. Serves blind-safe local XAI (all 4 families), benchmark rule XAI & global XAI with reconciliation proof", async () => {
    const familySpecs: Array<[string, string, number, number]> = [
      ["arima", "last_innovation", 1, 1e-6],
      ["sarimax", "reference_exog", 10, 1e-6],
      ["ridge", "linear_centered", 15, 1e-6],
      ["xgboost", "tree_contrib", 15, 1e-5]
    ];

    for (const origin of ["2013-02-01T00:00:00", "2013-07-01T00:00:00", "2013-09-10T00:00:00"]) {
      for (const [methodId, expectedMethod, expectedCount, tol] of familySpecs) {
        const res = await fetch(`${baseUrl}/api/xai?scope=local&method_id=${methodId}&origin=${origin}&h=20`);
        assert.equal(res.status, 200);
        const body = (await res.json()) as any;
        assert.equal(body.data.status, "ok");
        assert.equal(body.data.explanation_method, expectedMethod);
        assert.equal(body.data.components.length, expectedCount);
        assert.equal("y_true" in body.data, false);
        assert.equal("signed_error" in body.data, false);
        assert.ok(body.data.reconciliation.additive_abs_error <= tol);
        assert.ok(body.data.reconciliation.prediction_abs_error <= tol);
        assert.match(body.data.reconciliation.artifact_sha256, /^[a-f0-9]{64}$/);
      }
    }

    // Experimental control returns honest status=unavailable on scope=local
    const ctrlXaiRes = await fetch(
      `${baseUrl}/api/xai?scope=local&method_id=xgboost&config_id=xgb_cal_reference&origin=2013-09-10T00:00:00&h=20`
    );
    assert.equal(ctrlXaiRes.status, 200);
    const ctrlXai = (await ctrlXaiRes.json()) as any;
    assert.equal(ctrlXai.data.status, "unavailable");
    assert.deepEqual(ctrlXai.data.components, []);

    // Benchmark on scope=local -> 422; benchmark on scope=rule -> 200 with exact pre-origin lags
    const badLocal = await fetch(`${baseUrl}/api/xai?scope=local&method_id=weekly&origin=2013-09-10T00:00:00&h=20`);
    assert.equal(badLocal.status, 422);

    const ruleRes = await fetch(`${baseUrl}/api/xai?scope=rule&method_id=four_week&origin=2013-09-10T00:00:00&h=20`);
    assert.equal(ruleRes.status, 200);
    const rule = (await ruleRes.json()) as any;
    assert.equal(rule.data.scope, "rule");
    assert.equal(rule.data.inputs.length, 4);
    assert.ok(rule.data.inputs.every((inp: any) => inp.source_ts < "2013-09-10T00:00:00"));
    assert.ok(rule.data.abs_error <= 1e-10);

    // Global XAI homogeneous check
    const globRes = await fetch(`${baseUrl}/api/xai?scope=global&method_id=xgboost&phase=test&stat=mean_abs_contribution`);
    assert.equal(globRes.status, 200);
    const glob = (await globRes.json()) as any;
    assert.equal(glob.data.status, "ok");
    assert.equal(glob.data.homogeneous_scale, true);
    assert.ok(glob.data.rows.length > 0);
  });

  it("7. Preserves unified real /api/analytics views & 400 filter-matrix enforcement in release mode", async () => {
    const profRes = await fetch(
      `${baseUrl}/api/analytics?view=profile&period=all&season=all&day_type=all&weekday=all&hour_bin=19&measure=hourly_panel_energy`
    );
    assert.equal(profRes.status, 200);
    const prof = (await profRes.json()) as any;
    assert.equal(prof.synthetic, false);
    assert.equal(prof.release, "a4-final-v2");
    assert.ok(Math.abs(prof.data.summary[0].median - 0.6721) < 0.002);

    const badMatrix = await fetch(`${baseUrl}/api/analytics?view=weather&season=DJF&day_type=weekday`);
    assert.equal(badMatrix.status, 400);
    assert.equal(((await badMatrix.json()) as any).code, "UNSUPPORTED_FILTER_COMBINATION");
  });

  it("8. Paginates /api/comparison deterministically, rejects invalid cursors, and matches /api/comparison/export CSV exactly", async () => {
    const query = "phase=test&metric=mae&slice=horizon";
    const collected: any[] = [];
    let cursor: string | null = null;
    let firstCursor: string | null = null;
    let totalExpected = -1;

    do {
      const url: string = cursor
        ? `${baseUrl}/api/comparison?${query}&limit=25&cursor=${encodeURIComponent(cursor)}`
        : `${baseUrl}/api/comparison?${query}&limit=25`;
      const res = await fetch(url);
      assert.equal(res.status, 200);
      const body: any = await res.json();
      if (totalExpected === -1) totalExpected = body.data.total_rows;
      assert.equal(body.data.total_rows, totalExpected);
      collected.push(...body.data.rows);
      if (firstCursor === null) firstCursor = body.data.next_cursor;
      cursor = body.data.next_cursor as string | null;
    } while (cursor !== null);

    assert.ok(totalExpected > 25);
    assert.equal(collected.length, totalExpected);
    assert.ok(firstCursor);

    // Filter-bound cursor rejected on different filter
    const wrongFilter = await fetch(
      `${baseUrl}/api/comparison?phase=validation&metric=mae&slice=horizon&limit=25&cursor=${encodeURIComponent(firstCursor!)}`
    );
    assert.equal(wrongFilter.status, 422);
    assert.equal(((await wrongFilter.json()) as any).code, "INVALID_CURSOR");

    // Tampered cursor rejected
    const badCursor = await fetch(`${baseUrl}/api/comparison?${query}&cursor=not_valid_base64_cursor`);
    assert.equal(badCursor.status, 422);
    assert.equal(((await badCursor.json()) as any).code, "INVALID_CURSOR");

    // CSV export matches exact union across all pages
    const csvRes = await fetch(`${baseUrl}/api/comparison/export?${query}`);
    assert.equal(csvRes.status, 200);
    assert.equal(csvRes.headers.get("x-total-rows"), String(collected.length));
    const lines = (await csvRes.text()).trim().split("\n");
    assert.equal(lines[0], SCO_COLUMNS.join(","));
    assert.equal(lines.length - 1, collected.length);
    for (let i = 0; i < collected.length; i++) {
      const row = collected[i];
      const expectedLine = SCO_COLUMNS.map((c) => (row[c] === null ? "" : String(row[c]))).join(",");
      assert.equal(lines[i + 1], expectedLine);
    }

    // Empty export retains exact CSV header only
    const emptyCsv = await fetch(`${baseUrl}/api/comparison/export?phase=test&slice=month&slice_value=1999-01`);
    assert.equal(emptyCsv.status, 200);
    assert.equal(await emptyCsv.text(), `${SCO_COLUMNS.join(",")}\n`);

    // Cases returns all 5 A4.final representative dates
    const casesRes = await fetch(`${baseUrl}/api/cases`);
    assert.equal(casesRes.status, 200);
    const cases = (await casesRes.json()) as any;
    assert.equal(cases.data.rows.length, 5);
    assert.ok(cases.data.retrospective_note);
    assert.ok(cases.data.rows.every((r: any) => r.replay_link.outcome_selected === true));
  });

  it("9. Serves /api/engineering, /api/features, and /api/experiments with honest provenance & unavailability markers", async () => {
    const engRes = await fetch(`${baseUrl}/api/engineering?target_ts=2013-02-04T19:00:00`);
    assert.equal(engRes.status, 200);
    const eng = (await engRes.json()) as any;
    assert.equal(eng.data.stages.length, 6);
    assert.equal(eng.data.construction_illustration.illustrative, true);
    assert.equal(eng.data.unavailable_private_evidence.length, 3);
    assert.ok(Math.abs(eng.data.documented_aggregate.avg_kwh_per_complete_home - 0.802572132099) < 1e-11);

    const terminalRes = await fetch(`${baseUrl}/api/engineering?target_ts=2014-02-28T00:00:00`);
    assert.equal(terminalRes.status, 200);
    const term = (await terminalRes.json()) as any;
    assert.equal(term.data.documented_aggregate.homes_complete, 0);
    assert.equal(term.data.documented_aggregate.avg_kwh_per_complete_home, null);

    const featRes = await fetch(`${baseUrl}/api/features`);
    assert.equal(featRes.status, 200);
    const feat = (await featRes.json()) as any;
    assert.equal(feat.data.total_rows, 18);
    assert.equal(feat.data.rows.filter((r: any) => r.stage === "selected").length, 15);
    assert.equal(feat.data.rows.filter((r: any) => r.stage === "blocked").length, 3);

    const expRes = await fetch(`${baseUrl}/api/experiments?eligible=false`);
    assert.equal(expRes.status, 200);
    const exp = (await expRes.json()) as any;
    assert.ok(exp.data.total_rows >= 24);
    assert.ok(exp.data.rows.every((r: any) => r.eligible === false));
    assert.equal(Object.keys(exp.data.model_bundles).length, 4);
  });

  it("10. Enforces input bounds, repeated scalar rejection, CORS allowlist & security headers", async () => {
    // Non-midnight origin -> 422
    const nonMidnight = await fetch(`${baseUrl}/api/forecast?origin=2013-02-04T01:00:00&method_id=xgboost`);
    assert.equal(nonMidnight.status, 422);
    assert.equal(((await nonMidnight.json()) as any).code, "INVALID_TIMESTAMP");

    // Repeated scalar -> 422
    const repeated = await fetch(`${baseUrl}/api/comparison?phase=test&phase=cv`);
    assert.equal(repeated.status, 422);

    // Out-of-bounds limit -> 422
    const badLimit = await fetch(`${baseUrl}/api/comparison?limit=501`);
    assert.equal(badLimit.status, 422);

    // Excessive URL length -> 414
    const hugeUrl = await fetch(`${baseUrl}/api/comparison?slice_value=${"a".repeat(2100)}`);
    assert.equal(hugeUrl.status, 414);

    // CORS allowlist & security headers
    const allowedCors = await fetch(`${baseUrl}/api/meta`, {
      headers: { Origin: "http://localhost:5173" }
    });
    assert.equal(allowedCors.status, 200);
    assert.equal(allowedCors.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.equal(allowedCors.headers.get("x-content-type-options"), "nosniff");
    assert.equal(allowedCors.headers.get("x-powered-by"), null);

    const deniedPreflight = await fetch(`${baseUrl}/api/meta`, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" }
    });
    assert.equal(deniedPreflight.status, 403);
    assert.equal(deniedPreflight.headers.get("access-control-allow-origin"), null);
  });
});

describe("Phase 5 Negative Fixtures — Fail-Closed Safeguards & Safe Error Redaction", () => {
  async function assertReleaseFailsClosed(
    result: LoadReleaseResult,
    expectedErrPattern: RegExp
  ): Promise<void> {
    assert.equal(result.store, null, "Expected tampered release store to fail closed");
    assert.match(result.error ?? "", expectedErrPattern);

    const started = await startTestServer(
      createApp({ store: null }, undefined, result, { enableRequestLogs: false })
    );
    try {
      // Liveness MUST stay 200 even when readiness is 503
      const liveRes = await fetch(`${started.baseUrl}/api/live`);
      assert.equal(liveRes.status, 200);

      for (const ep of ["/api/health", "/api/meta", "/api/analytics?view=profile", "/api/engineering", "/api/features"]) {
        const res = await fetch(`${started.baseUrl}${ep}`);
        assert.equal(res.status, 503, `Expected 503 on ${ep}`);
        const body = (await res.json()) as any;
        assert.equal(body.code, "RELEASE_UNAVAILABLE");
        // Verify zero OS paths leak in HTTP error message
        assert.equal(/[A-Za-z]:\\|\/Users\/|\/tmp\//.test(body.message), false, `Path leaked: ${body.message}`);
      }
    } finally {
      await stopTestServer(started.server);
    }
  }

  it("fails closed on tampered SHA-256 digest, synthetic manifest, path traversal, and missing artifact", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hindcast-neg-manifest-"));
    try {
      const baseManifest = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, "v2/docs/consumer_artifact_manifest.json"), "utf-8")
      );

      // 1. Tampered SHA-256
      const m1 = structuredClone(baseManifest);
      m1.artifacts[0].sha256 = "0".repeat(64);
      const p1 = path.join(tmpDir, "tampered_sha.json");
      fs.writeFileSync(p1, JSON.stringify(m1));
      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: REPO_ROOT, manifestPath: p1, logger: () => {} }),
        /integrity verification failed/i
      );

      // 2. Synthetic manifest rejected in release mode
      const m2 = structuredClone(baseManifest);
      m2.synthetic = true;
      const p2 = path.join(tmpDir, "synthetic.json");
      fs.writeFileSync(p2, JSON.stringify(m2));
      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: REPO_ROOT, manifestPath: p2, logger: () => {} }),
        /refuses synthetic/i
      );

      // 3. Disallowed path traversal in manifest
      const m3 = structuredClone(baseManifest);
      m3.artifacts[0].path = "../outside_repo.parquet";
      const p3 = path.join(tmpDir, "traversal.json");
      fs.writeFileSync(p3, JSON.stringify(m3));
      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: REPO_ROOT, manifestPath: p3, logger: () => {} }),
        /disallowed artifact path/i
      );

      // 4. Missing manifest file
      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: REPO_ROOT, manifestPath: path.join(tmpDir, "does_not_exist.json"), logger: () => {} }),
        /manifest is missing/i
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("fails closed on non-midnight origin or corrupt case date even when manifest hash is re-signed", async () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "hindcast-neg-content-"));
    try {
      const baseManifest = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, "v2/docs/consumer_artifact_manifest.json"), "utf-8")
      );

      // Symlink or copy only the tiny text files we want to mutate? Copy all 43 files?
      // Faster & zero-symlink-permission-issues on Windows: hardlink unmodified artifacts into tmpRepo!
      for (const art of baseManifest.artifacts) {
        const src = path.join(REPO_ROOT, art.path);
        const dst = path.join(tmpRepo, art.path);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      }

      // Corrupt ORIG with non-midnight origin and update test manifest copy's digest
      const origPath = path.join(tmpRepo, "v2/data/derived/origins.csv");
      const origRaw = fs.readFileSync(origPath, "utf-8");
      fs.writeFileSync(origPath, origRaw.replace("2013-02-01T00:00:00", "2013-02-01T01:00:00"), "utf-8");

      const mBadOrig = structuredClone(baseManifest);
      const origEntry = mBadOrig.artifacts.find((a: any) => a.id === "ORIG");
      Object.assign(origEntry, sha256File(origPath));
      delete origEntry.crlf_sha256;
      delete origEntry.crlf_size_bytes;
      const mPath = path.join(tmpRepo, "manifest_bad_orig.json");
      fs.writeFileSync(mPath, JSON.stringify(mBadOrig));

      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: tmpRepo, manifestPath: mPath, logger: () => {} }),
        /non-midnight/i
      );

      // Restore ORIG, corrupt CAS with non-existent date
      fs.copyFileSync(path.join(REPO_ROOT, "v2/data/derived/origins.csv"), origPath);
      const casPath = path.join(tmpRepo, "v2/comparison/cases.csv");
      fs.writeFileSync(casPath, fs.readFileSync(casPath, "utf-8").replace("2013-09-10", "2099-01-01"), "utf-8");

      const mBadCas = structuredClone(baseManifest);
      const casEntry = mBadCas.artifacts.find((a: any) => a.id === "CAS");
      Object.assign(casEntry, sha256File(casPath));
      delete casEntry.crlf_sha256;
      delete casEntry.crlf_size_bytes;
      const mCasPath = path.join(tmpRepo, "manifest_bad_cas.json");
      fs.writeFileSync(mCasPath, JSON.stringify(mBadCas));

      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: tmpRepo, manifestPath: mCasPath, logger: () => {} }),
        /invalid record or unknown date/i
      );

      // Restore CAS, tamper MD_SARIMAX ordered_features -> triggers P3-03 Safeguard 5 component-set mismatch
      fs.copyFileSync(path.join(REPO_ROOT, "v2/comparison/cases.csv"), casPath);
      const sarimaxMetaPath = path.join(tmpRepo, "v2/models/sarimax/metadata.json");
      const sarimaxMeta = JSON.parse(fs.readFileSync(sarimaxMetaPath, "utf-8"));
      sarimaxMeta.ordered_features = sarimaxMeta.ordered_features.slice(0, 9);
      fs.writeFileSync(sarimaxMetaPath, JSON.stringify(sarimaxMeta, null, 2), "utf-8");

      const mBadMeta = structuredClone(baseManifest);
      const metaEntry = mBadMeta.artifacts.find((a: any) => a.id === "MD_SARIMAX");
      Object.assign(metaEntry, sha256File(sarimaxMetaPath));
      delete metaEntry.crlf_sha256;
      delete metaEntry.crlf_size_bytes;
      const mMetaPath = path.join(tmpRepo, "manifest_bad_meta.json");
      fs.writeFileSync(mMetaPath, JSON.stringify(mBadMeta));

      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: tmpRepo, manifestPath: mMetaPath, logger: () => {} }),
        /component name is not in the approved fitted feature set/i
      );

      // Restore MD_SARIMAX, tamper SEL status !== "frozen" -> fails closed
      fs.copyFileSync(path.join(REPO_ROOT, "v2/models/sarimax/metadata.json"), sarimaxMetaPath);
      const selPath = path.join(tmpRepo, "v2/comparison/selection.json");
      const selObj = JSON.parse(fs.readFileSync(selPath, "utf-8"));
      selObj.status = "draft";
      fs.writeFileSync(selPath, JSON.stringify(selObj, null, 2), "utf-8");
      const mBadSel = structuredClone(baseManifest);
      const selEntry = mBadSel.artifacts.find((a: any) => a.id === "SEL");
      Object.assign(selEntry, sha256File(selPath));
      const mSelPath = path.join(tmpRepo, "manifest_bad_sel.json");
      fs.writeFileSync(mSelPath, JSON.stringify(mBadSel));

      await assertReleaseFailsClosed(
        await loadReleaseStore({ repoRoot: tmpRepo, manifestPath: mSelPath, logger: () => {} }),
        /frozen selection metadata is invalid/i
      );
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });
});
