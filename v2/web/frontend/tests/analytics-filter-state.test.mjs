// Run after npm run build: node --test tests/analytics-filter-state.test.mjs
// Set CHROME_BIN to a Chromium or Edge executable if it is not on the default path.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";

// This function runs in the built app, with deterministic synthetic API responses.
async function exerciseFilters() {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function waitFor(predicate, message) {
    for (let i = 0; i < 150; i++) {
      if (predicate()) return;
      await delay(10);
    }
    throw Error(message);
  }
  const kpi = () => document.querySelector(".eda-kpi-value")?.textContent ?? "";
  const errorNotice = () => document.querySelector('[role="tabpanel"] [role="alert"]');
  const pending = [];
  let hold = false;
  let value = 0.1234;
  const realFetch = window.fetch;
  window.fetch = async (input, options) => {
    const url = new URL(input, location.href);
    if (!url.pathname.startsWith("/api/")) return realFetch(input, options);
    const view = url.searchParams.get("view");
    const data = { status: "ok", rows: [], summary: [] };
    const period = document.querySelector('select[id$="-period"]')?.value ?? "all";
    if (view === "profile") {
      data.summary.push({
        key: { period, season: "all", day_type: "all", hour_bin: "19" },
        median: value, q25: value, q75: value, iqr: 0, n_hours: 42, n_days: 42
      });
    } else if (view === "assoc") {
      data.rows.push({ field: "wx_temp_c", adjustment: "calendar_residual", value, n_hours: 42 });
    } else if (view === "acf") {
      data.rows.push({ series: "raw", lag_hours: 24, acf: value, n_hours: 42 });
    }
    // Ignore abort deliberately so superseded successes and errors can reach the component.
    const status = hold && view ? await new Promise((resolve) => pending.push(resolve)) : 200;
    return Response.json(status === 200 ? { synthetic: true, release: "fixture", data }
      : { code: "RELEASE_UNAVAILABLE", message: "Controlled filter failure" }, { status });
  };
  function selectPeriod(period) {
    const select = document.querySelector('select[id$="-period"]');
    select.value = period;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function release(status) {
    for (const resolve of pending.splice(0)) resolve(status);
  }
  try {
    await waitFor(() => kpi().includes("0.1234"), "initial result missing");
    hold = true;
    selectPeriod("train");
    await waitFor(() => pending.length && document.querySelector(".skeleton-chart"), "loading state missing");
    if (kpi()) throw Error("previous result visible while loading");
    release(503);
    await waitFor(errorNotice, "failure state missing");
    if (kpi()) throw Error("previous result visible after filter failure");
    value = 0.5678;
    hold = false;
    errorNotice().querySelector("button").click();
    await waitFor(() => kpi().includes("0.5678"), "retry did not display the recovered result");
    if (errorNotice()) throw Error("error persisted after retry");
    for (const lateStatus of [200, 503]) {
      hold = true;
      value = 0.2345;
      selectPeriod("cv");
      await waitFor(() => pending.length, "superseded request missing");
      hold = false;
      value = 0.6789;
      selectPeriod("validation");
      await waitFor(() => kpi().includes("0.6789"), "latest result missing");
      release(lateStatus);
      await delay(100);
      if (!kpi().includes("0.6789") || errorNotice()) {
        throw Error("late response replaced the latest result");
      }
    }
    document.body.dataset.testResult = "passed";
  } catch (error) {
    document.body.dataset.testResult = error.message;
  }
}

const dist = new URL("../dist/", import.meta.url);
const assets = new Map();
let server;
before(async () => {
  const html = (await readFile(new URL("index.html", dist), "utf8")).replace(
    "</head>", "<script>(" + exerciseFilters.toString() + ")()</script></head>"
  );
  for (const name of await readdir(new URL("assets/", dist))) {
    assets.set("/assets/" + name, await readFile(new URL("assets/" + name, dist)));
  }
  server = createServer((request, response) => {
    const route = new URL(request.url, "http://localhost").pathname;
    if (route === "/analytics") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
    } else if (assets.has(route)) {
      response.writeHead(200, { "Content-Type": route.endsWith(".js") ? "text/javascript" : "text/css" }).end(assets.get(route));
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});
after(() => server?.close());

const browser = process.env.CHROME_BIN || (process.platform === "win32"
  ? path.join(process.env["ProgramFiles(x86)"], "Microsoft/Edge/Application/msedge.exe")
  : "chromium");
for (const tab of ["trends", "patterns", "weather", "diagnostics"]) {
  test(tab + " hides failed results, recovers and ignores late responses", async () => {
    const profile = await mkdtemp(path.join(tmpdir(), "analytics-filter-test-"));
    try {
      const { stdout } = await promisify(execFile)(browser, [
        "--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions",
        "--disable-background-networking", "--disable-sync", "--dump-dom", "--virtual-time-budget=12000",
        "--user-data-dir=" + profile, "http://127.0.0.1:" + server.address().port + "/analytics?tab=" + tab
      ], { timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
      assert.equal(stdout.match(/<body[^>]*data-test-result="([^"]+)"/)?.[1], "passed");
    } finally {
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
    }
  });
}
