import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { SCO_COLUMNS } from "../src/csv.js";
import { loadStore, validateDatasetIntegrity } from "../src/loader.js";
import { isRecordedTimestamp } from "../src/validators.js";

const FIXTURE_PATH = path.resolve(process.cwd(), "../fixtures/product.json");
const PROTOCOL_PATH = path.resolve(process.cwd(), "../../config/protocol.json");

function readFreshFixtureCopy(): any {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf-8"));
}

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

async function withMutatedFixtureServer(
  mutate: (fixture: any) => void,
  run: (ctx: { baseUrl: string; loadResult: ReturnType<typeof loadStore> }) => Promise<void>,
  protocolPath: string = PROTOCOL_PATH
): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hindcast-fixture-test-"));
  const tmpFile = path.join(tmpDir, "product.json");
  const fixture = readFreshFixtureCopy();
  mutate(fixture);
  fs.writeFileSync(tmpFile, JSON.stringify(fixture), "utf-8");

  let server: http.Server | null = null;
  try {
    const loadResult = loadStore({
      mode: "fixture",
      dataPath: tmpFile,
      protocolPath
    });
    const started = await startTestServer(createApp(loadResult));
    server = started.server;
    await run({ baseUrl: started.baseUrl, loadResult });
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function assertUnavailable503(baseUrl: string): Promise<void> {
  const endpoints = [
    "/api/health",
    "/api/meta",
    "/api/analytics?view=profile",
    "/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge"
  ];
  for (const endpoint of endpoints) {
    const res = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(res.status, 503, `Expected 503 on ${endpoint}, got ${res.status}`);
    const body = (await res.json()) as any;
    assert.equal(body.code, "RELEASE_UNAVAILABLE", `Expected RELEASE_UNAVAILABLE on ${endpoint}`);
    assert.ok(typeof body.message === "string" && body.message.length > 0);
  }
}

describe("J2.fixture Node.js Backend Contract Tests", () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const loadResult = loadStore({
      mode: "fixture",
      dataPath: FIXTURE_PATH,
      protocolPath: PROTOCOL_PATH
    });
    assert.ok(loadResult.store, `Expected fixture store to load: ${loadResult.error}`);
    const started = await startTestServer(createApp(loadResult));
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("GET /api/health returns 200 ready envelope with synthetic=true", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.release, "synthetic-j1-fixture-v1");
    assert.equal(body.synthetic, true);
    assert.deepEqual(body.applied_filters, {});
    assert.equal(body.data.status, "ready");
    assert.equal(body.data.mode, "fixture");
  });

  it("GET /api/meta and GET /api/methods return framed metadata and protocol windows", async () => {
    const metaRes = await fetch(`${baseUrl}/api/meta`);
    assert.equal(metaRes.status, 200);
    const metaBody = (await metaRes.json()) as any;
    assert.equal(metaBody.synthetic, true);
    assert.equal(metaBody.data.unit, "kWh per complete home-hour");
    assert.deepEqual(metaBody.data.available_origins, ["2013-09-01T00:00:00"]);

    const methodsRes = await fetch(`${baseUrl}/api/methods`);
    assert.equal(methodsRes.status, 200);
    const methodsBody = (await methodsRes.json()) as any;
    assert.equal(methodsBody.data.target, "avg_kwh_per_complete_home");
    assert.ok(methodsBody.data.windows);
    assert.equal(methodsBody.data.windows.cv_windows.length, 5);
  });

  it("GET /api/analytics serves weather, profile, coverage, and valid empty slices (200)", async () => {
    const wxRes = await fetch(`${baseUrl}/api/analytics?view=weather&field=wx_temp_c&adjustment=calendar_residual`);
    assert.equal(wxRes.status, 200);
    const wxBody = (await wxRes.json()) as any;
    assert.equal(wxBody.data.status, "ok");
    assert.equal(wxBody.data.rows.length, 1);
    assert.equal(wxBody.data.rows[0].adjustment, "calendar_residual");

    const emptyRes = await fetch(`${baseUrl}/api/analytics?view=profile&season=JJA&day_type=weekend`);
    assert.equal(emptyRes.status, 200);
    const emptyBody = (await emptyRes.json()) as any;
    assert.equal(emptyBody.data.status, "empty");
    assert.deepEqual(emptyBody.data.rows, []);
    assert.ok(typeof emptyBody.data.reason === "string" && emptyBody.data.reason.length > 0);
  });

  it("GET /api/analytics rejects malformed view and unsupported filter combinations with 422", async () => {
    const badView = await fetch(`${baseUrl}/api/analytics?view=not_a_view`);
    assert.equal(badView.status, 422);
    const badViewBody = (await badView.json()) as any;
    assert.equal(badViewBody.code, "INVALID_PARAMETER");
    assert.equal(badViewBody.field, "view");

    const badCombo = await fetch(`${baseUrl}/api/analytics?view=weather&season=DJF&day_type=weekday`);
    assert.equal(badCombo.status, 422);
    const badComboBody = (await badCombo.json()) as any;
    assert.equal(badComboBody.code, "UNSUPPORTED_FILTER_COMBINATION");
  });

  it("GET /api/forecast enforces strict backend reveal boundary (24 points, no leaked truth before reveal)", async () => {
    const preRes = await fetch(
      `${baseUrl}/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge&benchmark_id=weekly&reveal=false`
    );
    assert.equal(preRes.status, 200);
    const preBody = (await preRes.json()) as any;
    assert.equal(preBody.synthetic, true);
    assert.equal(preBody.data.revealed, false);
    assert.equal(preBody.data.points.length, 24);
    assert.ok(isRecordedTimestamp(preBody.data.origin));

    const forbiddenTop = ["daily_mae", "benchmark_daily_mae", "post_reveal_context"];
    for (const k of forbiddenTop) {
      assert.equal(k in preBody.data, false, `Pre-reveal payload leaked top-level key '${k}'`);
    }
    const forbiddenPoint = ["y_true", "signed_error", "homes_complete", "homes_reporting", "wx_temp_c"];
    for (const pt of preBody.data.points) {
      assert.ok(isRecordedTimestamp(pt.target_ts));
      for (const k of forbiddenPoint) {
        assert.equal(k in pt, false, `Pre-reveal point leaked key '${k}'`);
      }
    }

    const postRes = await fetch(
      `${baseUrl}/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge&benchmark_id=weekly&reveal=true`
    );
    assert.equal(postRes.status, 200);
    const postBody = (await postRes.json()) as any;
    assert.equal(postBody.data.revealed, true);
    assert.equal(postBody.data.points.length, 24);
    assert.ok(postBody.data.post_reveal_context);

    for (let i = 0; i < 24; i++) {
      assert.equal(postBody.data.points[i].y_pred, preBody.data.points[i].y_pred);
      assert.equal(typeof postBody.data.points[i].y_true, "number");
      assert.ok(
        Math.abs(
          postBody.data.points[i].y_pred -
            postBody.data.points[i].y_true -
            postBody.data.points[i].signed_error
        ) < 1e-12
      );
    }
  });

  it("GET /api/forecast returns 422 on offset timestamp / invalid params and 404 on unavailable origin", async () => {
    const offsetTs = await fetch(`${baseUrl}/api/forecast?origin=2013-09-01T00:00:00Z&method_id=ridge`);
    assert.equal(offsetTs.status, 422);
    const offsetBody = (await offsetTs.json()) as any;
    assert.equal(offsetBody.code, "INVALID_TIMESTAMP");
    assert.equal(offsetBody.field, "origin");

    const badReveal = await fetch(`${baseUrl}/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge&reveal=yes`);
    assert.equal(badReveal.status, 422);

    const missingOrigin = await fetch(`${baseUrl}/api/forecast?origin=2011-11-23T00:00:00&method_id=ridge`);
    assert.equal(missingOrigin.status, 404);
    const missingBody = (await missingOrigin.json()) as any;
    assert.equal(missingBody.code, "FORECAST_NOT_FOUND");
  });

  it("GET /api/xai serves reconciled local XAI for all 4 families, unavailable hour status, and global XAI", async () => {
    for (const methodId of ["arima", "sarimax", "ridge", "xgboost"]) {
      const res = await fetch(
        `${baseUrl}/api/xai?scope=local&method_id=${methodId}&origin=2013-09-01T00:00:00&h=20`
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as any;
      assert.equal(body.data.status, "ok");
      assert.equal(body.data.forecast_key.method_id, methodId);
      const sum = body.data.base + body.data.components.reduce((acc: number, c: any) => acc + c.contribution, 0);
      assert.ok(Math.abs(sum - body.data.point) < 1e-12);
    }

    const unavailRes = await fetch(
      `${baseUrl}/api/xai?scope=local&method_id=ridge&origin=2013-09-01T00:00:00&h=1`
    );
    assert.equal(unavailRes.status, 200);
    const unavailBody = (await unavailRes.json()) as any;
    assert.equal(unavailBody.data.status, "unavailable");
    assert.deepEqual(unavailBody.data.components, []);

    const globalRes = await fetch(`${baseUrl}/api/xai?scope=global&method_id=arima`);
    assert.equal(globalRes.status, 200);
    const globalBody = (await globalRes.json()) as any;
    assert.equal(globalBody.data.status, "ok");
    assert.equal(globalBody.data.rows.length, 2);
  });

  it("GET /api/comparison, /api/comparison/export (CSV), and /api/cases match contract and empty-slice rules", async () => {
    const query = "phase=test&methods=ridge,xgboost&metric=mae";
    const cmpRes = await fetch(`${baseUrl}/api/comparison?${query}`);
    assert.equal(cmpRes.status, 200);
    const cmpBody = (await cmpRes.json()) as any;
    assert.equal(cmpBody.data.rows.length, 2);

    const csvRes = await fetch(`${baseUrl}/api/comparison/export?${query}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get("content-type") ?? "", /text\/csv/i);
    const csvText = await csvRes.text();
    const lines = csvText.trim().split("\n");
    assert.equal(lines[0], SCO_COLUMNS.join(","));
    assert.equal(lines.length, 3);

    const emptyCsvRes = await fetch(`${baseUrl}/api/comparison/export?phase=validation&metric=mae`);
    assert.equal(emptyCsvRes.status, 200);
    const emptyCsvText = await emptyCsvRes.text();
    assert.equal(emptyCsvText, `${SCO_COLUMNS.join(",")}\n`);

    const casesRes = await fetch(`${baseUrl}/api/cases?phase=test&reason=typical`);
    assert.equal(casesRes.status, 200);
    const casesBody = (await casesRes.json()) as any;
    assert.equal(casesBody.data.rows.length, 1);
    assert.equal(casesBody.data.rows[0].replay_link.origin, "2013-09-01T00:00:00");
    assert.equal(casesBody.data.rows[0].replay_link.outcome_selected, true);

    const emptyCasesRes = await fetch(`${baseUrl}/api/cases?phase=test&reason=trained_win`);
    assert.equal(emptyCasesRes.status, 200);
    const emptyCasesBody = (await emptyCasesRes.json()) as any;
    assert.equal(emptyCasesBody.data.status, "empty");
    assert.deepEqual(emptyCasesBody.data.rows, []);
  });

  it("11. Cross-method reveal consistency across ARIMA, SARIMAX, Ridge, and XGBoost with weekly benchmark", async () => {
    const origin = "2013-09-01T00:00:00";
    const methods = ["arima", "sarimax", "ridge", "xgboost"] as const;
    const forbiddenTopKeys = ["daily_mae", "benchmark_daily_mae", "post_reveal_context"];
    const forbiddenPointKeys = [
      "y_true",
      "signed_error",
      "homes_reporting",
      "homes_complete",
      "wx_temp_c",
      "wx_apparent_c",
      "wx_rh_pct",
      "wx_wind_ms",
      "wx_precip_mm"
    ];

    for (const methodId of methods) {
      const [omittedRes, falseRes, trueRes, xaiBeforeRes] = await Promise.all([
        fetch(`${baseUrl}/api/forecast?origin=${origin}&method_id=${methodId}&benchmark_id=weekly`),
        fetch(`${baseUrl}/api/forecast?origin=${origin}&method_id=${methodId}&benchmark_id=weekly&reveal=false`),
        fetch(`${baseUrl}/api/forecast?origin=${origin}&method_id=${methodId}&benchmark_id=weekly&reveal=true`),
        fetch(`${baseUrl}/api/xai?scope=local&method_id=${methodId}&origin=${origin}&h=20`)
      ]);

      assert.equal(omittedRes.status, 200);
      assert.equal(falseRes.status, 200);
      assert.equal(trueRes.status, 200);
      assert.equal(xaiBeforeRes.status, 200);

      const omittedBody = (await omittedRes.json()) as any;
      const falseBody = (await falseRes.json()) as any;
      const trueBody = (await trueRes.json()) as any;
      const xaiBefore = (await xaiBeforeRes.json()) as any;

      // Omitted reveal and reveal=false must match completely.
      assert.deepEqual(omittedBody, falseBody);
      assert.equal(omittedBody.data.revealed, false);
      assert.equal(trueBody.data.revealed, true);

      // No reveal-only fields when unrevealed.
      for (const k of forbiddenTopKeys) {
        assert.equal(k in omittedBody.data, false, `${methodId}: leaked top-level '${k}'`);
      }
      for (const pt of omittedBody.data.points) {
        assert.deepEqual(Object.keys(pt).sort(), ["benchmark_pred", "h", "target_ts", "y_pred"]);
        for (const k of forbiddenPointKeys) {
          assert.equal(k in pt, false, `${methodId}: leaked point key '${k}'`);
        }
      }

      // Permitted history stays identical across all reveal states.
      assert.deepEqual(trueBody.data.history, omittedBody.data.history);

      // All 24 model & benchmark predictions stay identical across reveal states,
      // and reveal=true signed_error and daily MAEs reconcile independently.
      assert.equal(omittedBody.data.points.length, 24);
      assert.equal(trueBody.data.points.length, 24);

      let modelAbsErrSum = 0;
      let benchAbsErrSum = 0;
      for (let i = 0; i < 24; i++) {
        const prePt = omittedBody.data.points[i];
        const postPt = trueBody.data.points[i];
        assert.equal(postPt.h, i + 1);
        assert.equal(postPt.target_ts, prePt.target_ts);
        assert.equal(postPt.y_pred, prePt.y_pred);
        assert.equal(postPt.benchmark_pred, prePt.benchmark_pred);

        const expectedSignedError = postPt.y_pred - postPt.y_true;
        assert.ok(Math.abs(postPt.signed_error - expectedSignedError) < 1e-12);
        modelAbsErrSum += Math.abs(expectedSignedError);
        benchAbsErrSum += Math.abs(postPt.benchmark_pred - postPt.y_true);
      }

      assert.ok(Math.abs(trueBody.data.daily_mae - modelAbsErrSum / 24) < 1e-12);
      assert.ok(Math.abs(trueBody.data.benchmark_daily_mae - benchAbsErrSum / 24) < 1e-12);

      // Local XAI stays identical after reveal.
      const xaiAfterRes = await fetch(`${baseUrl}/api/xai?scope=local&method_id=${methodId}&origin=${origin}&h=20`);
      assert.equal(xaiAfterRes.status, 200);
      const xaiAfter = (await xaiAfterRes.json()) as any;
      assert.deepEqual(xaiAfter, xaiBefore);
    }
  });
});

describe("PR #5 Regression Tests: Fixture Integrity & 503 Unavailable Release", () => {
  it("1. Deleting the analytics section returns 503 RELEASE_UNAVAILABLE on /api/health and data routes", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        delete fixture.analytics;
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("2. Appending a duplicate prediction key returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.predictions.push({ ...fixture.predictions[0] });
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("3. Removing the last prediction (23 horizons) returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.predictions.pop();
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("4. Setting first prediction y_pred to null returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.predictions[0].y_pred = null;
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("5. Misaligning first prediction target_ts while keeping h unchanged returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.predictions[0].target_ts = fixture.predictions[1].target_ts;
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("6. Setting first local XAI component fit_id to an unknown value returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.local_xai[0].fit_id = "missing_fit_id_xyz";
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("7. Replacing first prediction record with null does not throw in loadStore() and returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.predictions[0] = null;
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });

  it("8. Benchmark with 24 rows where one horizon is repeated and another omitted returns 503 RELEASE_UNAVAILABLE", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        const weeklyIndices: number[] = [];
        fixture.predictions.forEach((row: any, idx: number) => {
          if (row.method_id === "weekly") weeklyIndices.push(idx);
        });
        assert.equal(weeklyIndices.length, 24);
        const h23Row = fixture.predictions[weeklyIndices[22]];
        const h24Idx = weeklyIndices[23];
        // Keep row count at 24, repeat h=23 and omit h=24.
        fixture.predictions[h24Idx] = { ...h23Row };
      },
      async ({ baseUrl, loadResult }) => {
        assert.equal(loadResult.store, null);
        await assertUnavailable503(baseUrl);
      }
    );
  });
});

describe("PR #5 Regression Tests: Origin-Scoped Replay Boundary", () => {
  it("9. History strictly excludes points at/after origin, preserves null y, and strips extra fields", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.reveal_states.pre_reveal.data.origin = "2013-09-01T00:00:00";
        fixture.reveal_states.pre_reveal.data.history = [
          { target_ts: "2013-08-31T22:00:00", y: null, extra_meta: "strip_me" },
          { target_ts: "2013-08-31T23:00:00", y: 0.34, leaked_wx_temp_c: 19.5, homes_complete: 500 },
          { target_ts: "2013-09-01T00:00:00", y: 0.29 },
          { target_ts: "2013-09-01T01:00:00", y: 0.25 }
        ];
      },
      async ({ baseUrl, loadResult }) => {
        assert.ok(loadResult.store, `Expected fixture to load cleanly: ${loadResult.error}`);

        const res = await fetch(
          `${baseUrl}/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge&benchmark_id=weekly&reveal=false`
        );
        assert.equal(res.status, 200);
        const body = (await res.json()) as any;
        assert.deepEqual(body.data.history, [
          { target_ts: "2013-08-31T22:00:00", y: null },
          { target_ts: "2013-08-31T23:00:00", y: 0.34 }
        ]);
        for (const item of body.data.history) {
          assert.deepEqual(Object.keys(item).sort(), ["target_ts", "y"]);
        }
      }
    );
  });

  it("10. Post-reveal context from another forecast day is omitted even when reveal=true, and unsupported origin returns 404", async () => {
    await withMutatedFixtureServer(
      (fixture) => {
        fixture.reveal_states.post_reveal.data.post_reveal_context.target_ts = "2013-09-02T19:00:00";
      },
      async ({ baseUrl, loadResult }) => {
        assert.ok(loadResult.store, `Expected fixture to load cleanly: ${loadResult.error}`);

        const res = await fetch(
          `${baseUrl}/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge&benchmark_id=weekly&reveal=true`
        );
        assert.equal(res.status, 200);
        const body = (await res.json()) as any;
        assert.equal(body.data.revealed, true);
        assert.equal("post_reveal_context" in body.data, false);

        const missingOriginRes = await fetch(
          `${baseUrl}/api/forecast?origin=2013-09-02T00:00:00&method_id=ridge&reveal=true`
        );
        assert.equal(missingOriginRes.status, 404);
        const missingOriginBody = (await missingOriginRes.json()) as any;
        assert.equal(missingOriginBody.code, "FORECAST_NOT_FOUND");
      }
    );
  });
});

describe("Release Mode Guard & 503 Unavailable Release", () => {
  it("refuses synthetic fixture data in release mode and returns 503 on /api/health and data routes", async () => {
    const loadResult = loadStore({
      mode: "release",
      dataPath: FIXTURE_PATH,
      protocolPath: PROTOCOL_PATH
    });
    assert.equal(loadResult.store, null);
    assert.match(loadResult.error ?? "", /refuses synthetic fixture/i);

    const { server, baseUrl } = await startTestServer(createApp(loadResult));
    try {
      await assertUnavailable503(baseUrl);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});

describe("Published explanations and scientific fields", () => {
  const expected = { arima: 1e-6, sarimax: 1e-6, ridge: 1e-6, xgboost: 1e-5 };
  for (const [family, tolerance] of Object.entries(expected)) {
    it(`reconciles ${family} at its own absolute tolerance`, () => {
      const fixture = readFreshFixtureCopy();
      const first = fixture.local_xai.find((row: any) => row.method_id === family);
      const original = first.contribution;
      first.contribution = original + tolerance * 0.9;
      assert.equal(validateDatasetIntegrity(fixture, "fixture"), null);
      first.contribution = original + tolerance * 1.1;
      assert.match(validateDatasetIntegrity(fixture, "fixture") ?? "", /reconcile/);
    });
  }

  const invalid: [string, (fixture: any) => void][] = [
    ["changed contribution", f => { f.local_xai[0].contribution += 1; }],
    ["inconsistent base", f => { f.local_xai.find((r: any) => r.method_id === "ridge").base += 1; }],
    ["inconsistent point", f => { f.local_xai.find((r: any) => r.method_id === "ridge").point += 1; }],
    ["inconsistent explanation method", f => { f.local_xai.find((r: any) => r.method_id === "ridge").explanation_method = "other"; }],
    ["internally consistent explanation of a different forecast", f => {
      for (const row of f.local_xai.filter((r: any) => r.method_id === "ridge")) {
        row.base += 1;
        row.point += 1;
      }
    }],
    ["orphan with delimiter-bearing identifiers", f => {
      const x = f.local_xai[0];
      for (const r of [...f.predictions, ...f.local_xai].filter(r => r.method_id === x.method_id)) {
        r.fit_id = "part|" + r.fit_id;
      }
      x.config_id += "|part";
      x.fit_id = x.fit_id.slice(5);
    }],
    ["string score", f => { f.scores[0].value = "0"; }],
    ["fractional support", f => { f.scores[0].n_days = 1.5; }],
    ["negative support", f => { f.scores[0].n_hours = -1; }],
    ["string interval", f => { f.scores[0].interval_low = "0"; }],
    ["string global XAI", f => { f.global_xai[0].value = "0"; }],
    ["string forecast count", f => { f.global_xai[0].n_forecasts = "24"; }],
    ["object unit", f => { f.meta.unit = { label: "example" }; }],
    ["string analytical value", f => { f.analytics.find((r: any) => r.view === "profile").value = "0"; }]
  ];
  for (const [name, mutate] of invalid) {
    it(`fails readiness and serving on ${name}`, async () => {
      await withMutatedFixtureServer(mutate, ({ baseUrl }) => assertUnavailable503(baseUrl));
    });
  }
  const contextFields = {
    homes_complete: "500", homes_reporting: 499, wx_temp_c: "0", wx_apparent_c: false,
    wx_rh_pct: 101, wx_wind_ms: -1, wx_precip_mm: -0.1, clock_status: "localish", target_ts: "2013-02-30"
  };
  for (const [field, invalidValue] of Object.entries(contextFields)) {
    it(`rejects invalid post-reveal ${field}`, async () => {
      await withMutatedFixtureServer(f => {
        f.reveal_states.post_reveal.data.post_reveal_context[field] = invalidValue;
      }, ({ baseUrl }) => assertUnavailable503(baseUrl));
    });
  }

  it("serves valid zeros, undefined metrics, nullable weather and partial XAI", async () => {
    await withMutatedFixtureServer(f => {
      f.predictions = f.predictions.filter((r: any) => r.method_id === "ridge");
      f.local_xai = f.local_xai.filter((r: any) => r.method_id === "ridge");
      Object.assign(f.scores[0], { metric: "r2", value: null, n_days: 0, n_hours: 0 });
      Object.assign(f.reveal_states.post_reveal.data.post_reveal_context, {
        homes_complete: 0, homes_reporting: 0, wx_precip_mm: null, wx_wind_ms: 0, wx_match_status: "partial"
      });
    }, async ({ baseUrl, loadResult }) => {
      assert.ok(loadResult.store, loadResult.error);
      const query = "method_id=ridge&origin=2013-09-01T00:00:00";
      const get = async (route: string) => {
        const response = await fetch(baseUrl + "/api/" + route);
        assert.equal(response.status, 200);
        return (await response.json() as any).data;
      };
      const forecast = await get("forecast?" + query + "&reveal=true");
      assert.equal(forecast.points.length, 24);
      assert.equal(forecast.post_reveal_context.homes_complete, 0);
      assert.equal(forecast.post_reveal_context.wx_wind_ms, 0);
      assert.equal(forecast.post_reveal_context.wx_precip_mm, null);
      assert.equal((await get("comparison?metric=r2")).rows[0].value, null);
      assert.equal((await get("xai?scope=local&h=20&" + query)).status, "ok");
      assert.equal((await get("xai?scope=local&h=24&" + query)).status, "unavailable");
    });
  });

  for (const present of [true, false]) {
    it(`advertises the four thresholds with protocol ${present ? "present" : "absent"}`, async () => {
      await withMutatedFixtureServer(() => {}, async ({ baseUrl }) => {
        const response = await fetch(baseUrl + "/api/methods");
        assert.equal(response.status, 200);
        assert.deepEqual((await response.json() as any).data.xai_tolerances, expected);
      }, present ? PROTOCOL_PATH : "");
    });
  }

  it("refuses unreadable scientific thresholds in a supplied protocol", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hindcast-protocol-"));
    const file = path.join(dir, "protocol.json");
    try {
      for (const raw of ["{", "{}", JSON.stringify({ tolerance: { xai_absolute: { ...expected, ridge: 1 } } }),
        JSON.stringify({ tolerance: { xai_absolute: { ...expected, arima: "0.000001" } } })]) {
        fs.writeFileSync(file, raw);
        await withMutatedFixtureServer(() => {}, ({ baseUrl }) => assertUnavailable503(baseUrl), file);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Selected origin history", () => {
  const first = "2013-09-01T00:00:00";
  const second = "2013-09-02T00:00:00";
  const lower = "2013-08-25T00:00:00";
  const last = "2013-08-31T23:00:00";
  for (const bound of [true, false]) {
    it(`selects chronological unique seven-day history with origin binding ${bound}`, async () => {
      await withMutatedFixtureServer(f => {
        const data = f.reveal_states.pre_reveal.data;
        if (!bound) delete data.origin;
        f.predictions.push(...f.predictions.map((row: any) => ({
          ...row, origin: second, target_ts: row.target_ts.replace("09-01", "09-02")
        })));
        const conflict = "2013-08-30T05:00:00";
        data.history = [
          { target_ts: last, y: null, homes_complete: 75 }, { target_ts: lower, y: 0 },
          { target_ts: "2013-08-24T23:00:00", y: 5 }, { target_ts: conflict, y: 2 },
          { target_ts: first, y: 8 }, { target_ts: last, y: null },
          { target_ts: conflict, y: 0 }, { target_ts: conflict, y: 2 },
          { target_ts: "2013-09-01T01:00:00", y: 8 }
        ];
      }, async ({ baseUrl }) => {
        for (const origin of [first, second]) {
          for (const reveal of [false, true]) {
            const res = await fetch(`${baseUrl}/api/forecast?method_id=ridge&origin=${origin}&reveal=${reveal}`);
            assert.equal(res.status, 200);
            const { data } = await res.json() as any;
            const expected = bound && origin === first ? [{ target_ts: lower, y: 0 }, { target_ts: last, y: null }] : [];
            assert.deepEqual(data.history, expected);
            assert.equal("post_reveal_context" in data, reveal && origin === first);
          }
        }
      });
    });
  }
});
