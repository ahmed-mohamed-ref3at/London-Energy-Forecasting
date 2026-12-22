# Testing & Verification Report — Hindcast London

**Date:** 2026-12-22
**Runtime:** Windows, Node.js v26.9.0, npm 11.19.1, Python 3.12.10

---

## 1. Automated Test Execution Summary

| Test Suite | Command | Result | Pass / Fail | Duration |
| :--- | :--- | :---: | :---: | ---: |
| **Backend Build + Integration, Integrity & Security Suite** | `cd v2/web/backend && npm test` | **PASS** | **79 / 79** (10 suites) | 65.9 s |
| **Frontend TypeScript Check + Production Build** | `cd v2/web/frontend && npm run build` | **PASS** | 0 TS errors, 197 modules | 8.2 s |
| **Frontend Planner & Chart Scale Unit Tests** | `cd v2/web/frontend && node --test tests/planner-logic.test.mjs tests/model-performance-scale.test.mjs` | **PASS** | **11 / 11** | 1.9 s |
| **Live Release API Benchmark + Gzip & Header Verification** | Custom Node.js probe against `DATA_MODE=release` | **PASS** | **9 / 9** endpoints HTTP 200; gzip & `Permissions-Policy` verified | 31.0 s |
| **Frontend Headless Browser Filter & E2E Tests** | `tests/analytics-filter-state.test.mjs`, `tests/functional-release.test.mjs` | **BLOCKED (Sandbox)** | Not completed in sandbox | — |
| **Python Statistical & ML Pytest Suites** | `python -m pytest -v v2/statistical/tests v2/ml/tests` | **BLOCKED (Env)** | Not executed in global Python | — |

---

## 2. Detailed Verified Coverage

### Backend (`v2/web/backend` — 79/79 Passed)
- **43-Artifact SHA-256 Verification:** Verified all 43 artifacts in `v2/docs/consumer_artifact_manifest.json` load cleanly with `synthetic: false`, `release: "a4-final-v2"`.
- **Fail-Closed Negative Fixtures:** Verified HTTP `503` fail-closed behavior on tampered SHA-256 digest, synthetic manifest, path traversal, missing artifact, non-midnight origin, and corrupt case date.
- **Reveal Boundary & XAI Reconciliation:** Verified strict pre-reveal blindness on `/api/planner/day` and `/api/forecast?reveal=false`, exact post-reveal actuals overlay, and additive TreeSHAP/linear XAI reconciliation across all 37,632 local XAI keys.
- **180-Day Strategy Comparison:** Verified `/api/planner/strategies` across all 5 strategies and durations 1–4.
- **Security & Input Validation:** Verified CORS allowlist, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-Powered-By` removal, cursor pagination, and repeated-scalar rejection.

### Frontend (`v2/web/frontend` — 11/11 Unit Tests + Build Passed)
- Multi-hour window optimization, midnight (`00:00`) and `24:00` boundaries, earliest-start tie-breaking.
- End-exclusive peak inclusion (`selectedStart <= actualPeak < selectedStart + duration`) and demand coverage math.
- Historical 30-day peak percentile (`strict '<'`, excluding target/future days, hiding when `< 7` complete days).
- Option C XAI signed contribution aggregation, reconciliation, and fallback handling.
- Diverging linear scales for negative `R²` and signed `Bias` in Model Performance charts.

---

## 3. Documented Environment Limitations

1. **Headless Browser Tests (`analytics-filter-state.test.mjs`, `functional-release.test.mjs`):** Spawning a local Chromium/Edge executable hangs inside the restricted Windows execution sandbox. Run these locally outside the sandbox with `CHROME_BIN` set to a local Chrome/Edge binary.
2. **Python Pytest Suites (`v2/data_prep/tests`, `v2/statistical/tests`, `v2/ml/tests`):** Global Python 3.12 on this machine contains only `pip` (no `pytest`, `pandas`, `xgboost`, or `statsmodels` installed). To execute Python tests locally, create a virtual environment and install `v2/statistical/requirements.txt` and `v2/ml/requirements.txt`, then run `python -m pytest -v v2/statistical/tests v2/ml/tests`.
