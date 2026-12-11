import http from "node:http";
import { loadRealAnalyticsStore, resolveDefaultAnalyticsDir } from "./analyticsLoader.js";
import { createApp } from "./app.js";
import { loadStore, resolveDefaultPaths } from "./loader.js";
import { loadReleaseStore, resolveDefaultRepoRoot } from "./releaseLoader.js";
import { DataMode } from "./types.js";

function logEvent(event: Record<string, unknown>): void {
  if ((process.env.LOG_LEVEL ?? "").toLowerCase() === "silent") {
    return;
  }
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...event }));
}

function attachGracefulShutdown(server: http.Server): void {
  const shutdown = (signal: string) => {
    logEvent({ level: "info", event: "server_shutdown_start", signal });
    server.close(() => {
      logEvent({ level: "info", event: "server_shutdown_complete", signal });
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

async function main(): Promise<void> {
  const modeEnv = (process.env.DATA_MODE ?? "fixture").toLowerCase();
  const mode: DataMode =
    modeEnv === "analytics" ? "analytics" : modeEnv === "release" ? "release" : "fixture";
  const { fixturePath, protocolPath } = resolveDefaultPaths(process.cwd());
  const resolvedProtocolPath = process.env.PROTOCOL_PATH ?? protocolPath;
  const port = Number(process.env.PORT ?? 4000);
  const host = process.env.HOST ?? "0.0.0.0";

  if (mode === "release") {
    const startMs = Date.now();
    const repoRoot = process.env.REPO_ROOT ?? resolveDefaultRepoRoot(process.cwd());
    const manifestPath = process.env.MANIFEST_PATH;
    const releaseResult = await loadReleaseStore({ repoRoot, manifestPath });
    const loadDurationMs = Date.now() - startMs;

    const app = createApp({ store: null }, undefined, releaseResult);
    const server = app.listen(port, host, () => {
      const status = releaseResult.store
        ? `ready (mode=release, release=${releaseResult.store.release}, synthetic=false, artifacts=${releaseResult.store.counts.verified_artifacts}, load_ms=${loadDurationMs})`
        : `unavailable (${releaseResult.error})`;
      logEvent({
        level: releaseResult.store ? "info" : "warn",
        event: "server_listening",
        mode: "release",
        host,
        port,
        load_ms: loadDurationMs,
        ready: Boolean(releaseResult.store),
        status
      });
    });
    attachGracefulShutdown(server);
    return;
  }

  if (mode === "analytics") {
    const analyticsDir = process.env.ANALYTICS_DIR ?? resolveDefaultAnalyticsDir(process.cwd());
    const analyticsResult = await loadRealAnalyticsStore({
      analyticsDir,
      protocolPath: resolvedProtocolPath
    });
    const app = createApp({ store: null }, analyticsResult);
    const server = app.listen(port, host, () => {
      const status = analyticsResult.store
        ? `ready (mode=analytics, release=${analyticsResult.store.release}, synthetic=false)`
        : `unavailable (${analyticsResult.error})`;
      logEvent({
        level: analyticsResult.store ? "info" : "warn",
        event: "server_listening",
        mode: "analytics",
        host,
        port,
        ready: Boolean(analyticsResult.store),
        status
      });
    });
    attachGracefulShutdown(server);
    return;
  }

  const dataPath = process.env.DATA_PATH ?? fixturePath;
  const loadResult = loadStore({
    mode,
    dataPath,
    protocolPath: resolvedProtocolPath
  });

  const app = createApp(loadResult);
  const server = app.listen(port, host, () => {
    const status = loadResult.store
      ? `ready (mode=${loadResult.store.mode}, release=${loadResult.store.release}, synthetic=${loadResult.store.synthetic})`
      : `unavailable (${loadResult.error})`;
    logEvent({
      level: loadResult.store ? "info" : "warn",
      event: "server_listening",
      mode,
      host,
      port,
      ready: Boolean(loadResult.store),
      status
    });
  });
  attachGracefulShutdown(server);
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      event: "fatal_startup_error",
      error: err instanceof Error ? err.message : String(err)
    })
  );
  process.exit(1);
});
