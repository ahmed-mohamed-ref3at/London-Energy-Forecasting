# Hindcast London

**Historical household electricity analytics, 24-hour forecasting, and explainable model comparison.**

Hindcast London reconstructs what seven forecasting methods would have predicted at midnight for households in the Low Carbon London smart-meter trial. It combines a reproducible evaluation protocol, persisted prediction and explanation artifacts, and a React application for exploring those results.

**Scope.** The target is the average electricity consumed per complete home-hour in the participating panel. The replay covers historical observations. Results do not estimate live or London-wide grid demand.

## What you can explore

| Workspace | Purpose |
| --- | --- |
| Overview | Understand the dataset, household panel, and release scope. |
| Energy Analytics | Explore consumption profiles, recurring patterns, weather associations, coverage, and diagnostics. |
| Forecast Lab | Replay a historical midnight forecast, compare methods, and reveal the next 24 hours of actual observations. |
| Model Performance | Compare trained models and benchmarks across phases, metrics, and evaluation slices. |
| Explainable AI | Inspect global feature summaries, local forecast contributions, and deterministic benchmark rules. |
| Data Engineering | Trace the source-to-serving pipeline, validation checks, and feature availability. |
| Methodology | Review the forecast contract, evaluation windows, provenance, and scientific limitations. |
| Contributors | View project team roles and mentorship. |

## Data and architecture

```mermaid
flowchart TD
  A["Low Carbon London smart-meter readings"] --> B["Bronze ingestion and audit"]
  B --> C["Silver validation and deduplication"]
  C --> D["Hourly Gold and canonical history"]
  D --> E["Issue-time features and eligible origins"]
  D --> F["Historical EDA and coverage"]
  W["ERA5 weather archive"] --> F
  E --> G["Statistical, ML, and benchmark evaluation"]
  G --> H["Predictions, scores, explanations, and bundles"]
  F --> I["Express artifact-serving API"]
  H --> I
  I --> J["React workspaces"]
```

- **Source.** [Low Carbon London smart-meter data](https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d). The canonical hourly table contains 19,864 rows. The project audits duplicates, clock behavior, coverage, and forecasting readiness before evaluation.
- **Target.** `avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete`. An hour with zero complete homes has a null target. The meter clock is timezone-naive and labeled `assumed_gmt` where applicable.
- **Weather.** Realized ERA5 observations enrich retrospective analytics. Predictive features use calendar terms and admissible pre-origin consumption history. See the [weather eligibility report](v2/docs/weather.md).
- **Serving.** The Node.js/Express backend loads and validates release artifacts, including Parquet and CSV tables. The React/TypeScript frontend consumes the API through Vite's local proxy. Historical replay uses persisted outputs and requires zero retraining.

## Trace a result from source to screen

To follow one forecast, open **Forecast Lab**, select XGBoost and the origin **2013-09-01 00:00**. Lead 1 represents midnight on September 1 and lead 24 represents 23:00 that evening. Use the same origin, method, and lead when moving between the screen, API, and prediction files.

| Follow the value | Where to look | What happens there |
| --- | --- | --- |
| 1. Find the observed demand | [Canonical hourly history](Task%202/eda_hourly_history.parquet) | The target for each hour divides the energy from complete homes by the number of those homes. This is the observed value used for scoring. |
| 2. Find the eligible day and inputs | [Feature and origin builder](v2/data_prep/build_features_and_origins.py) → [derived tables](v2/data/derived/) | `origins.csv` lists eligible issue times. `model_rows.parquet` contains model inputs. Lags and previous-day summaries draw on readings already available at issue time. |
| 3. Locate the issued prediction | [ML pipeline](v2/ml/ml_pipeline.py) → [ML prediction ledger](v2/out/ml/predictions.parquet) | Find the selected XGBoost configuration for the origin and lead. Statistical models and benchmarks have their own prediction ledgers under [stat](v2/out/stat/) and [benchmarks](v2/out/benchmarks/). |
| 4. Follow the API request | [Release loader](v2/web/backend/src/releaseLoader.ts) → [API handlers](v2/web/backend/src/app.ts) | Release mode serves the stored forecast via `/api/forecast`. Comparing methods uses `/api/forecast/compare`. |
| 5. Follow the chart | [Frontend API client](v2/web/frontend/src/api/client.ts) → [Forecast Lab page](v2/web/frontend/src/pages/ForecastPage.tsx) | The page requests the selected origin and method. Revealing actuals requests the observed series. Changing the origin resets the reveal. |

**To trace the published 30.02% skill figure**, open the [score ledger](v2/comparison/scores.csv), select the final test phase and overall results, and compare XGBoost with Weekly on the same 4,320 hours. Using the displayed MAEs gives `1 − 0.016501 / 0.023580 ≈ 30.02%`. The [frozen selection](v2/comparison/selection.json) records how the two methods were chosen before this test.

**To trace a weather chart**, start with [the archived weather extract](v2/data/raw_weather/source_extract.zip) and the canonical hourly history. The [enrichment script](v2/data_prep/run_y1_y2_y3.py) produces `energy_weather_hourly.parquet`. The [analytics builder](v2/analytics/build_analytics.py) generates tables such as `weather_bins.csv` and `weather_assoc.csv`. Follow `/api/analytics` through the [analytics query code](v2/web/backend/src/analyticsQuery.ts) to the [Energy Analytics components](v2/web/frontend/src/components/eda/).

## Forecast protocol

Forecasts are issued daily at midnight. For lead `h = 1…24`, the target timestamp is the origin plus `h − 1` hours. Each method scores the same eligible hours and actual values. Completed-day observations enter the replay history after all 24 predictions for that origin are issued.

| Phase | Dates, start inclusive and end exclusive | Origins | Hours |
| --- | --- | ---: | ---: |
| Expanding-window CV, five folds | 2013-02-01 to 2013-07-01 | 150 | 3,600 |
| Validation | 2013-07-01 to 2013-09-01 | 62 | 1,488 |
| Final historical test | 2013-09-01 to 2014-02-28 | 180 | 4,320 |

Configurations were selected using CV. Validation froze the trained leader and benchmark leader separately, with a 1% MAE tolerance and protocol-defined tie-breaks. SARIMAX had the lowest raw validation MAE. XGBoost was selected under the tie-break because its mean CV MAE was lower. The final trained configurations were refitted on July 2012 through August 2013.

**Historical exposure.** The final period was previously examined in V1. Treat the results as historical replay evidence. See the [approved protocol](v2/config/protocol.json), [frozen selection](v2/comparison/selection.json), and [scientific release decisions](v2/docs/scientific_release_decisions.md).

## Final historical results

MAE and RMSE are in kWh per complete home-hour. Skill vs. Weekly is `1 − MAE_method / MAE_weekly`.

| Rank | Method | MAE | RMSE | Skill vs. Weekly |
| ---: | --- | ---: | ---: | ---: |
| 1 | XGBoost | 0.016501 | 0.024626 | +30.02% |
| 2 | SARIMAX | 0.018827 | 0.028612 | +20.16% |
| 3 | Ridge Regression | 0.019305 | 0.027804 | +18.13% |
| 4 | Weekly naive, same hour seven days earlier | 0.023580 | 0.035091 | 0.00% |
| 5 | Yesterday naive, same hour one day earlier | 0.024478 | 0.039530 | −3.81% |
| 6 | Four-week average, same hour over the previous four weeks | 0.027476 | 0.039463 | −16.52% |
| 7 | ARIMA | 0.116570 | 0.149529 | −394.35% |

XGBoost had lower daily MAE than Weekly on 125 of 180 final origins. SARIMAX led at the first two forecast horizons. For signed bias, peak timing, subgroup results, experimental controls, and explanation caveats, see the [scientific findings](v2/docs/findings.md) and [comparison ledger](v2/comparison/scores.csv).

## Run locally

Use Node.js 20 or later and npm. Start from the project root and keep the original repository-relative paths for data and artifacts. The [consumer manifest](v2/docs/consumer_artifact_manifest.json) identifies the files expected by release mode.

**Terminal 1 · Release API**

```powershell
cd v2/web/backend
npm ci
npm run build
npm run start:release
```

**Terminal 2 · React app**, starting from the project root again

```powershell
cd v2/web/frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Check API readiness at [http://localhost:4000/api/health](http://localhost:4000/api/health). If the API runs on a different port, set `VITE_API_PROXY` to its base URL before starting Vite.

| API mode | Entry point | Data |
| --- | --- | --- |
| Release | `npm run start:release` | Validated historical artifacts for replay, analytics, comparisons, and XAI. |
| Analytics | `npm run start:analytics` | Historical analytics. The root web helper `v2/web/start-local.js` launches this mode and Vite. |
| Fixture | `npm start`, with `DATA_MODE` unset | Synthetic data for development and tests. |

If the source checkout contains `v2/web/UI_Assets` while the Vite alias still points to `v2/web/Hindcast_London_UI_Assets`, align the alias in [vite.config.ts](v2/web/frontend/vite.config.ts) with the actual asset directory before rebuilding.

## API and verification

| API area | Endpoints |
| --- | --- |
| Health and provenance | `/api/live`, `/api/health`, `/api/meta`, `/api/methods` |
| Historical analytics | `/api/analytics` |
| Forecast and explanations | `/api/forecast`, `/api/forecast/compare`, `/api/xai` |
| Scores and cases | `/api/comparison`, `/api/comparison/export`, `/api/cases` |
| Engineering and experiments | `/api/engineering`, `/api/features`, `/api/experiments` |

For query parameters and response schemas, see [OpenAPI](v2/web/backend/openapi.yaml).

- In `v2/web/backend`, run `npm test` to build and test the API.
- In `v2/web/frontend`, run `npm run build` and `npm run test:analytics`. Run `npm run test:e2e` with a built backend, release artifacts, and a compatible Chromium browser. The test accepts `CHROME_BIN` and `API_BASE_URL` overrides.
- From the project root, install the pinned [statistical](v2/statistical/requirements.txt) and [ML](v2/ml/requirements.txt) Python dependencies, then run `python -m pytest -v v2/statistical/tests v2/ml/tests`.
- The [operations guide](v2/docs/operation_guide.md) documents notebook execution and cold reload verification of all four model bundles. The delivered final-stage runners depend on existing CV and validation ledgers. A checkout containing only the canonical inputs cannot regenerate the complete development history with those runners.

## Repository map

| Path | Contents |
| --- | --- |
| [scripts/](scripts/) | Raw-data audit, Bronze and Silver ingestion, duplicate and clock checks, cohort handling, hourly Gold and validation. |
| [Task 2/](Task%202/) | Canonical hourly history and feature engineering notebook. |
| [v2/data_prep/](v2/data_prep/) · [v2/data/](v2/data/) | Data preparation entry points, derived Parquet tables, eligible origins, and raw weather archive. |
| [v2/analytics/](v2/analytics/) · [v2/features/](v2/features/) | EDA outputs, feature dictionary, availability rules, and development screening. |
| [v2/statistical/](v2/statistical/) · [v2/ml/](v2/ml/) | Eight notebooks, model pipelines, evaluation contracts, reload tools, and tests. |
| [v2/models/](v2/models/) · [v2/out/](v2/out/) | Persisted pretest model bundles, predictions, fit summaries, metrics, and local/global explanations. |
| [v2/comparison/](v2/comparison/) | Frozen selection, comparable score rows, and representative cases. |
| [v2/web/](v2/web/) | React frontend, Express API, fixture data, and local startup helper. |
| [v2/docs/](v2/docs/) · [v2/legacy/](v2/legacy/) | Scientific findings, operational guidance, governance records, and legacy implementation notes. |

## Contributors

| Contributor | Responsibility |
| --- | --- |
| Ahmed Mohamed Refaat | Team leadership, scientific review, and integration |
| Noura Maher Elamin | Statistical modeling, forecasting benchmarks & frontend |
| Joyce George | Full-stack development |
| Bishoy Ashraf | Machine learning and model comparison |
| Youssef Wael Mahmoud | Data preparation, analytics, and feature engineering |


---

## Project status

**Where this came from.** Team project, five contributors in the commit history; Noura's track was the statistical modelling notebooks under `v2/statistical/`.

**What I checked.** All Python sources compile and all notebooks parse (checked 13 Dec 2026); the React app and the API were not run here, so the interface is unverified.
