import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import {
  findHighestWindowStart,
  findPeakHourIndex,
  sumWindowValues
} from "../src/plannerService.js";
import { loadReleaseStore, resolveDefaultRepoRoot } from "../src/releaseLoader.js";
import { LoadReleaseResult, ReleaseStore } from "../src/types.js";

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

describe("Standard Mode Planner & 180-Day Strategy Endpoints (Release Mode)", () => {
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
    assert.ok(releaseResult.store, `Expected release store to load: ${releaseResult.error}`);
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

  it("GET /api/planner/day enforces strict pre-reveal blindness, 30-day prior peak bounds, and 24h XAI reconciliation", async () => {
    const origin = "2013-09-15T00:00:00";
    const res = await fetch(`${baseUrl}/api/planner/day?origin=${encodeURIComponent(origin)}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-reveal-state"), "pre_reveal");

    const body = (await res.json()) as any;
    assert.equal(body.synthetic, false);
    assert.equal(body.release, "a4-final-v2");

    const data = body.data;
    assert.equal(data.origin, origin);
    assert.equal(data.revealed, false);
    assert.equal(data.method_id, "xgboost");
    assert.equal(data.config_id, store.primaryConfigs.xgboost);
    assert.equal(data.points.length, 24);

    // Must never leak actuals, errors, or post-reveal context anywhere in payload
    const rawJson = JSON.stringify(body);
    for (const forbidden of [
      "y_true",
      "signed_error",
      "daily_mae",
      "post_reveal_context",
      "homes_complete",
      "wx_temp_c"
    ]) {
      assert.equal(rawJson.includes(`"${forbidden}"`), false, `Leaked forbidden key: ${forbidden}`);
    }

    for (let i = 0; i < 24; i++) {
      assert.deepEqual(Object.keys(data.points[i]).sort(), ["h", "target_ts", "y_pred"]);
      assert.equal(data.points[i].h, i + 1);
      assert.ok(Number.isFinite(data.points[i].y_pred));
    }

    // Verify 30-day prior peaks strictly precede origin date
    assert.equal(data.prior_30d_peaks.reference_window_days, 30);
    assert.equal(data.prior_30d_peaks.complete_days, 30);
    assert.equal(data.prior_30d_peaks.daily_peaks.length, 30);
    for (const pk of data.prior_30d_peaks.daily_peaks) {
      assert.ok(pk.date < "2013-09-15", `Prior peak date ${pk.date} must be < 2013-09-15`);
      assert.ok(pk.peak_hour >= 0 && pk.peak_hour <= 23);
      assert.ok(Number.isFinite(pk.peak_kwh) && pk.peak_kwh > 0);
    }

    // Verify past week history strictly precedes origin
    assert.equal(data.past_week_history.length, 168);
    assert.ok(data.past_week_history.every((h: any) => h.target_ts < origin));

    // Verify 24h local TreeSHAP reconciles exactly with points
    assert.equal(data.hourly_local_xai.status, "ok");
    assert.equal(data.hourly_local_xai.component_order.length, 15);
    assert.equal(data.hourly_local_xai.hours.length, 24);
    for (let i = 0; i < 24; i++) {
      const xh = data.hourly_local_xai.hours[i];
      assert.equal(xh.h, i + 1);
      const contribSum = xh.contributions.reduce((a: number, b: number) => a + b, 0);
      assert.ok(Math.abs(xh.base + contribSum - xh.point) <= 1e-5);
      assert.ok(Math.abs(xh.point - data.points[i].y_pred) <= 1e-5);
    }

    // Validation & not-found checks
    const badRes = await fetch(`${baseUrl}/api/planner/day?origin=2013-09-15`);
    assert.equal(badRes.status, 422);
    const missingRes = await fetch(`${baseUrl}/api/planner/day?origin=2012-01-01T00:00:00`);
    assert.equal(missingRes.status, 404);
  });

  it("GET /api/planner/strategies evaluates 5 strategies across 180 aligned test days with validation-frozen fixed hours", async () => {
    const res = await fetch(`${baseUrl}/api/planner/strategies`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.synthetic, false);

    const data = body.data;
    assert.equal(data.status, "ok");
    assert.equal(data.test_period.n_days, 180);
    assert.equal(data.test_period.n_hours, 4320);
    assert.equal(data.test_period.start_date, "2013-09-01");
    assert.equal(data.test_period.end_date, "2014-02-27");
    assert.equal(data.validation_selection.n_days, 62);
    assert.equal(data.validation_selection.start_date, "2013-07-01");
    assert.equal(data.validation_selection.end_date, "2013-08-31");

    for (const d of [1, 2, 3, 4] as const) {
      const slice = data.by_duration[String(d)];
      assert.equal(slice.duration, d);
      assert.equal(slice.fixed_by_start.length, 25 - d);

      // Verify validation-frozen best fixed matches its corresponding fixed_by_start test row
      const frozenStart = slice.best_historical_fixed_selection.selected_start;
      assert.ok(frozenStart >= 0 && frozenStart <= 24 - d);
      assert.equal(
        slice.strategies.best_fixed.captured_peaks,
        slice.fixed_by_start[frozenStart].captured_peaks
      );

      for (const strat of Object.values(slice.strategies) as any[]) {
        assert.equal(strat.eligible_days, 180);
        assert.equal(strat.captured_peaks + strat.missed_peaks, 180);
        assert.ok(
          Math.abs(strat.peak_capture_rate - (100 * strat.captured_peaks) / 180) < 1e-10
        );
        assert.ok(strat.mean_coverage > 0 && strat.mean_coverage <= 100);
      }

      // Manually verify sample_days against raw store series
      assert.equal(slice.sample_days.length, 5);
      for (const sample of slice.sample_days) {
        const xgbSeries = store.primarySeriesByOriginMethod.get(`${sample.origin}|xgboost`)!;
        const ridgeSeries = store.primarySeriesByOriginMethod.get(`${sample.origin}|ridge`)!;
        const weeklySeries = store.primarySeriesByOriginMethod.get(`${sample.origin}|weekly`)!;

        const obs = xgbSeries.map((r) => r.y_true);
        assert.equal(sample.actual_peak_hour, findPeakHourIndex(obs));
        assert.equal(sample.best_actual_start, findHighestWindowStart(obs, d));
        assert.equal(
          sample.chosen_starts.xgboost,
          findHighestWindowStart(xgbSeries.map((r) => r.y_pred), d)
        );
        assert.equal(
          sample.chosen_starts.ridge,
          findHighestWindowStart(ridgeSeries.map((r) => r.y_pred), d)
        );
        assert.equal(
          sample.chosen_starts.same_day_last_week,
          findHighestWindowStart(weeklySeries.map((r) => r.y_pred), d)
        );
        assert.ok(sumWindowValues(obs, sample.best_actual_start, d) > 0);
      }
    }
  });
});
