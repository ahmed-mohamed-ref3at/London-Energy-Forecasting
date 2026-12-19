import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { build } from "esbuild";

const rootDir = path.resolve(import.meta.dirname, "..");

async function loadPlanModule() {
  const outDir = mkdtempSync(path.join(tmpdir(), "hindcast-plan-test-"));
  const outFile = path.join(outDir, "plan.mjs");
  await build({
    entryPoints: [path.join(rootDir, "src", "plan.ts")],
    outfile: outFile,
    bundle: true,
    format: "esm",
    platform: "node"
  });
  const mod = await import(pathToFileURL(outFile).href);
  return { mod, cleanup: () => rmSync(outDir, { recursive: true, force: true }) };
}

test("Suggested window maximizes multi-hour sum (not centered peak) and respects 00:00 and 24:00 boundaries", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    // Highest single hour is at 12:00 (0.95), while 18:00-20:00 has 0.90 + 0.90 = 1.80
    const forecast = Array(24).fill(0.1);
    forecast[12] = 0.95;
    forecast[18] = 0.9;
    forecast[19] = 0.9;

    assert.equal(mod.peakHour(forecast), 12);
    assert.equal(mod.suggestedWindowStart(forecast, 1), 12);
    assert.equal(mod.suggestedWindowStart(forecast, 2), 18);
    assert.equal(mod.span(18, 2), "18:00–20:00");

    // Midnight start 00:00 and 24:00 end boundaries
    const early = Array(24).fill(0.1);
    early[0] = 0.8;
    early[1] = 0.7;
    assert.equal(mod.suggestedWindowStart(early, 2), 0);
    assert.equal(mod.span(0, 2), "00:00–02:00");

    const late = Array(24).fill(0.1);
    late[20] = 0.7;
    late[21] = 0.8;
    late[22] = 0.85;
    late[23] = 0.9;
    assert.equal(mod.suggestedWindowStart(late, 4), 20);
    assert.equal(mod.span(20, 4), "20:00–24:00");
    assert.ok(Number.isNaN(mod.sumWindow(late, 21, 4)), "Window crossing 24:00 must be invalid");
  } finally {
    cleanup();
  }
});

test("Tie-breaking chooses earliest start for equal-demand windows and earliest hour for equal peaks", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    const values = Array(24).fill(0.2);
    values[8] = 0.6;
    values[9] = 0.6;
    values[17] = 0.6;
    values[18] = 0.6;

    assert.equal(mod.peakHour(values), 8);
    assert.equal(mod.suggestedWindowStart(values, 2), 8);
  } finally {
    cleanup();
  }
});

test("End-exclusive window semantics and Spec §6 Synthetic Manual Test Example match exact precision", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    // 18:00-20:00 includes 18 and 19; a peak at 20:00 is outside
    assert.equal(mod.isPeakIncluded(18, 2, 18), true);
    assert.equal(mod.isPeakIncluded(18, 2, 19), true);
    assert.equal(mod.isPeakIncluded(18, 2, 20), false);
    assert.equal(mod.isPeakIncluded(18, 2, 17), false);

    // Spec §6 Synthetic Manual Test Example: observed[17..20] = [2, 5, 4, 1], others 0, d = 2
    const observed = Array(24).fill(0);
    observed[17] = 2;
    observed[18] = 5;
    observed[19] = 4;
    observed[20] = 1;

    const bestActual = mod.suggestedWindowStart(observed, 2);
    assert.equal(bestActual, 18);
    assert.equal(mod.sumWindow(observed, bestActual, 2), 9);

    const eval17 = mod.evaluateRevealedDecision({
      day: "2013-10-01T00:00:00",
      campaignType: "awareness",
      observed,
      selectedStart: 17,
      duration: 2,
      suggestedStart: 18,
      note: "Chose 17-19"
    });
    assert.equal(mod.entryCoversPeak(eval17), true);
    assert.ok(Math.abs(eval17.share - (7 / 9) * 100) < 1e-12);
    assert.equal(eval17.share.toFixed(1), "77.8");

    const eval19 = mod.evaluateRevealedDecision({
      day: "2013-10-01T00:00:00",
      campaignType: "incentive",
      observed,
      selectedStart: 19,
      duration: 2,
      suggestedStart: 18,
      note: "Chose 19-21"
    });
    assert.equal(mod.entryCoversPeak(eval19), false);
    assert.ok(Math.abs(eval19.share - (5 / 9) * 100) < 1e-12);
    assert.equal(eval19.share.toFixed(1), "55.6");
  } finally {
    cleanup();
  }
});

test("Manual override forecast share, zero denominators, and missing observed values never fabricate zeros", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    const forecast = Array(24).fill(0.5);
    forecast[18] = 1.0;
    forecast[19] = 1.0; // suggested 18-20 sum = 2.0
    // selected 17-19 sum = 0.5 + 1.0 = 1.5 -> 75%
    assert.equal(mod.forecastSharePct(forecast, 17, 18, 2), 75);

    const allZero = Array(24).fill(0);
    assert.equal(mod.forecastSharePct(allZero, 17, 18, 2), null);
    assert.equal(mod.demandCoveragePct(allZero, 17, 18, 2), null);

    const zeroEval = mod.evaluateRevealedDecision({
      day: "2013-10-02T00:00:00",
      campaignType: "awareness",
      observed: allZero,
      selectedStart: 18,
      duration: 2,
      suggestedStart: 18,
      note: ""
    });
    assert.equal(zeroEval.evaluationStatus, "incomplete");
    assert.equal(zeroEval.share, null);

    const missingObserved = Array(24).fill(0.4);
    missingObserved[10] = null;
    const incompleteEval = mod.evaluateRevealedDecision({
      day: "2013-10-03T00:00:00",
      campaignType: "awareness",
      observed: missingObserved,
      selectedStart: 18,
      duration: 2,
      suggestedStart: 18,
      note: ""
    });
    assert.equal(incompleteEval.evaluationStatus, "incomplete");
    assert.equal(incompleteEval.share, null);
    assert.equal(mod.entryCoversPeak(incompleteEval), false);
  } finally {
    cleanup();
  }
});

test("Historical percentile uses strict '<' inequality, excludes target/future days, and hides <7 complete days", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    // 10 complete prior days with peaks 0.50, 0.55, ..., 0.95; plus one equal to target (0.80) and one on target day (must be ignored)
    const prior = [
      { date: "2013-02-01", peak_hour: 18, peak_kwh: 0.5 },
      { date: "2013-02-02", peak_hour: 18, peak_kwh: 0.6 },
      { date: "2013-02-03", peak_hour: 18, peak_kwh: 0.65 },
      { date: "2013-02-04", peak_hour: 18, peak_kwh: 0.7 },
      { date: "2013-02-05", peak_hour: 18, peak_kwh: 0.75 },
      { date: "2013-02-06", peak_hour: 18, peak_kwh: 0.8 }, // tied with target -> NOT strictly less
      { date: "2013-02-07", peak_hour: 18, peak_kwh: 0.85 },
      { date: "2013-02-08", peak_hour: 18, peak_kwh: 0.9 },
      { date: "2013-02-09", peak_hour: 19, peak_kwh: 0.72 },
      { date: "2013-02-10", peak_hour: 19, peak_kwh: 0.68 },
      { date: "2013-02-11", peak_hour: 19, peak_kwh: 0.4 }, // target day -> must be excluded!
      { date: "2013-02-12", peak_hour: 19, peak_kwh: 0.3 } // future day -> must be excluded!
    ];

    const res = mod.computeHistoricalPercentile(0.8, prior, {
      originDate: "2013-02-11T00:00:00"
    });
    assert.equal(res.status, "ok");
    assert.equal(res.completeDays, 10);
    // Strictly < 0.80: 0.5, 0.6, 0.65, 0.7, 0.75, 0.72, 0.68 = 7 of 10 = 70%
    assert.equal(res.lowerDays, 7);
    assert.equal(res.percentile, 70);
    assert.equal(res.headlineText, "Higher than 70% of recent daily peaks");

    const tooFew = mod.computeHistoricalPercentile(0.8, prior.slice(0, 6), {
      originDate: "2013-02-11T00:00:00"
    });
    assert.equal(tooFew.status, "insufficient_history");
    assert.equal(tooFew.percentile, null);
    assert.equal(tooFew.headlineText, "Not enough recent days to compare");
  } finally {
    cleanup();
  }
});

test("Past-week calculations exclude target day, handle incomplete days, and hide window hits for No Campaign", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    const history = [];
    // Build 2 complete prior days + 1 incomplete prior day + target day rows
    for (const [day, peakH, complete] of [
      ["2013-02-08", 19, true],
      ["2013-02-09", 19, true],
      ["2013-02-10", 18, false],
      ["2013-02-11", 18, true] // target day -> must be excluded
    ]) {
      for (let h = 0; h < 24; h++) {
        if (!complete && h === 5) continue;
        history.push({
          target_ts: `${day}T${String(h).padStart(2, "0")}:00:00`,
          y: h === peakH ? 0.9 : 0.3
        });
      }
    }

    const days = mod.past(history, "2013-02-11T00:00:00");
    assert.equal(days.length, 3);
    assert.ok(days.every((d) => d.day < "2013-02-11"));

    const timedStats = mod.summarizePastWeek(days, 18, 2, true);
    assert.equal(timedStats.completeDaysCount, 2);
    assert.deepEqual(timedStats.mostCommonPeakHours, [19]);
    assert.ok(Math.abs(timedStats.averagePeakKwh - 0.9) < 1e-12);
    assert.equal(timedStats.windowPeakHits, 2);

    const skippedStats = mod.summarizePastWeek(days, null, null, false);
    assert.equal(skippedStats.windowPeakHits, null);
  } finally {
    cleanup();
  }
});

test("No Campaign exclusions, legacy log migration, and CSV export preserve full backward compatibility", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    // 1. Only No Campaign logged -> 1 day reviewed, 0 campaigns planned, null percentages (NOT 0%)
    const skippedOnly = mod.evaluateRevealedDecision({
      day: "2013-02-01T00:00:00",
      campaignType: "none",
      observed: Array.from({ length: 24 }, (_, h) => (h === 19 ? 0.88 : 0.4)),
      selectedStart: null,
      duration: null,
      suggestedStart: null,
      priorDailyPeaks: [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8],
      note: "Skipped calm day"
    });
    assert.equal(skippedOnly.evaluationStatus, "skipped");
    assert.equal(skippedOnly.start, null);
    assert.equal(skippedOnly.length, null);
    assert.equal(skippedOnly.actualPercentile, 100);

    const skipSummary = mod.summarizeDecisionLog([skippedOnly]);
    assert.equal(skipSummary.daysReviewed, 1);
    assert.equal(skipSummary.campaignsPlanned, 0);
    assert.equal(skipSummary.peaksCoveredPct, null);
    assert.equal(skipSummary.averageDemandCoverage, null);

    // 2. Migrate legacy v1 entry alongside new Awareness and No Campaign entries
    const legacyRaw = JSON.stringify([
      {
        day: "2013-02-04T00:00:00",
        start: 18,
        length: 2,
        peak: 19,
        best: 18,
        share: 100,
        note: "=SUM(A1:A2) legacy note"
      }
    ]);
    const migrated = mod.parseStoredDecisions(legacyRaw, [
      "2013-02-01T00:00:00",
      "2013-02-04T00:00:00"
    ]);
    assert.equal(migrated.length, 1);
    assert.equal(migrated[0].campaignType, "legacy");
    assert.equal(mod.entryCoversPeak(migrated[0]), true);

    const combinedSummary = mod.summarizeDecisionLog([skippedOnly, migrated[0]]);
    assert.equal(combinedSummary.daysReviewed, 2);
    assert.equal(combinedSummary.campaignsPlanned, 1);
    assert.equal(combinedSummary.peaksCoveredCount, 1);
    assert.equal(combinedSummary.peaksCoveredPct, 100);
    assert.equal(combinedSummary.averageDemandCoverage, 100);
    assert.equal(combinedSummary.hasLegacyEntries, true);

    // CSV export leaves Campaign type blank for legacy (never fabricated) and escapes leading '='
    const csv = mod.serializeDecisionsToCsv([skippedOnly, migrated[0]]);
    const lines = csv.split("\r\n");
    assert.equal(lines.length, 3);
    assert.ok(lines[1].includes('"2013-02-01","No Campaign","skipped","","","",""'));
    assert.ok(lines[2].includes('"2013-02-04","","evaluated","2","","18:00–20:00"'));
    assert.ok(lines[2].includes('"\'=SUM(A1:A2) legacy note"'));
  } finally {
    cleanup();
  }
});

test("Option C XAI aggregates signed contributions, reconciles window sum, handles negative drivers, and falls back cleanly", async () => {
  const { mod, cleanup } = await loadPlanModule();
  try {
    const componentOrder = [
      { component: "hour_sin", group: "calendar" },
      { component: "hour_cos", group: "calendar" },
      { component: "dow_sin", group: "calendar" },
      { component: "dow_cos", group: "calendar" },
      { component: "month_sin", group: "calendar" },
      { component: "month_cos", group: "calendar" },
      { component: "is_weekend", group: "calendar" },
      { component: "weekend_hour_sin", group: "interaction" },
      { component: "weekend_hour_cos", group: "interaction" },
      { component: "y_lag24", group: "lag" },
      { component: "y_lag48", group: "lag" },
      { component: "y_lag168", group: "lag" },
      { component: "y_samehour_4w", group: "history" },
      { component: "y_prevday_mean", group: "history" },
      { component: "y_prevday_max", group: "history" }
    ];

    const hoursXai = [];
    const forecast = [];
    for (let slot = 0; slot < 24; slot++) {
      const base = 0.45;
      const contribs = Array(15).fill(0);
      if (slot === 18 || slot === 19) {
        // Weekend patterns strongly LOWERED (-0.18 per hour -> -0.36 net, largest |net|)
        contribs[6] = -0.1;
        contribs[7] = -0.08;
        // Time of day RAISED (+0.15 per hour -> +0.30 net)
        contribs[0] = 0.2;
        contribs[1] = -0.05;
        // Yesterday's use RAISED (+0.08 per hour -> +0.16 net)
        contribs[9] = 0.08;
        // Negligible seasonal pattern (+0.00001 -> filtered out)
        contribs[4] = 0.00001;
      }
      const point = base + contribs.reduce((a, b) => a + b, 0);
      forecast.push(point);
      hoursXai.push({
        h: slot + 1,
        target_ts: `2013-09-07T${String(slot).padStart(2, "0")}:00:00`,
        base,
        point,
        additive_abs_error: 0,
        prediction_abs_error: 0,
        contributions: contribs
      });
    }

    const okRes = mod.buildSuggestedWindowExplanation({
      forecast,
      suggestedStart: 18,
      duration: 2,
      hourlyXai: {
        status: "ok",
        explanation_method: "tree_contrib",
        reference: "train_mean",
        tolerance: 1e-5,
        component_order: componentOrder,
        hours: hoursXai
      }
    });

    assert.equal(okRes.status, "ok");
    assert.equal(okRes.drivers.length, 3);
    // Largest |net| is weekend_patterns (-0.36 -> "lowered"), then time_of_day (+0.30 -> "raised"), then yesterday_use (+0.16 -> "raised")
    assert.equal(okRes.drivers[0].groupId, "weekend_patterns");
    assert.equal(okRes.drivers[0].direction, "lowered");
    assert.equal(okRes.drivers[0].directionLabel, "Lowered the forecast");
    assert.equal(okRes.drivers[1].groupId, "time_of_day");
    assert.equal(okRes.drivers[1].directionLabel, "Raised the forecast");
    assert.equal(okRes.drivers[2].groupId, "yesterday_use");
    assert.ok(okRes.reconciliation.absError <= 1e-12);

    // Mismatched prediction -> clean fallback preserving Level-1 timing sentence without fake drivers
    const mismatchedForecast = forecast.slice();
    mismatchedForecast[18] += 0.05;
    const fbRes = mod.buildSuggestedWindowExplanation({
      forecast: mismatchedForecast,
      suggestedStart: 18,
      duration: 2,
      hourlyXai: {
        status: "ok",
        explanation_method: "tree_contrib",
        reference: "train_mean",
        tolerance: 1e-5,
        component_order: componentOrder,
        hours: hoursXai
      }
    });
    assert.equal(fbRes.status, "fallback");
    assert.equal(fbRes.drivers.length, 0);
    assert.equal(fbRes.unavailableReason, "Detailed forecast drivers are unavailable for this day.");
    assert.ok(fbRes.level1Text.includes("18:00–20:00"));
  } finally {
    cleanup();
  }
});
