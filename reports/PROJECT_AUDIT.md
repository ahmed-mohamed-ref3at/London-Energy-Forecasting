# Project Technical Audit — Hindcast London (London Energy Forecasting)

**Audit Date:** 2026-12-22
**Workspace:** `London-Energy-Forecasting-main`
**Scope:** Full-stack discovery and technical audit across Data Engineering, Machine Learning / Statistical Forecasting, Backend Serving API, Frontend Web Platform, Security, Performance, and Documentation.

---

## 1. Executive Summary

**Hindcast London** (`London-Energy-Forecasting`) is a mature, scientifically disciplined, multi-contributor energy forecasting and demand-response simulation platform. It transforms 167.9M London smart-meter readings into a validated hourly panel, compares 7 forecasting methods (XGBoost, SARIMAX, Ridge, ARIMA, and 3 deterministic benchmarks) with reconciled local/global explainability, and serves 43 SHA-256 manifest-verified artifacts through a TypeScript/Express API to a React 19 + Vite interactive frontend.

The core scientific and software architecture is strong. The audit identified **7 concrete, actionable engineering, documentation, performance, and publication gaps**—all of which can be fixed cleanly without altering any of the 43 SHA-256 frozen release artifacts.

---

## 2. Verified Project Inventory

| Layer | Location | Key Technologies | Status |
| :--- | :--- | :--- | :--- |
| Raw-to-Gold ETL | `scripts/` (`01`–`16`), `gold/` | Python, PySpark 4.2, Parquet | Complete (offline historical pipeline) |
| Canonical Panel & Early EDA | `Task 1/`, `Task 2/`, `notebooks/` | Pandas, PyArrow, Jupyter | Complete (`Task 2/eda_hourly_history.parquet` is `BASE`) |
| V2 Data Prep & Analytics | `v2/data_prep/`, `v2/analytics/`, `v2/features/` | Python, Pandas, NumPy, PyArrow | Complete; outputs locked in SHA-256 manifest |
| Statistical & ML Modeling | `v2/statistical/`, `v2/ml/`, `v2/models/`, `v2/out/`, `v2/comparison/` | statsmodels, scikit-learn, XGBoost, TreeSHAP | Complete; 8 notebooks, 4 bundles, frozen `selection.json` |
| Backend Serving API | `v2/web/backend/` | Node.js 20+, TypeScript 5.8, Express 5.1, `hyparquet` | Production-ready; 16 live routes, 79 automated tests |
| Frontend Web App | `v2/web/frontend/` | React 19, TypeScript 5.8, React Router 7, Vite 6 | Production-ready; Standard + Advanced modes, 11 unit tests |
| Visual & Product Docs | `v2/docs/`, `v2/web/UI_Assets/` | Markdown, SVG diagrams, WebP captures | Complete; 10 verified documentation assets |

---

## 3. Domain-Specific Audit Findings

### 3.1 Software Engineering & API Contract
- **Finding SE-01 (Medium — OpenAPI Contract Drift):** `v2/web/backend/openapi.yaml` documented only 14 endpoints, omitting the two live Standard Mode Campaign Planner routes (`/api/planner/day` and `/api/planner/strategies`) implemented in `v2/web/backend/src/app.ts`.
- **Finding SE-02 (Low — Unused Dependency):** `v2/web/backend/package.json` declares `cors` and `@types/cors`, but `app.ts` implements its own strict CORS allowlist middleware directly and never imports `cors`. (Retained lockfile stability; documented for future cleanup.)
- **Finding SE-03 (Low — Web Workspace Scripts):** `v2/web/package.json` contained a placeholder `"test": "echo \"Error: no test specified\" && exit 1"` and no scripts to launch `start-local.js` or build/test backend and frontend.
- **Finding SE-04 (Low — Startup Ergonomics):** `v2/web/start-local.js` spawned `backend/dist/src/server.js` without checking whether the backend had been compiled first, producing a raw `MODULE_NOT_FOUND` crash on a fresh checkout.

### 3.2 Data Engineering & AI / ML Rigor
- **Strengths verified:**
  - Denominator integrity (`avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete`) avoids panel-attrition bias across 5,561 households.
  - Strict midnight-safe feature availability (`v2/features/availability.csv`) prevents intraday leakage.
  - Retrospective ERA5 weather is properly excluded from predictive features due to missing historical as-issued forecast timestamps.
  - Expanding-window CV (5 folds) + 62-day validation + pre-registered 1% tie-break protocol (`v2/config/protocol.json`) frozen in `v2/comparison/selection.json`.
  - All 43 consumer artifacts are cryptographically verified by SHA-256 at API startup (`releaseLoader.ts`), failing closed on tampering or schema drift.
- **Disclosed Limitations (Verified & Preserved):**
  - Final 180-day test window was previously examined in V1 (explicitly disclosed).
  - No UK bank-holiday indicator in the frozen 15-feature set.
  - Global Python environment on this machine does not have `pytest`/`xgboost`/`statsmodels` preinstalled, so Python test suites could not be re-executed here (Node.js backend/frontend suites were fully executed).

### 3.3 Performance
- **Finding PERF-01 (Medium — Uncompressed Large JSON Payloads):** Live benchmarking showed `GET /api/analytics?view=profile` returned **3.65 MB** of uncompressed JSON (`p50: 74.95 ms`, `p95: 112.02 ms`), and Express had no HTTP response compression middleware.
- **Finding PERF-02 (Informational — Frontend Background Assets):** Production Vite build (`dist/assets/`) bundles 6 high-resolution `.webp` background illustrations ranging from 1.48 MB to 2.65 MB each (lazy/theme-selected via CSS, while JS bundles are well code-split: `index.js` 116.56 kB gzip, `Advanced.js` 94.64 kB gzip).

### 3.4 Security & Configuration
- **Strengths verified:** Zero hardcoded secrets, API keys, or dangerous DOM sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`). Strict CORS allowlist, `X-Powered-By` disabled, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, 16 KB JSON body limit, URL length bound, non-root Alpine Docker container with `read_only: true` and `no-new-privileges:true`.
- **Finding SEC-01 (Low — Missing `Permissions-Policy` Header & `.env.example`):** Added `Permissions-Policy: geolocation=(), microphone=(), camera=()` to Express security headers and created safe `.env.example` templates for both backend and frontend.

### 3.5 Documentation & Publication Readiness
- **Finding DOC-01 (Medium — Incorrect Local Launcher Documentation):** `v2/docs/application.md` incorrectly stated that `v2/web/start-local.js` runs `start:analytics`, whereas the script actually launches `DATA_MODE=release` on port 4178 with Vite on port 5178.
- **Finding DOC-02 (Medium — Missing License & Placeholder Copy):** No `LICENSE` file existed at the repository root, and `README.md` contained an unfinished HTML comment / placeholder note for a future YouTube film.

---

## 4. Protected Release Boundary

All **43 artifacts** listed in `v2/docs/consumer_artifact_manifest.json` were intentionally left **100% untouched** to preserve SHA-256 cryptographic integrity and scientific reproducibility.
