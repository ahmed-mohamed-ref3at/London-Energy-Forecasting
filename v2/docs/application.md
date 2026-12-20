[Hindcast London](../../README.md) / [Documentation](README.md)

# How the application serves a replay

[Campaign Planner](https://london-energy-forecasting.duckdns.org/) and [Advanced Mode](https://london-energy-forecasting.duckdns.org/advanced) use the same historical evidence. Offline Python workflows produce the forecasts. At request time, Express looks up stored results and the interface turns them into a decision a person can review.

![Architecture from the London trial and offline model evaluation through the release manifest to Express, React and the human decision](assets/system.svg)

## Trace one prediction

Follow **10 February 2014, 19:00** from the [product tour](planner.md). Keep the midnight origin, method, configuration and lead together throughout the trace.

| Step | Evidence | What to look for |
| --- | --- | --- |
| Identify the hour | [Origins](../data/derived/origins.csv) and [model rows](../data/derived/model_rows.parquet) | `origin=2014-02-10T00:00:00`, `h=20`. Lead 1 starts at midnight. |
| Find the saved forecast | [ML pipeline](../ml/ml_pipeline.py) and [prediction table](../out/ml/predictions.parquet) | Primary XGBoost configuration `xgb_cal_int_lag_hist_default`. The planner displays 0.779 kWh per complete home-hour. |
| Load the release | [Manifest](consumer_artifact_manifest.json) and [release loader](../web/backend/src/releaseLoader.ts) | The API verifies file digests, checks release consistency and indexes the results in memory. It does not fit models on request. |
| Plan without actuals | [Planner service](../web/backend/src/plannerService.ts) and [planner logic](../web/frontend/src/plan.ts) | `GET /api/planner/day` supplies predictions, earlier demand and local contributions. The suggested interval includes leads 20 and 21. The future observed series and errors stay out of the planning response. |
| Reveal | [Request handlers](../web/backend/src/app.ts) and [canonical history](../../Task%202/eda_hourly_history.parquet) | The forecast request with `reveal=true` returns the matching observations. At 19:00 the displayed actual is 0.782. The chart now overlays both series. |
| Review | [Performance view](../web/frontend/src/PerformanceView.tsx) | A personal decision stays in browser storage. The shared strategy comparison uses the fixed 180-day period independently of this log. |

**Advanced trace.** In Forecast Lab, select XGBoost and 1 September 2013 at midnight. Follow the [frontend client](../web/frontend/src/api/client.ts) to the [forecast page](../web/frontend/src/pages/ForecastPage.tsx). Compare the same leads in the [statistical](../out/stat/predictions.parquet) and [benchmark](../out/benchmarks/predictions.parquet) tables. Changing the origin resets the reveal. Actuals are withheld for the exercise and remain independently available for historical research.

## API guide

The [OpenAPI document](../web/backend/openapi.yaml) and [integration guide](../web/backend/FRONTEND_INTEGRATION_GUIDE.md) cover the earlier 14 routes. The later Standard Mode additions are documented separately here and in the [planner integration tests](../web/backend/tests/planner.test.ts).

| Purpose | Read-only paths under `/api` |
| --- | --- |
| Standard Mode, release only | `/planner/day` for pre-reveal context and `/planner/strategies` for shared timing comparisons |
| Readiness and provenance | `/live`, `/health`, `/meta`, `/methods` |
| Forecast Lab and XAI | `/forecast`, `/forecast/compare`, `/xai` |
| Historical analytics | `/analytics` |
| Model scores and export | `/comparison`, `/comparison/export`, `/cases` |
| Engineering evidence | `/engineering`, `/features`, `/experiments` |

## Running the release

Use the [two-terminal setup](../../README.md#run-locally) from a full checkout. Node.js 20+ and npm are required. The backend and frontend have separate lockfiles. The frontend's [Vite configuration](../web/frontend/vite.config.ts) points to [UI_Assets](../web/UI_Assets/) and proxies API calls to port 4000 by default.

| Backend command after compilation | Data mode and use |
| --- | --- |
| `npm run start:release` | The deployed product's historical data mode. Confirm `a4-final-v2`, `synthetic: false` and the [43-file manifest](consumer_artifact_manifest.json). |
| `npm run start:analytics` | Historical analytics only. The [web helper](../web/start-local.js) starts this mode with Vite. |
| `npm start` with `DATA_MODE` unset | Synthetic fixtures for development. Unsuitable for demonstrating historical results. |

If readiness fails, check the [backend runbook](../web/backend/RUNBOOK.md) for paths, line endings, allowed origins and ports. Release validation checks exact binary hashes and registered text encodings. A digest failure should be resolved against the original release files.

## Testing and deployment evidence

The public [HTTPS deployment](https://london-energy-forecasting.duckdns.org/) exposes the planner and the technical workspaces. The frontend production build type-checks TypeScript and bundles with Vite. The backend compiles TypeScript and loads the release at startup. The runbook includes optional container packaging. It does not establish the hosting topology of the public site.

The [backend validation report](../web/backend/VALIDATION_REPORT.md) and [frontend validation report](../web/frontend/FUNCTIONAL_VALIDATION_REPORT.md) describe an earlier integration milestone. For later campaign coverage, see [planner API tests](../web/backend/tests/planner.test.ts), [timing logic tests](../web/frontend/tests/planner-logic.test.mjs) and [browser regression scenarios](../web/frontend/tests/functional-release.test.mjs). The following commands are reference instructions.

| Directory | Verification commands |
| --- | --- |
| [Backend](../web/backend/package.json) | `npm test` compiles and runs Node tests. |
| [Frontend](../web/frontend/package.json) | `npm run build` checks types and bundles. `npm run test:unit` covers planner logic, model chart scales and analytics filters. `npm run test:analytics` runs the analytics subset. |
| Frontend, with compiled backend and release files | `npm run test:e2e` requires compatible Chromium. `CHROME_BIN` selects the browser and `API_BASE_URL` can point to a running release API. |
| Repository root | Use the pinned [statistical](../statistical/requirements.txt) and [ML](../ml/requirements.txt) environments and `python -m pytest -v v2/statistical/tests v2/ml/tests`. See the [operations guide](operation_guide.md) for notebook execution and cold reload. |

Historical integrity checks and browser regression coverage cannot establish real-world campaign outcomes. The replay has no live meter feed or campaign delivery service.
