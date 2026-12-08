# Hindcast London V2 — Phase 5 Backend Validation Report

**Date:** 2026-12-08\
**Branch:** `ahmed/phase5-backend` (uncommitted local implementation on baseline `main@1a667abe22404ffdff302c7452b201a290ab6aca`, tree `e08e3e330318b5021410df6d0bf04429c9c80fdf`)\
**Release Identity:** `a4-final-v2` (`synthetic: false`, scientific checkpoint `A4.final`)\
**Consumer Manifest:** `v2/docs/consumer_artifact_manifest.json` (`43` artifacts, `28,443,412` LF bytes, SHA-256 `fb3baeb384637a601773b7cbd4ba984ee69aaaa45f9ba50a4b3b790369ce7f2c`)\
**Runtime Environment:** Node.js `v24.22.1`, npm `11.19.1`, Windows x64 (`win32`)

---

## 1. Automated Test Execution Summary

Command executed in `v2/web/backend`:
```powershell
$env:LOG_LEVEL="silent"; npm test
```
(`npm run build && node --test dist/tests/*.test.js`)

| Suite | Scope | Passed | Failed | Skipped |
|---|---|---:|---:|---:|
| `tests/analytics.test.ts` | J3 real Y3/Y4 + J3 analytics views, filter matrix (`400`), sparse flags, isolation | 12 | 0 | 0 |
| `tests/api.test.ts` | J2.fixture contract, reveal boundary, PR #5 integrity, tolerance & history regressions | 53 | 0 | 0 |
| `tests/release.test.ts` | Phase 5 unified `A4.final` release, 392×7×24 spine, `P3-03`, pagination, CSV, security, negative fixtures | 12 | 0 | 0 |
| **Total** | **9 test suites (`0` regressions)** | **77** | **0** | **0** |

Additional verification checks executed:
- **OpenAPI 3.1 Validation:** `yaml.safe_load` parsed [openapi.yaml](openapi.yaml) cleanly (`openapi: 3.1.0`, `14` paths, `24` component schemas).
- **Native Launch Smoke Test (`DATA_MODE=release`):** Spawned `node dist/src/server.js` on `127.0.0.1:4099`; verified structured JSON `release_store_ready` log, `17/17` live HTTP endpoint probes returning `200 OK`, and clean `SIGTERM` shutdown.

---

## 2. Scientific & Integrity Reconciliation (`A4.final`)

All checks below ran programmatically against the frozen `main@1a667abe` artifacts with zero artifact modifications:

### 2.1 Manifest & Line-Ending Integrity
- All `43/43` consumed artifacts verified via full SHA-256 and byte size before parsing.
- Binary Parquet/ZIP files and LF-locked `v2/comparison/selection.json` (`a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`) enforce exact single-digest equality.
- Text CSV/JSON/Markdown artifacts register exact Git LF bytes and exact Windows CRLF checkout bytes (reconciled against `release-reference.json` and `v2/docs/acceptance.md`) without waiving content mismatches.

### 2.2 Forecast Spine, Canonical Selection & Pinned Reference
- **Eligible Origins (`ORIG`):** `392` (`150` CV `F1`–`F5` + `62` validation + `180` test); `default_origin = 2013-02-01T00:00:00` (earliest complete 168h history + primary XGBoost + 24h local XAI, independent of error).
- **Primary Spine:** `392 × 7 × 24 = 65,856` primary points (within `174,240` total prediction rows including experimental controls).
- **CV Finalist Resolution Fix:** Verified all `150` CV origins resolve strictly via `selection.json` (`arima_101`, `sarimax_lag168`, `ridge_cal_int_lag_hist_a0p1`, `xgb_cal_int_lag_hist_default`) rather than legacy `ROLE_PRIORITY` ordering.
- **Cross-Method Actuals Agreement:** `<= 1e-10` across all `7` primary methods, experimental controls, and canonical `BASE` (`19,864` hours; terminal null at `2014-02-28T00:00:00` preserved).
- **Pinned `2013-02-04 h=20` (`2013-02-04T19:00:00`) Anchor:** Verified via HTTP `/api/forecast`: `y_true = 0.802572132099`, `weekly = 0.830417486193`, signed error `+0.027845354094` (`< 1e-11` diff).
- **Final Test MAEs (`4,320` hours, `[2013-09-01, 2014-02-28)`):**
  - `XGBoost` (`xgb_cal_int_lag_hist_default`): **`0.016501`** (`-30.02%` vs `Weekly`)
  - `SARIMAX` (`sarimax_lag168`): **`0.018827`**
  - `Ridge` (`ridge_cal_int_lag_hist_a0p1`): **`0.019305`**
  - `Weekly` (`rule_v1`): **`0.023580`**
  - `Yesterday` (`rule_v1`): **`0.024478`**
  - `Four-week` (`rule_v1`): **`0.027476`**
  - `ARIMA` (`arima_101`): **`0.116570`**
  - Paired 7-day block bootstrap CI (`xgboost` vs `weekly`, `paired_mae_delta`): **`[-0.010377, -0.004045]`**.

### 2.3 All 7 Mandatory `P3-03` XAI Safeguards (37,632 Primary Keys / 385,728 Rows)
- Bidirectional key equality verified on all `37,632` primary trained forecast keys (`inPredNotXai = 0`, `inXaiNotPred = 0`).
- Exact per-family `explanation_method` and exact component sets verified against `v2/models/*/metadata.json` (`arima`: 1, `sarimax`: 10, `ridge`: 15, `xgboost`: 15).
- Observed maximum errors across ALL `37,632` explanations:
  - `arima`: max additive err **`0.0`**, max point err **`0.0`** (tol `1e-6`)
  - `sarimax`: max additive err **`1.11e-16`**, max point err **`0.0`** (tol `1e-6`)
  - `ridge`: max additive err **`2.22e-16`**, max point err **`0.0`** (tol `1e-6`)
  - `xgboost`: max additive err **`5.43e-7`**, max point err **`0.0`** (tol `1e-5`)
- Negative fail-closed tests verified (`503 RELEASE_UNAVAILABLE` on `/api/health` & data routes while `/api/live` remains `200`, with zero OS path leakage): tampered SHA-256, synthetic manifest, path traversal, missing manifest, non-midnight origin, unknown case date, `MD_SARIMAX` component-set mismatch, and unfrozen `selection.json`.

### 2.4 Governance Status Integrity
- Live parsing of `v2/docs/acceptance.md` confirms `A2.lock` through `A4.final` = `Approved` and `A5.slice`, `A5.candidate`, `A6` = `Pending`. No governance gate was altered.

---

## 3. Measured Runtime Performance, Memory & Concurrency (`DATA_MODE=release`)

Measured on live `DATA_MODE=release` instance (Node `v24.22.1`, Windows x64, 50 iterations per route; 10 iterations for full 67,639-row CSV export):

### Cold Start & Memory Footprint
- **Cold Startup Time (43-file SHA-256 + full Parquet/CSV parsing + all 7 `P3-03` checks + indexing):** **`12,453.4 ms`** (`~12.5 s`)
- **Pre-load Process RSS:** `54.51 MB`
- **Peak RSS Immediately Post-Load (before GC compaction):** `824.49 MB` (`heapUsed: 658.97 MB`)
- **Post-Workload Steady-State Memory:** RSS **`720.31 MB`**, live **`heapUsed: 236.30 MB`**
- **Container Sizing Recommendation:** Provision at least **`1 GiB` RAM** (e.g., `1024 MiB`–`1536 MiB`) and a `start-period >= 20s` healthcheck grace period to accommodate cold Parquet decoding headroom cleanly.

### Endpoint Latency & Payload Size

| Endpoint | Status | Payload (Bytes) | P50 (ms) | P95 (ms) | Max (ms) |
|---|---|---:|---:|---:|---:|
| `GET /api/live` | 200 | 18 | 0.76 | 1.21 | 1.37 |
| `GET /api/health` | 200 | 660 | 0.90 | 1.47 | 1.62 |
| `GET /api/meta` | 200 | 41,365 | 1.50 | 2.67 | 2.85 |
| `GET /api/methods` | 200 | 15,888 | 1.02 | 1.75 | 2.23 |
| `GET /api/analytics` (profile peak) | 200 | 1,628 | 1.44 | 2.34 | 2.76 |
| `GET /api/analytics` (days, 829 rows) | 200 | 215,499 | 4.94 | 7.16 | 21.61 |
| `GET /api/analytics` (heatmap 7×24) | 200 | 52,082 | 1.31 | 1.78 | 2.28 |
| `GET /api/forecast` (blind, `reveal=false`) | 200 | 12,935 | 0.82 | 1.40 | 1.84 |
| `GET /api/forecast` (revealed, `reveal=true`) | 200 | 20,507 | 0.89 | 1.28 | 1.56 |
| `GET /api/forecast/compare` (4 methods) | 200 | 18,134 | 0.90 | 1.77 | 6.64 |
| `GET /api/xai` (local `xgboost`) | 200 | 3,293 | 0.86 | 1.23 | 1.25 |
| `GET /api/xai` (rule `four_week`) | 200 | 1,024 | 0.83 | 1.03 | 1.19 |
| `GET /api/xai` (global `xgboost` test) | 200 | 156,525 | 5.34 | 9.08 | 9.80 |
| `GET /api/comparison` (`phase=test&metric=mae&limit=100`) | 200 | 30,533 | 3.17 | 5.94 | 19.33 |
| `GET /api/comparison/export` (`phase=test&metric=mae`) | 200 | 191,334 | 6.76 | 10.18 | 11.21 |
| `GET /api/comparison/export` (unfiltered all `67,639` rows) | 200 | 8,357,944 | 232.59 | 296.21 | 296.21 |
| `GET /api/cases` (5 representative cases) | 200 | 1,743 | 1.10 | 1.48 | 1.56 |
| `GET /api/engineering` (with `target_ts`) | 200 | 14,180 | 0.98 | 1.69 | 3.03 |
| `GET /api/features` (18 features joined) | 200 | 56,851 | 1.51 | 2.66 | 17.28 |
| `GET /api/experiments` (`phase=test`) | 200 | 38,234 | 0.94 | 1.36 | 1.81 |

### Concurrency Behavior
- **50 simultaneous mixed requests** across 10 routes (`/api/health`, `/api/meta`, `/api/analytics`, `/api/forecast` blind/revealed, `/api/forecast/compare`, `/api/xai`, `/api/comparison`, `/api/engineering`, `/api/features`):
  - **Errors:** **`0 / 50`**
  - **Total Burst Wall Time:** **`79.87 ms`**
  - **Per-Request Latency:** P50 **`69.65 ms`**, P95 **`73.00 ms`**, Max **`73.30 ms`**.

---

## 4. Verification Limits & Follow-Up

1. **Docker Build/Run Not Executed Locally:** `docker` is not installed on the local Windows host (`CommandNotFoundException`). [Dockerfile](Dockerfile), [Dockerfile.dockerignore](Dockerfile.dockerignore), and [docker-compose.yml](docker-compose.yml) are authored to mirror the verified native layout and must be built/smoke-tested on a Docker-enabled host or CI runner prior to containerized deployment.
2. **Scope Boundary Respected:** Frontend (`v2/web/frontend/`), all frozen `A4.final` scientific artifacts, and `v2/docs/acceptance.md` remain completely untouched. `A5.slice`, `A5.candidate`, and `A6` remain `Pending` pending frontend implementation, whole-product integration, and owner acceptance.
