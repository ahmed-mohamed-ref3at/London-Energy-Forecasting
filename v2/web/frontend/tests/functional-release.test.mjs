// Run after npm run build (with backend built in ../backend):
//   node --test tests/functional-release.test.mjs
// Optional env vars:
//   API_BASE_URL=http://127.0.0.1:4000  (reuse an already-running release backend)
//   CHROME_BIN=...                       (custom Edge/Chromium binary path)
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const dist = new URL("../dist/", import.meta.url);
const backendDir = fileURLToPath(new URL("../../backend", import.meta.url));

const browser =
  process.env.CHROME_BIN ||
  (process.platform === "win32"
    ? path.join(process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Microsoft/Edge/Application/msedge.exe")
    : "chromium");

const EXPECTED_NAV_ORDER = [
  "Overview",
  "Energy Analytics",
  "Forecast Lab",
  "Model Performance",
  "Explainable AI",
  "Data Engineering",
  "Methodology",
  "Contributors"
];

let frontendServer;
let backendChild = null;
let backendBaseUrl = process.env.API_BASE_URL ?? "";
const staticAssets = new Map();
let baseHtml = "";
let currentInjectedHtml = "";

function contentTypeFor(pathname) {
  if (pathname.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (pathname.endsWith(".css")) return "text/css; charset=utf-8";
  if (pathname.endsWith(".webp")) return "image/webp";
  if (pathname.endsWith(".png")) return "image/png";
  if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
  if (pathname.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

async function loadStaticTree(dirUrl, urlPrefix) {
  const entries = await readdir(dirUrl, { withFileTypes: true });
  for (const ent of entries) {
    const childUrl = new URL(ent.name + (ent.isDirectory() ? "/" : ""), dirUrl);
    const routePath = `${urlPrefix}/${ent.name}`;
    if (ent.isDirectory()) {
      await loadStaticTree(childUrl, routePath);
    } else {
      staticAssets.set(routePath, await readFile(childUrl));
    }
  }
}

async function waitForBackendReady(baseUrl, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        const body = await res.json();
        if (body.synthetic === false && body.release === "a4-final-v2") return;
      }
    } catch {
      // keep polling until backend listens
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Release backend at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

async function runBrowserScript(routePath, scriptFn, viewport = "1280,900") {
  const injectedHtml = baseHtml.replace(
    "</head>",
    `<script>window.addEventListener("DOMContentLoaded", async () => {
      const delay = (ms) => new Promise((r) => setTimeout(r, ms));
      const waitFor = async (pred, msg, tries = 240) => {
        for (let i = 0; i < tries; i++) {
          const val = pred();
          if (val) return val;
          await delay(25);
        }
        throw new Error(msg);
      };
      try {
        const result = await (${scriptFn.toString()})({ delay, waitFor });
        document.body.dataset.testResult = "passed";
        document.body.dataset.testDetail = JSON.stringify(result ?? {});
      } catch (err) {
        document.body.dataset.testResult = "failed";
        document.body.dataset.testDetail = String(err && err.message ? err.message : err);
      }
    });</script></head>`
  );

  currentInjectedHtml = injectedHtml;
  const profile = await mkdtemp(path.join(tmpdir(), "hindcast-e2e-"));
  try {
    const url = `http://127.0.0.1:${frontendServer.address().port}${routePath}`;
    const { stdout } = await execFileAsync(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--disable-extensions",
        "--disable-background-networking",
        "--disable-sync",
        `--window-size=${viewport}`,
        "--dump-dom",
        "--virtual-time-budget=12000",
        `--user-data-dir=${profile}`,
        url
      ],
      { timeout: 60000, maxBuffer: 8 * 1024 * 1024 }
    );
    const status = stdout.match(/data-test-result="([^"]+)"/)?.[1];
    const detailRaw = stdout.match(/data-test-detail="([^"]*)"/)?.[1] ?? "";
    const detail = detailRaw
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
    assert.equal(status, "passed", `Browser check failed on ${routePath}: ${detail}`);
    return detail ? JSON.parse(detail) : {};
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  }
}

before(async () => {
  baseHtml = await readFile(new URL("index.html", dist), "utf8");
  await loadStaticTree(new URL("assets/", dist), "/assets");
  try {
    await loadStaticTree(new URL("images/", dist), "/images");
  } catch {
    // images directory is verified in C09
  }

  if (!backendBaseUrl) {
    const port = 4123;
    backendBaseUrl = `http://127.0.0.1:${port}`;
    backendChild = spawn(process.execPath, ["dist/src/server.js"], {
      cwd: backendDir,
      env: {
        ...process.env,
        DATA_MODE: "release",
        HOST: "127.0.0.1",
        PORT: String(port),
        LOG_LEVEL: "silent"
      },
      stdio: "ignore"
    });
  }
  await waitForBackendReady(backendBaseUrl);

  frontendServer = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname.startsWith("/api/")) {
      try {
        const upstream = await fetch(`${backendBaseUrl}${url.pathname}${url.search}`);
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          "Content-Type": upstream.headers.get("content-type") ?? "application/json"
        });
        res.end(buf);
      } catch (err) {
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ code: "PROXY_ERROR", message: String(err) }));
      }
      return;
    }
    if (staticAssets.has(url.pathname)) {
      res.writeHead(200, { "Content-Type": contentTypeFor(url.pathname) });
      res.end(staticAssets.get(url.pathname));
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(currentInjectedHtml || baseHtml);
  });

  await new Promise((resolve) => frontendServer.listen(0, "127.0.0.1", resolve));
});

after(async () => {
  await new Promise((resolve) => (frontendServer ? frontendServer.close(resolve) : resolve()));
  if (backendChild && !backendChild.killed) {
    backendChild.kill("SIGTERM");
  }
});

test("C01 Landing preserves 168h historical replay preview, scale figure, and 8 ordered directory cards", async () => {
  const res = await runBrowserScript("/", async ({ waitFor }) => {
    await waitFor(
      () => document.body.textContent.includes("a4-final-v2") && document.querySelectorAll("svg path").length >= 2,
      "Landing failed to load live a4-final-v2 blind forecast preview"
    );
    const text = document.body.textContent;
    if (text.includes("SYNTHETIC FIXTURE MODE")) throw new Error("Unexpected synthetic banner");
    if (text.includes("RELEASE UNAVAILABLE")) throw new Error("Unexpected release unavailable banner");
    if (!text.includes("167,932,474")) throw new Error("Missing audited raw reading count");
    if (!text.includes("5,561")) throw new Error("Missing valid household count");
    if (!text.includes("19,863")) throw new Error("Missing defined hourly label count");
    if (!text.includes("168h observed history")) {
      throw new Error("Landing historical 168h visualization missing!");
    }
    const navLinks = Array.from(document.querySelectorAll("#primary-workspace-nav a")).map((a) =>
      a.textContent.trim()
    );
    const cardTitles = Array.from(document.querySelectorAll(".workspace-card-title")).map((el) =>
      el.textContent.replace(/\s*→\s*$/, "").trim()
    );
    const footerHasContributors = Boolean(document.querySelector('footer a[href="/contributors"]'));
    if (!footerHasContributors) throw new Error("Contributors link missing from footer");
    const labHref = document.querySelector('a[href*="/forecast?origin="]')?.getAttribute("href") ?? "";
    if (!labHref.includes("origin=2013-02-01")) throw new Error(`Unexpected Lab CTA href: ${labHref}`);
    return { navLinks, cardTitles, labHref };
  });
  assert.deepEqual(res.navLinks, EXPECTED_NAV_ORDER);
  assert.deepEqual(res.cardTitles, EXPECTED_NAV_ORDER);
});

test("C02/C03 Forecast Lab renders 24h forecast-only chart (no 168h history), reveals exact actuals, and resets on origin change", async () => {
  const res = await runBrowserScript("/forecast?origin=2013-02-04T00:00:00&method_id=xgboost&h=20", async ({ waitFor, delay }) => {
    await waitFor(
      () => document.body.textContent.includes("0.829845") && document.querySelector(".chart-svg"),
      "Direct load did not render blind 2013-02-04 h=20 prediction 0.829845"
    );
    await delay(250);
    const blindText = document.body.textContent;
    if (!blindText.includes("0.829845")) {
      throw new Error("Forecast disappeared after meta hydration (direct-load race regression)");
    }
    if (blindText.includes("0.802572")) {
      throw new Error("Actual usage 0.802572 leaked before reveal!");
    }
    if (blindText.includes("168h observed history") || blindText.includes("Inspect 23:00 history")) {
      throw new Error("Forecast Lab must not display 168h history or Inspect 23:00 history button");
    }
    if (document.querySelector("#lab-history-select")) {
      throw new Error("Pre-origin history dropdown must be removed from Forecast Lab");
    }
    const forecastCircles = document.querySelectorAll('.chart-svg circle[role="button"]').length;
    if (forecastCircles !== 24) {
      throw new Error(`Expected exactly 24 hourly forecast markers, found ${forecastCircles}`);
    }
    const svgText = document.querySelector(".chart-svg")?.textContent ?? "";
    if (!svgText.includes("00:00") || !svgText.includes("23:00")) {
      throw new Error("Forecast chart axis must span 00:00 to 23:00");
    }
    // Check XAI and Data Engineering links exist (and pre-reveal Engineering link does not leak forecast target_ts)
    const xaiLink = document.querySelector('a[href*="/xai?"]');
    const engLinkBlind = document.querySelector('a[href*="/engineering?"]');
    if (!xaiLink) throw new Error("XAI navigation link missing from Forecast Lab");
    if (!engLinkBlind) throw new Error("Data Engineering navigation link missing from Forecast Lab");
    if (engLinkBlind.getAttribute("href").includes("target_ts=2013-02-04")) {
      throw new Error("Blind pre-reveal Engineering link must not expose forecast-day target_ts");
    }
    // Refinement A: verify Hybrid Layout (Selected Hour Strip + Expandable Technical Details)
    const strip = document.querySelector(".selected-hour-strip");
    if (!strip || !strip.textContent.includes("0.829845") || !strip.textContent.includes("Hidden (Blind)")) {
      throw new Error("Refinement A Selected Hour Strip missing or did not show blind state");
    }
    if (!document.querySelector(".lab-technical-details")) {
      throw new Error("Refinement A Expandable Technical Details missing beneath Selected Hour Strip");
    }

    const revealBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Reveal Observed Usage")
    );
    if (!revealBtn) throw new Error("Reveal button not found");
    revealBtn.click();

    await waitFor(
      () => document.body.textContent.includes("0.802572") && document.body.textContent.includes("0.043590"),
      "Post-reveal values (0.802572 / daily MAE 0.043590) did not render"
    );
    if (!document.querySelector(".selected-hour-strip")?.textContent.includes("0.802572")) {
      throw new Error("Selected Hour Strip did not reveal observed value 0.802572 after reveal");
    }
    if (!document.body.textContent.includes("5,483")) {
      throw new Error("Post-reveal complete homes (5,483) missing");
    }

    const nextBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Next day")
    );
    if (!nextBtn) throw new Error("Next day button not found");
    nextBtn.click();

    await waitFor(
      () => document.body.textContent.includes("Blind Pre-Reveal") && !document.body.textContent.includes("0.802572"),
      "Origin change did not reset reveal state to blind"
    );
    return { forecastCircles, verified: true };
  });
  assert.equal(res.forecastCircles, 24);
  assert.equal(res.verified, true);
});

test("C04 Explainable AI reconciles local TreeSHAP and deterministic weekly benchmark rule", async () => {
  await runBrowserScript("/xai?scope=local&method_id=xgboost&origin=2013-02-04T00:00:00&h=20", async ({ waitFor }) => {
    await waitFor(
      () => document.querySelector(".svg-chart") && document.body.textContent.includes("0.8298"),
      "Local XAI waterfall did not render for 2013-02-04 h=20"
    );
    const rects = document.querySelectorAll(".svg-chart rect").length;
    if (rects < 15) throw new Error(`Expected >= 15 waterfall rects, got ${rects}`);
    return { rects };
  });

  await runBrowserScript("/xai?scope=rule&method_id=weekly&origin=2013-02-04T00:00:00&h=20", async ({ waitFor }) => {
    await waitFor(
      () => document.body.textContent.includes("0.830417") && document.body.textContent.includes("weekly_same_hour"),
      "Benchmark rule XAI did not render exact weekly 0.830417"
    );
    return { ok: true };
  });
});

test("C05 Data Engineering shows architecture stages, terminal null 2014-02-28T00:00:00, private disclosures, and 18 features", async () => {
  const res = await runBrowserScript("/engineering?stage=gold&target_ts=2014-02-28T00:00:00", async ({ waitFor, delay }) => {
    await waitFor(
      () =>
        document.querySelectorAll(".eng-node").length === 7 &&
        document.body.textContent.includes("Null Label (0 complete homes)"),
      "Engineering page missing 7 architecture nodes or terminal null 2014-02-28T00:00:00 aggregate"
    );

    const nodes = Array.from(document.querySelectorAll(".eng-node"));
    const canonicalCount = nodes.filter((n) => n.textContent.includes("Stage ")).length;
    if (canonicalCount !== 6) {
      throw new Error(`Expected 6 canonical stages + 1 audit branch, got ${canonicalCount} canonical stages`);
    }

    // Verify illustrative example disclosure inside Data Transformation Explorer
    const explorerSummary = Array.from(document.querySelectorAll(".eng-details > summary")).find((s) =>
      s.textContent.includes("Data Transformation Explorer")
    );
    if (!explorerSummary) throw new Error("Data Transformation Explorer disclosure missing");
    explorerSummary.click();
    await delay(50);
    if (!document.body.textContent.includes("Illustrative example — not actual household telemetry")) {
      throw new Error("Missing illustrative example disclosure");
    }

    // Click Raw Data node and open Expandable Technical Details to verify Private upstream data disclosures
    const rawNode = nodes.find((n) => n.textContent.includes("Raw Data"));
    if (!rawNode) throw new Error("Raw Data architecture node missing");
    rawNode.click();
    await delay(50);
    const techSummary = Array.from(document.querySelectorAll(".eng-details > summary")).find((s) =>
      s.textContent.includes("Expandable Technical Details")
    );
    if (!techSummary) throw new Error("Expandable Technical Details missing on Raw Data");
    techSummary.click();
    await waitFor(
      () =>
        document.body.textContent.includes("Private upstream data") &&
        document.body.textContent.includes("data/raw/"),
      "Missing Private upstream data disclosures in Raw Data technical details"
    );

    // Click Modeling Features node and open Feature Dictionary to verify 0/607 blocked weather and all 18 features
    const featNode = nodes.find((n) => n.textContent.includes("Modeling Features"));
    if (!featNode) throw new Error("Modeling Features architecture node missing");
    featNode.click();
    await waitFor(
      () => document.body.textContent.includes("0/607") && document.body.textContent.includes("15 Selected · 3 Blocked"),
      "Missing 0/607 blocked weather visual on Modeling Features"
    );
    const dictSummary = Array.from(document.querySelectorAll(".eng-details > summary")).find((s) =>
      s.textContent.includes("Feature Dictionary")
    );
    if (!dictSummary) throw new Error("Feature Dictionary expandable section missing");
    dictSummary.click();
    await waitFor(
      () => document.querySelectorAll(".eng-details table.data-table tbody tr").length === 18,
      "Expected all 18 candidate features in Feature Dictionary table"
    );

    return {
      totalNodes: nodes.length,
      canonicalStages: canonicalCount,
      featureRows: document.querySelectorAll(".eng-details table.data-table tbody tr").length
    };
  });
  assert.equal(res.totalNodes, 7);
  assert.equal(res.canonicalStages, 6);
  assert.equal(res.featureRows, 18);
});

test("C06 Model Performance renders Hybrid A+C highlights, visible colored bars across metrics & phases, model selection, and signed Bias", async () => {
  await runBrowserScript("/models?tab=scores", async ({ waitFor, delay }) => {
    await waitFor(
      () =>
        document.querySelectorAll(".mmb-row").length === 7 &&
        document.body.textContent.includes("0.016501") &&
        document.body.textContent.includes("30.02%") &&
        document.body.textContent.includes("0.023580"),
      "Expected 7 primary method bars and authoritative final-test highlights (0.016501, 30.02%, 0.023580)"
    );

    // Rejected heatmap tab must not exist
    const tabLabels = Array.from(document.querySelectorAll('[role="tab"]')).map((t) => t.textContent.trim());
    if (tabLabels.some((l) => l.toLowerCase().includes("heatmap"))) {
      throw new Error(`Rejected Model Performance heatmap tab still present: ${tabLabels.join(", ")}`);
    }

    // 1. Verify Scientific Highlights strip above the chart
    const highlightsText = document.querySelector(".perf-highlights")?.textContent ?? "";
    if (!highlightsText.includes("0.016501") || !highlightsText.includes("30.02%") || !highlightsText.includes("Exposed Final Test")) {
      throw new Error(`Scientific highlights missing required scoped values: ${highlightsText}`);
    }

    // 2. Verify every single one of the 7 bars actually renders with non-zero width, visible height, and approved semantic RGB color
    const expectedRgb = {
      xgboost: "rgb(121, 201, 242)",
      sarimax: "rgb(208, 174, 115)",
      ridge: "rgb(182, 160, 225)",
      arima: "rgb(235, 133, 128)",
      weekly: "rgb(160, 175, 195)",
      yesterday: "rgb(129, 150, 173)",
      four_week: "rgb(98, 121, 145)"
    };
    const maeRows = Array.from(document.querySelectorAll(".mmb-row"));
    if (maeRows.length !== 7) throw new Error(`Expected 7 bars, got ${maeRows.length}`);
    for (const row of maeRows) {
      const mId = row.getAttribute("data-method-id");
      const fill = row.querySelector(".mmb-bar-fill, .mmb-diverging-fill");
      if (!fill) throw new Error(`Bar fill element missing for ${mId}`);
      const rect = fill.getBoundingClientRect();
      const bg = getComputedStyle(fill).backgroundColor;
      if (rect.width <= 1 || rect.height < 12) {
        throw new Error(`Invisible/collapsed bar for ${mId}: width=${rect.width}, height=${rect.height}`);
      }
      if (bg !== expectedRgb[mId]) {
        throw new Error(`Unexpected semantic color for ${mId}: expected ${expectedRgb[mId]}, got ${bg}`);
      }
    }
    // Verify ARIMA bar is strictly wider than XGBoost on MAE shared linear scale (truthful scale, no truncation)
    const xgbMaeW = document.querySelector('.mmb-row[data-method-id="xgboost"] .mmb-bar-fill').getBoundingClientRect().width;
    const arimaMaeW = document.querySelector('.mmb-row[data-method-id="arima"] .mmb-bar-fill').getBoundingClientRect().width;
    if (!(arimaMaeW > xgbMaeW * 4)) {
      throw new Error(`Expected ARIMA MAE bar (${arimaMaeW}px) much wider than XGBoost (${xgbMaeW}px) on shared linear scale`);
    }

    const mmbListText = document.querySelector(".mmb-list")?.textContent ?? "";
    if (mmbListText.includes("(4320h)") || mmbListText.includes("4320h")) {
      throw new Error("Multi-Metric Bars must not repeat (4320h) labels");
    }

    // First bar on Test MAE must be XGBoost
    const firstMaeRow = maeRows[0]?.getAttribute("data-method-id");
    if (firstMaeRow !== "xgboost") {
      throw new Error(`Expected xgboost ranked #1 on Test MAE, got: ${firstMaeRow}`);
    }

    // 3. Test model selection synchronization with Selected Model Summary + Forecast Lab link
    const sarimaxRow = document.querySelector('.mmb-row[data-method-id="sarimax"]');
    sarimaxRow.click();
    await delay(60);
    const summaryBand = document.querySelector(".perf-selected-band");
    const replayLink = summaryBand?.querySelector('a[href*="/forecast?"]')?.getAttribute("href") ?? "";
    if (!summaryBand?.textContent.includes("SARIMAX") || !replayLink.includes("method_id=sarimax")) {
      throw new Error(`Selected model summary did not sync to SARIMAX (href=${replayLink})`);
    }

    // 4. Metric switching: RMSE, MSE, R², and signed Bias
    const metricBtns = Array.from(document.querySelectorAll(".mmb-metric-btn"));
    for (const req of ["MAE", "RMSE", "MSE", "R²", "Bias"]) {
      if (!metricBtns.some((b) => b.textContent.trim() === req)) {
        throw new Error(`Missing metric button ${req}`);
      }
    }

    metricBtns.find((b) => b.textContent.trim() === "MSE").click();
    await waitFor(
      () => (document.querySelector(".mmb-direction-note")?.textContent ?? "").includes("(kWh / home-hr)²"),
      "MSE view missing squared unit (kWh / home-hr)²"
    );
    const xgbMseFill = document.querySelector('.mmb-row[data-method-id="xgboost"] .mmb-bar-fill');
    const arimaMseFill = document.querySelector('.mmb-row[data-method-id="arima"] .mmb-bar-fill');
    const xgbMsePct = parseFloat(xgbMseFill?.style.width ?? "0");
    const arimaMsePct = parseFloat(arimaMseFill?.style.width ?? "0");
    if (!(xgbMsePct > 1 && arimaMsePct > 80 && xgbMseFill.getBoundingClientRect().height >= 12)) {
      throw new Error(`Unexpected MSE bar geometry: xgb=${xgbMsePct}%, arima=${arimaMsePct}%`);
    }

    metricBtns.find((b) => b.textContent.trim() === "R²").click();
    await waitFor(
      () => (document.querySelector(".mmb-direction-note")?.textContent ?? "").includes("Higher is better"),
      "R² view must state Higher is better"
    );
    const xgbR2Fill = document.querySelector('.mmb-row[data-method-id="xgboost"] .mmb-bar-fill');
    const arimaR2Fill = document.querySelector('.mmb-row[data-method-id="arima"] .mmb-bar-fill');
    const xgbR2Pct = parseFloat(xgbR2Fill?.style.width ?? "0");
    const arimaR2Pct = parseFloat(arimaR2Fill?.style.width ?? "0");
    if (!(xgbR2Pct > 95 && arimaR2Pct > 3 && arimaR2Pct < 8 && xgbR2Fill.getBoundingClientRect().height >= 12)) {
      throw new Error(`Unexpected R² bar geometry: xgb=${xgbR2Pct}%, arima=${arimaR2Pct}%`);
    }

    metricBtns.find((b) => b.textContent.trim() === "Bias").click();
    await waitFor(
      () =>
        document.querySelectorAll(".mmb-diverging-track").length === 7 &&
        document.querySelectorAll(".mmb-zero-axis").length === 7,
      "Bias view must render 7 zero-centered diverging tracks"
    );
    // Verify Bias ranks by proximity to zero (SARIMAX +0.000538 #1) and signed directions render left vs right of 50%
    const biasFirst = document.querySelector(".mmb-row")?.getAttribute("data-method-id");
    if (biasFirst !== "sarimax") {
      throw new Error(`Expected sarimax ranked #1 on Test Bias by proximity to zero, got ${biasFirst}`);
    }
    const sarimaxBiasFill = document.querySelector('.mmb-row[data-method-id="sarimax"] .mmb-diverging-fill');
    const arimaBiasFill = document.querySelector('.mmb-row[data-method-id="arima"] .mmb-diverging-fill');
    const arimaBiasLeft = parseFloat(arimaBiasFill?.style.left ?? "50");
    const arimaBiasW = parseFloat(arimaBiasFill?.style.width ?? "0");
    if (
      sarimaxBiasFill.getAttribute("data-bar-direction") !== "positive" ||
      parseFloat(sarimaxBiasFill.style.left) !== 50 ||
      arimaBiasFill.getAttribute("data-bar-direction") !== "negative" ||
      !(arimaBiasLeft < 15 && arimaBiasW > 35) ||
      getComputedStyle(arimaBiasFill).backgroundColor !== expectedRgb.arima
    ) {
      throw new Error(`Signed Bias bar failed direction/scale/color check: left=${arimaBiasLeft}%, w=${arimaBiasW}%`);
    }

    // 5. Phase switching: Validation & Pooled CV -> confirm ranking & dynamic leader update while fixed final-test highlights stay scoped
    metricBtns.find((b) => b.textContent.trim() === "MAE").click();
    const valBtn = Array.from(document.querySelectorAll('.perf-stage .eda-seg-btn')).find((b) =>
      b.textContent.trim() === "Validation"
    );
    if (!valBtn) throw new Error("Validation phase toggle button missing");
    valBtn.click();
    await waitFor(
      () =>
        document.querySelector(".mmb-row")?.getAttribute("data-method-id") === "sarimax" &&
        document.body.textContent.includes("0.009783"),
      "Phase switch to Validation did not update bar ranking to SARIMAX (0.009783)"
    );
    const valHighlights = document.querySelector(".perf-highlights")?.textContent ?? "";
    if (!valHighlights.includes("0.016501") || !valHighlights.includes("Exposed Final Test") || !valHighlights.includes("0.009783")) {
      throw new Error("Highlights must retain scoped final-test reference while updating active chart leader on phase switch");
    }

    const cvBtn = Array.from(document.querySelectorAll('.perf-stage .eda-seg-btn')).find((b) =>
      b.textContent.trim() === "Pooled CV"
    );
    cvBtn.click();
    await waitFor(
      () =>
        document.querySelector(".mmb-row")?.getAttribute("data-method-id") === "xgboost" &&
        document.body.textContent.includes("0.021154") &&
        document.body.textContent.includes("0.095979"),
      "Phase switch to Pooled CV did not update bars (XGBoost 0.021154 / ARIMA 0.095979)"
    );

    // 6. Switch back to Exposed Test & confirm score table preserves 4,320h support and uppercase metrics
    const testBtn = Array.from(document.querySelectorAll('.perf-stage .eda-seg-btn')).find((b) =>
      b.textContent.trim() === "Exposed Test"
    );
    testBtn.click();
    await waitFor(
      () => (document.querySelector('section[aria-label="Comparison score table"]')?.textContent ?? "").includes("4,320h"),
      "Detailed score table must preserve 4,320h evaluation support on Exposed Test"
    );
    const metricSelectTexts = Array.from(document.querySelectorAll("#cmp-metric option")).map((o) =>
      o.textContent.trim()
    );
    if (!metricSelectTexts.includes("MAE") || !metricSelectTexts.includes("RMSE") || !metricSelectTexts.includes("R²")) {
      throw new Error(`Metric dropdown must use uppercase abbreviations, got: ${metricSelectTexts.join(", ")}`);
    }

    return { ok: true };
  });
});

test("C10 Energy Analytics 7x24 Heatmap renders Side Inspector and Separate Peak Summary (Refinement B)", async () => {
  await runBrowserScript("/analytics?tab=patterns", async ({ waitFor, delay }) => {
    await waitFor(
      () =>
        document.querySelectorAll('.eda-heatmap-workspace [role="gridcell"]').length === 168 &&
        document.querySelector(".eda-selected-cell-card") &&
        document.querySelector(".eda-peak-summary-card"),
      "Energy Analytics 7x24 heatmap workspace or Side Inspector cards missing"
    );

    const selectedTextBefore = document.querySelector(".eda-selected-cell-card").textContent;
    const peakTextBefore = document.querySelector(".eda-peak-summary-card").textContent;
    if (!selectedTextBefore.includes("Monday · 19:00")) {
      throw new Error(`Expected default selected cell Monday · 19:00, got: ${selectedTextBefore}`);
    }
    if (!peakTextBefore.includes("Overall Slice Peak")) {
      throw new Error("Separate Peak Summary card missing Overall Slice Peak heading");
    }

    // Click Jump to Peak (if distinct) and verify Matches Selected Cell confirmation
    const jumpBtn = Array.from(document.querySelectorAll(".eda-peak-summary-card button")).find((b) =>
      b.textContent.includes("Jump to Peak")
    );
    if (jumpBtn) {
      jumpBtn.click();
      await delay(60);
      const peakAfterJump = document.querySelector(".eda-peak-summary-card").textContent;
      if (!peakAfterJump.includes("Matches Selected Cell")) {
        throw new Error(`Expected Matches Selected Cell after jumping to peak, got: ${peakAfterJump}`);
      }
    }

    // Switch statistic to IQR Dispersion and confirm Peak Summary updates statistic label dynamically
    const iqrBtn = Array.from(document.querySelectorAll(".eda-heatmap-workspace .eda-seg-btn")).find((b) =>
      b.textContent.includes("IQR Dispersion")
    );
    if (!iqrBtn) throw new Error("IQR Dispersion heatmap toggle button missing");
    iqrBtn.click();
    await delay(60);
    if (!document.querySelector(".eda-peak-summary-card").textContent.includes("Overall Slice Peak (IQR Dispersion)")) {
      throw new Error("Separate Peak Summary did not recalculate/update label for IQR Dispersion");
    }

    return { ok: true };
  });
});

test("C07 Overview removes Governance Checkpoints & technical provenance while preserving Primary Sources; Methodology keeps governance gates", async () => {
  await runBrowserScript("/overview", async ({ waitFor }) => {
    await waitFor(
      () => document.body.textContent.includes("Primary Sources") && document.body.textContent.includes("167,932,474"),
      "Overview failed to load Primary Sources or trial scale"
    );
    const text = document.body.textContent;
    for (const removed of [
      "Governance Checkpoints",
      "Release Provenance",
      "Manifest SHA-256",
      "Source commit",
      "Serving release",
      "Backend mode",
      "A5.slice"
    ]) {
      if (text.includes(removed)) {
        throw new Error(`Overview still contains removed section/field: ${removed}`);
      }
    }
    const links = Array.from(document.querySelectorAll('section[aria-labelledby="overview-sources-heading"] a')).map(
      (a) => a.getAttribute("href")
    );
    for (const reqUrl of [
      "https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d",
      "https://open-meteo.com/en/docs/historical-weather-api",
      "https://open-meteo.com/en/licence"
    ]) {
      if (!links.includes(reqUrl)) {
        throw new Error(`Overview Primary Sources missing required URL: ${reqUrl}`);
      }
    }
    return { linksCount: links.length };
  });

  await runBrowserScript("/methods", async ({ waitFor }) => {
    await waitFor(
      () =>
        document.body.textContent.includes("A4.final") &&
        document.body.textContent.includes("A5.slice") &&
        document.body.textContent.includes("A6"),
      "Methodology page must preserve live governance gates (A4.final, A5.slice, A6)"
    );
    return { ok: true };
  });
});

test("C08 Error handling and mobile 375px/320px zero-overflow & dark header contrast", async () => {
  await runBrowserScript("/forecast?origin=2099-01-01T00:00:00&method_id=xgboost", async ({ waitFor }) => {
    await waitFor(
      () => document.querySelector('[role="alert"]')?.textContent.includes("FORECAST_NOT_FOUND"),
      "Expected FORECAST_NOT_FOUND error banner for invalid origin"
    );
    return { ok: true };
  });

  await runBrowserScript(
    "/",
    async ({ waitFor }) => {
      await waitFor(() => document.body.textContent.includes("a4-final-v2"), "Mobile landing did not load");
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      if (overflow > 1) throw new Error(`Landing mobile 375px horizontal overflow: ${overflow}px`);
      const btn = document.querySelector(".app-header-midnight .mobile-menu-btn");
      if (!btn) throw new Error("Mobile menu button missing");
      const styles = getComputedStyle(btn);
      if (styles.backgroundColor === "rgb(255, 255, 255)" || styles.backgroundColor === "rgb(241, 245, 249)") {
        throw new Error(`Low-contrast light background on dark header menu button: ${styles.backgroundColor}`);
      }
      return { overflow };
    },
    "375,812"
  );

  for (const vp of ["375,812", "320,568"]) {
    await runBrowserScript(
      "/forecast?origin=2013-02-04T00:00:00&method_id=xgboost&h=20",
      async ({ waitFor }) => {
        await waitFor(() => document.body.textContent.includes("0.829845"), "Mobile forecast did not render");
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        if (overflow > 1) {
          throw new Error(`Forecast mobile ${window.innerWidth}px horizontal overflow: ${overflow}px`);
        }
        return { overflow };
      },
      vp
    );
  }
});

test("C09 Contributors page renders all 6 profiles, exact roles, local WebP avatars, initials fallback, and zero mobile overflow", async () => {
  const res = await runBrowserScript("/contributors", async ({ waitFor, delay }) => {
    await waitFor(
      () => {
        const imgs = Array.from(document.querySelectorAll(".contributor-avatar-img"));
        return imgs.length === 6 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      "All 6 local contributor WebP images did not finish loading"
    );

    const h1 = document.querySelector("h1")?.textContent.trim();
    if (h1 !== "Contributors") throw new Error(`Expected h1 'Contributors', got '${h1}'`);
    if (!document.body.textContent.includes("The People Behind Hindcast London")) {
      throw new Error("Contributors subtitle missing");
    }

    const sectionTitles = Array.from(document.querySelectorAll(".contributors-section-title")).map((el) =>
      el.textContent.trim()
    );
    const cards = Array.from(document.querySelectorAll(".contributor-card")).map((card) => {
      const img = card.querySelector("img");
      const a = card.querySelector("a");
      return {
        name: card.querySelector(".contributor-name")?.textContent.trim() ?? "",
        role: card.querySelector(".contributor-role")?.textContent.trim() ?? null,
        affiliation: card.querySelector(".contributor-affiliation")?.textContent.trim() ?? null,
        src: img?.getAttribute("src") ?? "",
        naturalWidth: img?.naturalWidth ?? 0,
        naturalHeight: img?.naturalHeight ?? 0,
        alt: img?.getAttribute("alt") ?? "",
        href: a?.getAttribute("href") ?? "",
        target: a?.getAttribute("target") ?? "",
        rel: a?.getAttribute("rel") ?? ""
      };
    });

    // Verify zero remote images
    for (const c of cards) {
      if (!c.src.startsWith("/images/contributors/") || !c.src.endsWith(".webp")) {
        throw new Error(`Expected local WebP asset path for ${c.name}, got ${c.src}`);
      }
      if (c.naturalWidth !== 400 || c.naturalHeight !== 400) {
        throw new Error(`Unexpected dimensions for ${c.name}: ${c.naturalWidth}x${c.naturalHeight}`);
      }
      if (c.target !== "_blank" || !c.rel.includes("noopener") || !c.rel.includes("noreferrer")) {
        throw new Error(`LinkedIn link missing secure attributes for ${c.name}`);
      }
    }

    // Verify initials fallback works when an image error occurs
    const firstImg = document.querySelector(".contributor-avatar-img");
    firstImg.dispatchEvent(new Event("error"));
    await delay(50);
    const fallbackText = document.querySelector(".contributor-avatar-fallback")?.textContent.trim() ?? "";
    if (fallbackText !== "MH") {
      throw new Error(`Expected initials fallback 'MH' on image error, got '${fallbackText}'`);
    }

    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    if (overflow > 1) throw new Error(`Contributors desktop horizontal overflow: ${overflow}px`);

    return { sectionTitles, cards, fallbackText };
  });

  assert.deepEqual(res.sectionTitles, ["Academic Mentorship", "Project Leadership", "Project Contributors"]);
  assert.equal(res.cards.length, 6);
  assert.equal(res.cards[0].name, "Mohamed Hemdan");
  assert.equal(res.cards[0].role, "Teaching Assistant & Project Mentor");
  assert.equal(res.cards[0].affiliation, "AI Engineer at Blitz Armada");
  assert.equal(res.cards[0].href, "https://www.linkedin.com/in/mohamed-hemdan-64b255241");

  assert.equal(res.cards[1].name, "Ahmed Mohamed Refaat");
  assert.equal(res.cards[1].role, "Team Leader");
  assert.equal(res.cards[1].affiliation, null);
  assert.equal(res.cards[1].href, "https://www.linkedin.com/in/ahmed-mohamed-refaat-642064330");

  const expectedTeam = [
    ["Joyce George", "https://www.linkedin.com/in/joyce-george"],
    ["Bishoy Ashraf", "https://www.linkedin.com/in/bishoy-ashraf-8aa0b6382"],
    ["Noura Maher Elamin", "https://www.linkedin.com/in/nouramaherelamin"],
    ["Youssef Wael Mahmoud", "https://www.linkedin.com/in/youssef-wael-mahmoud-8b7572330"]
  ];
  for (let i = 0; i < expectedTeam.length; i++) {
    const c = res.cards[i + 2];
    assert.equal(c.name, expectedTeam[i][0]);
    assert.equal(c.href, expectedTeam[i][1]);
    assert.equal(c.role, null, `No role title should be shown for ${c.name}`);
    assert.equal(c.affiliation, null, `No affiliation should be shown for ${c.name}`);
  }

  // Also check Contributors mobile 375x812 zero overflow, mobile menu open & exact 8-item nav order
  const mob = await runBrowserScript(
    "/contributors",
    async ({ waitFor, delay }) => {
      await waitFor(() => {
        const imgs = Array.from(document.querySelectorAll(".contributor-avatar-img"));
        return imgs.length === 6 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      }, "Mobile contributors images did not load");
      const menuBtn = document.querySelector(".mobile-menu-btn");
      if (!menuBtn) throw new Error("Mobile menu button missing on /contributors");
      menuBtn.click();
      await delay(50);
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      if (overflow > 1) throw new Error(`Contributors mobile 375px overflow: ${overflow}px`);
      const navLinks = Array.from(document.querySelectorAll("#primary-workspace-nav a")).map((a) =>
        a.textContent.trim()
      );
      return { overflow, navLinks };
    },
    "375,812"
  );
  assert.deepEqual(mob.navLinks, EXPECTED_NAV_ORDER);
});
