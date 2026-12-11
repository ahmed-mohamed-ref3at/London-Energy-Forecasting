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
      "/api/analytics?view=days&field=wx_temp_c",
      "/api/analytics?view=acf&season=DJF",
      "/api/analytics?view=acf&day_type=weekday",
      "/api/analytics?view=acf&period=2013-02",
      "/api/analytics?view=heatmap&day_type=weekday",
      "/api/analytics?view=heatmap&period=2013-02",
      "/api/analytics?view=coverage_details&season=DJF",
      "/api/analytics?view=profile&series=raw"
    ];

    for (const url of unsupportedUrls) {
      const res = await fetch(`${baseUrl}${url}`);
      assert.equal(res.status, 400, `Expected 400 for ${url}, got ${res.status}`);
      const body = (await res.json()) as any;
      assert.equal(body.code, "UNSUPPORTED_FILTER_COMBINATION", `Expected UNSUPPORTED_FILTER_COMBINATION for ${url}`);
    }
  });

  it("rejects date bounds and stat on each new view before reporting applied filters", async () => {
    for (const view of ["acf", "heatmap", "coverage_details"]) {
      for (const [field, value] of [["date_from", "2099-01-01"], ["date_to", "2010-01-01"], ["stat", "median"]]) {
        const res = await fetch(`${baseUrl}/api/analytics?view=${view}&${field}=${value}`);
        assert.equal(res.status, 400, `${view} with ${field}`);
        const body = await res.json();
        assert.equal(body.code, "UNSUPPORTED_FILTER_COMBINATION");
        assert.equal(body.field, field);
        assert.equal(body.applied_filters, undefined);
      }
    }
  });

  it("echoes supported filters and serves the matching diagnostic rows and inclusive days", async () => {
    const slices = [
      { view: "acf", period: "train", series: "raw", lag_hours: 24 },
      { view: "heatmap", period: "train", season: "DJF", weekday: "Sun", hour_bin: "18" },
      { view: "coverage_details", period: "2012-06" }
    ];
    for (const slice of slices) {
      const query = new URLSearchParams(Object.entries(slice).map(([key, value]) => [key, String(value)]));
      const res = await fetch(`${baseUrl}/api/analytics?${query}`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.deepEqual(body.applied_filters, slice);
      assert.equal(body.data.rows.length, 1);
      for (const [field, value] of Object.entries(slice)) assert.equal(body.data.rows[0][field], value);
    }
    const days = { view: "days", date_from: "2013-02-04", date_to: "2013-02-05" };
    const res = await fetch(`${baseUrl}/api/analytics?${new URLSearchParams(days)}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.applied_filters, days);
    assert.deepEqual(body.data.rows.map((row: { date: string }) => row.date), [days.date_from, days.date_to]);
  });

  it("serves authentic Track A notebook ACF correlograms (lags 0..336) for raw and diff24 series", async () => {
    const rawRes = await fetch(`${baseUrl}/api/analytics?view=acf&period=all&series=raw`);
    assert.equal(rawRes.status, 200);
    const rawBody = (await rawRes.json()) as any;
    assert.equal(rawBody.data.status, "ok");
    assert.equal(rawBody.data.rows.length, 337);
    const byLagRaw = new Map<number, any>(rawBody.data.rows.map((r: any) => [r.lag_hours, r]));
    assert.equal(byLagRaw.get(0).acf, 1.0);
    assert.equal(byLagRaw.get(24).n_hours, 19863);
    assert.ok(Math.abs(byLagRaw.get(1).acf - 0.935884) < 1e-5);
    assert.ok(Math.abs(byLagRaw.get(24).acf - 0.964423) < 1e-5);
    assert.ok(Math.abs(byLagRaw.get(168).acf - 0.953083) < 1e-5);
    assert.ok(Math.abs(byLagRaw.get(336).acf - 0.925212) < 1e-5);
    assert.ok(Math.abs(byLagRaw.get(24).ci95_bound - 1.96 / Math.sqrt(19863)) < 1e-9);

    const diffRes = await fetch(`${baseUrl}/api/analytics?view=acf&period=all&series=diff24&lag_hours=168`);
    assert.equal(diffRes.status, 200);
    const diffBody = (await diffRes.json()) as any;
    assert.equal(diffBody.data.rows.length, 1);
    assert.equal(diffBody.data.rows[0].n_hours, 19839);
    assert.ok(Math.abs(diffBody.data.rows[0].acf - 0.517815) < 1e-5);

    const badLagRes = await fetch(`${baseUrl}/api/analytics?view=acf&period=all&lag_hours=400`);
    assert.equal(badLagRes.status, 422);
  });

  it("serves authentic 7x24 weekday x hour heatmap with seasonal support, sparse flags, and empty slices", async () => {
    const hmRes = await fetch(`${baseUrl}/api/analytics?view=heatmap&period=all&season=all`);
    assert.equal(hmRes.status, 200);
    const hmBody = (await hmRes.json()) as any;
    assert.equal(hmBody.data.status, "ok");
    assert.equal(hmBody.data.rows.length, 168);

    const mon19 = hmBody.data.rows.find((r: any) => r.weekday === "Mon" && r.hour_bin === "19");
    const wed04 = hmBody.data.rows.find((r: any) => r.weekday === "Wed" && r.hour_bin === "04");
    assert.ok(Math.abs(mon19.median - 0.6853) < 0.0005);
    assert.ok(Math.abs(wed04.median - 0.2278) < 0.0005);
    assert.equal(mon19.sparse_cell, false);

    // Validation JJA has ~8-9 observations per weekday-hour (< 30 -> sparse_cell = true)
    const valJjaRes = await fetch(`${baseUrl}/api/analytics?view=heatmap&period=validation&season=JJA`);
    assert.equal(valJjaRes.status, 200);
    const valJja = (await valJjaRes.json()) as any;
    assert.equal(valJja.data.status, "ok");
    assert.equal(valJja.data.rows.length, 168);
    assert.ok(valJja.data.rows.every((r: any) => r.sparse_cell === true));

    // Validation DJF has 0 observations -> valid empty slice
    const valDjfRes = await fetch(`${baseUrl}/api/analytics?view=heatmap&period=validation&season=DJF`);
    assert.equal(valDjfRes.status, 200);
    const valDjf = (await valDjfRes.json()) as any;
    assert.equal(valDjf.data.status, "empty");
    assert.equal(valDjf.data.rows.length, 0);
  });

  it("serves authentic coverage_details disambiguating reporting homes, complete homes, missing readings, and boundary null", async () => {
    const res = await fetch(`${baseUrl}/api/analytics?view=coverage_details`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.data.status, "ok");
    assert.equal(body.data.rows.length, 37);

    const allRow = body.data.rows.find((r: any) => r.period === "all");
    assert.equal(allRow.grid_hours, 19864);
    assert.equal(allRow.valid_y_hours, 19863);
    assert.equal(allRow.null_y_hours, 1);

    const jun12 = body.data.rows.find((r: any) => r.period === "2012-06");
    assert.ok(Math.abs(jun12.pooled_coverage_pct - 97.705962) < 1e-4);

    const nov12 = body.data.rows.find((r: any) => r.period === "2012-11");
    assert.equal(nov12.median_homes_complete, 5526);
  });

  it("reproduces Track A A1 monthly evolution, A2 2012 vs 2013 YoY, A4 weekday/weekend, and A6 seasonal peaks", async () => {
    // A1 + A2 monthly medians (weekday/weekend/all supported)
    const monthlyRes = await fetch(
      `${baseUrl}/api/analytics?view=profile&season=all&day_type=all&weekday=all&hour_bin=all&measure=hourly_panel_energy`
    );
    assert.equal(monthlyRes.status, 200);
    const monthlyBody = (await monthlyRes.json()) as any;
    const summaries: any[] = monthlyBody.data.summary;
    const feb12 = summaries.find((s) => s.key.period === "2012-02");
    const feb13 = summaries.find((s) => s.key.period === "2013-02");
    const aug13 = summaries.find((s) => s.key.period === "2013-08");
    assert.equal(feb12.n_hours, 696); // 2012 leap year February
    assert.equal(feb13.n_hours, 672); // 2013 non-leap February
    assert.ok(Math.abs(feb12.median - 0.541041) < 1e-5);
    assert.ok(Math.abs(aug13.median - 0.328598) < 1e-5);

    // A4 Weekday vs Weekend + A6 Seasonal peaks on period=all
    const patternRes = await fetch(
      `${baseUrl}/api/analytics?view=profile&period=all&weekday=all&measure=hourly_panel_energy`
    );
    assert.equal(patternRes.status, 200);
    const patSummaries: any[] = ((await patternRes.json()) as any).data.summary;

    const wd07 = patSummaries.find((s) => s.key.season === "all" && s.key.day_type === "weekday" && s.key.hour_bin === "07");
    const we07 = patSummaries.find((s) => s.key.season === "all" && s.key.day_type === "weekend" && s.key.hour_bin === "07");
    assert.ok(we07.median < wd07.median);
    assert.ok(Math.abs(((we07.median - wd07.median) / wd07.median) * 100 - -19.585) < 0.05);

    // A6 Seasonal peak hour shifts: SON 18:00, DJF 19:00, JJA 20:00
    const findSeasonPeakHour = (seasonCode: string): string => {
      const hrs = patSummaries.filter(
        (s) => s.key.season === seasonCode && s.key.day_type === "all" && s.key.hour_bin !== "all"
      );
      const best = hrs.reduce((a, b) => (b.median > a.median ? b : a), hrs[0]);
      return String(best.key.hour_bin);
    };
    assert.equal(findSeasonPeakHour("SON"), "18");
    assert.equal(findSeasonPeakHour("DJF"), "19");
    assert.equal(findSeasonPeakHour("MAM"), "19");
    assert.equal(findSeasonPeakHour("JJA"), "20");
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
