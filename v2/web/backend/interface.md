# Hindcast London V2 — Backend API Interface (`API`)

**Owner:** Joyce (`joyce/web`)  
**Current Milestone:** `J3` Step 1 (Real `Y3`/`Y4` analytical tables & methodology wiring alongside preserved `J2.fixture` contract)  
**Authoritative References:** [Master Project Plan](../../docs/guides/00_Master_Project_Plan.md) · [Joyce Execution Guide](../../docs/guides/02_Joyce_Execution_Guide.md) · [Draft Scientific Protocol](../../config/protocol.json) · [Analytics Reference](../../analytics/README.md) · [Weather Documentation](../../docs/weather.md) · [Synthetic Product Fixture](../fixtures/product.json)

---

## 1. Runtime Stack, Structure & Commands

* **Runtime & Framework:** Node.js (`>=20`, tested on `v24.14.0`), Express 5, TypeScript 5 (`NodeNext` ESM), `hyparquet` (pure-JS Parquet reader for `days.parquet`).
* **Dependency Manifest & Lockfile:** `v2/web/backend/package.json` and `v2/web/backend/package-lock.json`.
* **Directory Layout:**
  ```text
  v2/web/backend/
  ├── interface.md             # This API contract
  ├── package.json             # Dependencies and scripts
  ├── package-lock.json        # Locked dependency versions
  ├── tsconfig.json            # Strict TypeScript compiler configuration
  ├── src/
  │   ├── types.ts             # Canonical PRED, LOCAL, GLOBAL, SCO, CAS & envelope types
  │   ├── loader.ts            # Fixture/release loader & synthetic-in-release guard
  │   ├── analyticsLoader.ts   # Real Y3/Y4 CSV + Parquet (`days.parquet`) loader & metadata builder
  │   ├── analyticsQuery.ts    # Youssef filter-matrix validator (400), IQR summary & sparse-cell flags
  │   ├── validators.ts        # rt timestamp, horizon, boolean, and enum validators
  │   ├── csv.ts               # Exact SCO CSV serializer (UTF-8, unrounded, header-only empty)
  │   ├── app.ts               # Express route handlers and centralized error mapping
  │   └── server.ts            # HTTP server entrypoint (fixture | analytics | release)
  └── tests/
      ├── api.test.ts          # J2.fixture contract, reveal-boundary, CSV export & regression tests (53)
      └── analytics.test.ts    # J3 real Y3/Y4 analytics, filter-matrix, sparse-cell & isolation tests (6)
  ```

### Build, Test & Run Commands
```powershell
cd v2/web/backend
npm ci
npm run build            # Compiles TypeScript into dist/
npm test                 # Builds and runs all node:test suites (fixture + real analytics)
npm start                # Starts fixture-backed server on http://localhost:4000 (DATA_MODE=fixture)
npm run start:analytics  # Starts real Y3/Y4 analytics server on http://localhost:4000 (DATA_MODE=analytics)
```

### Environment Variables & Fixture vs. Release Separation
| Variable | Default | Behavior |
| --- | --- | --- |
| `DATA_MODE` | `fixture` | `fixture` loads synthetic `FIX` (`synthetic: true`). `analytics` loads Youssef's genuine `Y3`/`Y4` tables (`synthetic: false`) for `GET /api/health`, `/api/meta`, `/api/methods`, `/api/analytics`, and returns `503 RELEASE_UNAVAILABLE` on forecast/model endpoints. `release` **refuses** any payload with `synthetic: true` and returns `503 RELEASE_UNAVAILABLE`. |
| `DATA_PATH` | `../fixtures/product.json` | Path to the JSON fixture (`fixture`) or authentic serving dataset (`release`). |
| `ANALYTICS_DIR` | `../../analytics` | Directory containing Youssef's 6 `Y4` analytical files (`profiles.csv`, `coverage.csv`, `weather_bins.csv`, `weather_assoc.csv`, `recurrence.csv`, `days.parquet`) when `DATA_MODE=analytics`. |
| `PROTOCOL_PATH` | `../../config/protocol.json` | Path to the scientific protocol JSON. |
| `PORT` | `4000` | HTTP port. |

---

## 2. Shared Conventions, Reveal Policy & Error Mapping

* **Encoding:** JSON (`application/json`) for all endpoints except `GET /api/comparison/export` (`text/csv; charset=utf-8`).
* **Timestamps (`rt`):** All recorded timestamps use timezone-naive ISO format `YYYY-MM-DDTHH:MM:SS` with **no** `Z` or UTC offset. Requests with timezone offsets on `origin` return `422 INVALID_TIMESTAMP`.
* **Success Envelope:**
  ```json
  {
    "release": "synthetic-j1-fixture-v1",
    "synthetic": true,
    "applied_filters": {},
    "data": {}
  }
  ```
* **Error Body:**
  ```json
  {
    "code": "INVALID_PARAMETER",
    "message": "Human-readable explanation.",
    "field": "origin"
  }
  ```
* **HTTP Status Code Mapping:**
  * `200 OK`: Successful payload **or** valid empty filter slice (`data.status = "empty"`, `data.rows = []`, explicit `data.reason`; header-only CSV for `/api/comparison/export`).
  * `400 Bad Request`: Unsupported analytical filter combinations in `DATA_MODE=analytics` (`UNSUPPORTED_FILTER_COMBINATION`, enforcing the exact `v2/analytics/README.md` filter matrix) or malformed `date_from`/`date_to`.
  * `422 Unprocessable Entity`: Malformed/missing required parameters, invalid enums, offset timestamps, `h` outside `1..24`, non-boolean `reveal`, or unsupported analytical filter combinations in `DATA_MODE=fixture`.
  * `404 Not Found`: Syntactically valid `origin`, `method_id`, `benchmark_id`, or route not present in the loaded dataset.
  * `503 Service Unavailable`: Release unavailable (missing analytical/release files, parse/integrity error, `synthetic: true` rejected in `DATA_MODE=release`, or forecast/model routes queried in `DATA_MODE=analytics`).
* **Backend-Enforced Reveal Policy:** On `GET /api/forecast` when `reveal=false` (the default), the server constructs each point with **only** `{ target_ts, h, y_pred, benchmark_pred? }` and strictly omits `y_true`, `signed_error`, `daily_mae`, `benchmark_daily_mae`, `post_reveal_context`, target-day realized weather, and target-day home counts. Toggling `reveal=true` keeps `y_pred` unchanged and appends revealed outcomes.

---

## 3. Operations & Concrete Examples

### 3.1 `GET /api/health`
Readiness and release-mode check. No parameters. Returns `200` when ready or `503 RELEASE_UNAVAILABLE` when unavailable.

**Example (`200`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {},
  "data": {
    "status": "ready",
    "mode": "fixture",
    "release": "synthetic-j1-fixture-v1",
    "synthetic": true
  }
}
```

---

### 3.2 `GET /api/meta`
Returns study framing, unit, trial evidence counts, clock/weather status, exposure warning, model/benchmark IDs, sources, and `available_origins`. No parameters.

**Example (`200`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {},
  "data": {
    "header_label": "Historical London trial · Nov 2011–Feb 2014",
    "target": "avg_kwh_per_complete_home",
    "unit": "kWh per complete home-hour",
    "protocol_version": "2.0-draft.2",
    "available_origins": ["2013-09-01T00:00:00"]
  }
}
```

---

### 3.3 `GET /api/methods`
Returns target definition, clock rationale (`assumed_gmt`), weather attribution & blocked predictive-weather policy, evaluation windows (`train`, `cv_windows`, `validation_window`, `test_window`), XAI tolerances, exposure note, and source links. No parameters.

**Example (`200`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {},
  "data": {
    "target": "avg_kwh_per_complete_home",
    "unit": "kWh per complete home-hour",
    "exposure_note": "The final historical test period was previously exposed in V1. It is not a genuinely unseen test set.",
    "windows": {
      "train_start": "2012-07-01T00:00:00",
      "validation_window": ["2013-07-01T00:00:00", "2013-09-01T00:00:00"],
      "test_window": ["2013-09-01T00:00:00", "2014-02-28T00:00:00"]
    }
  }
}
```

---

### 3.4 `GET /api/analytics`
Serves descriptive analytical rows with support counts, units, sparse-cell flags (`sparse_cell: n_hours < 30`), and quantile summaries (`median`, `q25`, `q75`, `iqr = q75 - q25`, `n_hours`, `n_days`, `n_missing`).

* **Parameters:**
  * `view` *(required)*: `profile | days | coverage | coverage_details | weather | weather_bins | assoc | weather_assoc | recurrence | acf | heatmap` *(plus `enriched | availability` in `DATA_MODE=fixture`)*
  * Optional filters: `period`, `season` (`DJF|MAM|JJA|SON|all`), `day_type` (`weekday|weekend|all`), `weekday`, `hour_bin`, `time_band` (`overnight|morning|afternoon|evening|late|all`), `field` (`wx_temp_c|wx_apparent_c|wx_rh_pct|wx_wind_ms|wx_precip_mm`), `adjustment` (`raw|calendar_residual`), `count_band`, `lag_hours` (`24|168` on `recurrence`; `0..336` on `acf`), `series` (`raw|diff24` on `acf`), `measure`, `bin`, `stat`, `date_from` (`YYYY-MM-DD`), `date_to` (`YYYY-MM-DD`).
* **Real Analytics Filter Matrix (`DATA_MODE=analytics`, per `v2/analytics/README.md`):**
  * `profile`: Named periods (`all|train|cv|validation|test`) support `season × day_type × hour_bin` OR `weekday × hour_bin`. Years (`YYYY`) support `day_type` OR `hour_bin` (not both). Months (`YYYY-MM`) support `day_type` only. `measure=evening_minus_overnight` requires `hour_bin=all`. Unsupported combinations return `400 UNSUPPORTED_FILTER_COMBINATION`.
  * `days`: Supports `period` and `date_from`/`date_to` only; preserves `null` on incomplete boundary days (`2011-11-23` [15h], `2014-02-28` [0h]).
  * `coverage`: Supports `period`, `count_band` (`all|Q1|Q2|Q3|Q4|missing`), `stat` only.
  * `coverage_details`: Supports `period` (`all`, named splits, `YYYY`, `YYYY-MM`) only; disambiguates reporting homes, complete homes, missing half-hour readings in span, and terminal boundary nulls.
  * `weather` / `weather_bins` & `assoc` / `weather_assoc`: Named periods only; supports `season × time_band`, `day_type × time_band`, or (for `period ∈ {all, train}` only) `day_type × hour_bin`. Rejects simultaneous `season × day_type`, `time_band × hour_bin`, `season × hour_bin`, or `hour_bin` on `cv`/`validation`/`test` with `400 UNSUPPORTED_FILTER_COMBINATION`.
  * `recurrence`: Named periods only × `season` × `day_type` × `lag_hours` (`24|168`) × `measure` (`level_pair|lag_difference`). Rejects yearly/monthly periods with `400 UNSUPPORTED_FILTER_COMBINATION`.
  * `acf`: Contiguous named periods only (`all|train|cv|validation|test`) × `series` (`raw|diff24`) × `lag_hours` (`0..336`). Rejects `season`, `day_type`, or monthly/yearly periods with `400 UNSUPPORTED_FILTER_COMBINATION` because correlograms require continuous hourly grids.
  * `heatmap`: Named periods only (`all|train|cv|validation|test`) × `season` (`all|DJF|MAM|JJA|SON`) × `weekday` × `hour_bin`, serving exact `7 × 24` weekday-by-hour quantiles and support counts.

**Example (`GET /api/analytics?view=weather&field=wx_temp_c&adjustment=calendar_residual`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {
    "view": "weather",
    "field": "wx_temp_c",
    "adjustment": "calendar_residual"
  },
  "data": {
    "view": "weather",
    "status": "ok",
    "rows": [
      {
        "view": "weather_bins",
        "period": "all",
        "season": "DJF",
        "time_band": "evening",
        "field": "wx_temp_c",
        "bin": "[5,10)",
        "adjustment": "calendar_residual",
        "stat": "median",
        "value": 0.04,
        "n_hours": 240,
        "n_days": 60,
        "n_missing": 0,
        "unit": "kWh per complete home-hour"
      }
    ]
  }
}
```

---

### 3.5 `GET /api/forecast`
Replays a 24-hour forecast issued at midnight `origin` with server-enforced reveal separation.

* **Parameters:**
  * `origin` *(required, `rt`)*: e.g. `2013-09-01T00:00:00`
  * `method_id` *(required)*: `arima | sarimax | ridge | xgboost`
  * `benchmark_id` *(optional)*: `yesterday | weekly | four_week | none`
  * `reveal` *(optional, bool, default `false`)*: `true | false`

**Example (`GET /api/forecast?origin=2013-09-01T00:00:00&method_id=ridge&benchmark_id=weekly&reveal=false`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {
    "origin": "2013-09-01T00:00:00",
    "method_id": "ridge",
    "benchmark_id": "weekly",
    "reveal": false
  },
  "data": {
    "origin": "2013-09-01T00:00:00",
    "method_id": "ridge",
    "config_id": "cal_hist_v1",
    "fit_id": "ridge_aug_syn",
    "phase": "test",
    "fold_id": "none",
    "benchmark_id": "weekly",
    "unit": "kWh per complete home-hour",
    "revealed": false,
    "history": [
      { "target_ts": "2013-08-31T23:00:00", "y": 0.34 }
    ],
    "points": [
      { "target_ts": "2013-09-01T00:00:00", "h": 1, "y_pred": 0.28, "benchmark_pred": 0.30 }
    ]
  }
}
```
*(All 24 horizons `h=1..24` are returned. Setting `reveal=true` keeps `y_pred` identical and adds `y_true`, `signed_error`, `daily_mae`, `benchmark_daily_mae`, and `post_reveal_context`.)*

---

### 3.6 `GET /api/xai`
Serves local (per forecast key `K`) or global (per fit/scope) explanations.

* **Parameters:**
  * `scope` *(required)*: `local | global`
  * When `scope=local`: `method_id` *(required)*, `origin` *(required, `rt`)*, `h` *(required, int `1..24`)*, `phase` *(optional, default `test`)*, `fold_id` *(optional, default `none`)*. Returns `404` if the prediction key does not exist, or `200` with `status: "unavailable"` if no local explanation is published for that hour.
  * When `scope=global`: optional `method_id`, `phase`, `fold_id`, `fit_id`, `group`, `stat`, `h_or_all`, `day_type`.

**Example (`GET /api/xai?scope=local&method_id=ridge&origin=2013-09-01T00:00:00&h=20`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {
    "scope": "local",
    "method_id": "ridge",
    "phase": "test",
    "fold_id": "none",
    "origin": "2013-09-01T00:00:00",
    "h": 20
  },
  "data": {
    "scope": "local",
    "status": "ok",
    "forecast_key": {
      "method_id": "ridge",
      "config_id": "cal_hist_v1",
      "fit_id": "ridge_aug_syn",
      "phase": "test",
      "fold_id": "none",
      "origin": "2013-09-01T00:00:00",
      "target_ts": "2013-09-01T19:00:00",
      "h": 20
    },
    "explanation_method": "linear_centered",
    "base": 0.5,
    "point": 0.62,
    "unit": "kWh per complete home-hour",
    "reference": "Train-centered transformed feature mean via persisted scaler",
    "components": [
      { "component": "calendar_block", "group": "calendar", "contribution": 0.08, "source_ts": null, "source_utc": null },
      { "component": "lag_block", "group": "lag", "contribution": 0.06, "source_ts": "2013-08-25T19:00:00", "source_utc": "2013-08-25T19:00:00Z" },
      { "component": "history_block", "group": "history", "contribution": -0.02, "source_ts": "2013-08-31T23:00:00", "source_utc": "2013-08-31T23:00:00Z" }
    ]
  }
}
```

---

### 3.7 `GET /api/comparison`
Returns filtered `SCO` comparison rows with support counts and paired bootstrap intervals where applicable.

* **Optional Parameters:** `phase`, `fold_id`, `methods` (comma-separated list of model/benchmark IDs), `role`, `metric`, `slice`, `slice_value`, `ref_id`.

**Example (`GET /api/comparison?phase=test&methods=ridge,xgboost&metric=mae`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {
    "phase": "test",
    "methods": ["ridge", "xgboost"],
    "metric": "mae"
  },
  "data": {
    "status": "ok",
    "rows": [
      {
        "phase": "test",
        "fold_id": "none",
        "method_id": "ridge",
        "config_id": "cal_hist_v1",
        "role": "finalist",
        "ref_id": "none",
        "slice": "all",
        "slice_value": "all",
        "metric": "mae",
        "value": 0.023,
        "n_days": 180,
        "n_hours": 4320,
        "interval_low": null,
        "interval_high": null,
        "unit": "kWh per complete home-hour"
      }
    ]
  }
}
```

---

### 3.8 `GET /api/comparison/export`
Exports the exact same filtered `SCO` rows as `GET /api/comparison` in UTF-8 CSV with unrounded full precision and header-only output on valid empty slices.

* **Parameters:** Identical to `GET /api/comparison`.
* **Headers:** `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="hindcast-london-comparison.csv"`.

**Example (`GET /api/comparison/export?phase=validation&metric=mae` — valid empty slice):**
```csv
phase,fold_id,method_id,config_id,role,ref_id,slice,slice_value,metric,value,n_days,n_hours,interval_low,interval_high,unit
```

---

### 3.9 `GET /api/cases`
Returns representative `CAS` rows with deterministic replay links (`outcome_selected: true`).

* **Optional Parameters:** `phase`, `method_id`, `ref_id`, `reason` (`typical | high_error | trained_win | benchmark_win | low_error`).

**Example (`GET /api/cases?phase=test&reason=typical`):**
```json
{
  "release": "synthetic-j1-fixture-v1",
  "synthetic": true,
  "applied_filters": {
    "phase": "test",
    "reason": "typical"
  },
  "data": {
    "status": "ok",
    "rows": [
      {
        "date": "2013-09-01",
        "method_id": "ridge",
        "ref_id": "weekly",
        "phase": "test",
        "reason": "typical",
        "day_mae": 0.011666666666666665,
        "ref_mae": 0.017916666666666674,
        "n_hours": 24,
        "replay_link": {
          "origin": "2013-09-01T00:00:00",
          "method_id": "ridge",
          "benchmark_id": "weekly",
          "outcome_selected": true
        }
      }
    ]
  }
}
```
