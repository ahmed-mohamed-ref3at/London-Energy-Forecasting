# Hindcast London V2 - Acceptance Record

Owner: Ahmed Refaat
Status: Local A4.final Approved - A2.lock, A3.weather, A3.features, A3.data, A4.cv, and A4.freeze approved locally on 2026-12-06; A4.final approved locally on 2026-12-07 (2026-12-07T08:18:31Z) under Project Owner Ahmed Refaat's explicit conditional authorization; A5.slice, A5.candidate, and A6 remain Pending.

## Purpose

Record scientific, data, integration and release
acceptance decisions against the approved master plan.

## Acceptance Rules

- Verify actual outputs and their versions.
- Record expected and observed results.
- Use the approved scientific protocol.
- Do not approve unsupported or untested claims.
- Record failures, limitations and corrective actions.
- Recheck affected outputs after corrections.
- Preserve independent implementation freedom.

## Approval Gates

| Checkpoint | Responsibility | Status |
|---|---|---|
| A2.lock | Scientific protocol and interfaces | Approved |
| A3.weather | Weather mapping and eligibility | Approved |
| A5.slice | First authentic forecasting slice | Pending |
| A3.features | Feature validation and leakage checks | Approved |
| A3.data | Data and analytical outputs | Approved |
| A4.cv | CV configuration selection | Approved |
| A4.freeze | Pretest selection freeze | Approved |
| A4.final | Final scientific evaluation | Approved |
| A5.candidate | Website integration and QA | Pending |
| A6 | Final release acceptance | Pending |

## A2 - Scientific Protocol

Protocol version: `2.0` (`status: approved`)
Locked `v2/config/protocol.json` SHA-256: `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`
Original draft `protocol.json` (`2.0-draft.2`) raw SHA-256: `16b245dc29fcb7eb8dbdfe1823cb30457af2fcc5f487335409d42396fa559601`

- **Task / checkpoint:** `A2.lock`
- **Artifact version / commit:** Local working baseline `main` (`d39155a065fc01ade06b9d4e3a05ff53b6ebb480`) + Phase 2A recovered `N1` / reconstructed `B1` interfaces + locked `v2/config/protocol.json` (`2.0`)
- **Producer:** Ahmed Refaat (`PROTOCOL`), Youssef (`Y1`), Noura (`N1`, recovered in Phase 2A), Bishoy (`B1`, reconstructed in Phase 2A), Joyce (`J1`, PR #4 merged into `main`)
- **Reviewer / Authorizer:** Ahmed Refaat (Project Owner — explicit Phase 2B authorization on `2026-12-06`)
- **Verified criteria:**
  - `A1` baseline merged on `main` (`05ce5c8` / PR #1).
  - `Y1` `Task 2/eda_hourly_history.parquet` (`BASE`, SHA-256 `a7a334693b8f92534b0367e4be83b0248a514d5fced7c6e78b64a84ac05a7dfe`): `19,864 x 18`, target ratio max error `0.0`, single terminal null at `2014-02-28T00:00:00`.
  - `J1` `v2/web/fixtures/product.json` (LF SHA-256 `6b5ecccc936e69c7...`, `synthetic: true`) merged on `main`.
  - `N1` (`v2/statistical/README.md`, `v2/out/stat/features.csv` `request_v1`) and `B1` (`v2/ml/README.md`, `v2/out/ml/features.csv` `request_v1`) verified via `15/15` passing pytest checks and `8/8` clean-kernel notebooks.
  - Pinned read-only reference `2013-02-04 h=20` verified: `y_true=0.802572132099`, `weekly=0.830417486193`, signed error `+0.027845354094`.
- **Owner-approved conventions:**
  - Half-open training window predicate `train_start <= target_ts < train_end` (exclusive `train_end`).
  - Inclusive initial persisted state cutoff `state_cutoff = train_end - 1h` (distinct from daily advanced replay state).
  - Original 1% CV tie-breaking rule preserved literally, including lexical ordering for equally complex Ridge configurations.
  - Mandatory historical V1 final-test exposure disclosure retained.
- **Outcome:** `pass` (local activation; GitHub commit/PR integration deferred to Phase 4).
- **Limitations:** `N1`/`B1` interfaces are locally verified in the Phase 2A/2B staging repository and have not yet been pushed to GitHub or reviewed on remote branches.
- **Decision:** **Approved locally (`2026-12-06`)** — authorizes Phase 2B authentic slice (`N4.slice`/`B2.slice`/`B4.slice`), official 5-fold CV, CV benchmarks, and CV development XAI only.

## A3 - Data and Feature Acceptance

### `A3.weather` — Weather Acquisition, Clock Scenario & Predictive Eligibility
- **Task / checkpoint:** `A3.weather`
- **Artifact version / commit:** Merged Youssef PR #3 (`f6504fec7e53dcd9ad249b36d327c608333c9928` on `main` `d39155a065fc01ade06b9d4e3a05ff53b6ebb480`)
- **Producer:** Youssef (`youssef/data-preparation`)
- **Reviewer / Authorizer:** Ahmed Refaat (`2026-12-06`)
- **Verified artifacts & hashes:**
  - `v2/data/raw_weather/source_extract.zip` (`WXRAW`): SHA-256 `a2f6c2c72050f6dba925514c849daee464bc07feaa456bc340d2a340ae41e279`
  - `v2/data/derived/energy_weather_hourly.parquet` (`ENRICH`, `19,864 x 26`): SHA-256 `51ac9a1c28170fc3755209c8b287f79faec9af5bb7bb05ff135d860c8982ec06`
  - `v2/docs/weather.md` (`WEATHER`)
- **Observed verification:** All 18 `BASE` columns preserved identically; `clock_status = assumed_gmt` and `wx_match_status = full` across all 19,864 rows; physical bounds valid; wet-hour `u+1h` check verified at `2011-11-29T15:00:00` (`0.5 == 0.5`); predictive weather lacks historical as-issued release/receipt timestamps.
- **Outcome:** `pass`
- **Decision:** **Approved locally (`2026-12-06`)** — locks `clock_status = assumed_gmt` and mandatory exclusion of weather from all predictive models (realized weather retained for retrospective EDA and post-reveal context only).

### `A3.features` — Modeling Features, Origins & Screening
- **Task / checkpoint:** `A3.features`
- **Artifact version / commit:** Merged Youssef PR #3 (`f6504fec7e53dcd9ad249b36d327c608333c9928` on `main` `d39155a065fc01ade06b9d4e3a05ff53b6ebb480`)
- **Producer:** Youssef (`youssef/data-preparation`)
- **Reviewer / Authorizer:** Ahmed Refaat (`2026-12-06`)
- **Verified artifacts & hashes:**
  - `v2/data/derived/model_rows.parquet` (`FEATURE`, `14,568 x 25`): SHA-256 `56ee4f31d781f47f1a9a838d61bf3f75ccc94e61a215e8e70c2c59be6033af6a`
  - `v2/data/derived/origins.csv` (`ORIG`, `392` eligible origins): LF SHA-256 `b3b8db443bf4b68a...` (raw `20ef732bcecd...`)
  - `v2/features/dictionary.csv` (`DICT`, `18` features): LF SHA-256 `73ceb8793d0e...`
  - `v2/features/availability.csv` (`AVAIL`, `3,035` rows): LF SHA-256 `95f6f7cf4bbe...`
  - `v2/features/screening.csv` (`SCREEN`, `90` rows, `F1-F5`): LF SHA-256 `aa052c47aaae...`
- **Observed verification:** `y_true` matches `BASE` (`max_err = 0.0`); canonical `(month - 1) / 12` harmonics verified (`max_err = 0.0`); lag/history endpoints at `2013-02-04` (`h=1`, `h=24`) verified (`0.0`); `weather_available == False` on all 14,568 rows and all 607 `AVAIL` origins.
- **Outcome:** `pass`
- **Decision:** **Approved locally (`2026-12-06`)**.

### `A3.data` — Complete Data & Analytical Delivery (`Y1`-`Y6`)
- **Task / checkpoint:** `A3.data`
- **Artifact version / commit:** Merged Youssef PR #3 (`f6504fe`) and Joyce `J3` PR #8 (`d39155a`)
- **Producer:** Youssef (`youssef/data-preparation`)
- **Reviewer / Authorizer:** Ahmed Refaat (`2026-12-06`)
- **Verified artifacts:** `v2/analytics/README.md`, `profiles.csv` (`10,720 x 11`), `days.parquet` (`829 x 7`), `coverage.csv` (`408 x 7`), `weather_bins.csv` (`43,332 x 14`), `weather_assoc.csv` (`3,180 x 13`), `recurrence.csv` (`456 x 10`).
- **Outcome:** `pass`
- **Decision:** **Approved locally (`2026-12-06`)**.

## A4 - Model Evaluation and Scientific Freeze

### `A4.cv` — CV Configuration Selection
- **Task / checkpoint:** `A4.cv`
- **Date:** `2026-12-06`
- **Artifact version / baseline commit:** Local working baseline `main` (`d39155a065fc01ade06b9d4e3a05ff53b6ebb480`), locked `v2/config/protocol.json` v2.0 (`2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`)
- **Producers:** Noura (`N2.cv`, `N3.cv`, `N4.dev` CV portion — recovered & corrected in Phases 2A–2C), Bishoy (`B2.cv`, `B3.cv` — reconstructed in Phases 2A–2C)
- **Reviewer / Authorizer:** Ahmed Refaat (Project Owner — explicit conditional Phase 2C authorization on `2026-12-06`, satisfied upon focused correction verification confirming all four CV finalists unchanged)
- **Approved CV Finalists (5/5 eligible CV folds F1–F5, 150 origins / 3,600 hours each; unchanged 1% CV rule):**
  - **ARIMA:** `arima_101` (`order=(1,0,1), trend="c"`, target history only) — Mean CV fold MAE `0.095979` (sole candidate within 1%; `arima_100` honestly excluded due to F3/F4 MLE convergence failures).
  - **SARIMAX:** `sarimax_lag168` (`(1,0,0)×(1,0,0,24), trend="c"`, `calendar + interaction + y_lag168`, train-only `y_lag168` standardization) — Mean CV fold MAE `0.022093` (sole candidate within 1%; `sarimax_seasonal_ma` excluded due to F5 failure; genuine installed default `sarimax_installed_default` failed convergence on F1–F5).
  - **Ridge:** `ridge_cal_int_lag_hist_a0p1` (`alpha=0.1`, 15 features `calendar + interaction + lag + history`, train-only `StandardScaler` on continuous inputs + binary `is_weekend` passthrough) — Mean CV fold MAE `0.022467` (within 1% of min `a10p0=0.022396`, equal 4 groups & 15 features; owner-confirmed original literal lexical tie-break preserved).
  - **XGBoost:** `xgb_cal_int_lag_hist_default` (`XGBRegressor(objective="reg:squarederror", random_state=42, n_jobs=1)` installed defaults `max_depth=6, learning_rate=0.3, n_estimators=100`, 15 features) — Mean CV fold MAE `0.021154` (sole candidate within 1%; `+3.745%` ahead of runner-up `d4_lr0p05_n250=0.021946`).
- **Required Phase 2C Validation Controls (`[2013-07-01, 2013-09-01)`, 62 origins / 1,488 hours, trained on `[2012-07-01, 2013-07-01)` 8,760h):**
  - **ARIMA (`N6.val`):** `arima_default` (`default`), `arima_101` (`finalist`).
  - **SARIMAX (`N6.val`):** `sarimax_installed_default` (`default`, genuine statsmodels `(1,0,0)×(0,0,0,0), trend=None`), `sarimax_order000_c` (`candidate`, preserved Noura PR #9 `(0,0,0), trend="c"` calendar baseline), `sarimax_reference` (`reference`, verified EXP-2 historical `M`), `sarimax_lag168` (`finalist`; also `selected_block_untuned` via identical-fit `role_aliases`).
  - **Ridge (`B5.val`):** `ridge_cal_a1` (`default`), `ridge_cal_int_lag_hist_a1` (`candidate` / `selected_block_untuned` via `role_aliases`), `ridge_cal_int_lag_hist_a0p1` (`finalist`).
  - **XGBoost (`B5.val`):** `xgb_cal_default` (`default`), `xgb_cal_reference` (`reference`, regularized calendar-only control with disclosed `historical_task3_verified=false`), `xgb_cal_int_lag_hist_default` (`finalist`; also `selected_block_untuned` via identical-fit `role_aliases`).
- **Verified Pre-Activation Evidence & Artifact Hashes:**
  - `v2/out/stat/predictions.parquet`: `4c7564d52d8c99ae7545b5c8a0c2a06ebd25dd69e4312f1758890907d367f44a` (`30,240` CV rows)
  - `v2/out/stat/fits.csv`: `fa90a98157327631925d08aa2c45048cb65bbc4b5a26cf8ed792ef9d258a88ea` (`55` CV fit rows incl. 5 genuine `sarimax_installed_default` records)
  - `v2/out/stat/metrics.csv`: `20ec167cf157d0b15a7c9c693d429fdd37859188359697d35ce81ccef714e5ef` (`42` CV metric rows; independent recomputation max err `0.00e+00 <= 1e-10`)
  - `v2/out/ml/predictions.parquet`: `ccc973fdcd51318f535d3486878a939fab942fbe681c539385bc8dca95b719e7` (`46,800` CV rows)
  - `v2/out/ml/fits.csv`: `bde446a940ac7f9a7652a750158ee129264e14ff9d3f5cece3074d5d24b16071` (`75` CV fit rows)
  - `v2/out/ml/metrics.csv`: `4c2e2a33de1ee93c4f8ed6d38fae867ef5099d97fbb2147d17f7104f39b21afa` (`65` CV metric rows; independent recomputation max err `1.11e-16 <= 1e-10`)
  - `v2/out/benchmarks/predictions.parquet`: `2f21d7f0fcf4f60d99d99133b6772c70cd655afd8c6fd42d9de517945e7eb154` (`10,800` CV rows)
  - Focused corrections audit: `reports/phase2c_focused_corrections_audit.json` (`64c1d90b2554c22a4fe9b0a27063b76fefd292cc27ead68ce986880664c9052c`)
- **Focused Corrections Verified Prior to Activation:**
  1. Genuine installed statsmodels default `sarimax_installed_default` (`(1,0,0)×(0,0,0,0), trend=None`, `CALENDAR_7`) executed on F1–F5; failed MLE convergence on all 5 folds (`converged=false, eligible=false`, preserved honestly in `statF` without invented scores); Phase 2B `(0,0,0), trend="c"` baseline preserved verbatim as `sarimax_order000_c` (`role="candidate"`).
  2. Partial-support skill corrected to identical paired keys only: `arima_100` (F1/F2/F5, `2,160h` diagnostic skill vs weekly `-2.1737`, vs yesterday `-3.4368`), `sarimax_seasonal_ma` (F1–F4, `2,880h` diagnostic skill vs weekly `+0.3089`, vs yesterday `-0.0149`); official 5-fold comparison skill set to `null` (ineligible).
  3. Historical Task 3 reference audit: `sarimax_reference` (`M`) verified directly in EXP-2; `London_Energy_Forecasting_Task_3_Technical_Report.pdf` is unavailable locally so historical Task 3 Ridge/XGBoost parameters cannot be authenticated (unsupported Ridge alias removed; `xgb_cal_reference` explicitly marked `historical_task3_verified=false`).
  4. Scientific interpretation guards confirmed: feature-informed models outperformed benchmarks on aggregate CV MAE, not in every fold (e.g., on F3, `yesterday=0.024077` outperformed `sarimax_lag168=0.025686`, `ridge_a0p1=0.027365`, and `xgb_default=0.028737`).
- **Outcome:** `pass` (local Phase 2C activation; GitHub integration deferred to Phase 4).
- **Remaining Scientific Limitations:** Predictive weather remains excluded under `A3.weather` fallback (`assumed_gmt`); nonseasonal ARIMA retains strong lag-24/168 residual ACF; `sarimax_installed_default` fails convergence without an intercept; external Task 3 PDF absent locally for Ridge/XGBoost historical parameter verification; final historical test period `[2013-09-01, 2014-02-28)` was previously exposed in V1; no remote GitHub commit/PR/contributor review has occurred yet.
- **Decision:** **Approved locally (`2026-12-06`)** — authorizes Phase 2C official validation (`N6.val`, `B5.val`), validation benchmarks (`N4.dev`), validation development XAI (`N5.dev`, `B4.dev`), and unified development comparison (`B6.select` -> dev `scores.csv` + proposed `selection.json`). **Stops strictly before `A4.freeze` and all Phase 2D final refit/test/persistence stages.**

### `A4.freeze` — Pretest Selection Freeze
- **Task / checkpoint:** `A4.freeze`
- **Date:** `2026-12-06`
- **Status:** **Approved locally (`2026-12-06`)** — authorizes Phase 2D final refits (`N6.fit`, `B5.fit`), final benchmarks (`N4.final`), final XAI (`N5.final`, `B4.final`), model persistence (`v2/models/*`), cold-reload verification (`N6.verify`, `B5.verify`), and final unified comparison (`B6.final`). **Stops strictly before `A4.final` independent scientific review.**
- **Producer:** Bishoy (`v2/comparison/selection.json`, `v2/comparison/scores.csv` — reconstructed in Phases 2A–2D) with Noura statistical ledgers (`v2/out/stat/*`, `v2/out/benchmarks/*`)
- **Reviewer / Authorizer:** Ahmed Refaat (Project Owner — explicit conditional Phase 2D authorization on `2026-12-06`, satisfied upon focused historical Task 3 reference closure confirming zero change to finalists or validation leaders)
- **Frozen Pretest Selection Identity (IMMUTABLE AFTER FREEZE):**
  - `v2/comparison/selection.json` (`status = "frozen"`): SHA-256 `a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`
  - Locked `v2/config/protocol.json` (`2.0`, `approved`): SHA-256 `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`
- **Supporting Pre-Freeze Development Artifact Hashes (Zero `phase="test"` rows; `v2/models/` absent at freeze):**
  - `v2/comparison/scores.csv` (CV + validation): `cb306329db78707a68ad98d24ab4a2ba9a3cedcf14cdb9e400fee1f13730542a`
  - `v2/out/stat/predictions.parquet` (CV + validation): `0e00276bf761e862660bb050d43da5a7aec49b34df5d61affcaab523b74e43bf`
  - `v2/out/stat/fits.csv` (CV + validation): `9845e73080e670e7e62e0696fd61cae2ea768091403ee25d442bf5cb1c1d6968`
  - `v2/out/stat/metrics.csv` (CV + validation): `091ea8ab43388a2af423c054a2d8fd4cbafd218df63c526ea758b8872e17c337`
  - `v2/out/ml/predictions.parquet` (CV + validation, post Task 3 closure): `01774c096e55f52e1411e5c509a4bbd90c627b9e962bd9a8943f7cfb27f5041d`
  - `v2/out/ml/fits.csv` (CV + validation, post Task 3 closure): `68163e56c3cc21f174c071787f9fa9b41392f253bde64fcfe880f1cc9b2727e5`
  - `v2/out/ml/metrics.csv` (CV + validation, post Task 3 closure): `570079dee658ef4ff348f16c80c45e12312f5d35693cabdd46ff1f403df953b8`
  - `v2/out/benchmarks/predictions.parquet` (CV + validation): `6ff85b85b6b2b411dcd9210bffe7206b3bcbaebe609af3f4d08f9e52e84a1943`
  - External read-only Task 3 reference PDF (`London_Energy_Forecasting_Task_3_Technical_Report.pdf`): `14358cedb3dc2edb3ca2b458f9a043a8b0d990d66e22e053faeda5628d26b427`
- **Frozen Validation-Selected Leaders (Predeclared Rules):**
  - **`best_trained = xgboost`** (`xgb_cal_int_lag_hist_default`, Val MAE `0.009837`, `+0.546%` above raw validation minimum `sarimax_lag168` `0.009783`, selected via locked within-1% lower-CV-MAE tie-breaker: CV MAE `0.021154` < `0.022093`).
  - **`best_benchmark = weekly`** (`rule_v1`, Val MAE `0.010285`, ahead of `four_week` `0.012416` and `yesterday` `0.013388`).
- **Frozen Final Refit Recipes (ALL FOUR Retained Trained Families; Train `[2012-07-01, 2013-09-01)`, `10,248`h; Initial `state_cutoff = 2013-08-31T23:00:00`):**
  1. **ARIMA:** `arima_101` — `ARIMA(order=(1,0,1), trend="c")`, target history only -> `v2/models/arima/{bundle.zip, metadata.json}`
  2. **SARIMAX:** `sarimax_lag168` — `SARIMAX(order=(1,0,0), seasonal_order=(1,0,0,24), trend="c", enforce_stationarity=False, enforce_invertibility=False, concentrate_scale=True, method="lbfgs", maxiter=200, low_memory=True)`, 10 features (`CALENDAR_7 + INTERACTION_2 + y_lag168`), train-only `y_lag168` z-score -> `v2/models/sarimax/{bundle.zip, metadata.json}`
  3. **Ridge:** `ridge_cal_int_lag_hist_a0p1` — `Ridge(alpha=0.1, fit_intercept=True)`, 15 features (`CALENDAR_7 + INTERACTION_2 + LAG_3 + HISTORY_3`), train-only `StandardScaler` on 14 continuous features + binary `is_weekend` passthrough -> `v2/models/ridge/{bundle.zip, metadata.json}`
  4. **XGBoost:** `xgb_cal_int_lag_hist_default` — `XGBRegressor(objective="reg:squarederror", random_state=42, n_jobs=1)` (verified `xgboost==3.4.1` defaults: `max_depth=6, learning_rate=0.3, n_estimators=100, tree_method="auto", subsample=1.0, colsample_bytree=1.0, reg_alpha=0, reg_lambda=1, min_child_weight=1, gamma=0`), 15 raw numeric features, no early stopping -> `v2/models/xgboost/{bundle.zip, metadata.json}`
- **Predeclared Final Test Experimental Controls (Scored separately from primary 7-method `SCO`):**
  - ARIMA: `arima_default` (`default`), `arima_101` (`finalist`).
  - SARIMAX: `sarimax_installed_default` (`default`, preserved honestly if non-convergent), `sarimax_order000_c` (`candidate`), `sarimax_reference` (`reference`), `sarimax_lag168` (`finalist`, aliases `selected_block_untuned`).
  - Ridge: `ridge_cal_a1` (`default`), `ridge_cal_int_lag_hist_a1` (`candidate`, aliases `selected_block_untuned`), `ridge_cal_int_lag_hist_a0p1` (`finalist`).
  - XGBoost: `xgb_cal_default` (`default`), `xgb_cal_reference` (`reference`, authenticated Task 3 `XGBoost-09`), `xgb_cal_int_lag_hist_default` (`finalist`, aliases `selected_block_untuned`).
- **Focused Historical Task 3 Reference Closure Verified Before Freeze:**
  - Authenticated Task 3 `XGBoost-09` (`max_depth=6, learning_rate=0.03, n_estimators=150, CALENDAR_7` with train-only cyclical `StandardScaler`) executed as `xgb_cal_reference` (V2 CV MAE `0.033085` vs Task 3 `0.03308`; Val MAE `0.015558` vs Task 3 `0.01556`). Prior Phase 2A–2C regularized calendar control preserved verbatim as `xgb_cal_reg_control` (`candidate`).
  - Confirmed Ridge Regression is absent from Task 3 PDF; no historical Ridge recipe fabricated or aliased.
  - Confirmed ARIMA (`ARIMA-00`/`ARIMA-03`) and SARIMAX (`SARIMAX-00` non-convergent installed default / `SARIMAX-04` structured calendar reference) consistency.
- **Pretest Non-Exposure Proof & Local-vs-Remote Governance Disclosure:**
  - Verified programmatically before freeze: zero `phase="test"` rows exist in `statP`, `mlP`, `BEN`, `statF`, `mlF`, or `SCO`, and `v2/models/` does not exist.
  - A durable **local-only pretest Git commit** is recorded in `working_repository/` immediately upon freeze (with remote push disabled `DISABLED_LOCAL_ONLY`). Under the owner's local-only Phase 2D policy, remote GitHub PR creation, remote commit signing, and remote contributor review remain deferred to Phase 4; this local pretest freeze commit does not impersonate any contributor or fabricate remote GitHub acceptance.
- **Remaining Scientific Limitations:**
  - Mandatory V1 exposure disclosure: **The final historical test period `[2013-09-01, 2014-02-28)` was previously exposed in V1 (Task 3 PDF pp. 42–44) and is not a genuinely unseen holdout.**
  - Predictive weather remains excluded under approved `A3.weather` fallback (`assumed_gmt`).
  - No historical Task 3 Ridge recipe exists; `sarimax_installed_default` fails convergence without an intercept.
  - Independent scientific verification (`A4.final`) and website integration (`A5.slice`, `A5.candidate`, `A6`) remain strictly `Pending`.

### `A4.final` — Final Scientific Evaluation & Operational Release Acceptance
- **Task / checkpoint:** `A4.final`
- **Approval Date / Time:** `2026-12-07 10:18:31 +0200` (`2026-12-07T08:18:31Z`)
- **Authorization Basis (Truthful Governance Record):** Executed via **Project Owner Ahmed Refaat's explicit conditional authorization** (`2026-12-07`), authorizing automatic local approval of `A4.final` if and only if all mandatory preflight checks, exact byte-for-byte application of Codex's verified 17-file documentation correction package, and all post-application integrity and consumer-contract checks pass. This is an owner-authorized conditional execution, not an independently invented approval.
- **Independent Audit Trail:**
  - **Phase 3A Independent Scientific Audit (Codex):** Verdict `CONDITIONALLY READY — REQUIRED FOCUSED CORRECTIONS` (`0` Critical, `1` High `P3-01`, `3` Medium `P3-02`–`P3-04`). Independently verified all published final test scores (`XGBoost` `0.016501`, `SARIMAX` `0.018827`, `Ridge` `0.019305`, `Weekly` `0.023580`, `Yesterday` `0.024478`, `Four-week` `0.027476`, `ARIMA` `0.116570`; `-30.02%` MAE reduction for `XGBoost` vs. `Weekly`), paired moving-block bootstrap intervals (`7`-day `[-0.010377, -0.004045]`, `14`-day `[-0.010009, -0.003741]`), frozen selection, persisted pretest bundles, fresh-process cold reloads (`0.0` drift across `288` points), leakage perturbations, and all `17,280` published final local explanations.
  - **Phase 3C Targeted Acceptance Review (Codex):** Verdict `READY FOR A4.FINAL OWNER APPROVAL WITH ACCEPTED LIMITATIONS` (covering the corrected review copy; evidence preserved permanently under `reports/independent_audit_archive/phase3c_targeted_review/`).
  - **Verified Documentation Correction Package:** `phase3c_documentation_corrections.zip` (`1,200,464` B, SHA-256 `a856bd578658174ff12411d35ca5d186b82de4d81145b6ac2ff080b3bf82755e`).
- **Pre- and Post-Application Verification Summary:**
  - `9/9` mandatory preflight checks passed prior to modifying any file; timestamped backup created outside `working_repository/`.
  - `17/17` destination `before_sha256` and `17/17` applied `after_sha256` matched verbatim (100% byte-identical to Codex's accepted review copy).
  - `46/46` protected Phase 2D scientific artifacts unchanged (including frozen `v2/comparison/selection.json` SHA-256 `a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`, approved working `v2/config/protocol.json` CRLF SHA-256 `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331` / Git LF blob `e24aca7579aeb4f0d64548a46b0e7112a167083e93741f29d936123f538f699e`, `4/4` saved model bundles and metadata, `8/8` notebooks with `52/52` code cells and `14/14` embedded figures, all canonical datasets, ledgers, `scores.csv`, `cases.csv`, validators, tests, contributor archives, `handover/slice_20130204/`, and `v2/web/`).
  - `64/64` handover counterparts and `29/29` Joyce consumer manifest references verified; local pretest Git commit unchanged at `696e1ed6bfc2034b0d68c4af74a46d543262477d` (push `DISABLED_LOCAL_ONLY`); `0` unexpected scientific changes and `0` new material blockers.
  - Codex-reviewed post-correction `v2/docs/acceptance.md` SHA-256 (prior to this owner-authorized `A4.final` approval entry): `2e3427ae37318bead6149da3ef9f3fdedf1b4ea78fe36493793b5e2074bb5afe`.
- **Preserved Finding Dispositions (Honest Release Posture — `P3-01`, `P3-02`, and `P3-03` were NOT technically resolved):**
  - **`P3-01` (High):** Accepted limitation with operational documentation (`v2/docs/operation_guide.md` Mode A vs. Mode B; clean canonical-inputs-only CV/validation CLI regeneration remains unavailable).
  - **`P3-02` (Medium):** Accepted technical limitation (matching default MKL environment reproduced `SARIMAX` F5 and final predictions with `0.0` difference; single-thread final refit differed by `+0.000002288` MAE / `max_abs = 0.000205709` with convergence warning; persisted bundle replay remains verified).
  - **`P3-03` (Medium):** Deferred with mandatory website integration safeguards (existing scientific validators `stat_contracts.py` and `ml_contracts.py` remain unchanged; Phase 5 website import/serving MUST enforce the full 7-point scoped XAI contract — `target_ts = origin + (h - 1) hours`, actual schemas `PRED.y_pred`/`base`/`contribution`/`point`/`explanation_method`, tolerances `1e-6` ARIMA/SARIMAX/Ridge and `1e-5` XGBoost, hard reject without silent repair — before `A5.slice`/`A5.candidate`).
  - **`P3-04` (Medium):** Corrected and independently verified by Codex Phase 3C in `v2/docs/findings.md` and notebook Markdown cells.
- **Mandatory Historical V1 Exposure & Scope Disclosure:** The final test window `[2013-09-01, 2014-02-28)` (`180` origins / `4,320` hours) was previously exposed in V1 (`Task 3` Technical Report pp. 42–44) and is not a genuinely unseen holdout. Predictive weather remains excluded (`assumed_gmt`).
- **Operational Release Acceptance Scope:** **Approved locally (`2026-12-07`)** for **Mode A — Operational Release** with accepted/deferred limitations, establishing readiness for separately planned Phase 4 GitHub integration. Downstream website and deployment gates **`A5.slice`, `A5.candidate`, and `A6` remain strictly `Pending`**.

## A5 - Website Integration Acceptance

Pending evidence (`A5.slice` and `A5.candidate` remain Pending; Joyce website integration deferred to Phase 5).

## A6 - Final Release Acceptance

Pending evidence.

Release commit: Pending.

## Evidence Record Template

Use one record per check and tested version.

- Task / checkpoint:
- Artifact version / commit:
- Producer:
- Recipient:
- Reviewer:
- Expected result:
- Observed result:
- Sample key:
- Test command:
- Evidence location:
- Outcome: pass / fail / blocked
- Limitations:
- Decision:
- Corrective action (if required):

## Final Submission Checklist

- [x] Canonical data and lineage verified.
- [x] Weather and feature eligibility verified.
- [x] Scientific protocol approved.
- [x] Four trained model families evaluated.
- [x] Three benchmarks evaluated.
- [x] Fair comparison on common evaluation keys.
- [x] Pretest selection freeze recorded.
- [x] Global and local explanations verified.
- [x] Saved models independently reloaded.
- [ ] React frontend and backend verified.
- [ ] CSV export verified.
- [ ] Website launch verified.
- [x] Documentation and limitations reviewed.
- [ ] Final release commit approved.

A4.final is Approved locally (2026-12-07); A5.slice, A5.candidate, and A6 remain Pending.
