# Hindcast London V2 — Backend Operations Runbook

**Service:** `hindcast-london-backend` (Node.js/Express read-only serving API)\
**Production Release:** `a4-final-v2` (`synthetic: false`, scientific checkpoint `A4.final`)\
**Authoritative Manifest:** [consumer_artifact_manifest.json](../../docs/consumer_artifact_manifest.json) (43 verified read-only inputs)\
**OpenAPI Specification:** [openapi.yaml](openapi.yaml)

---

## 1. Runtime Prerequisites

- **Node.js:** `>= 20.0.0` (verified on Node `v24.22.1`, npm `11.19.1`)
- **Database / Cache / External Services:** None required. The backend is a single stateless read-only Node.js process serving SHA-256 verified in-memory indexes.
- **Frozen Scientific Artifacts:** Must be present relative to `REPO_ROOT` matching [v2/docs/consumer_artifact_manifest.json](../../docs/consumer_artifact_manifest.json). Binary files and LF-locked `v2/comparison/selection.json` require exact byte equality; registered text artifacts accept either committed Git LF bytes or registered Windows CRLF checkout bytes.

---

## 2. Reproducible Native Launch

Run from `v2/web/backend`:

```powershell
cd v2/web/backend
npm ci
npm run build
```

### Modes & Commands

| Command | `DATA_MODE` | Behavior |
|---|---|---|
| `npm run start:release` | `release` | **Production mode.** Verifies all 43 artifacts via SHA-256, enforces all 7 `P3-03` XAI & protocol safeguards, serves all 14 routes (`synthetic: false`). Fails closed (`503 RELEASE_UNAVAILABLE`) on any integrity violation. |
| `npm run start:analytics` | `analytics` | Legacy J3 analytics-only mode (`v2/analytics/*`, `synthetic: false`). Forecast/model/engineering routes return `503`. |
| `npm start` | `fixture` | Legacy J2 synthetic fixture mode (`v2/web/fixtures/product.json`, `synthetic: true`). Strictly for contract testing; never deploy as production. |

### Native Release Launch Example (PowerShell)

```powershell
cd v2/web/backend
$env:DATA_MODE = "release"
$env:PORT = "4000"
$env:CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
node dist/src/server.js
```

### Native Release Launch Example (Bash / Linux / macOS)

```bash
cd v2/web/backend
DATA_MODE=release PORT=4000 CORS_ORIGINS="http://localhost:5173" node dist/src/server.js
```

---

## 3. Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATA_MODE` | `fixture` | `release` \| `analytics` \| `fixture`. Production deployments MUST set `DATA_MODE=release`. |
| `PORT` | `4000` | HTTP listen port. |
| `HOST` | `0.0.0.0` | Network bind interface (`127.0.0.1` for local-only binding). |
| `REPO_ROOT` | Auto-detected | Repository root directory containing `v2/docs/consumer_artifact_manifest.json` and allowlisted artifact paths. |
| `MANIFEST_PATH` | `<REPO_ROOT>/v2/docs/consumer_artifact_manifest.json` | Optional explicit path to a verified consumer artifact manifest. |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowlist of permitted frontend `Origin` values. Disallowed origins receive no CORS headers and `403 CORS_ORIGIN_DENIED` on preflight `OPTIONS`. |
| `LOG_LEVEL` | `info` | Structured JSON logs on stdout/stderr. Set `silent` to suppress logs in automated test suites. |
| `ANALYTICS_DIR` | `../../analytics` | Used only when `DATA_MODE=analytics`. |
| `DATA_PATH` | `../fixtures/product.json` | Used only when `DATA_MODE=fixture`. |
| `PROTOCOL_PATH` | `../../config/protocol.json` | Used only when `DATA_MODE=fixture` or `analytics`. |

---

## 4. Docker Container Deployment

Multi-stage non-root container files are provided in this directory:
- [Dockerfile](Dockerfile) (`node:22-alpine`, installs production dependencies only, copies only the 43 verified serving artifacts + compiled `dist/`, runs as `USER node`, includes `/api/health` `HEALTHCHECK`)
- [Dockerfile.dockerignore](Dockerfile.dockerignore) (excludes `.git`, `node_modules`, legacy files, notebooks, raw model pickle bundles, and frontend sources)
- [docker-compose.yml](docker-compose.yml) (read-only root filesystem, `no-new-privileges:true`, healthcheck, configurable `PORT` and `CORS_ORIGINS`)

> **Verification Note:** Docker CLI/Engine was not installed on the local Windows build host during Phase 5 backend verification. Container build and container runtime execution must be verified on a Docker-enabled host or CI runner before production deployment.

### Build & Run from Repository Root

```bash
# Build image (context MUST be repository root)
docker build -f v2/web/backend/Dockerfile -t hindcast-london-backend:a4-final .

# Run read-only container
docker run --rm --read-only -p 4000:4000 \
  -e CORS_ORIGINS="https://your-frontend.example" \
  hindcast-london-backend:a4-final

# Or with Docker Compose
docker compose -f v2/web/backend/docker-compose.yml up --build -d
```

---

## 5. Health, Liveness & Verification Probes

- **Liveness (`GET /api/live`):** Always returns `200 { "status": "alive" }` (`Cache-Control: no-store`) as soon as the Node HTTP server is bound. Use for container restart liveness checks.
- **Readiness (`GET /api/health`):** Returns `200` (`Cache-Control: no-store`) **only** when all 43 artifacts passed SHA-256 verification and all 10 subsystems (`manifest`, `analytics`, `replay`, `xai`, `comparison`, `cases`, `engineering`, `features`, `experiments`, `governance`) passed startup checks. Returns `503 RELEASE_UNAVAILABLE` with broad subsystem booleans if any check failed.

Quick smoke verification:

```bash
curl -s http://localhost:4000/api/live
curl -s http://localhost:4000/api/health
curl -s "http://localhost:4000/api/forecast?origin=2013-02-04T00:00:00&method_id=xgboost&benchmark_id=weekly&reveal=false"
```

---

## 6. Troubleshooting & Rollback

| Symptom | Likely Cause | Action |
|---|---|---|
| `/api/health` returns `503 RELEASE_UNAVAILABLE` with `"Release artifact integrity verification failed"` | One or more consumed files were modified, truncated, or checked out with non-registered line endings (`selection.json` must remain LF). | Inspect structured JSON `release_load_failed` log on stderr for the exact artifact ID and SHA-256 mismatch. Restore unmodified files from approved baseline (`main@1a667abe`). |
| `/api/health` returns `503` with `"Consumer artifact manifest is missing"` | Server launched from an unexpected directory without `REPO_ROOT`. | Set `REPO_ROOT` to the repository root containing `v2/docs/consumer_artifact_manifest.json`. |
| Browser receives `403 CORS_ORIGIN_DENIED` or missing `Access-Control-Allow-Origin` | Frontend origin is not listed in `CORS_ORIGINS`. | Add the exact scheme+host+port origin (no trailing slash) to `CORS_ORIGINS` and restart. |
| Client receives `422 INVALID_CURSOR` | Cursor reused across changed filter parameters or across a release update. | Discard stored cursor on any filter change and restart pagination from page 1. |
| Rollback required | Deployment issue on a new release build. | Because the service is immutable and read-only, roll back by redeploying the previous container image or checking out the prior Git tag/commit and restarting. |
