import { createApp } from "./app.js";
import { loadStore, resolveDefaultPaths } from "./loader.js";
import { DataMode } from "./types.js";

const modeEnv = (process.env.DATA_MODE ?? "fixture").toLowerCase();
const mode: DataMode = modeEnv === "release" ? "release" : "fixture";
const { fixturePath, protocolPath } = resolveDefaultPaths(process.cwd());
const dataPath = process.env.DATA_PATH ?? fixturePath;

const loadResult = loadStore({
  mode,
  dataPath,
  protocolPath: process.env.PROTOCOL_PATH ?? protocolPath
});

const app = createApp(loadResult);
const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  const status = loadResult.store
    ? `ready (mode=${loadResult.store.mode}, release=${loadResult.store.release}, synthetic=${loadResult.store.synthetic})`
    : `unavailable (${loadResult.error})`;
  console.log(`[hindcast-london-backend] listening on http://localhost:${port} | ${status}`);
});
