import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { loadRealAnalyticsStore } from "../src/analyticsLoader.js";
import { createApp } from "../src/app.js";

const ANALYTICS_DIR = path.resolve(process.cwd(), "../../analytics");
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

describe("J3 Real Analytics & Methodology API (Y3/Y4 Authentic Tables)", () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const analyticsResult = await loadRealAnalyticsStore({
      analyticsDir: ANALYTICS_DIR,
      protocolPath: PROTOCOL_PATH
    });
    assert.ok(analyticsResult.store, `Expected real analytics store to load: ${analyticsResult.error}`);
    const started = await startTestServer(createApp({ store: null }, analyticsResult));
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("GET /api/health, /api/meta, and /api/methods serve authentic non-synthetic metadata and cutpoints", async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as any;
    assert.equal(health.synthetic, false);
    assert.equal(health.data.mode, "analytics");
    assert.equal(health.data.analytics_ready, true);
    assert.equal(health.data.forecast_ready, false);

    const metaRes = await fetch(`${baseUrl}/api/meta`);
    assert.equal(metaRes.status, 200);
    const meta = (await metaRes.json()) as any;
    assert.equal(meta.synthetic, false);
    assert.equal(meta.data.header_label, "Historical London trial · Nov 2011–Feb 2014");
    assert.equal(meta.data.evidence_counts.audited_raw_half_hour_rows, 167932474);
    assert.equal(meta.data.evidence_counts.valid_households_in_diagnostics, 5561);
    assert.equal(meta.data.evidence_counts.total_calendar_days, 829);
    assert.equal(meta.data.evidence_counts.complete_24h_days, 827);
    assert.deepEqual(meta.data.available_origins, []);

    const methodsRes = await fetch(`${baseUrl}/api/methods`);
    assert.equal(methodsRes.status, 200);
    const methods = (await methodsRes.json()) as any;
    assert.equal(methods.synthetic, false);
    assert.equal(methods.data.target, "avg_kwh_per_complete_home");
    assert.equal(methods.data.frozen_f1_cutpoints.homes_complete.q50, 5262.5);
    assert.equal(methods.data.sparse_cell_threshold, 30);
    assert.equal(methods.data.weather_alignment.precipitation_field, "wx_precip_mm");
    assert.ok(Array.isArray(methods.data.feature_exclusions) && methods.data.feature_exclusions.length >= 2);
  });

  it("serves authentic profile, days (Parquet), coverage, weather_bins, weather_assoc, and recurrence views", async () => {
    // Profile: 19:00 peak & IQR summary
    const profRes = await fetch(
      `${baseUrl}/api/analytics?view=profile&period=all&season=all&day_type=all&weekday=all&hour_bin=19&measure=hourly_panel_energy`
    );
    assert.equal(profRes.status, 200);
    const prof = (await profRes.json()) as any;
    assert.equal(prof.synthetic, false);
    assert.equal(prof.data.status, "ok");
    assert.equal(prof.data.summary.length, 1);
    assert.ok(Math.abs(prof.data.summary[0].median - 0.6721) < 0.002);
    assert.ok(prof.data.summary[0].iqr > 0);
    assert.equal(prof.data.summary[0].sparse_cell, false);

    // Days (Parquet): 829 rows, incomplete boundary days carry null daily_panel_sum
    const daysRes = await fetch(`${baseUrl}/api/analytics?view=days`);
    assert.equal(daysRes.status, 200);
    const days = (await daysRes.json()) as any;
    assert.equal(days.data.rows.length, 829);
    assert.equal(days.data.rows[0].date, "2011-11-23");
    assert.equal(days.data.rows[0].n_hours, 15);
    assert.equal(days.data.rows[0].daily_panel_sum, null);
    assert.equal(days.data.rows[0].is_complete_day, false);
    assert.equal(days.data.rows[828].date, "2014-02-28");
    assert.equal(days.data.rows[828].n_hours, 0);
    assert.equal(days.data.rows[828].daily_panel_sum, null);

    // Coverage: missing band has median_y = null and n_hours = 0
    const covRes = await fetch(`${baseUrl}/api/analytics?view=coverage&period=all&count_band=missing&stat=median_y`);
    assert.equal(covRes.status, 200);
    const cov = (await covRes.json()) as any;
    assert.equal(cov.data.rows.length, 1);
    assert.equal(cov.data.rows[0].value, null);
    assert.equal(cov.data.rows[0].n_hours, 0);
    assert.equal(cov.data.rows[0].sparse_cell, true);

    // Weather assoc: calendar_residual temperature Spearman ~ -0.7862
    const assocRes = await fetch(
      `${baseUrl}/api/analytics?view=assoc&period=all&season=all&day_type=all&time_band=all&hour_bin=all&field=wx_temp_c&adjustment=calendar_residual`
    );
    assert.equal(assocRes.status, 200);
    const assoc = (await assocRes.json()) as any;
    assert.equal(assoc.data.rows.length, 1);
    assert.ok(Math.abs(assoc.data.rows[0].value - -0.78623924) < 1e-4);
    assert.equal(assoc.data.rows[0].n_hours, 19863);
    assert.equal(assoc.data.rows[0].n_missing, 1);

    // Recurrence: lag 24 and lag 168 Pearson
    const recRes = await fetch(
      `${baseUrl}/api/analytics?view=recurrence&period=all&season=all&day_type=all&measure=level_pair`
    );
    assert.equal(recRes.status, 200);
    const rec = (await recRes.json()) as any;
    assert.equal(rec.data.rows.length, 2);
    const lag24 = rec.data.rows.find((r: any) => r.lag_hours === 24);
    const lag168 = rec.data.rows.find((r: any) => r.lag_hours === 168);
    assert.ok(Math.abs(lag24.value - 0.9666) < 0.001);
    assert.ok(Math.abs(lag168.value - 0.9600) < 0.001);
  });

  it("flags sparse weather_bins cells (n_hours < 30) and computes IQR accurately", async () => {
    const res = await fetch(
      `${baseUrl}/api/analytics?view=weather&period=all&season=all&day_type=all&time_band=all&hour_bin=all&field=wx_temp_c&adjustment=raw`
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.data.sparse_cell_threshold, 30);

    const coldSparse = body.data.summary.find((s: any) => s.key.bin === "[-10,-5)");
    assert.ok(coldSparse, "Expected [-10,-5) bin in raw wx_temp_c");
    assert.equal(coldSparse.n_hours, 14);
    assert.equal(coldSparse.sparse_cell, true);
    assert.ok(Math.abs(coldSparse.iqr - (coldSparse.q75 - coldSparse.q25)) < 1e-12);

    const normalBin = body.data.summary.find((s: any) => s.key.bin === "[5,10)");
    assert.ok(normalBin, "Expected [5,10) bin in raw wx_temp_c");
    assert.ok(normalBin.n_hours >= 30);
    assert.equal(normalBin.sparse_cell, false);
  });

  it("enforces Youssef filter matrix strictly with 400 UNSUPPORTED_FILTER_COMBINATION", async () => {
    const unsupportedUrls = [
      "/api/analytics?view=profile&season=DJF&weekday=Mon",
      "/api/analytics?view=profile&period=2013-02&hour_bin=19",
      "/api/analytics?view=profile&period=2013&day_type=weekday&hour_bin=19",
      "/api/analytics?view=profile&measure=evening_minus_overnight&hour_bin=19",
      "/api/analytics?view=weather&season=DJF&day_type=weekday",
      "/api/analytics?view=weather&time_band=evening&hour_bin=19",
      "/api/analytics?view=weather&period=cv&hour_bin=19",
      "/api/analytics?view=weather&period=2013-02&field=wx_temp_c",
      "/api/analytics?view=assoc&season=DJF&day_type=weekend",
      "/api/analytics?view=recurrence&period=2013-02",
      "/api/analytics?view=coverage&season=DJF",
      "/api/analytics?view=days&field=wx_temp_c"
    ];

    for (const url of unsupportedUrls) {
      const res = await fetch(`${baseUrl}${url}`);
      assert.equal(res.status, 400, `Expected 400 for ${url}, got ${res.status}`);
      const body = (await res.json()) as any;
      assert.equal(body.code, "UNSUPPORTED_FILTER_COMBINATION", `Expected UNSUPPORTED_FILTER_COMBINATION for ${url}`);
    }
  });

  it("isolates analytics-only mode from synthetic forecasts (503 RELEASE_UNAVAILABLE on forecast/model routes)", async () => {
    const gatedRoutes = [
      "/api/forecast?origin=2013-09-01T00:00:00&method_id=ridge",
      "/api/xai?scope=local&method_id=ridge&origin=2013-09-01T00:00:00&h=20",
      "/api/comparison?phase=test",
      "/api/comparison/export?phase=test",
      "/api/cases?phase=test"
    ];
    for (const route of gatedRoutes) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 503, `Expected 503 on ${route}, got ${res.status}`);
      const body = (await res.json()) as any;
      assert.equal(body.code, "RELEASE_UNAVAILABLE");
    }
  });

  it("returns 503 RELEASE_UNAVAILABLE when required Y4 analytical artifacts are missing", async () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "hindcast-missing-analytics-"));
    try {
      const missingResult = await loadRealAnalyticsStore({
        analyticsDir: emptyDir,
        protocolPath: PROTOCOL_PATH
      });
      assert.equal(missingResult.store, null);
      assert.match(missingResult.error ?? "", /Required analytical artifact not found/i);

      const started = await startTestServer(createApp({ store: null }, missingResult));
      try {
        for (const ep of ["/api/health", "/api/meta", "/api/analytics?view=profile"]) {
          const res = await fetch(`${started.baseUrl}${ep}`);
          assert.equal(res.status, 503);
          const body = (await res.json()) as any;
          assert.equal(body.code, "RELEASE_UNAVAILABLE");
        }
      } finally {
        await new Promise<void>((resolve, reject) => {
          started.server.close((err) => (err ? reject(err) : resolve()));
        });
      }
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });
});
