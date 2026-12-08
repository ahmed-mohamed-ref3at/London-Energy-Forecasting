# Hindcast London V2 — Frontend Integration Guide

**API Base:** Same-origin `/api/*` (or `http://localhost:4000/api/*` in local dev)\
**Executable OpenAPI Spec:** [openapi.yaml](openapi.yaml)\
**Target Mode:** `DATA_MODE=release` (`release: "a4-final-v2"`, `synthetic: false`)

---

## 1. Universal Conventions

### Standard JSON Envelope (`200 OK`)
All JSON data endpoints (except `GET /api/live` and CSV `GET /api/comparison/export`) return:
```json
{
  "release": "a4-final-v2",
  "synthetic": false,
  "applied_filters": {},
  "data": {}
}
```
Response headers include `X-Release`, `X-Synthetic`, and (on forecast routes) `X-Reveal-State: pre_reveal | post_reveal`.

### Standard Error Body (`400 | 403 | 404 | 413 | 414 | 422 | 500 | 503`)
```json
{
  "code": "INVALID_PARAMETER",
  "message": "Human-readable safe error message.",
  "field": "origin"
}
```
- **`400 UNSUPPORTED_FILTER_COMBINATION`**: Analytics filter-matrix rule violation on `/api/analytics` (e.g., `season + day_type` on `view=weather`). Disable invalid filter pairs in UI controls.
- **`404`**: Valid syntax, but requested `origin`, `target_ts`, `config_id`, or route does not exist.
- **`422`**: Invalid enum, non-midnight/offset timestamp, repeated scalar parameter, out-of-range `h`/`limit`, or tampered/filter-mismatched `cursor` (`INVALID_CURSOR`).
- **`503 RELEASE_UNAVAILABLE`**: Backend failed startup integrity checks or is running in a partial mode. Show an explicit degraded/unavailable state; never fabricate fallback data.

### Critical Timestamp Rule
All recorded timestamps (`origin`, `target_ts`, `hour_start`, `source_ts`) are **timezone-naive recorded meter-clock strings** (`YYYY-MM-DDTHH:MM:SS`, `clock_status: "assumed_gmt"`).
- **NEVER** pass `origin` or `target_ts` through `new Date(ts).toLocaleString()` or append `Z` / timezone offsets when sending query parameters (offset timestamps are rejected with `422 INVALID_TIMESTAMP`).
- Format directly by slicing/parsing string components (`YYYY-MM-DD`, `HH:00`).

---

## 2. Page-by-Page Endpoint Map (7 Approved Areas)

### Page 1 — Overview / Landing
- **`GET /api/health`**: Check `data.status === "ready"` and `synthetic === false`.
- **`GET /api/meta`**:
  - Study title, unit (`kWh per complete home-hour`), `population_note` (participating trial households, not citywide grid), `exposure_note` (V1 test disclosure).
  - `evidence_counts`: source scale (`167,932,474` raw, `167,811,461` valid, `5,561` households), canonical hourly (`19,864` / `19,863` valid), `829` / `827` days, `392` origins, `65,856` primary points, `37,632` local explanations, `67,639` scores.
  - `headline_metrics`: All 7 final test MAEs (4,320h), `xgboost_vs_weekly_mae_reduction_pct` (`30.02%`), and `paired_bootstrap_7d` interval (`[-0.010377, -0.004045]` — label strictly as paired daily MAE difference vs Weekly, NEVER as an hourly forecast uncertainty band).
  - `default_origin` (`2013-02-01T00:00:00`) and `origin_catalog` (`392` origins with `phase` & `fold_id`).
  - `milestones`: Live parsed governance gates (`A2.lock`–`A4.final` Approved; `A5.slice`, `A5.candidate`, `A6` Pending).

### Page 2 — Data Engineering
- **`GET /api/engineering`** (optional `?stage=raw|bronze|silver|gold|weather_enrich|feature_serving`, optional `?target_ts=YYYY-MM-DDTHH:MM:SS`):
  - `stages`: 6-stage pipeline graph with grain, inputs, outputs, rules, scripts, and availability (`verified_in_repo` vs `unavailable_private`).
  - `quality`: Source-audit vs verified-repo quality metrics with explicit grain labels.
  - `silver_quarantine_reasons` + `quarantine_overlap_note` (never sum overlapping anomaly flags as disjoint totals).
  - `construction_illustration`: Explicitly labeled `illustrative: true` educational target calculation example.
  - `unavailable_private_evidence`: Explicit unavailable states for private raw CSVs and private audit logs.
  - `documented_aggregate` (when `target_ts` supplied): Exact `BASE`/`ENRICH` hourly aggregate (including terminal null at `2014-02-28T00:00:00`).
- **`GET /api/features`** (optional `?group=...&feature=...&stage=selected|blocked&cursor=...&limit=...`):
  - Full 18-feature dictionary (15 `selected`, 3 `blocked` weather) joined with `group_availability_summary`, 5-fold `screening_by_fold`, `used_in_finalists`, and `model_dispositions`.

### Page 3 — Energy Analytics (Preserved J3 Real Analytics)
- **`GET /api/analytics?view=<view>&...`**:
  - Identical contract to existing J3 `AnalyticsPage.tsx` across all 11 real views (`profile`, `days`, `coverage`, `coverage_details`, `weather`/`weather_bins`, `assoc`/`weather_assoc`, `recurrence`, `acf`, `heatmap`).
  - Always surface `sparse_cell` (`n_hours < 30`) visually and show `n_hours`/`n_days`/`n_missing` in tooltips.
  - Respect the `400 UNSUPPORTED_FILTER_COMBINATION` filter matrix.

### Page 4 — Forecast Simulator ("London at Midnight")
- **Initial State (`reveal=false`, default):**
  - Single method: `GET /api/forecast?origin=<origin>&method_id=<method>&benchmark_id=<weekly|yesterday|four_week|none>&reveal=false`
  - Multi-method overlay: `GET /api/forecast/compare?origin=<origin>&methods=xgboost,sarimax,ridge,weekly&reveal=false`
  - Returns exact 168h pre-origin `history` (`[origin - 168h, origin)`) and 24 ordered `points` (`h=1..24`).
  - Zero actuals, zero signed error, zero target-day weather/home counts exist in the pre-reveal payload.
  - Note: Any of the 7 primary methods (`arima`, `sarimax`, `ridge`, `xgboost`, `yesterday`, `weekly`, `four_week`) is valid as `method_id`. Optional `config_id` allows viewing experimental controls (e.g., `xgb_cal_reference`).
- **Reveal Action (`reveal=true`):**
  - Trigger a fresh fetch with `reveal=true` ONLY on explicit user reveal action.
  - Backend sends `Cache-Control: private, no-store` and `X-Reveal-State: post_reveal`.
  - `y_pred` values remain byte-identical; response appends `y_true`, `signed_error` (`y_pred - y_true`), `daily_mae`, optional `benchmark_daily_mae`, and `post_reveal_context` (peak hour fields + `daily_summary` + 24-hour `hourly` weather/coverage array).
  - Reset `reveal` back to `false` whenever the user changes `origin`!

### Page 5 — Explainability Lab (Model-Specific XAI)
- **Local Explanation (Trained Models):**
  - `GET /api/xai?scope=local&method_id=<arima|sarimax|ridge|xgboost>&origin=<origin>&h=<1..24>` (optional `phase`, `fold_id`, `config_id`).
  - Strictly blind-safe (identical before and after reveal; zero `y_true`).
  - Render family-specific visual panels:
    - `arima` (`last_innovation`, 1 component `state`): single state revision from last observed 23:00 innovation.
    - `sarimax` (`reference_exog`, 10 components): exogenous deviation waterfall relative to transformed training means.
    - `ridge` (`linear_centered`, 15 components): signed centered linear contributions.
    - `xgboost` (`tree_contrib`, 15 components): TreeSHAP waterfall from booster bias.
  - Advanced details drawer: expose `forecast_key`, `reference`, `reconciliation` (`additive_abs_error`, `prediction_abs_error`, `tolerance`, `scope_max_additive_error`, `artifact_path`, `artifact_sha256`, `plain_language_note`).
  - Handle `data.status === "unavailable"` cleanly (occurs when querying an experimental control `config_id` without published local XAI).
- **Deterministic Benchmark Rule Explanation:**
  - `GET /api/xai?scope=rule&method_id=<yesterday|weekly|four_week>&origin=<origin>&h=<1..24>`
  - Displays exact lag formula and pre-origin historical `inputs` (`source_ts`, `y`).
- **Global Explanation:**
  - `GET /api/xai?scope=global&method_id=<model>&phase=<cv|validation|test>&stat=<stat>&limit=500`
  - Check `data.homogeneous_scale`; **never** plot rows with different `unit` or `stat` (e.g., ARIMA impulse responses vs Ridge coefficients vs mean absolute attributions) on a shared y-axis. Always display `data.scale_note`.

### Page 6 — Model Performance, Comparison & Cases
- **Paginated Comparison Table:**
  - `GET /api/comparison?phase=test&metric=mae&slice=all&limit=100`
  - Use `data.next_cursor` to fetch subsequent pages (`&cursor=<next_cursor>`). Reset `cursor` to `null` immediately whenever any filter changes (reusing a cursor across different filters returns `422 INVALID_CURSOR`).
  - Preserve `null` values for undefined metrics/intervals (display as `—` or `N/A`, never `0`).
  - Always show `data.exposure_note` alongside final test metrics.
- **CSV Export:**
  - Trigger direct download on `GET /api/comparison/export?<exact_active_filters_without_cursor_or_limit>`.
  - Exports ALL matching rows across all pages in exact canonical order with full unrounded precision.
- **Representative Cases:**
  - `GET /api/cases` returns all 5 A4.final test cases (`typical`, `high_error`, `low_error`, `trained_win`, `benchmark_win`) with ready-to-navigate `replay_link` (`origin`, `method_id`, `benchmark_id`, `outcome_selected: true`). Always show `data.retrospective_note`.
- **Experiments & Selection Provenance:**
  - `GET /api/experiments` (filter by `method_id`, `phase`, `role`, `config_id`, `eligible`, paginated with `cursor`/`limit`).
  - Displays all 160 fit records including non-convergent/ineligible fits (`converged: false`, `eligible: false`), frozen `selection_summary`, and persisted `model_bundles` metadata.

### Page 7 — Methodology, Governance & Limitations
- **`GET /api/methods`**:
  - Render protocol version (`2.0`), target definition, `assumed_gmt` clock rationale, weather alignment & blocked predictive-weather rule, F1 cutpoints, train/CV/validation/test chronological windows, XAI tolerances, `selection_rules`, `paired_bootstrap`, live `governance_gates`, `accepted_limitations` (`V1_TEST_EXPOSURE`, `WEATHER_FALLBACK`, `P3-01`, `P3-02`, `P3-03`, `NO_BANK_HOLIDAYS`), and `reproducibility` manifest/bundle digests.
