# Joyce | Execution guide

**Hindcast London · Joyce · `joyce/web`**

Deliver the React product and backend that connect genuine historical analytics, forecasts, comparisons and explanations. [Master plan](00_Master_Project_Plan.md)

**Contents**  
[Starting assets and ownership](#part-1) · [Website and integration specification](#part-2) · [Scientific labels and dates](#part-3) · [Required task instructions](#part-4) · [Delivery checkpoints](#part-5) · [Named handovers](#part-6) · [Input and output contracts](#part-7) · [Completion checklist](#part-8)

<a id="part-1"></a>


## Starting assets and ownership

Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**First action.** Sketch five sections at desktop/mobile widths. Agree field names, filters and points with producers. Assemble all four local/global types, signed contributions, a missing-weather example and both reveal states.

**A1 status.** Ahmed reports that `E:\Hindcast-London-collab` matches the inspected baseline, that the canonical 18-column input matches the preserved Windows original byte for byte and that `ahmed/integration` and the initial guide copies are in place. Use the amended revision in `v2/docs/guides/`. Ahmed coordinates remaining access and A1 acceptance.


| Owner | Branch | Exclusive write areas; paths relative to repository root |
| --- | --- | --- |
| Ahmed Refaat | ahmed/integration | main integration, README.md, .gitignore, v2/config/, v2/docs/{assets.md,acceptance.md}, v2/docs/guides/, v2/legacy/ and admission of legacy evidence. Member guide corrections coordinated with its named owner. |
| Joyce | joyce/web | v2/web/, v2/release/. All application code, tests, access to production data, deployment and any optional demo video. |
| Noura | noura/statistical-modeling | v2/statistical/, v2/out/stat/, v2/out/benchmarks/, v2/models/arima/, v2/models/sarimax/. |
| Bishoy | bishoy/ml-modeling | v2/ml/, v2/out/ml/, v2/comparison/, v2/models/ridge/, v2/models/xgboost/, v2/docs/findings.md. |
| Youssef | youssef/data-preparation | v2/data_prep/, v2/data/, v2/features/, v2/analytics/, v2/docs/weather.md. Baseline legacy data read-only. |


A task is accepted after the owner tests it, its consumer can read it at the contracted path, and Ahmed approves the PR to main. If a blocker occurs, identify the failing record or dependency, preserve the evidence, agree the smallest valid correction with the consumer and retest. Use the explicit weather fallback where needed. Change a scientific definition or interface only in a reviewed contract PR with producers and consumers before regenerating affected results. Ahmed can help with difficult non-web technical issues; owners retain responsibility for implementation and corrections. Joyce owns all website changes.

**Pre-merge access.** Use the existing GitHub PR for the tested commit, input version, output paths, test evidence and named consumer acknowledgment. A reviewer checks the PR head or matching Git blob before merge and runs the relevant key, unit, version or cold-load test. If size or access restrictions prevent committing an artifact, the owner privately provides the matching bytes to authorized reviewers at the contracted restore path. Identify its version in the PR and ASSETS. A changed commit or artifact requires renewed checks for the affected outputs. Ahmed merges after acknowledgment. Keep the accepted version retrievable.

**Shared changes.** The owner proposes any incompatible field change before producing data. Ahmed and the relevant model/data/web owners approve its semantics. Update PROTOCOL and the master schema, each affected guide, producer writers and consumer readers/tests, synthetic fixtures, public API/export mapping and release version as applicable. Review paired PR heads together when one needs another, merge in dependency order (or use backward-compatible readers first), and never mix incompatible snapshots. Re-run the affected numerical fixture and real-day slice. On a merge conflict the producer synchronizes with main, resolves with the affected file owner and repeats consumer tests on the new head. Ahmed is sole merger. Joyce corrects web implementation; other members correct their own outputs.


| Existing asset or evidence | Action / destination | Minimum distribution |
| --- | --- | --- |
| Existing remote 16 files under scripts/ plus requirements.txt | Same paths on Git. Verify local file versions against blob IDs before considering any updates. | Ahmed custodian; Youssef reads 09/14/15; both modelers and Joyce need only lineage notes. |
| Remote Task 1/Notebook and  hourly history parquet file/01_historical_time_series_eda.ipynb (25 cells) and adjacent part-00000-cc27d2b9-c47c-428f-bcfd-3f53458990d4-c000.snappy.parquet; Task 1/output from notebook/eda_hourly_history.parquet and gold/ aliases | Retain current paths; Task 1 notebook’s working dir must contain the exact snappy basename. | Youssef; Ahmed. Joyce receives aggregate tables/captions. |
| Remote Task 2/Feature Engineering and Data Spliting.ipynb (29 cells); Task 2/eda_hourly_history.parquet, Task 2/eda_hourly_history_features.parquet and Task 2/data/ml/task2/{train_prepared.parquet,validation_prepared.parquet,test_prepared.parquet,preprocessing_bundle.joblib} | Same paths; validated 18-column input for all V2 data work. Retain the 24-column variant, old splits and fitted preprocessor as historical lineage only. V2 learned preprocessing is fitted within each approved fit window. | Youssef and both modelers get notebook/input via clone. Joyce needs schema and real aggregate samples. |
| Historical Task 3 notebooks and helpers. Review names include `Task_3_Final_Merged (1).ipynb`, `Task_3_ML_London_Energy_Forecasting_updated(3).ipynb`, `Task_3_Final.ipynb` and `task3_helpers(3).py`. The merged report’s c07 writes `task3_core.py`. `task3_helpers.py` is also covered by this rule. | Reference on request. Historical versions and helper compatibility remain distinct. The reserved Task 3 folders can stay empty. | Optional for either modeler. Ahmed has no retrieval, inspection, validation, packaging, migration or distribution duty for these assets. |
| Review files 01_historical_time_series_eda_40_pages.pdf and 02_household_statistical_eda.pdf; working household-level EDA notebook supplied by Ahmed | Keep the PDF exports as v2/legacy/eda/01_historical_time_series_eda_40_pages.pdf and v2/legacy/eda/02_household_statistical_eda.pdf. Restore the household notebook with its dependencies below v2/legacy/eda/household/ using the original basename and relative layout recorded in LEGACY. | Youssef, Ahmed. No need to reconstruct an executed notebook from its PDF. |
| London_Energy_Forecasting_Task_2.pdf, London_Energy_Forecasting_Task_3_Technical_Report.pdf, London_Energy_Forecasting_Senior_ML_Review.pdf, london_energy_forecasting_scripts_review_and_cleanup_safety_assessment.md | Proposed v2/legacy/reports/<same filename> for cleared small documents; otherwise document authorized access in ASSETS. | Ahmed and relevant scientific owners. Joyce reads the sources/limits used in Methods. |
| raw_audit_batched.csv and household_coverage_diagnostics.csv (provided), Tariffs.xlsx | Restore raw_audit_batched.csv to reports/raw_audit_batched.csv. Provide authorized household_coverage_diagnostics.csv as v2/legacy/private/household_coverage_diagnostics.csv. Keep Tariffs.xlsx with Ahmed as historical context. | Youssef/Ahmed; modelers only receive aggregate validation or count strata. |
| Raw half-hour files, Bronze/Silver, quarantine, duplicate buckets, per-file markers, frozen cohort, Gold partials/validation, household-day products | Keep at current local data/ and reports/ paths confirmed for the specific dependency. No bulk Git upload. If a necessary legacy subset is shared privately, preserve relative paths in the archive. | Ahmed retains. Youssef needs existing aggregate derivative and summaries; raw households are unnecessary for the other four. |
| Historical fitted models, preprocessing and state, predictions, run directories, metadata and modeling environments | Reference on request at their existing locations. No legacy runtime or restore package is required. | All four V2 fitted bundles, predictions and reload records come from their respective V2 owners. |
| Prior technical handover, strategic plan and five-person execution plan | Retain historical documentation in place/local archive. Six new guide paths are authoritative for V2. | Ahmed; individual members receive their own guide plus reachable master. |

<a id="part-2"></a>


## Website and integration specification

### Product and interaction specification

The following route names and wireframes are suggestions. The five sections, interactions, historical labeling, data contracts and reveal rule are mandatory.

Joyce owns the product, frontend, API, serving file, responsive experience and deployment. A simple mapping is five navigable destinations with shared header **Historical London trial · Nov 2011–Feb 2014**, common unit, recorded clock and help link. Navigation can consolidate routes without losing any approved section. Primary user is an energy analyst or learner. The technical evaluator follows the same evidence into Methods.

| Section, stakeholder and journey | User interface, KPIs and controls | Backend/data, dependency and acceptance |
|---|---|---|
| **Overview** `/` · first-time visitor chooses a question | Lead with the platform purpose and labeled coverage. KPIs: audited raw readings, valid households counted in diagnostics, observed date range, four trained methods when available. Small seasonal profile and two entry actions: explore energy/weather or inspect a forecast. Clearly label panel vs city. | `GET /api/meta`, `/api/analytics?view=profile`, `/api/comparison`. Ahmed supplies verified source counts, Youssef profile, Bishoy standings. A visitor identifies population, unit, period and both paths within one screen on desktop or a short scroll on mobile. |
| **Energy Analytics** `/analytics` · analyst explores winter evening patterns and whether weather/coverage covary | Time series or daily aggregate, 24h weekday/weekend profiles, peak-hour distribution, participation curve and five-variable weather explorer. Controls: date/period, season, day type, weather variable, time band as supported. Display median, IQR, n and missing count. | `GET /api/analytics` with views profile/days/coverage/weather/assoc/recurrence, Youssef's six tables. Valid filters recompute from supported grain or select exact preaggregates. Disable unsupported combinations. Weather chart shows source/time assumption, support and observational wording. |
| **Energy Forecasting** `/forecast` · select a historical midnight and a trained model | 7-day history then 24 issued points, optional one benchmark, actuals revealed by a simple button. Hour selector, local prediction explanation, after-reveal error, known vs retrospective weather and population. KPIs: origin, horizon, selected value and revealed daily MAE. | `GET /api/forecast` and `GET /api/xai?scope=local`, Noura/Bishoy records. Supported dates only. Users can inspect all four trained finalists and trace any selectable hour to the same model, run, target and unit. |
| **Model Intelligence** `/models` · reviewer compares model families | CV/default/tuned table, validation and exposed-test tabs, best trained and best benchmark called out separately, horizon/weekday heatmap, evening performance, global XAI plus link to relevant local case. Metric and model filters, slice support, signed differences and primary interval. | `GET /api/comparison`, `/api/xai?scope=global`, `/api/cases`. Bishoy provides common metrics and cases; both modelers supply XAI. Recalculate one metric from predictions, trace one attribution to its model. Display failures or locked strata faithfully. |
| **Data & Methodology** `/methods` · reviewer traces a figure back to its source | Source/attribution, energy measurement, original engineering branches, five weather variables, clock/availability decision, analytical unit, feature selection and experiment windows, limits, reload instructions and tested setup. | `GET /api/meta`, `/api/methods` from `v2/data_prep/README.md`, `v2/docs/weather.md` and model notes. A reviewer can find why a feature was excluded and which model artifact generated a point within two navigation actions. |

**Wireframes and behavior.** On desktop, keep controls adjacent to their chart. On mobile, move controls before charts, explanations immediately below them and dense comparisons into readable tables; keep selection as shareable URL state.

| Screen region | Energy Analytics | Energy Forecasting | Model Intelligence |
|---|---|---|---|
| Top | Period • season • weather field • sample count | Historical date • trained model • benchmark | Period • model • reference • support |
| Main | Profile or binned scatter with median/IQR | History and midnight divider, 24h forecast, Reveal | Comparison bars/table, signed difference and interval |
| Side / next | Weather source, population and interpretive note | Selected hour, baseline and contribution chart/table | Global contributors, assumptions and model-specific interpretation |
| Bottom | Coverage/day profile and Methods link | Actuals, MAE and link to population after reveal | Error heatmap, ordinary/difficult case and local explanation link |

Use a light reading surface, dark labeled actuals, solid forecast, dashed benchmark and distinct pattern/text for positive versus negative contributions. Keep the weather chart and consumption chart on separate labeled axes/panels when units differ. Charts need keyboard controls, visible focus, tabular equivalents, reduced-motion behavior, touch-friendly filters and readable labels at 360px. Show chart-sized loading states; distinguish valid empty slice from unavailable data or system failure. Clear previous explanations immediately on model/date change. Use a simple pre/post-reveal response flag and neutral date list. No future target-day actuals, realized weather, home counts or error scores in the unrevealed payload. A retrospective case link may be explicitly labeled as outcome-selected.


**Required filtered export.** Provide “Download filtered comparison CSV” next to the comparison table. Export SCO columns in order including units and support, unrounded numeric values, precisely active filters, and header-only for a valid empty result. Compare both a narrow slice and an empty slice to the API.

**Fixtures.** Youssef supplies an enriched hour, a profile and missing weather. Noura supplies a statistical day, a last-innovation and exogenous example and a weekly source. Bishoy supplies linear and tree terms, a score and a case. Joyce assembles labeled records for all four families. Build one real development midnight end to end with 24 points, a weekly lookup and a real explanation before integrating the other families. Release refuses synthetic data.

### Website data interface

**Five product sections.** Overview introduces trial scale, population and entry points. Energy Analytics shows seasonal profiles, weather relationships, peaks and reporting coverage. Energy Forecasting replays a selected midnight and explains the selected hour. Model Intelligence compares all four trained families and three benchmarks, shows error heatmaps, global explanations and cases, and exports a filtered CSV. Data & Methodology explains units, source layers, weather assumptions, feature eligibility, evaluation exposure and reproducibility.

The operation names below describe API behavior. Joyce documents the actual route names, framework and storage in API. Encoding is JSON unless CSV is requested. Each successful response has release:str, synthetic:bool, applied_filters:object and data; errors have code:str, message:str, field:str?. Recorded timestamps are returned without offsets. All four trained families must be selectable on the supported final period. Phase, config and fit must resolve to one row before exposure.

| Capability | Inputs → required response data | Check |
|---|---|---|
| Metadata / Methods | No filter → target, unit, historical range, evidence counts and population, method IDs, clock, sources/links, feature and weather limits, release and available forecast dates | Sources, windows and attribution match those in project documentation. |
| Analytics | view, supported period/season/day type/field/time band → matching documented analytical rows, support and units | Filtered median is read for exactly that group or recomputed from source; valid empty returns reason. |
| Forecast replay | origin, method_id, benchmark_id, reveal → {origin,method_id,config_id,fit_id,history:[{target_ts,y}],points:[{target_ts,h,y_pred,benchmark_pred?}],unit,revealed}. On reveal add y_true, signed error and scores. | Exactly 24 points. Before reveal omit actuals, outcome-day weather/counts/errors from payload as well as screen. |
| Local / global XAI | method_id, phase, origin and h for local or fit/scope for global → LOCAL or GLOBAL data with stated units, reference and explanation method. | One prediction key; no stale state after changing date/model. |
| Comparison / cases | phase, methods, metric and supported slices → SCO/CAS rows plus SEL identities and interpretation | Return support and only applicable paired interval. Link case to correct real replay. |
| Export / health | Same filters as comparison → UTF-8 CSV with exact SCO header/order; health returns ready/absent release indication. | Empty CSV has header; unavailable release returns service error. |

Map malformed inputs to 422 or documented equivalent, unavailable date/model to 404, valid empty to 200 with reason and unavailable release to 503. Implement equivalent behaviors for pending/error/empty states at 360px and desktop. Provide visible keyboard focus, table alternatives, loading and retry states, informative units and responsible privacy/attribution. No API trains models or depends on a live weather feed.

### Model-specific global and local explanations

| Model · accountable | Local method and chart | Global method, interpretation and fidelity test |
|---|---|---|
| ARIMA · Noura | For each origin start from fitted parameters and the filtered state just before the last observed hour. Forecast that observation from the prefix. Clone state twice: update with the actual last observation versus its conditional mean (zero final innovation). From each issue the same 24-step forecast. Local base = forecast after the neutral update, contribution = change caused by the last observed innovation. Show the last observation, expected value, baseline trajectory and signed revision at selected h. Earlier history and drift remain jointly in the base. | Report order, estimated dynamics, horizon-dependent forecast revision for a unit innovation and distribution of realized revisions across origins. For a white-noise/intercept-only fit, legitimate dynamic impact can be zero. Check the actual-update branch against the original point and a zero-innovation fixture for all h. This conditional reconstruction is narrower and more defensible than invented feature importances for a target-only model. |
| SARIMAX · Noura | With the same pre-origin filtered state, compute full day and a reference day with future exogenous vector set to its training reference, using the fitted transformed design. For fixed linear coefficients, component per group = Σβj(xj−xref,j). Base = reference exog forecast including full historical state. Show calendar, lag and admitted weather groups only when present. Exogenous lag inputs are pre-origin even if supplied as future-design columns. | Plot response of the seasonal/state process and mean absolute grouped exog contributions by hour. Report reference vector, scaled units, collinearity and weather availability. Verify numerically against explicit reference forecasts with a cloned state, term sums and neutral-input tests. Never treat model residual or forecast error as a state attribution. |
| Ridge · Bishoy | Transform the actual feature row via the persisted preprocessing pipeline. Base = intercept + Σβj mean_train(zj). Terms = βj(zj−mean_train(zj)); sum groups for the waterfall. Include missing flags and interactions in named groups. No extra postprocessing unless the displayed point and decomposition both reconcile. | Plot group mean absolute contributions and signed distributions by day type/horizon; show standardized coefficients with unit caveat. Verify exact sum before rounding, signs on controlled inputs and stable transformed order after reload. Explain correlated features jointly. |
| XGBoost · Bishoy | Use exact tree contributions on the fitted regressor in raw prediction margin, e.g. XGBoost native `pred_contribs=True` on the same DMatrix and iteration range or validated TreeSHAP. Separate bias/base column and group lag, calendar, history and weather terms. For squared-error regression confirm raw margin equals the served point. | Aggregate per forecast before computing mean absolute grouped contribution. Publish dependence/reference assumption, sample sizes and distribution of signed contributions at peaks. Compare base + terms to original predictions at float tolerance on **all** exposed hours. Tree split gain alone cannot explain an individual forecast. [TreeSHAP reference](https://shap.readthedocs.io/en/latest/generated/shap.TreeExplainer.html) |

Reconcile every published finalist-hour before rounding to the issued forecast; use the identical state, feature order, fit and reference. Reload three real final origins, all 24 horizons per model. Absolute tolerance is 1e−6 for statistical models/Ridge and 1e−5 for XGBoost. Use a development fold’s actual fit or mark explanations unavailable for that scope. Synthetic Ridge check: base .50 + calendar .08 + lag .06 − history .02 = .62. Revealed y=.65 gives signed error −.03; the point and its explanation stay unchanged.

**Implementation validity checks.** For ARIMA, use parameters from the actual issuing fit and the state immediately *before* the last observed update, including initialization, covariance and differencing history. When this state is unavailable, re-filter the observed prefix with the saved parameters; never smooth using future observations or refit a counterfactual. Neutralize only the last innovation, update both branches with identical filter mechanics, forecast each to the same target and verify the actual branch equals the published point. The base contains all earlier history. A zero revision can be valid. For SARIMAX, the simple β·Δx decomposition requires a linear fixed-coefficient observation regression with compatible original output scale, constant historical state and intercept/trend; do not difference away or inverse-transform a component independently. With these assumptions, check the actual-vs-reference paths numerically at each lead. For a valid alternative SARIMAX parameterization, replace one exogenous group at a time along a declared fixed path from reference to actual and use successive original-scale forecast differences; the terms must telescope. Disclose order dependence where applicable. An inadmissible weather group has no contribution. [State-space regression specification](https://www.statsmodels.org/stable/generated/statsmodels.tsa.statespace.sarimax.SARIMAX.html)

For Ridge, fix the exact transformed vector, centering, intercept, column order and missing indicators. For XGBoost, retain base margin, bias column, objective, iteration range, DMatrix features and missing-value behavior of the served predict call. Sum contributions on that exact scale before rounding; a squared-error identity link permits point-scale additivity. Native contributions and alternative explainer backgrounds can have different expected values; record the convention actually used. Check all selectable final hours and cold-load three representative days. A failed reconciliation blocks that explanation and the four-family XAI release until corrected. [XGBoost prediction semantics](https://xgboost.readthedocs.io/en/stable/prediction.html)

<a id="part-3"></a>


## Scientific labels and dates

### Forecast and split contract

The target is avg_kwh_per_complete_home, the sum of kWh from homes with two valid half-hour readings in the recorded hour divided by their number. Count zero yields a null label. Participation changes hourly. At recorded midnight O issue **all 24 predictions** for h=1…24, target interval starting t=O+(h−1) hours. No outcome, realized weather or observed home count from the forecast day enters these predictions. After reveal, advance history to the next origin. Statistical parameters stay fixed between scheduled fits. The simulated issue assumes completed prior energy intervals are known by midnight. The historical meter clock and physical weather UTC are distinct.

| Phase | Historical boundaries (end exclusive) | Fitting and selection |
|---|---|---|
| Train | [2012-07-01, 2013-07-01), 8,760 h | Expanding prefixes. Document any earlier history used solely for lag warm-up, apply identical support across paired ablations. |
| CV | Boundaries in 2013: Feb 1, Mar 3, Apr 2, May 2, Jun 1, Jul 1. Five consecutive F1–F5 score folds of 30 days/720 hours. | Fit only on each prior prefix, update history daily after reveal. Choose configurations and features within each family through development. |
| Validation | [2013-07-01, 2013-09-01), 62 days/1,488 h | Fit through June using frozen CV choices. Select best trained family and strongest benchmark separately. |
| Exposed final test | [2013-09-01, 2014-02-28), 180 days/4,320 h | Lock decisions; refit each selected family on train plus validation. Earlier experiments saw this period. Name its exposure in every final comparison. |

**Independent model implementations.** Noura owns ARIMA and SARIMAX. Bishoy owns Ridge and XGBoost. Each may start from scratch or reuse code they judge scientifically valid. Each chooses their libraries, environment, preprocessing implementation and source layout within their owned paths, and supplies their own setup instructions, dependency versions, tests and corrections. They can begin N1/B1 from ASSETS and the draft PROTOCOL. Neither modeler needs the other’s internal code or environment, or any historical modeling asset. Each family must be freshly trained, evaluated, explained at global and local levels, saved and cold-reloaded by an independent reviewer using its producer’s instructions. Reviewers retain access to source, bundles and evidence. Bishoy recomputes comparisons from the two producers’ contracted prediction and evaluation records. Joyce reads standardized outputs. Ahmed verifies results, reproducibility and compatibility.

**Fair tuning and interpretation.** Within Youssef’s screened candidate space and the approved family-specific experiments, each owner chooses eligible inputs and fold-fitted preprocessing for their model. Keep ARIMA target-history-only. Use model-appropriate development search effort and document the search space, configurations actually evaluated, failures, selection rationale and effective settings in the existing source documentation, fit and selection records. Trial counts and search methods may differ. Use the same five folds, eligible origins, actuals, metrics, selection rules and pretest freeze. The default, reference, untuned and tuned roles remain as specified. An observed difference can reflect inputs, preprocessing, tuning and model family together.

**Historical and V2 results.** Label a score quoted from a Task 3 report by its historical version. A V2 reference score comes from a new fit of the documented configuration with the V2 data and protocol. Keep the official comparison reproducible from the V2 ledgers. A direct historical comparison requires verified agreement on data, target and units, splits, origins, information available at issue, scoring keys, measured actuals and metric aggregation. Where these conditions are unverified, present the historical figures separately.

Report installed default, independently fitted V2 reference using documented historical settings, selected-block untuned and tuned final configurations. ARIMA uses target history only and compares order/differencing. In CV, select among eligible candidates by lowest mean fold MAE; within 1% of the minimum prefer fewer feature groups, lower complexity/cost, then lexical configuration ID. On validation take lowest MAE among the four finalists; within 1% prefer lower CV MAE, then simpler, then lexical ID. For benchmark exact ties use weekly, yesterday, four_week in that order. Any default/tuned final controls must be declared before scoring. When a fit satisfies multiple roles, record aliases in selection metadata and score its rows once.

All five folds require aligned finite predictions. ARIMA/SARIMAX require positive innovation variance, finite estimates and optimizer convergence free of unresolved convergence warnings; Ridge must solve with finite coefficients; trees must complete recorded rounds. Keep failed fit records with a reason. Use only development data to repair a failed specification. Do not discard difficult dates.

**Benchmarks.** Yesterday = y[t−24h], weekly = y[t−168h], four_week = mean of four y[t−168j hours], j=1…4, requiring all four. For O=2013-09-01 and h=20, t is 19:00, and weekly reads 2013-08-25 19:00. Test both horizon endpoints and a missing predecessor.

**Metrics and uncertainty.** With e=prediction−actual, report MAE=mean(|e|), RMSE=√mean(e²), bias=mean(e), R²=1−Σe²/Σ(y−ȳ)², and skill=1−MAE_model/MAE_ref. Undefined denominators yield null. MAE/RMSE/bias are in kWh per complete home-hour. Report sample counts and pooled scores separately from fold summaries. Analyze evening/off-peak, horizon, weekday, season, coverage bands and high demand (development P90). At midnight forecast lead and recorded hour coincide. On tied daily peaks use the earliest. For the validation-selected trained model vs weekly, take model-minus-weekly daily mean absolute-loss differences on all 180 paired days. Draw 2,000 moving-block bootstrap replicates with seed 42: sample contiguous seven-day blocks with replacement, concatenate, trim to 180, compute mean and take 2.5/97.5 percentiles. Repeat with 14-day blocks. Preserve paired days and avoid crossing gaps. This interval describes method-performance differences, not uncertainty around a single hourly point. Report actual final ranking without changing selection.

**Endpoint and support checks.** The last completed source interval at midnight starts O−1h and ends at O. At h=1 lag24 uses O−24h, weekly uses O−168h and the earliest four-week input is O−672h. At h=24 lag24 uses O−1h, weekly O−145h and the earliest four-week input is O−649h. Previous-day mean/max always use [O−24h,O). Pre-July history may supply past covariates only; it never adds training labels outside the fixed training window. Require continuous, sorted, unique hours, finite nonnegative measured consumption, 0≤homes_complete≤homes_reporting and exact null/denominator consistency (absolute ratio tolerance 1e−10). An omitted row is a gap, not a 24-hour lag. Preserve valid outliers.

**Equal information and fold handling.** Fit transformations separately for each training prefix. Validate each fitted SARIMAX exog row, Ridge vector and tree input as of its own issuance, even for training examples. Fit on eligible training rows and record support; never drop interior hours to compress a state-space time index. Trim common leading warm-up or retain missing endog on its original grid using a documented supported filter; build finite admissible exog or reject that specification. On the historical scored grid require one source-defined eligible set across methods. Do not remove a difficult hour after a forecast fails. Mark the fit/phase ineligible, record missing/extra key counts, and withhold official paired results until corrected. State updates consume all 24 revealed observations with their original issue-time exog, in order, with parameters fixed. A default reference that fails eligibility stays visible in fits and the UI, without invented scores. After the pretest freeze an implementation defect requires recorded invalidation/correction and exposure disclosure; a weak score alone never reopens selection.

**Weather rule at source and issue time.** For the predictive mean, use 24 elapsed UTC hour bins ending at conservative issue cutoff minus two hours. Choose at most one genuine observation per bin (latest observation in the bin whose release or defensible contemporary upper bound was ≤ cutoff; break ties by actual published version). The latest source END and publication must pass the cutoff. For each origin retain the eligible historical value/vintage in WXRAW and the receipt/cutoff evidence in AVAIL. If source-level proof is absent, exclude weather at all scored origins. With proven provenance but <20 bins, use null plus a fitted-training-only handling rule and indicator; if the model cannot issue a full forecast, reject that recipe. Compute overall and per-month coverage for admission on development origins only. Freeze the model’s weather decision before validation/final use; never choose a source, model subset or scored period by subsequent outcome coverage. Realized weather stays available to retrospective analytics and post-reveal context.

**Comparative support.** For any claimed complete seven-method evaluation there must be 24 aligned hours per method per eligible origin, with phase, fold and identical measured y. Under the pinned baseline, five folds give 3,600 CV hours, validation 1,488 and final 4,320 per eligible method/config. Folds are scored on disjoint dates despite overlapping training prefixes. Join across methods only by (phase,fold_id,origin,target_ts,h) after selecting exactly one eligible fit/config per method. K is the within-method identity used to join explanations, not a cross-method key. Record zero/missing MAE or variance denominators as undefined. For daily block resampling there must be a contiguous set of complete paired days: for a source/version mismatch that breaks the documented 180-day study, withhold its planned interval and document the deviation rather than treating gaps as contiguous. Report the sign, n, comparison period and block-length sensitivity. Any two-sided interval spanning zero does not establish equivalence.

### Historical weather and predictive eligibility

Use one offline hourly ERA5 extract from Open-Meteo. Central London 51.5074, −0.1278 is a grid proxy for the panel. Retain the exact original extract and manifest at v2/data/raw_weather/source_extract.zip, accessible through ASSETS before PR merge. A reproducible query uses archive-api.open-meteo.com/v1/archive, model era5, timezone GMT, 2011-11-21 through 2014-03-02 to pad endpoints, Celsius, wind_speed_unit=ms and precipitation_unit=mm. Request temperature_2m, apparent_temperature, relative_humidity_2m, wind_speed_10m and precipitation. Record returned location, elevation, query, source, units, retrieval and attribution. [Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) · [Attribution](https://open-meteo.com/en/licence)

1. Verify original keys, order, target, null mask and duplicates. Normalize weather UTC, flag conflicting same-key values until resolved. Require RH 0–100%, nonnegative wind/rain and distinguish missing rain from dry weather.
2. With authoritative meter-clock evidence use its mapping. Otherwise keep recorded time as UTC reference, label assumed_gmt, inspect one winter and one summer case plus both DST transitions against Europe/London civil time. Leave ambiguous or nonexistent civil keys unresolved. Compare one summer weather association if sensitive; disclose any change. Document checks in one weather report.
3. For energy hour [u,u+1h), match four instantaneous fields at u. Open-Meteo precipitation at u+1h covers the preceding hour. Left join from energy and preserve every original value, type, key and row. Hand-check a wet interval and disclose missing counts by variable.
4. **Preferred predictor:** admit a past-temperature summary only if existing project/provider evidence supports historical as-issued values, elapsed observation bins, release/receipt by the earliest plausible UTC issue instant, units, time coverage and a reproducible revision policy. For 24 hourly bins ending two hours before that conservative cutoff, use at most the last eligible observation per bin; require ≥20 bins. The buffer itself proves no historical availability. Log latest receipt and n. Evaluate on identical held-out keys; for a scored weather recipe require ≥90% development days and ≥80% each scored development month, with a declared fit-only missingness policy capable of serving all official origins.
5. **Mandatory fallback:** if historical vintage, receipt or coverage cannot be substantiated, retain all five realized fields for EDA, mark the predictive block blocked and use only eligible energy/calendar predictors. Modern reanalysis alone typically leads here. No multi-provider search, parallel weather warehouse, or future realized weather in scored models. This decision completes the weather task either way.

<a id="part-4"></a>


## Required task instructions

### J1 · Define product journeys and fixture records

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Start building before final predictions exist while avoiding incompatible keys.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J1 after A1, A2.draft, Y1, N1, B1. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/docs/guides/00_Master_Project_Plan.md` (GUIDE0), `v2/config/protocol.json` (PROTOCOL), `v2/data_prep/README.md` (PREP), `v2/statistical/README.md` (statSRC), `v2/ml/README.md` (mlSRC).

**Mandatory work and acceptance.** Synthetic flags visible in development; sample returns 24 horizons and one correctly reconciled hour per trained family.

**Suggested implementation sequence.** Sketch five sections at desktop/mobile widths. Agree field names, filters and points with producers. Assemble all four local/global types, signed contributions, a missing-weather example and both reveal states.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/fixtures/product.json` (FIX), `v2/web/frontend/README.md` (UI). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** FIX → Youssef, Bishoy, Noura, Ahmed Refaat; UI → Ahmed Refaat, Noura, Bishoy, Youssef.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. One sample per trained explanation type, all five weather fields, consistent values and keys. Only defined preview methods/hours are exposed; labels/fixture flags survive transport. Routes, interactions, XAI, export and accessibility pass against backend.

**PR checkpoint.** Fixture and UI concept PR before real inputs arrive. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J2 · Implement and verify backend interfaces

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Allow each view to request only data appropriate to its information state.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J2.fixture after J1, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/web/fixtures/product.json` (FIX), `v2/config/protocol.json` (PROTOCOL).

**Mandatory work and acceptance.** Validate status/response/error shapes; target-day truth never arrives in an unrevealed response.

**Suggested implementation sequence.** Map tabular keys to indexed queries in your chosen store. Validate filters and serve metadata, analytics, forecasts, XAI, cases, comparison, health and export. Separate before/after reveal at the backend itself.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/backend/interface.md` (API). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** API → Youssef, Noura, Bishoy, Ahmed Refaat.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. Source builds; contract and error-case tests pass for fixture then authentic data.

**PR checkpoint.** PR for fixture requests, followed by real development-day request. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J3 · Build Overview, Analytics and Data & Methodology

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Connect trial population, weather and evidence to useful analytical questions.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J3 after J2.fixture, Y4, Y3, A1. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/web/backend/interface.md` (API), `v2/analytics/README.md` (EDA), `v2/analytics/profiles.csv` (PROFILE), `v2/analytics/days.parquet` (DAYS), `v2/analytics/coverage.csv` (COVER), `v2/analytics/weather_bins.csv` (BINS), `v2/analytics/weather_assoc.csv` (ASSOC), `v2/analytics/recurrence.csv` (RECUR), `v2/data/derived/energy_weather_hourly.parquet` (ENRICH), `v2/docs/weather.md` (WEATHER), `README.md` (HOME), `v2/legacy/README.md` (LEGACY).

**Mandatory work and acceptance.** Three independently recomputed cells agree; units and n visible; keyboard and small screens supported.

**Suggested implementation sequence.** Create navigation, units, support, filters, quantile profiles and coverage plots. Offer all five weather fields, interpretation limits and methods links. Render table equivalents and distinguish zero, missing and an empty slice.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/frontend/README.md` (UI), `v2/web/backend/interface.md` (API). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** UI → Ahmed Refaat, Noura, Bishoy, Youssef; API → Youssef, Noura, Bishoy, Ahmed Refaat.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. Routes, interactions, XAI, export and accessibility pass against backend. Source builds; contract and error-case tests pass for fixture then authentic data.

**PR checkpoint.** PR when each real data-backed section is usable. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J4 · Build historical forecast replay with local XAI

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Let an analyst inspect exactly what the model issued at midnight.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J4.slice after J2.fixture, B2.slice, B4.slice, N4.slice, Y1, A2.lock; J4.final after J4.slice, N6.fit, B5.fit, N4.final, N5.final, B4.final, Y6, Y1, Y3. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/web/backend/interface.md` (API), `v2/out/ml/predictions.parquet` (mlP), `v2/out/ml/local_xai.parquet` (mlL), `v2/out/benchmarks/predictions.parquet` (BEN), `Task 2/eda_hourly_history.parquet` (BASE), `v2/config/protocol.json` (PROTOCOL), `v2/web/frontend/README.md` (UI), `v2/out/stat/predictions.parquet` (statP), `v2/out/stat/local_xai.parquet` (statL), `v2/data/derived/origins.csv` (ORIG), `v2/data/derived/energy_weather_hourly.parquet` (ENRICH).

**Mandatory work and acceptance.** For h=1 and h=24 each family matches the exact issued forecast and underlying explanation; reveal leaves it unchanged.

**Suggested implementation sequence.** Start with the genuine F1 single-model slice; expand to all four only after final ledgers/XAI. Trace K and after-reveal truth matches BASE. Reset the explanation on each selection change.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/frontend/README.md` (UI), `v2/web/backend/interface.md` (API). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** UI → Ahmed Refaat, Noura, Bishoy, Youssef; API → Youssef, Noura, Bishoy, Ahmed Refaat.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. Routes, interactions, XAI, export and accessibility pass against backend. Source builds; contract and error-case tests pass for fixture then authentic data.

**PR checkpoint.** First real forecast PR; four-family integration PR. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J5 · Deliver Model Intelligence and real serving package

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Make a fair cross-model comparison traceable to date, unit and fit.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J5.dev after J2.fixture, B6.select, B4.dev, N5.dev; J5.pack after J5.dev, J4.final, J3, J8, B6.final, B6.select, N5.final, B4.final, Y3, Y4, A4.final. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/web/backend/interface.md` (API), `v2/comparison/scores.csv` (SCO), `v2/comparison/selection.json` (SEL), `v2/out/ml/global_xai.csv` (mlG), `v2/out/stat/global_xai.csv` (statG), `v2/web/frontend/README.md` (UI), `v2/web/export.md` (EXPORT), `v2/comparison/cases.csv` (CAS), `v2/docs/findings.md` (FIND), `v2/data/derived/energy_weather_hourly.parquet` (ENRICH), `v2/analytics/README.md` (EDA), `v2/docs/acceptance.md` (REVIEW).

**Mandatory work and acceptance.** Seven main methods, four meaningful global views and correct case links; loading package rejects synthetic rows and broken keys.

**Suggested implementation sequence.** Start with development scores/available explanations; label their scope. After final inputs, assemble the authentic serving snapshot and reject mixed versions. Never use a final results file to unlock the earlier preview.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/backend/interface.md` (API), `v2/web/frontend/README.md` (UI), `v2/release/serving.zip` (SERV). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** API → Youssef, Noura, Bishoy, Ahmed Refaat; UI → Ahmed Refaat, Noura, Bishoy, Youssef; SERV → Ahmed Refaat.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. Source builds; contract and error-case tests pass for fixture then authentic data. Routes, interactions, XAI, export and accessibility pass against backend. Load real outputs and reconcile one plot, score and explanation per model; no fixture records.

**PR checkpoint.** Real phase slice first; release snapshot once final inputs match. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J6 · Verify accessibility and real end-to-end behavior

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Catch errors that file-level unit tests cannot reveal.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J6 after J5.pack, J8, B6.final, J4.final, A5.slice. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/release/serving.zip` (SERV), `v2/web/backend/interface.md` (API), `v2/web/frontend/README.md` (UI), `v2/web/export.md` (EXPORT), `v2/comparison/scores.csv` (SCO), `v2/docs/acceptance.md` (REVIEW).

**Mandatory work and acceptance.** All three journeys pass; observed values, unit, support, errors and downloads match contract.

**Suggested implementation sequence.** Test Overview→weather, replay→local explanation, compare→case. Test empty and failed requests, slow loading, stale selection, forecast reveal, touch at 360px and keyboard access. Compare API to scientific ledgers and correct web defects.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/verification.md` (WEBQA). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** WEBQA → Ahmed Refaat.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. All required journeys and output checks pass on authentic data.

**PR checkpoint.** Submit real-data test evidence before launch. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J7 · Deliver verified launch

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Provide an independent reviewer with a runnable product, matching data and tested launch instructions.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J7 after A5.candidate, J6, J5.pack, A1. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/docs/acceptance.md` (REVIEW), `v2/web/verification.md` (WEBQA), `v2/release/serving.zip` (SERV), `v2/web/frontend/README.md` (UI), `v2/web/backend/interface.md` (API), `v2/docs/assets.md` (ASSETS).

**Mandatory work and acceptance.** Reviewer can launch real app, obtain matching serving data and repeat one displayed result.

**Suggested implementation sequence.** Document chosen dependencies, asset restore, clean build/run, health check and rollback. Verify on a separate environment. Deploy if a host is available; otherwise verify local execution. Joyce may record a short walkthrough after verifying the launch.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required output.** `v2/web/RUN.md` (RUN) with evidence of independent launch. **Optional output.** `v2/release/demo.mp4` (DEMO), if Joyce chooses to record the verified product.

**Handover.** RUN → Ahmed Refaat, Noura, Bishoy, Youssef; optional DEMO → Ahmed Refaat, if supplied.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. Independent launch from clean checkout and matching data succeeds. If a video is supplied, the reviewer can play it and repeat the steps in the working product.

**PR checkpoint.** Release PR with verified launch evidence for Ahmed. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

### J8 · Export the current comparison filter as CSV

**Owner** Joyce · **Branch** `joyce/web` · **Reviewer** Ahmed Refaat, with the receiving domain owner checking data compatibility.

**Objective and purpose.** Allow a user to verify and reuse exactly the values displayed.

**Existing assets.** Use the checked Task 2/eda_hourly_history.parquet as a schema reference, project evidence counts and approved study/Methods descriptions. Ahmed supplies source/rights notes; Youssef, Noura and Bishoy supply aggregate rows and typed fixtures. No access to raw households or model-training environment is required to serve the site.

**Inputs and prerequisites.** J8 after J5.dev, B6.select. Each checkpoint consumes only the outputs listed in the stage table. Read `v2/web/backend/interface.md` (API), `v2/web/frontend/README.md` (UI), `v2/comparison/scores.csv` (SCO).

**Mandatory work and acceptance.** A multi-method filter and empty filter round-trip with the same keys and values as API.

**Suggested implementation sequence.** Use the same filter predicate and data source as the comparison view. Emit the exact score fields and original precision, CSV quoting and a header-only empty slice. Retain period and unit.

**Implementation freedom.** Choose React libraries, backend, database, CSS, API routing, hosting and tests. A container is a packaging choice. Keep typed behavior, file handovers, required export and all reveal/QA gates.

**Required outputs and destinations.** `v2/web/export.md` (EXPORT), `v2/web/frontend/README.md` (UI), `v2/web/backend/interface.md` (API). The output contracts in this guide define the mandatory layout, validation and delivery method for each ID.

**Handover.** EXPORT → Ahmed Refaat; UI → Ahmed Refaat, Noura, Bishoy, Youssef; API → Youssef, Noura, Bishoy, Ahmed Refaat.

**Owner validation.** Apply these tests when the corresponding staged output is due. An early PR validates its declared slice; complete-release checks apply to the final delivery. Exported keys and unrounded numbers equal the filtered API response end to end. Routes, interactions, XAI, export and accessibility pass against backend. Source builds; contract and error-case tests pass for fixture then authentic data.

**PR checkpoint.** Required export PR before J6. Include task ID, exact changed files, data source, tested outputs, limitations, consumer acknowledgment and any applicable private restore path.

<a id="part-5"></a>


## Delivery checkpoints

| Task checkpoint | Action | Predecessor checkpoint → inputs used here | Publish or update | Advance after |
| --- | --- | --- | --- | --- |
| J1 | Assemble typed synthetic product fixtures | A1 → GUIDE0; A2.draft → PROTOCOL; Y1 → PREP; N1 → statSRC; B1 → mlSRC | FIX, UI | Assemble examples from all three producers; UX sketching starts independently at A1. |
| J2.fixture | Build the API against fixture data | J1 → FIX; A2.lock → PROTOCOL | API | No final scientific files needed. Check backend reveal boundaries. |
| J3 | Bind genuine descriptive views | J2.fixture → API; Y4 → EDA, PROFILE, DAYS, COVER, BINS, ASSOC, RECUR; Y3 → ENRICH, WEATHER; A1 → HOME, LEGACY | UI, API | Serve real context, supported filters, accessible tables and Methods. |
| J4.slice | Serve and show the first real day | J2.fixture → API; B2.slice → mlP; B4.slice → mlL; N4.slice → BEN; Y1 → BASE; A2.lock → PROTOCOL | UI, API | Load the preview inputs by their commit/version, serve 24 points and a reconciled h=20; suppress unsupported controls for the preview. |
| J5.dev | Preview model comparison and global explanations | J2.fixture → API; B6.select → SCO, SEL; B4.dev → mlG; N5.dev → statG | API, UI | Clearly label development output; show unavailable phases/cases until actual deliveries. |
| J8 | Implement filtered CSV export | J5.dev → API, UI; B6.select → SCO | EXPORT, UI, API | Exercise development filters and empty export; verify again on real release in J6. |
| J4.final | Provide real four-model replay | J4.slice → API, UI; N6.fit → statP; B5.fit → mlP; N4.final → BEN; N5.final → statL; B4.final → mlL; Y6 → ORIG; Y1 → BASE; Y3 → ENRICH | UI, API | Correct key and reveal state for every selectable final origin. |
| J5.pack | Build complete serving package | J5.dev → API; J4.final → API, UI; J3 → API; J8 → EXPORT; B6.final → SCO, CAS, FIND; B6.select → SEL; N5.final → statG; B4.final → mlG; Y3 → ENRICH; Y4 → EDA; A4.final → REVIEW | SERV, UI, API | Load the cumulative authentic release tables, including local XAI and benchmark lookups already integrated by J4.final. Package remains reproducible. |
| J6 | Test the release candidate | J5.pack → SERV, API, UI; J8 → EXPORT; B6.final → SCO; J4.final → API; A5.slice → REVIEW | WEBQA | Three authentic journeys; before/after reveal, export, mobile and keys agree. |
| J7 | Verify launch | A5.candidate → REVIEW; J6 → WEBQA; J5.pack → SERV, UI, API; A1 → ASSETS | RUN (required), DEMO (optional) | Clean launch with authentic data and deployment or verified local execution. |


**First authentic slice.** Use the recorded midnight 2013-02-04 in F1. Fit the calendar-only Ridge recipe, including its scaler, on the F1 training prefix [2012-07-01 00:00, 2013-02-01 00:00). That fit stays fixed for the example. The seven calendar covariates are calculated from t, so the slice can proceed before weather and the full feature dataset. Noura’s weekly rule reads 2013-01-28 at the matching recorded hour. Supply 24 unique keys h=1…24; h=1 is Feb 4 00:00, h=20 is 19:00 and h=24 is 23:00. Bishoy supplies a LOCAL record group for h=20 using precisely that fit’s transformed row. Joyce serves the preview from real producer files; only supported hours have explanations in this preview. Ahmed checks the weekly source, baseline + signed terms, actual from BASE and signed error independently. Keep preview role=reference in an isolated candidate snapshot. When the official five-fold ledger exists, validate the real day against its corresponding recipe and exclude duplicate preview rows. No final XAI, final metrics, weather snapshot or saved final model is a predecessor.

**Read-only reference values from the pinned 18-column BASE.** For 2013-02-04 h=20, the measured target is 0.802572132099, the previous-week value is 0.830417486193, and signed weekly error (prediction minus actual) is +0.027845354094 kWh per complete home-hour. Keep full-precision source values in code. Compare rounded display separately. These establish the benchmark and revealed outcome only; the modeler must produce the actual F1 Ridge forecast and its own explanation.

### Failure decisions

| Failure during implementation | Accountable | Action and acceptance decision |
| --- | --- | --- |
| Missing weather cells / no historic receipt proof | Youssef, with Noura/Bishoy and Ahmed | Keep all five nullable weather fields and missing counts, verify interval alignment, block unproven predictors and fit admissible energy/calendar recipes. Accept upon conserved energy rows and documented eligibility branch. |
| Versions of an existing source differ | Ahmed and relevant producer | For required data or DE/EDA inputs, record source version, working directory and compatibility before adopting a different copy. Attribute any historical modeling result to its reported version and disclose an unverified match. V2 implementation proceeds independently. |
| Statistical optimizer fails or issues non-finite points | Noura | Log attempted fit, warning and eligibility; repair or simplify on development only. Statistical release waits for a valid chosen model on required support. |
| Incomplete or incompatible prediction records | Producing modeler; Bishoy verifies | Reconcile both key directions, clock, roles, label, phase and snapshot. Re-export from the correct fit. Accept paired scores only once all expected rows match. |
| Benchmark leads the final ranking | Bishoy and Ahmed | Report the observed gap, paired uncertainty and frozen validation choices separately. Accept honest performance; no new grid or hindsight reselection. |
| A local explanation fails fidelity or a reload changes a forecast | Relevant modeler | Compare saved state, transforms, inputs, bias and iteration range. Withhold that release, correct and rerun all affected comparisons/fidelity and three independent reloads. |
| Candidate artifact is inaccessible or PR conflicts | Producer and Ahmed | Grant recipient read access, provide exact candidate ID, resolve on producer branch with file owner, retest on current SHA. Hold merge until acknowledged. |
| Schema change breaks a consumer | Schema owner, all affected producers/readers, Ahmed | Coordinate the shared change as described in pre-merge rules; regenerate dependent tables/fixtures and demonstrate an actual matched row before acceptance. |
| Joyce lacks final results or a displayed value differs | Joyce; scientific producer checks source | Build and test with explicitly synthetic fixtures or labeled real development preview. For mismatches trace release, K, filtering and rounding; retest both API and UI against the ledger. No synthetic release. |
| No public hosting or a member needs help | Joyce for launch; task owner and Ahmed for non-web issues | If hosting is unavailable, accept the independently tested clean local launch of the real application. Owner records the technical blocker and verifies the correction. Ahmed reviews or assists a bounded non-web issue. |

<a id="part-6"></a>


## Named handovers

| Producer / certifier | Named receivers | Output, location and delivery stages | Receipt and acceptance |
| --- | --- | --- | --- |
| Ahmed Refaat | Bishoy, Joyce, Noura, Youssef | HOME `README.md` [A1, A6]; IGNORE `.gitignore` [A1]; ASSETS `v2/docs/assets.md` [A1, A6]; GUIDE0 `v2/docs/guides/00_Master_Project_Plan.md` [A1]; PROTOCOL `v2/config/protocol.json` [A2.draft, A2.lock]; REVIEW `v2/docs/acceptance.md` [A2.lock, A3.weather, A5.slice, A3.features, A3.data, A4.cv, A4.freeze, A4.final, A5.candidate, A6]; LEGACY `v2/legacy/README.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Ahmed Refaat | Joyce | GUIDE2 `v2/docs/guides/02_Joyce_Execution_Guide.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Youssef | Ahmed Refaat, Bishoy, Joyce, Noura | BASE `Task 2/eda_hourly_history.parquet` [Y1]; PREP `v2/data_prep/README.md` [Y1, Y2, Y3, Y5.energy, Y6.keys, Y5, Y6]; WEATHER `v2/docs/weather.md` [Y2, Y3]; ENRICH `v2/data/derived/energy_weather_hourly.parquet` [Y3]; DICT `v2/features/dictionary.csv` [Y5.energy, Y5]; AVAIL `v2/features/availability.csv` [Y5.energy, Y5]; ORIG `v2/data/derived/origins.csv` [Y6.keys, Y6] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Youssef | Ahmed Refaat, Bishoy, Joyce | EDA `v2/analytics/README.md` [Y4]; PROFILE `v2/analytics/profiles.csv` [Y4]; DAYS `v2/analytics/days.parquet` [Y4]; COVER `v2/analytics/coverage.csv` [Y4]; BINS `v2/analytics/weather_bins.csv` [Y4]; ASSOC `v2/analytics/weather_assoc.csv` [Y4]; RECUR `v2/analytics/recurrence.csv` [Y4] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Noura | Ahmed Refaat, Bishoy, Joyce, Youssef | statSRC `v2/statistical/README.md` [N1, N4.slice, N2.cv, N4.dev, N3.cv, N5.dev, N5.final]; statS `v2/out/stat/features.csv` [N1, N2.cv, N3.cv, N6.val, N6.fit] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Noura | Ahmed Refaat, Bishoy, Joyce | statP `v2/out/stat/predictions.parquet` [N2.cv, N3.cv, N6.val, N6.fit]; statF `v2/out/stat/fits.csv` [N2.cv, N3.cv, N6.val, N6.fit]; statM `v2/out/stat/metrics.csv` [N2.cv, N3.cv, N6.val, N6.fit]; statL `v2/out/stat/local_xai.parquet` [N5.dev, N5.final]; statG `v2/out/stat/global_xai.csv` [N5.dev, N5.final]; statQ `v2/out/stat/verification.md` [N6.verify]; arimaPK `v2/models/arima/bundle.zip` [N6.fit]; arimaMD `v2/models/arima/metadata.json` [N6.fit]; sarimaxPK `v2/models/sarimax/bundle.zip` [N6.fit]; sarimaxMD `v2/models/sarimax/metadata.json` [N6.fit]; BEN `v2/out/benchmarks/predictions.parquet` [N4.slice, N4.dev, N4.final] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Bishoy | Ahmed Refaat, Joyce, Noura, Youssef | mlSRC `v2/ml/README.md` [B1, B4.slice, B2.cv, B3.cv, B4.dev, B6.select, B4.final, B6.final]; mlS `v2/out/ml/features.csv` [B1, B2.slice, B2.cv, B3.cv, B5.val, B5.fit] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Bishoy | Ahmed Refaat, Joyce, Noura | mlP `v2/out/ml/predictions.parquet` [B2.slice, B2.cv, B3.cv, B5.val, B5.fit]; mlF `v2/out/ml/fits.csv` [B2.slice, B2.cv, B3.cv, B5.val, B5.fit]; mlM `v2/out/ml/metrics.csv` [B2.cv, B3.cv, B5.val, B5.fit]; mlL `v2/out/ml/local_xai.parquet` [B4.slice, B4.dev, B4.final]; mlG `v2/out/ml/global_xai.csv` [B4.dev, B4.final]; mlQ `v2/out/ml/verification.md` [B5.verify]; ridgePK `v2/models/ridge/bundle.zip` [B5.fit]; ridgeMD `v2/models/ridge/metadata.json` [B5.fit]; xgboostPK `v2/models/xgboost/bundle.zip` [B5.fit]; xgboostMD `v2/models/xgboost/metadata.json` [B5.fit]; SEL `v2/comparison/selection.json` [B6.select]; SCO `v2/comparison/scores.csv` [B6.select, B6.final]; CAS `v2/comparison/cases.csv` [B6.final]; FIND `v2/docs/findings.md` [B6.final] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Joyce | Ahmed Refaat, Bishoy, Noura, Youssef | FIX `v2/web/fixtures/product.json` [J1]; API `v2/web/backend/interface.md` [J2.fixture, J3, J4.slice, J5.dev, J8, J4.final, J5.pack]; UI `v2/web/frontend/README.md` [J1, J3, J4.slice, J5.dev, J8, J4.final, J5.pack]; RUN `v2/web/RUN.md` [J7] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Joyce | Ahmed Refaat | SERV `v2/release/serving.zip` [J5.pack]; WEBQA `v2/web/verification.md` [J6]; optional DEMO `v2/release/demo.mp4` [J7]; EXPORT `v2/web/export.md` [J8] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |

<a id="part-7"></a>


## Input and output contracts

### Shared file conventions

Paths are relative to the existing repository root. New V2 outputs use `v2/` except root `README.md` and `.gitignore`. BASE stays under `Task 2/`. Git means a file tracked on GitHub. Git source includes executable source, dependencies, tests and documentation. For data, model bundles and other artifacts, use GitHub when suitable. Use authorized private transfer only for oversized or restricted files, with the same restore path, evidence and checks. The existing PR and ASSETS entry suffice. Google Drive, Git LFS and additional storage infrastructure are optional.

Notation: untyped identifiers/labels are UTF-8 strings; i8/i16/i64 are signed integers; f64 is finite double precision; bool is true/false. A question mark means nullable; all other listed fields are required. CSV uses UTF-8/header, empty cell for null, booleans true/false, JSON arrays/objects encoded as valid quoted CSV fields. Parquet uses typed values. JSON null is explicit. rt is timezone-naive recorded timestamp (text YYYY-MM-DDTHH:MM:SS); utc is offset-aware UTC (text ends Z); date is YYYY-MM-DD. Store full precision, round at display only. Fields preserve order in CSV export. Use all for an aggregated dimension and none for a non-CV fold (all denotes pooled CV in SCO only) or absent reference. Model IDs: arima,sarimax,ridge,xgboost; benchmark IDs: yesterday,weekly,four_week. Phase cv,validation,test; train only in modeling inputs. Fold F1…F5 for cv; otherwise none. Config and fit IDs are stable nonempty strings chosen by their owner. A config identifies its recipe, fit identifies actual trained parameters/state at the window. No reuse of a fit ID for a different fit.

**PRED** columns in order: method_id:str, config_id:str, fit_id:str, phase:str, fold_id:str, origin:rt, target_ts:rt, h:i8, y_true:f64, y_pred:f64, role:str. Forecast key K=(method_id,config_id,fit_id,phase,fold_id,origin,target_ts,h). Unique K, h=1…24, target_ts=origin+(h−1) hours; one complete vector for each canonical recipe per official eligible origin. For a recipe serving several roles, use finalist on validation/test if it is its family representative. Otherwise prefer default, then reference, then candidate in that order. In CV, default precedes reference and candidate. SEL lists alternate roles for the same canonical records per phase; do not drop defaults from the comparison display. Benchmark always has its own role. A shared fit must still support a default-versus-finalist display via these aliases. role ∈ default (installed defaults), reference (historical/control recipe), candidate (development alternative), finalist (frozen family representative), benchmark (fixed rule). Aliases to the same issued points are recorded once and resolved in selection metadata. Each release finalist method has exactly one fit/config per origin; exclude control roles when building the seven-method leaderboard. Historical facts y_true never exposed in unrevealed API responses.

**LOCAL** columns in order: K in the given order plus explanation_method:str,component:str,group:str,base:f64,contribution:f64,point:f64,source_ts?:rt,source_utc?:utc,reference:str. Unique K+component. Group is state,calendar,interaction,lag,history,weather,missing, or other with documented meaning; method is last_innovation,reference_exog,linear_centered,tree_contrib or a scientifically justified equivalent declared by the owner in protocol before publication. One baseline repeated over terms; sum it once. Base + Σcontributions equals y_pred for every selectable hour in kWh per complete home-hour (absolute tolerance 1e−6 for ARIMA/SARIMAX/Ridge, 1e−5 for XGBoost). Legitimate zero contribution is explicit. Source time can be null for a parameter or deterministic calendar term. Never explain the observed error as if it contributed to the forecast.

**GLOBAL** columns: method_id,config_id,fit_id,phase,fold_id,group,stat,value:f64,unit,n_forecasts:i64,h_or_all,day_type,reference,interpretation. Unique (method_id,config_id,fit_id,phase,fold_id,group,stat,h_or_all,day_type). h_or_all is all or 1…24 as text. stat ∈ impulse_response,parameter,mean_abs_revision,mean_abs_contribution,mean_signed_contribution,coefficient. Use each statistic in the appropriate units and fit scope; parameter/coefficients include their term identifier in group. Scope-specific folds remain distinct. For fixed estimator parameters evaluated on daily rolling states, fit_id identifies the fixed parameters while origin identifies the exact history cutoff. Refit/append differences must be recorded in model metadata. Joyce must not present a unit impulse, standardized coefficient and mean absolute attribution as a common scale.

**Analytical and score dimensions.** For analytical exports, date is recorded local key, value is f64?, n_hours,n_days are i64 direct support. period is all, train, cv, validation, test, or recorded YYYY-MM/month or YYYY (document exact covered dates); season DJF,MAM,JJA,SON,all; day_type weekday,weekend,all; weekday Mon…Sun/all; hour_bin 00…23/all; time_band overnight 00–05, morning 06–11, afternoon 12–16, evening 17–21, late 22–23, or all. Five weather field IDs are the exact wx_* analytical column names. bin/count_band are frozen labeled bands with edges and closure in EDA README (Q1…Q4, missing, rain dry/wet, temperature 5°C left-closed intervals). adjustment raw or calendar_residual; stat median,q25,q75,mean,pooled_coverage_pct,spearman,paired_difference, or documented qualified statistic e.g. median_homes_complete/median_homes_reporting. Record units, weighting, masks and sparse cells in the definitions. Distinguish a valid zero from no support. Avoid aggregating medians or correlations over preaggregated bins. If Joyce cannot recompute a requested slice from authentic data, disable it or return empty with reason.

SCO metric enum mae,rmse,bias,r2,skill,peak_hour_abs_error,paired_mae_delta. slice ∈ all,horizon,weekday,month,season,evening,demand_band,coverage_band,weekday_horizon; slice_value uses the actual label (weekday_horizon e.g. Mon/20), all for a pooled score. CIs only for the predeclared paired comparison; the main interval uses seven-day blocks and the 14-day check is identified separately in findings. Use a two-sided key-coverage check before any paired calculation. Require y_true agreement to 1e−10. Recomputed scores should match unrounded source within 1e−10 on the same inputs. Ratings and ranks are derived by phase from explicit SCO rows. Use integer horizon labels as strings, calendar months YYYY-MM, demand bands high/other, coverage bands Q1–Q4/missing, evening in/out. Skill and paired differences require a named ref_id; scalar model scores use ref_id=none. Counts mean distinct origins/dates and actual issue-hour pairs. Reject duplicate or extra keys, non-finite forecasts, or incomplete official vectors before publishing. Each mandatory output is versioned within one release; do not join mismatched releases.

**Growth of producer files.** A task checkpoint publishes a named, retrievable revision of its file. During development, statP/mlP/statF/mlF and feature/metric tables accumulate both owned families, folds and eligible configurations. The final release contains CV, validation and final rows, with fit identity for each phase. Merge by the declared key; reject conflicting duplicate rows; do not overwrite earlier phases when exporting final rows. Modelers record explicit ordered transforms separate from raw columns. Shared guide copies and asset pointers refer to a named candidate/release. Only frozen final bundles are required as release models; a development preview must retain its actual fit state long enough for verification, never substitute a final model.

**Local/group XAI.** A local API response repeats the baseline only for transport; visualization shows it once. Publish a fixed time-valid group reference even for a zero revision. Preserve phase/fit/role resolution and underlying sample support. For global day-type views retain day_type=weekday,weekend,all; for horizon use h_or_all. A coefficient or state parameter cites its model-specific term in group; a scalar statistic may be shown beside a distribution of hourly local contributions computed from LOCAL. Parameter uncertainty and prediction intervals are outside scope. Each point is compared at full precision with rtol=0 and the model-specific atol.

**Serving joins.** Only expose recorded historical years and permitted date ranges. A fit-local explanation must join to precisely one PRED by K; LOCAL has one row per K+component, repeated base and point identical across terms. The final UI can derive event context and missing counts from ENRICH; protect realized target-day weather and home counts until reveal. Evidence may be stored in separate files or tables, but the pre-reveal server payload must omit protected fields. Missing calibration/reference intelligence should produce a precise unavailable state, never a convenient zero.

**Forecast-time exclusions:** keep outcome truth separate from the served point. Peak timing error is the absolute difference of the two recorded hour indices on the same day (hours, range 0–23). Four-week, weekly and yesterday references are deterministic, with h alignment in the recorded clock. These rules also govern error heatmaps and CSV export.

### Contract examples (synthetic)

For one illustrative forecast, the first eleven PRED fields in contract order are: ridge, cal_hist_v1, ridge_aug, test, none, 2013-09-01T00:00:00, 2013-09-01T19:00:00, 20, 0.65, 0.62, finalist. The matching LOCAL rows carry that exact K and, for example, (group,base,contribution,point) = (calendar,.50,+.08,.62), (lag,.50,+.06,.62), (history,.50,−.02,.62). A GLOBAL record can report mean_abs_contribution grouped by lag/fit/test/all with n_forecasts=4320, unit kWh per complete home-hour and a train-centering reference. A one-point illustrative error is −.03, absolute error .03. Official metrics require complete origins.

An energy hour with 500 complete homes and 245 kWh of complete-home energy has y=.49. Adding wx_temp_c=6.2, wx_apparent_c=3.7, wx_rh_pct=83, wx_wind_ms=3.1, wx_precip_mm=0.4 must leave .49 intact. A monthly coverage row records percentage and support, e.g. period=2013-02, count_band=all, stat=pooled_coverage_pct, value=98.1, n_hours=672, n_days=28, unit=percent. An unavailable weather feature at a midnight has known_at_issue=false, available_utc=null and a reason such as “historical publication time unverified.” An origin row can be 2013-02-01T00:00:00,cv,F1,true,complete_day. These are parsing and arithmetic examples, never published as trial measurements.

**HOME** · `README.md` · Git

Markdown: objectives, historical panel/unit/date range, product routes, verified scale and sources, setup links, contributors, limitations, results, guide index and a demo link if available. One root entry point. **Verify:** Follow each local link from a clean clone.

**IGNORE** · `.gitignore` · Git

Ordered root allowlist plus V2 and narrow private/bulk exclusions in migration section. Root policy. **Verify:** Check an included guide, an excluded private file and existing tracked files.

**ASSETS** · `v2/docs/assets.md` · Git

One row per asset: logical ID, status, actual source/version, repo or restore path, original working directory, licence/access, size, custodian, permitted recipients, retrieval and verification. Use unknown for unresolved originals. Unique logical ID plus version; includes release name and access procedure. **Verify:** Named consumer can obtain one authorized real input and compare shape/version.

**GUIDE0** · `v2/docs/guides/00_Master_Project_Plan.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**GUIDE2** · `v2/docs/guides/02_Joyce_Execution_Guide.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**PROTOCOL** · `v2/config/protocol.json` · Git

JSON object: version:str, target:str, unit:str, h_min:int=1, h_max:int=24, clock:str, train_start:rt, cv_windows:array of five [start,end_exclusive] pairs, validation_window and test_window:each [start,end_exclusive], selection_rule:str, tolerance:object, benchmark_ids:string array, weather_rule:str, exposure:str. Include status=draft or approved; naming for experiments/roles, common fit-support rules, data eligibility, CV controls and date predicates, validated missing-weather policy, per-method XAI tolerance and tie handling. No dependency on final results. One approved version per comparison; frozen before model selection. **Verify:** Dates, signs, ranking/tie rules and 24h convention match science section. Draft files serve interface design; only approved version authorizes scientific scoring.

**REVIEW** · `v2/docs/acceptance.md` · Git

Append sections A2–A6: task/version, producer, expected vs observed, sample key, test command, outcome pass/fail/blocked, recipient, reviewer, limitation and decision. Include final submission checklist and release commit. Distinguish draft, CV choices, validation-only selection, signed pretest freeze, scientific verification, real UI checks and release acceptance. Consumer comments may link to a tested PR revision without duplicating the log. One entry per evidence check and version. **Verify:** Every mandatory gate links to verifiable evidence and any scientific restriction.

**LEGACY** · `v2/legacy/README.md` · Git

Index the required historical datasets, DE/EDA sources, canonical paths and aliases, versions, working directories, relative layout, access and known limitations. Record the published scientific references. Modelers receive this index for context. It carries no historical modeling prerequisite. **Verify:** A recipient can locate a required DE/EDA input at its documented path.

**BASE** · `Task 2/eda_hourly_history.parquet` · Existing tracked

hour_start:rt; energy_kwh_observed,energy_kwh_complete_homes,avg_kwh_per_complete_home?:f64 kWh (last per complete home); homes_reporting,homes_complete,readings_observed,readings_expected_in_span:i64; coverage_pct_in_span:f64 percent; year,month,day,hour,dayofweek:i32; year_month,day_name:utf8; season:categorical string; is_weekend:bool. The pinned file stores naive datetime64[us] for hour_start. Exact physical column order: hour_start, energy_kwh_observed, energy_kwh_complete_homes, homes_reporting, homes_complete, readings_observed, readings_expected_in_span, coverage_pct_in_span, avg_kwh_per_complete_home, year, month, year_month, day, hour, day_name, dayofweek, is_weekend, season. Retain original representations and ordering. Key hour_start, 19,864 hourly rows in pinned version. **Verify:** Compare original keys and values; validate y = complete energy / complete homes where positive and terminal null where zero.

**PREP** · `v2/data_prep/README.md` · Git source

Run instructions plus committed acquisition, join and feature source in this directory (internal filenames free). Document working dir, dependencies and exact commands for Y1–Y6; preserve input. Include the Y1 source/null/ratio checks, Y5 feature-mutation checks, Y6 per-phase expected counts and exclusions, and the actual fixture row supplied to Joyce. The real source path and synthetic examples are explicitly separate. One reproducible entry document and its implementation. **Verify:** Independent user can build and inspect the declared outputs. Source-only PR first, extend with Y2–Y6.

**WEATHER** · `v2/docs/weather.md` · Git

Source URL/query, coordinates, returned grid, dates, timezone, units, rain interval, retrieval date, attribution; clock rationale, focused DST check, match/missing/duplicate counts and strict predictive verdict with evidence, fallback and recipients. Name the exact WXRAW release/restore path. For partially missing weather publish counts per variable and flag conflicts; do not label an unverified physical time as verified. One versioned source and quality report, updated by Y3/Y6. **Verify:** Reproduce the five-variable join from WXRAW without a new download; check the exact clock scenario, wet-hour lookup, missing counts and predictive verdict.

**ENRICH** · `v2/data/derived/energy_weather_hourly.parquet` · GitHub or authorized private transfer

BASE fields unchanged plus wx_temp_c?,wx_apparent_c?,wx_rh_pct?,wx_wind_ms?,wx_precip_mm?:f64; wx_utc_candidate?:utc,clock_status:str {verified_utc,verified_local,assumed_gmt,ambiguous},wx_match_status:str {full,partial,missing,ambiguous}. Units °C, °C, %, m/s, mm per energy hour. Key hour_start, all input rows in input order; preserve source types and nulls. **Verify:** One-to-one left join. Verify winter/summer, DST and rain at u+1. Count nonnulls per field. On true local-time ambiguous/nonexistent rows without fold evidence keep weather null and clock_status=ambiguous; on assumed_gmt retain explicit scenario label.

**EDA** · `v2/analytics/README.md` · Git source

Methods, actual notebook/script path under analytics/, run command, definitions/filters, chart captions with results and sample support, limitations, source and units, date and weighting conventions. Include numerical weather-bin and homes_complete quartile cutpoints, sample dates, closure and ties, supported combinations, calendar-residual baseline, missing counts and rounding. Bishoy and Joyce use these exact edges for slices and display. One reproducible analytical entry and its source. **Verify:** Regenerate tables, verify existing profile medians against reported rounding.

**PROFILE** · `v2/analytics/profiles.csv` · Git

period,season,day_type,weekday,hour_bin,measure,stat,value?,n_hours,n_days,unit. measure ∈ hourly_panel_energy,evening_minus_overnight. hour_bin=all for a daily contrast. Support is contributing hours and distinct days. Key period,season,day_type,weekday,hour_bin,measure,stat. **Verify:** Median and interquartile profile by hour and day type; sum hourly means only for complete days. Match one filtered cell to the eligible hourly input and report counts.

**DAYS** · `v2/analytics/days.parquet` · Git

date:date,daily_panel_sum?:f64,peak_hour?:i8,peak_level?:f64,evening_mean?:f64,offpeak_mean?:f64,n_hours:i16; types and enumerations in analytical conventions. One row per date. **Verify:** 24 defined hours for daily sum/peak; earliest hour on equal maxima.

**COVER** · `v2/analytics/coverage.csv` · Git

period,count_band,stat,value?,n_hours,n_days,unit; types and enumerations in analytical conventions. One row per period,count_band,stat. **Verify:** Median homes reporting/complete; pooled coverage = 100 × sum observed / sum expected (positive denominator). Match one filtered cell to the eligible hourly input and report counts.

**BINS** · `v2/analytics/weather_bins.csv` · Git

period,season,day_type,time_band,hour_bin,field,bin,adjustment,stat,value?,n_hours,n_days,n_missing:i64,unit. adjustment ∈ raw,calendar_residual. Other types per analytical conventions. Key period,season,day_type,time_band,hour_bin,field,bin,adjustment,stat. One observed-y or residual summary at exactly that grain. **Verify:** Both adjustments can coexist with distinct keys. For temperature verify a raw cell and its adjusted counterpart. Report actual support; missing rain is a separate missing bin. Match one filtered cell to the eligible hourly input and report counts.

**ASSOC** · `v2/analytics/weather_assoc.csv` · Git

period,season,day_type,time_band,hour_bin,field,adjustment,stat,value?,n_hours,n_days,n_missing:i64,unit. Same dimensions as BINS, without bin. stat=spearman and unit=dimensionless. Key period,season,day_type,time_band,hour_bin,field,adjustment,stat. **Verify:** Spearman on pairwise-valid rows; constant or insufficient support yields null. Match one filtered cell to the eligible hourly input and report counts.

**RECUR** · `v2/analytics/recurrence.csv` · Git

period,season,day_type,lag_hours:i16,measure,stat,value?,n_hours,n_days,unit. lag_hours ∈ 24,168. measure ∈ level_pair,lag_difference; level_pair uses stat=pearson, unit=dimensionless; lag_difference uses median,q25,q75, unit=kWh/complete-home-hour. Key period,season,day_type,lag_hours,measure,stat. **Verify:** Matched exact 24/168-hour timestamp pairs; exclude undefined differences. Match one filtered cell to the eligible hourly input and report counts.

**DICT** · `v2/features/dictionary.csv` · Git

feature:str,source:str,formula:str,unit:str,dtype:str,latest_allowed:str,missing_rule:str,model_candidates:JSON string array. One row per candidate. **Verify:** Every candidate has an implementable formula and as-of rule.

**AVAIL** · `v2/features/availability.csv` · Git

origin:rt,feature_group:str,latest_source_time?:rt,latest_source_utc?:utc,available_utc?:utc,known_at_issue:bool,n_valid_bins?:i16,evidence:str. Groups calendar, lag, history, interaction, weather. latest_source_time is the latest recorded source interval START across h=1…24; test each energy interval END ≤ O. known_at_issue applies to all required inputs in that group for this origin. For an incomplete lag group keep available individual cells and their nulls; DICT and per-row masks resolve exact h. Add cutoff_utc?:utc used for weather eligibility. Log future-safe missingness, not a fabricated receipt. Key origin,feature_group. Both clock types distinguished. **Verify:** Forbidden weather stays false. Deterministic calendar may have null measurement timestamps. For weather report the latest admissible receipt and bin count; if blocked leave measurement fields null and state why.

**ORIG** · `v2/data/derived/origins.csv` · Git

origin:rt,phase:str,fold_id:str,eligible:bool,reason:str. Exactly one row per scheduled midnight in the five CV windows, validation and test. Outside CV use none. eligible=true only for a complete measured 24h label vector and calculable benchmark inputs on the fixed common design; missing forecast from a model can never change this flag. Log the terminal partial day outside score windows in PREP. Scoring key is phase,fold_id,origin,h after expansion. Unique origin in disjoint score windows. Keep eligible=false with reason for an actual source issue; disclose any resulting deviation from planned support. **Verify:** Five sets of 30 CV days; 62 validation and 180 test if documented input matches. Expand to 24 keys per eligible day. Count source exclusions once for all methods. Never use one method’s missing forecast as a reason to change the spine.

**statSRC** · `v2/statistical/README.md` · Git source

Entrypoint, dependency pins/lock reference, commands for development runs, complete final replay and cold reload; required feature groups for Youssef; committed implementation and tests in this directory. Document early synthetic examples destined for Joyce and committed source/test entry points. The adjacent features.csv contains staged feature requests for Youssef. One entry document with its independently implemented source. **Verify:** Peer can run a fixture and map a real origin to 24 points.

**statP** · `v2/out/stat/predictions.parquet` · Git

PRED. One forecast per full forecast key; development rows first, frozen final rows after A4 approval. **Verify:** Complete keyed ledger for owned methods, aligned labels, finite points; development rows handed over before final stage.

**statF** · `v2/out/stat/fits.csv` · Git

method_id,config_id,fit_id,phase,fold_id,train_start:rt,train_end:rt,n_train:i64,params:JSON object,warnings:JSON string array,converged?:bool,eligible:bool,elapsed_s:f64,reason:str. Set convergence null for algorithms without an optimizer convergence flag; eligible/finite checks remain required. Use measured elapsed seconds for each attempt, zero only if truly measured. Fit ID distinguishes attempts. Key method_id,config_id,fit_id,phase,fold_id. **Verify:** Record failed fits and explain failure; all scored fits resolve.

**statM** · `v2/out/stat/metrics.csv` · Git

method_id,config_id,phase,fold_id,role,n_origins:i64,n_hours:i64,mae:f64,rmse:f64,bias:f64,r2?:f64. Key method_id,config_id,phase,fold_id,role. **Verify:** Recompute from PRED; r2 null only when undefined.

**statS** · `v2/out/stat/features.csv` · Git

method_id,config_id,stage,group,ordered_features:JSON string array,chosen?:bool,evidence_window?:str,reason:str. stage=request or selected. At request use config_id=request_v1, null chosen/evidence_window and a named candidate group. At selection use the actual config ID, decision, development interval and reason. Univariate ARIMA uses group=target_history with an empty exogenous array. SARIMAX lists actual ordered exogenous inputs. Key method_id,config_id,stage,group. **Verify:** Youssef maps exogenous requests to DICT. ARIMA has an empty exogenous array; SARIMAX selected ordered regressors match the fitted design and transform for the stated configuration.

**statL** · `v2/out/stat/local_xai.parquet` · GitHub or authorized private transfer

LOCAL. Key full forecast key plus component. **Verify:** Every released finalist/hour reconciles; base constant across components.

**statG** · `v2/out/stat/global_xai.csv` · Git

GLOBAL, including day_type and h_or_all. Use matching phase/fit; no pooling of coefficients across incompatible fits. Unique method_id,config_id,fit_id,phase,fold_id,group,stat,h_or_all,day_type. One statistic for the exact group and scope. **Verify:** Check support, units, baseline and matching fit; show interpretation by model.

**statQ** · `v2/out/stat/verification.md` · Git

Markdown: exact version and commands, inputs, test dates, all-24h cold reload max errors, future-mutation test, XAI tests, feature-order check, failures and limitations. Name the exact fit bundle/release and three O values. For each origin record recomputed max absolute point and XAI discrepancies, 24/24 coverage and issue-time input cutoff. Correct failures before releasing that model. One evidence report per producer, updated after final. **Verify:** Three distinct real final origins (early/middle/late) pass every horizon with model tolerance.

**mlSRC** · `v2/ml/README.md` · Git source

Entrypoint, dependency pins/lock reference, commands for development runs, complete final replay and cold reload; required feature groups for Youssef; committed implementation and tests in this directory. Document early synthetic examples destined for Joyce and committed source/test entry points. The adjacent features.csv contains staged feature requests for Youssef. One entry document with its independently implemented source. **Verify:** Peer can run a fixture and map a real origin to 24 points.

**mlP** · `v2/out/ml/predictions.parquet` · Git

PRED. One forecast per full forecast key; development rows first, frozen final rows after A4 approval. **Verify:** Complete keyed ledger for owned methods, aligned labels, finite points; development rows handed over before final stage.

**mlF** · `v2/out/ml/fits.csv` · Git

method_id,config_id,fit_id,phase,fold_id,train_start:rt,train_end:rt,n_train:i64,params:JSON object,warnings:JSON string array,converged?:bool,eligible:bool,elapsed_s:f64,reason:str. Set convergence null for algorithms without an optimizer convergence flag; eligible/finite checks remain required. Use measured elapsed seconds for each attempt, zero only if truly measured. Fit ID distinguishes attempts. Key method_id,config_id,fit_id,phase,fold_id. **Verify:** Record failed fits and explain failure; all scored fits resolve.

**mlM** · `v2/out/ml/metrics.csv` · Git

method_id,config_id,phase,fold_id,role,n_origins:i64,n_hours:i64,mae:f64,rmse:f64,bias:f64,r2?:f64. Key method_id,config_id,phase,fold_id,role. **Verify:** Recompute from PRED; r2 null only when undefined.

**mlS** · `v2/out/ml/features.csv` · Git

method_id,config_id,stage,group,ordered_features:JSON string array,chosen?:bool,evidence_window?:str,reason:str. stage=request or selected. At request use config_id=request_v1, null chosen/evidence_window and a named candidate group. At selection use the actual config ID, decision, development interval and reason. Ridge/XGBoost list ordered raw inputs and group mapping; the fitted transformed order, derived indicators and train centering belong to the corresponding saved fit. Key method_id,config_id,stage,group. **Verify:** Youssef can map every requested ML block to DICT or a documented blocked reason. For selected Ridge/XGBoost inputs verify the stored feature groups and ordered raw columns against that exact configuration, and the transformed order against its saved fit.

**mlL** · `v2/out/ml/local_xai.parquet` · GitHub or authorized private transfer

LOCAL. Key full forecast key plus component. **Verify:** Every released finalist/hour reconciles; base constant across components.

**mlG** · `v2/out/ml/global_xai.csv` · Git

GLOBAL, including day_type and h_or_all. Use matching phase/fit; no pooling of coefficients across incompatible fits. Unique method_id,config_id,fit_id,phase,fold_id,group,stat,h_or_all,day_type. One statistic for the exact group and scope. **Verify:** Check support, units, baseline and matching fit; show interpretation by model.

**mlQ** · `v2/out/ml/verification.md` · Git

Markdown: exact version and commands, inputs, test dates, all-24h cold reload max errors, future-mutation test, XAI tests, feature-order check, failures and limitations. Name the exact fit bundle/release and three O values. For each origin record recomputed max absolute point and XAI discrepancies, 24/24 coverage and issue-time input cutoff. Correct failures before releasing that model. One evidence report per producer, updated after final. **Verify:** Three distinct real final origins (early/middle/late) pass every horizon with model tolerance.

**arimaPK** · `v2/models/arima/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**arimaMD** · `v2/models/arima/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**sarimaxPK** · `v2/models/sarimax/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**sarimaxMD** · `v2/models/sarimax/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**ridgePK** · `v2/models/ridge/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**ridgeMD** · `v2/models/ridge/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**xgboostPK** · `v2/models/xgboost/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**xgboostMD** · `v2/models/xgboost/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**BEN** · `v2/out/benchmarks/predictions.parquet` · Git

PRED. Three method IDs yesterday, weekly, four_week. Constant config_id=rule_v1, fit_id=no_fit, role=benchmark. Full forecast key; no fitted weights. **Verify:** Three rows per O/h across methods; test 24/168/672 lookups including h=24.

**SEL** · `v2/comparison/selection.json` · Git

version:str,decision_date:date,finalists:object keyed by four method IDs each with config_id,features and CV/validation scores, best_trained:str, best_benchmark:str, rule:str, approved_by:str, exposure:str, role_aliases:array of {method_id,config_id,phase,canonical_role,also_represents:string[]}. Include locked_controls by family, chosen_cv and validation metric/support per config, and status=proposed or frozen. Bishoy owns the bytes; Ahmed approves the frozen content and records its commit in REVIEW before final scoring. No final ranking or final fit IDs need to exist when SEL is frozen. One pre-final decision approved by Ahmed. **Verify:** Agree with validation scores; record freeze before opening final V2 results. Keep frozen configuration bytes immutable following approval; identify the signoff and final-fit linkage in REVIEW and model metadata.

**SCO** · `v2/comparison/scores.csv` · Git

phase,fold_id,method_id,config_id,role,ref_id,slice,slice_value,metric,value?:f64,n_days:i64,n_hours:i64,interval_low?:f64,interval_high?:f64,unit:str. For pooled CV only, fold_id=all (never in PRED); include fold scores F1…F5. Use slice=all,slice_value=all for the primary seven-day contrast; the 14-day sensitivity is a separately labeled number in FIND. Store the absolute hour difference between predicted and actual daily peak for peak_hour_abs_error, unit hours. Key phase,fold_id,method_id,config_id,role,ref_id,slice,slice_value,metric. **Verify:** Recompute paired forecasts; intervals only for declared contrast; never average subgroup medians.

**CAS** · `v2/comparison/cases.csv` · Git

date:date,method_id,ref_id,phase,reason,day_mae:f64,ref_mae:f64,n_hours:i16. reason in typical,high_error,trained_win,benchmark_win,low_error. Key phase,method_id,ref_id,reason. Ties earliest date. **Verify:** Select the closest daily MAE to the median, P90 and P10 for typical/high_error/low_error, and largest trained win/loss if present. Use linear quantiles, deterministic earliest-date ties, 24 issued keys and frozen trained/benchmark IDs. Document an absent win category in FIND; a single date may serve multiple reasons.

**FIND** · `v2/docs/findings.md` · Git

Development choices, matched seven-method rankings, defaults vs tuned, paired differences and uncertainties, support, peak/coverage/horizon errors, case rules, exposure, feature/model limitations. One evidence narrative linked to SCO/CAS. **Verify:** Every reported number traceable to score and support; separate selected trained and leading benchmark.

**FIX** · `v2/web/fixtures/product.json` · Git

synthetic:true, meta:object, analytics:array, predictions:array(PRED), local_xai:array(LOCAL), global_xai:array(GLOBAL), scores:array, cases:array. Include reveal states and missing case. Include the Y1, N1 and B1 contributions at J1. Fixture test keys intentionally match within a scenario; synthetic=true is enforced at loader/package level. Final releases reject fixture and mixed-release inputs. Small contract-shaped fixture; never used as release data. **Verify:** One sample per trained explanation type, all five weather fields, consistent values and keys. Only defined preview methods/hours are exposed; labels/fixture flags survive transport.

**API** · `v2/web/backend/interface.md` · Git source

Operation, parameters, response fields/types, filters, error mapping, reveal policy, example per operation. Commit working backend source and its chosen dependency lock within web/backend/. One documented public interface; actual route names documented here. **Verify:** Source builds; contract and error-case tests pass for fixture then authentic data.

**UI** · `v2/web/frontend/README.md` · Git source

React source, versioned dependency specification/lock, start/build commands and five working sections; paths for entry point and UI tests. Includes J4,J5,J8 changes. One runnable frontend with its source. **Verify:** Routes, interactions, XAI, export and accessibility pass against backend.

**SERV** · `v2/release/serving.zip` · GitHub or authorized private transfer

Portable archive with manifest.json (release:str,synthetic:false,clock:str,unit:str,methods:string[],origin_min:rt,origin_max:rt,files:string[]) and chosen real serving tables or data import projection. Secrets excluded. Required logical content is historical profile and hourly views, six analytical datasets or equivalent projections, supported origins, all four finalist and three benchmark curves, both XAI scopes, score/case/selection rows, source metadata and evidence links. Include inputs needed for seven-day historical context and revealed outcome overlays. Derivations must reproduce original keys, counts and units. One reproducible release input independent of internal storage choice. **Verify:** Load real outputs and reconcile one plot, score and explanation per model; no fixture records.

**WEBQA** · `v2/web/verification.md` · Git

Test commands/results, build/version, real forecast keys and reconciled values, mobile and keyboard journeys, valid empty/errors, reveal tests and filtered export round trip. One verification report. **Verify:** All required journeys and output checks pass on authentic data.

**RUN** · `v2/web/RUN.md` · Git

Clean setup, versions/lockfile paths, retrieval and restore, build/run steps, health check, exposure/limits, deployment or tested local launch, rollback. One reproducible runbook. **Verify:** Independent launch from clean checkout and matching data succeeds.

**DEMO** · `v2/release/demo.mp4` · Optional · GitHub or authorized private transfer

Optional MP4 of the working product showing authentic analytics, a complete forecast, XAI, comparison, Methods, attribution and test exposure. **Verify if supplied:** Play the recording and reproduce the shown steps in the released product. J7 and A6 can pass without a recording.

**EXPORT** · `v2/web/export.md` · Git

CSV download specification for the filtered comparison table; header and row content exactly SCO with same filters and displayed precision policy. UTF-8 with header, original numeric precision, no synthetic rows. One row per filtered SCO key; empty allowed with header. **Verify:** Exported keys and unrounded numbers equal the filtered API response end to end.

<a id="part-8"></a>


## Completion checklist

- [ ] Five genuine navigable sections work on a functional React frontend and backend.
- [ ] All four trained models, three benchmarks, four model-specific global/local explanations, cases, heatmaps and filtered CSV are connected.
- [ ] Every published row is authentic; loading/errors, keyboard/mobile, reveal and empty states pass.
- [ ] Clean launch, serving restore and required verification evidence accepted by Ahmed.

A task is accepted after the owner tests it, its consumer can read it at the contracted path, and Ahmed approves the PR to main. If a blocker occurs, identify the failing record or dependency, preserve the evidence, agree the smallest valid correction with the consumer and retest. Use the explicit weather fallback where needed. Change a scientific definition or interface only in a reviewed contract PR with producers and consumers before regenerating affected results. Ahmed can help with difficult non-web technical issues; owners retain responsibility for implementation and corrections. Joyce owns all website changes.

**Pre-merge access.** Use the existing GitHub PR for the tested commit, input version, output paths, test evidence and named consumer acknowledgment. A reviewer checks the PR head or matching Git blob before merge and runs the relevant key, unit, version or cold-load test. If size or access restrictions prevent committing an artifact, the owner privately provides the matching bytes to authorized reviewers at the contracted restore path. Identify its version in the PR and ASSETS. A changed commit or artifact requires renewed checks for the affected outputs. Ahmed merges after acknowledgment. Keep the accepted version retrievable.

**Shared changes.** The owner proposes any incompatible field change before producing data. Ahmed and the relevant model/data/web owners approve its semantics. Update PROTOCOL and the master schema, each affected guide, producer writers and consumer readers/tests, synthetic fixtures, public API/export mapping and release version as applicable. Review paired PR heads together when one needs another, merge in dependency order (or use backward-compatible readers first), and never mix incompatible snapshots. Re-run the affected numerical fixture and real-day slice. On a merge conflict the producer synchronizes with main, resolves with the affected file owner and repeats consumer tests on the new head. Ahmed is sole merger. Joyce corrects web implementation; other members correct their own outputs.
