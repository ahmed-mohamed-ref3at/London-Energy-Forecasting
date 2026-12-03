import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { SCO_COLUMNS } from "../src/csv.js";
import { loadStore } from "../src/loader.js";
import { isRecordedTimestamp } from "../src/validators.js";

const FIXTURE_PATH = path.resolve(process.cwd(), "../fixtures/product.json");
const PROTOCOL_PATH = path.resolve(process.cwd(), "../../config/protocol.json");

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

    // Valid empty slice -> 200 with clear reason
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

    // Forecast y_pred must be identical before and after reveal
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

    // Valid prediction key without local XAI -> 200 unavailable (no stale state)
    const unavailRes = await fetch(
      `${baseUrl}/api/xai?scope=local&method_id=ridge&origin=2013-09-01T00:00:00&h=1`
    );
    assert.equal(unavailRes.status, 200);
    const unavailBody = (await unavailRes.json()) as any;
    assert.equal(unavailBody.data.status, "unavailable");
    assert.deepEqual(unavailBody.data.components, []);

    // Global XAI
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
    assert.equal(lines.length, 3); // header + 2 rows

    // Empty export -> header-only CSV
    const emptyCsvRes = await fetch(`${baseUrl}/api/comparison/export?phase=validation&metric=mae`);
    assert.equal(emptyCsvRes.status, 200);
    const emptyCsvText = await emptyCsvRes.text();
    assert.equal(emptyCsvText, `${SCO_COLUMNS.join(",")}\n`);

    // Cases: hit + valid empty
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
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 503);
      const healthBody = (await healthRes.json()) as any;
      assert.equal(healthBody.code, "RELEASE_UNAVAILABLE");

      const metaRes = await fetch(`${baseUrl}/api/meta`);
      assert.equal(metaRes.status, 503);
      const metaBody = (await metaRes.json()) as any;
      assert.equal(metaBody.code, "RELEASE_UNAVAILABLE");
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
