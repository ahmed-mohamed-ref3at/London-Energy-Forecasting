import { loadRealAnalyticsStore, resolveDefaultAnalyticsDir } from "./analyticsLoader.js";
import { createApp } from "./app.js";
import { loadStore, resolveDefaultPaths } from "./loader.js";
import { DataMode } from "./types.js";

async function main(): Promise<void> {
  const modeEnv = (process.env.DATA_MODE ?? "fixture").toLowerCase();
  const mode: DataMode =
    modeEnv === "analytics" ? "analytics" : modeEnv === "release" ? "release" : "fixture";
  const { fixturePath, protocolPath } = resolveDefaultPaths(process.cwd());
  const resolvedProtocolPath = process.env.PROTOCOL_PATH ?? protocolPath;
  const port = Number(process.env.PORT ?? 4000);

  if (mode === "analytics") {
    const analyticsDir = process.env.ANALYTICS_DIR ?? resolveDefaultAnalyticsDir(process.cwd());
    const analyticsResult = await loadRealAnalyticsStore({
      analyticsDir,
      protocolPath: resolvedProtocolPath
    });
    const app = createApp({ store: null }, analyticsResult);
    app.listen(port, () => {
      const status = analyticsResult.store
        ? `ready (mode=analytics, release=${analyticsResult.store.release}, synthetic=false)`
        : `unavailable (${analyticsResult.error})`;
      console.log(`[hindcast-london-backend] listening on http://localhost:${port} | ${status}`);
    });
    return;
  }

  const dataPath = process.env.DATA_PATH ?? fixturePath;
  const loadResult = loadStore({
    mode,
    dataPath,
    protocolPath: resolvedProtocolPath
  });

  const app = createApp(loadResult);
  app.listen(port, () => {
    const status = loadResult.store
      ? `ready (mode=${loadResult.store.mode}, release=${loadResult.store.release}, synthetic=${loadResult.store.synthetic})`
      : `unavailable (${loadResult.error})`;
    console.log(`[hindcast-london-backend] listening on http://localhost:${port} | ${status}`);
  });
}

main().catch((err) => {
  console.error("[hindcast-london-backend] fatal startup error:", err);
  process.exit(1);
});
