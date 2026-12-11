# Hindcast London V2 — Scientific Findings & Unified Model Comparison (`FIND`)

- **Owner:** Bishoy (`bishoy/ml-modeling`, `B6.final`) incorporating Noura's statistical & benchmark ledgers (`v2/out/stat/*`, `v2/out/benchmarks/*`)
- **Primary Traceable Sources:** `v2/comparison/scores.csv` (`SCO`, `67,639` rows), `v2/comparison/selection.json` (`SEL`, `status="frozen"`, SHA-256 `a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`), `v2/comparison/cases.csv` (`CAS`, `5` rows), `v2/out/stat/{metrics.csv, fits.csv, global_xai.csv, verification.md}`, `v2/out/ml/{metrics.csv, fits.csv, global_xai.csv, verification.md}`
- **Locked Scientific Protocol:** `v2/config/protocol.json` (`version="2.0"`, `status="approved"`, SHA-256 `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`)
- **Target & Units:** `avg_kwh_per_complete_home` (`kWh per complete home-hour`); timezone-naive meter clock explicitly labeled `assumed_gmt`
- **Mandatory Historical Exposure Disclosure:** **The final historical test period `[2013-09-01, 2014-02-28)` was previously exposed in V1 (`London_Energy_Forecasting_Task_3_Technical_Report.pdf`, pp. 42–44) and is not a genuinely unseen holdout.**
- **Governance & Revision Status:** Pretest selection was frozen at `A4.freeze` (local pretest Git commit `696e1ed6bfc2034b0d68c4af74a46d543262477d`) strictly prior to any final refitting or test scoring; `v2/comparison/selection.json` bytes remained 100% immutable after final scoring. Independent scientific verification (`A4.final`) remains `Pending`. **Phase 3B Narrative Revision (`2026-12-07`, addressing Codex finding `P3-04`):** Supersedes earlier Phase 2D interpretive wording in Sections 3, 4, 6–8, 10, 12, 14, and 16 to align the ARIMA last-innovation mechanism with the conditional one-step-ahead counterfactual (`observed - conditional_one_step_forecast`, noting `23:00` exceeded the unconditional fitted constant on `121/180` final days) and to qualify Monday, holiday, and weather mechanisms explicitly as hypotheses rather than tested causal effects. All underlying quantitative metrics, intervals, dates, and model artifacts remain 100% unchanged. See `v2/docs/scientific_release_decisions.md` and `v2/docs/operation_guide.md` for release dispositions and operating boundaries.

---

## 1. Final Ranking of All Seven Methods

All four trained model families (`ARIMA`, `SARIMAX`, `Ridge`, `XGBoost`) and all three deterministic benchmarks (`Yesterday`, `Weekly`, `Four-week`) were evaluated on the identical canonical final test scoring spine (`180` midnight origins, `4,320` hourly observations spanning `[2013-09-01T00:00:00, 2014-02-28T00:00:00)`, exact `0.0` `y_true` disagreement across all 7 methods). Every trained family was refitted once on `[2012-07-01T00:00:00, 2013-09-01T00:00:00)` (`10,248` hours, inclusive initial `state_cutoff = 2013-08-31T23:00:00`) with fixed fitted parameters during final evaluation.

| Final Rank | Method (`method_id`) | Config (`config_id`) | Role | MAE (kWh) | RMSE (kWh) | Bias (kWh) | R² (regression) | Skill vs `weekly` | Paired Δ MAE vs `weekly` | Peak-Hour Abs Err (h) |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| **1** | **`xgboost`** *(frozen `best_trained`)* | `xgb_cal_int_lag_hist_default` | `finalist` | **0.016501** | **0.024626** | +0.001926 | **0.974217** | **+0.300209** (+30.02%) | **−0.007079** | 0.222 |
| **2** | **`sarimax`** | `sarimax_lag168` | `finalist` | 0.018827 | 0.028612 | **+0.000538** | 0.965196 | +0.201577 (+20.16%) | −0.004753 | 0.228 |
| **3** | **`ridge`** | `ridge_cal_int_lag_hist_a0p1` | `finalist` | 0.019305 | 0.027804 | −0.004816 | 0.967133 | +0.181312 (+18.13%) | −0.004275 | **0.206** |
| **4** | **`weekly`** *(frozen `best_benchmark`)* | `rule_v1` | `benchmark` | 0.023580 | 0.035091 | −0.004334 | 0.947650 | 0.000000 (ref) | 0.000000 | 0.250 |
| **5** | **`yesterday`** | `rule_v1` | `benchmark` | 0.024478 | 0.039530 | −0.000562 | 0.933568 | −0.038092 (−3.81%) | +0.000898 | 0.283 |
| **6** | **`four_week`** | `rule_v1` | `benchmark` | 0.027476 | 0.039463 | −0.012724 | 0.933792 | −0.165200 (−16.52%) | +0.003895 | 0.361 |
| **7** | **`arima`** | `arima_101` | `finalist` | 0.116570 | 0.149529 | −0.043197 | 0.049437 | −3.943543 (−394.35%) | +0.092990 | 11.711 |

*Note on R²:* Here `R² = 1 - SSE/SST` is the continuous regression coefficient of determination computed against the sample mean of `y_true` on each evaluation scope; it measures variance explained on continuous kWh demand and is **not** classification accuracy.

---

## 2. Validation-Selected Model vs. Strongest Benchmark

Pre-freeze selection rules locked separately on validation (`[2013-07-01, 2013-09-01)`, `62` days / `1,488`h):
- **Validation-selected trained leader (`best_trained = xgboost`):** On validation, `sarimax_lag168` achieved the lowest raw validation MAE (`0.009783`), whereas `xgb_cal_int_lag_hist_default` achieved `0.009837` (`+0.546% <= 1.000%` tolerance band). Applying the locked protocol tie-breaker (lower mean CV fold MAE: `0.021154 < 0.022093`) selected `xgboost`. We explicitly distinguish raw validation minimum (`sarimax`) from tie-break-selected `best_trained` (`xgboost`).
- **Validation-selected benchmark leader (`best_benchmark = weekly`):** `weekly` (`0.010285`) led `four_week` (`0.012416`) and `yesterday` (`0.013388`) cleanly without tie.
- **Final test contrast (`xgboost` vs. `weekly`, `180` paired days / `4,320`h):**
  - `xgboost` MAE = `0.016501` vs. `weekly` MAE = `0.023580`.
  - Observed paired MAE difference (`xgboost - weekly`) = **`−0.007079` kWh/complete home-hour** (`+30.02%` MAE skill; RMSE reduced by `29.82%` from `0.035091` to `0.024626`).
  - Daily win-rate: `xgboost` achieved strictly lower daily MAE than `weekly` on **`125` of `180` days (`69.4%`)**, while `weekly` beat `xgboost` on **`55` of `180` days (`30.6%`)**.
- **Product retention confirmation:** All four trained families and all three benchmarks completed their full scientific lifecycle and remain persisted/available for downstream comparison and explainability.

---

## 3. Persistence of Gains Across the Final Period

Gains by the three feature-informed trained models (`xgboost`, `sarimax`, `ridge`) over all three deterministic benchmarks persisted from development into the 180-day autumn/winter test period and **widened substantially**:
- On the summer validation window (`July–August 2013`), `xgboost` led `weekly` by `+4.36%` skill (`0.009837` vs `0.010285`) and `sarimax` led by `+4.88%` (`0.009783`).
- On the 180-day autumn/winter final period (`September 2013–February 2014`), `xgboost` expanded its lead to **`+30.02%` skill**, `sarimax` to **`+20.16%`**, and `ridge` to **`+18.13%`**.
- `xgboost` ranked **#1 in all 6 final months (`2013-09` through `2014-02`)**, **both seasons (`SON`, `DJF`)**, **both evening peak and off-peak hours**, **both demand bands (`high`, `other`)**, and **both populated coverage bands (`Q1`, `Q2`)**.
- **Honest subgroup exception:** On **Mondays** (`624`h), `sarimax` (`0.019646`) and `weekly` (`0.020356`) outperformed `xgboost` (`0.021374`) and `ridge` (`0.028315`). One plausible hypothesis — not isolated via a separate controlled Monday-transition ablation — is Sunday-to-Monday lag carryover through `y_lag24` and `y_prevday_*` (discussed in Sections 10 and 12).
- **Historical context vs. Task 3 V1:** In historical Task 3 (`London_Energy_Forecasting_Task_3_Technical_Report.pdf`, pp. 42–44), the calendar-only `SARIMAX-04` (`0.02404`, reproduced in V2 as `sarimax_reference` at `0.023992`) failed to beat `weekly` (`0.023580`). Adding admissible pre-origin energy lags and history features in V2 corresponded to moving from a slight deficit (`−1.75%`) to a consistent positive skill (`+18.1%` to `+30.0%`).

---

## 4. CV, Validation, and Final Test Performance Progression

| Method | CV Pooled MAE (`3,600`h, Feb–Jun) | CV Skill vs `weekly` | Validation MAE (`1,488`h, Jul–Aug) | Val Skill vs `weekly` | Final Test MAE (`4,320`h, Sep–Feb) | Test Skill vs `weekly` |
|---|---:|---:|---:|---:|---:|---:|
| **`xgboost`** (`xgb_cal_int_lag_hist_default`) | **0.021154** | **+39.15%** | 0.009837 | +4.36% | **0.016501** | **+30.02%** |
| **`sarimax`** (`sarimax_lag168`) | 0.022093 | +36.45% | **0.009783** | **+4.88%** | 0.018827 | +20.16% |
| **`ridge`** (`ridge_cal_int_lag_hist_a0p1`) | 0.022467 | +35.37% | 0.010148 | +1.33% | 0.019305 | +18.13% |
| **`weekly`** (`rule_v1`) | 0.034764 | 0.00% | 0.010285 | 0.00% | 0.023580 | 0.00% |
| **`yesterday`** (`rule_v1`) | 0.024745 | +28.82% | 0.013388 | −30.17% | 0.024478 | −3.81% |
| **`four_week`** (`rule_v1`) | 0.036629 | −5.36% | 0.012416 | −20.72% | 0.027476 | −16.52% |
| **`arima`** (`arima_101`) | 0.095979 | −176.09% | 0.051723 | −402.89% | 0.116570 | −394.35% |

**Observed phase-to-phase differences (descriptive historical context; weather and holiday indicators were not predictive model inputs):**
- **CV (`Feb–Jun 2013`):** Spans late winter through early summer, including March–April (`F2`–`F3`). Across all five folds, `weekly` recorded MAE `0.034764` while `yesterday` achieved `0.024745`.
- **Validation (`Jul–Aug 2013`):** Mid-summer period with lower overall demand amplitude and smaller week-over-week deviations; all competitive methods compressed near `0.0098–0.0103`.
- **Final Test (`Sep 2013–Feb 2014`):** Spans autumn (`SON`) and winter (`DJF`), trained on `10,248`h covering an entire prior annual cycle (`Jul 2012–Aug 2013`). On this window, `xgboost` (`0.016501`) achieved `12.35%` lower MAE than `sarimax` (`0.018827`) and `14.52%` lower MAE than `ridge` (`0.019305`).

---

## 5. Default, Reference, Untuned, and Selected Configuration Comparisons

Predeclared experimental controls scored across CV, validation, and final test (stored separately from the primary 7-method `SCO` leaderboard):

| Family | Config (`config_id`) | Experimental Role / Provenance | CV Mean MAE (`5` folds) | Val MAE (`1,488`h) | Test MAE (`4,320`h) |
|---|---|---|---:|---:|---:|
| **ARIMA** | `arima_default` | Installed default `(0,0,0)+c` (Task 3 `ARIMA-00`) | 0.118784 | 0.106190 | 0.125258 |
| **ARIMA** | `arima_101` | Tuned finalist `(1,0,1)+c` (Task 3 `ARIMA-03`) | **0.095979** | **0.051723** | **0.116570** |
| **SARIMAX** | `sarimax_installed_default` | Installed default `(1,0,0)×(0,0,0,0), trend=None` (Task 3 `SARIMAX-00`) | *Ineligible* (0/5 conv) | *Ineligible* (non-conv) | *Ineligible* (non-conv) |
| **SARIMAX** | `sarimax_order000_c` | Preserved Noura PR #9 `(0,0,0)+c`, `CALENDAR_7` | 0.076661 | 0.054924 | 0.083453 |
| **SARIMAX** | `sarimax_reference` | Authenticated Task 3 `SARIMAX-04` (`M`), `CALENDAR_7` | 0.023958 | 0.013839 | 0.023992 |
| **SARIMAX** | `sarimax_lag168` | Tuned finalist & `selected_block_untuned` alias (`+int+lag168`) | **0.022093** | **0.009783** | **0.018827** |
| **Ridge** | `ridge_cal_a1` | EXP-3 installed default (`alpha=1.0`, `CALENDAR_7`; Ridge absent in Task 3) | 0.076660 | 0.054918 | 0.083456 |
| **Ridge** | `ridge_cal_int_lag_hist_a1` | `selected_block_untuned` alias (`alpha=1.0`, `ALL_15`) | 0.022458 | 0.010146 | **0.019301** |
| **Ridge** | `ridge_cal_int_lag_hist_a0p1` | Tuned finalist (`alpha=0.1`, `ALL_15`; CV 1% lexical tie-break) | 0.022467 | 0.010148 | 0.019305 |
| **XGBoost** | `xgb_cal_default` | Installed default (`depth=6, lr=0.3, n=100`, `CALENDAR_7`; Task 3 `XGBoost-00`) | 0.036780 | 0.014846 | 0.035069 |
| **XGBoost** | `xgb_cal_reference` | Authenticated Task 3 `XGBoost-09` (`depth=6, lr=0.03, n=150`, scaled cyclical) | 0.033085 | 0.015558 | 0.034553 |
| **XGBoost** | `xgb_cal_reg_control` | Preserved Phase 2A–2C regularized control (`depth=4, lr=0.05, n=200`) | 0.037260 | 0.015688 | *Not predeclared* |
| **XGBoost** | `xgb_cal_int_lag_hist_default` | Finalist & `selected_block_untuned` alias (`depth=6, lr=0.3, n=100`, `ALL_15`) | **0.021154** | **0.009837** | **0.016501** |

---

## 6. Feature Engineering Impact

Controlled nested feature-block comparisons (holding model family, training support, and hyperparameters fixed) show that adding admissible pre-origin energy lags (`y_lag24`, `y_lag48`, `y_lag168`), recent history summaries (`y_samehour_4w`, `y_prevday_mean`, `y_prevday_max`), and weekend-hour interactions accounted for the **overwhelming majority** of observed MAE reductions across every feature-using family:
- **Ridge (`ALL_15` vs `CALENDAR_7`, fixed `alpha=1.0`):** Final test MAE dropped **`−76.87%`** (`0.083456 -> 0.019301`), CV MAE dropped `−70.70%` (`0.076660 -> 0.022458`), and Val MAE dropped `−81.52%` (`0.054918 -> 0.010146`). Notice `ridge_cal_a1` (`0.083456`) and `sarimax_order000_c` (`0.083453`) are nearly identical linear fits on `CALENDAR_7` alone, illustrating that calendar harmonics without autoregressive state or lag inputs do not track short-term demand level shifts.
- **XGBoost (`ALL_15` vs `CALENDAR_7`, fixed installed defaults):** Final test MAE dropped **`−52.95%`** (`0.035069 -> 0.016501`), CV MAE dropped `−42.48%` (`0.036780 -> 0.021154`), and Val MAE dropped `−33.74%` (`0.014846 -> 0.009837`).
- **SARIMAX (`sarimax_lag168` vs `sarimax_reference`, fixed `(1,0,0)×(1,0,0,24)+c`):** Adding `weekend_hour_{sin,cos}` and `y_lag168` reduced final test MAE by **`−21.53%`** (`0.023992 -> 0.018827`), CV MAE by `−7.79%`, and Val MAE by `−29.30%`, turning a historical benchmark loss (`0.023992 > weekly 0.023580`) into a positive skill margin (`+20.16%`).
- **Matched-feature comparison between Ridge and XGBoost (`ALL_15`):** On the **identical 15 input features** (noting preprocessing differs: Ridge uses train-prefix `StandardScaler` on continuous inputs while XGBoost uses raw numeric values), `xgboost` achieved lower MAE than `ridge` on CV (`0.021154` vs `0.022467`, `−5.84%`), validation (`0.009837` vs `0.010148`, `−3.07%`), and final test (`0.016501` vs `0.019305`, `−14.52%`). While this controlled feature match indicates gains from the nonlinear tree model over the global linear model, attributing that gain to specific pairwise interactions (such as weekday × `y_lag24`) remains a plausible hypothesis rather than a separately isolated interaction-ablation test.

---

## 7. Hyperparameter Tuning Impact

By contrast with feature engineering, hyperparameter tuning within the selected feature block produced **small or negligible** gains:
- **Ridge (`alpha ∈ {0.1, 1.0, 10.0}` on `ALL_15`):** All three regularization strengths differed by less than `0.32%` on CV (`0.022396` to `0.022467`), and on final test `alpha=1.0` (`0.019301`) and `alpha=0.1` (`0.019305`) differed by just `0.000004` kWh (`0.02%`) — consistent with `n_train = 10,248` relative to `p = 15`.
- **XGBoost (4-point grid vs installed defaults on `ALL_15`):** The shallower regularized candidates (`depth ∈ {2,4}`, `lr ∈ {0.05,0.10}`, `n ∈ {150,250}`) achieved CV MAEs of `0.021946–0.022980`, all worse than the installed default (`depth=6, lr=0.3, n=100`, CV MAE `0.021154`). One plausible explanation is that deeper trees capture higher-order combinations across the 15 features better on these CV folds, though no controlled interaction-depth ablation beyond the 4-point grid was performed.
- **ARIMA (`(1,0,1)+c` vs `(0,0,0)+c`):** Adding `AR(1)` + `MA(1)` dynamics improved CV MAE by `19.20%`, validation MAE by `51.29%`, and final test MAE by `6.94%` (`0.125258 -> 0.116570`), while `arima_100` failed convergence on F3/F4 and `arima_110` degraded sharply (`CV 0.342714`).
- **SARIMAX seasonal alternative:** Replacing seasonal `AR(24)` with seasonal `MA(24)` (`sarimax_seasonal_ma`) worsened CV MAE (`0.026740` across F1–F4) and failed convergence on F5.

---

## 8. Horizon-Dependent Performance (`h = 1..24`)

From `v2/comparison/scores.csv` (`phase="test", slice="horizon"`):
- **Immediate post-origin leads (`h=1` `00:00`, `h=2` `01:00`):** **`sarimax` is #1** (`h=1: 0.006170`, `h=2: 0.008664`) ahead of `xgboost` (`0.009651`, `0.009141`), `ridge` (`0.012889`, `0.011478`), and `arima` (`h=1: 0.010323`). Because state-space Kalman filtering conditions directly on the revealed `23:00` observation (`y[t-1h]`) via `ar.L1 = 0.898`, SARIMAX accesses immediate prior-hour state information that the direct ML feature set (whose shortest raw target lag is `y_lag24`) does not include.
- **Overnight trough (`h=3..6`, `02:00–05:00`):** Errors are smallest across methods; `xgboost` reaches its lowest horizon MAE at `h=5` (`0.004810`, close to `yesterday` `0.004755`).
- **Daytime hours (`h=7..16`, `06:00–15:00`):** MAE increases across all methods, peaking around `h=14..16` (`13:00–15:00`: `xgboost 0.0271–0.0285`, `ridge 0.0314–0.0318`, `sarimax 0.0340–0.0356`, `weekly 0.0373–0.0386`, `yesterday 0.0480–0.0496`). `xgboost` has the lowest MAE at 17 of 24 horizons across all seven methods. In the range `h=3..21`, Yesterday leads at `h=5` and Ridge at `h=10`.
- **Evening peak (`h=18..22`, `17:00–21:00`):** `xgboost` leads at `h=18..21`; SARIMAX leads at `h=22` (XGBoost’s five evening MAEs range from `0.0151` to `0.0242`), while nonseasonal `arima` incurs large errors (`0.204–0.295` at `h=18..22`) because a nonseasonal `ARIMA(1,0,1)` lacks diurnal periodicity and its multi-step forecasts decay monotonically toward its fitted constant (`0.415` kWh) rather than reproducing the evening surge.
- **Late-evening leads (`h=22..24`, `21:00–23:00`):** `sarimax` (`0.014935, 0.012788, 0.011476`) slightly edges `xgboost` (`0.015131, 0.014597, 0.011645`), while `yesterday` records `0.012118` and `0.009796` at `h=23..24`; SARIMAX's seasonal `AR(24)` parameter (`ar.S.L24 = 0.506`) produces an IRF rebound to `0.582` at `h=24`.

---

## 9. Peak vs. Off-Peak Behavior & Peak Timing Accuracy

| Slice / Metric (Test `4,320`h) | `xgboost` | `sarimax` | `ridge` | `weekly` | `yesterday` | `four_week` | `arima` |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Evening Peak (`17:00–21:00`, `900`h) MAE** | **0.018314** | 0.019872 | 0.020508 | 0.027531 | 0.022853 | 0.036764 | 0.248497 |
| **Off-Peak (`3,420`h) MAE** | **0.016024** | 0.018552 | 0.018988 | 0.022541 | 0.024906 | 0.025031 | 0.081852 |
| **Daily Peak-Hour Abs Timing Error (`180`d, hours)** | 0.222 | 0.228 | **0.206** | 0.250 | 0.283 | 0.361 | 11.711 |

- On evening peak hours (`17:00–21:00`), `xgboost` achieves **`+33.48%` skill over `weekly`** (`0.018314` vs `0.027531`), larger than its off-peak skill (`+28.91%`).
- **`ridge` achieves the lowest daily peak-hour timing error (`0.206`h)** — averaging less than 13 minutes from the observed daily peak hour — followed closely by `xgboost` (`0.222`h) and `sarimax` (`0.228`h). All three trained lag-informed models beat every benchmark on peak timing, whereas nonseasonal `arima` (`11.711`h) forecasts a monotone decay from `00:00` rather than an evening peak.

---

## 10. Weekday and Seasonal Behavior

- **Seasons:** `xgboost` ranks #1 in both **Autumn (`SON`, `2,184`h):** `0.014923` (`+37.66%` vs `weekly 0.023939`) and **Winter (`DJF`, `2,136`h):** `0.018115` (`+21.96%` vs `weekly 0.023213`). Observed MAE is higher in `DJF` than `SON` across all trained models (consistent with higher winter demand levels and calendar-year-end transitions, though neither weather nor holiday indicators were included in predictive models to test those causes). Meanwhile, `four_week` recorded its highest seasonal error in `SON` (`0.030758`, including `2013-11` at `0.043725`) as observed demand levels increased relative to its four-week trailing average.
- **Months (`2013-09` through `2014-02`):** `xgboost` ranked #1 in every month (`0.012959`, `0.016914`, `0.014828`, `0.017565`, `0.018864`, `0.017887`), with its highest monthly MAE in January `2014-01` (`0.018864`).
- **Day-of-Week Performance (`Mon`–`Sun`):**
  - On **Tue–Fri** and **Sat–Sun**, `xgboost` beat `weekly` (`0.0143–0.0192` vs `0.0194–0.0300`). `yesterday` achieved low MAE on mid-week consecutive weekdays (`Tue 0.012618`, `Wed 0.015225`, `Fri 0.014755`) and much larger errors on weekend/weekday transition days (`Mon 0.050639`, `Sat 0.031094`, `Sun 0.031291`).
  - On **Mondays (`624`h)**, **`sarimax` (`0.019646`) ranked #1** and **`weekly` (`0.020356`) ranked #2**, ahead of `xgboost` (`0.021374`) and `ridge` (`0.028315`). Mondays represent Ridge's largest weekday MAE, while XGBoost achieved `24.5%` lower Monday MAE than Ridge on the identical `ALL_15` feature set. **Plausible hypothesis (untested by a separate controlled ablation):** Direct ML models ingest `y_lag24` and `y_prevday_*`, which on Mondays originate from Sunday; Ridge applies fixed global linear coefficients to those lags across all days, whereas tree models can partition across day-of-week and lag features, and `sarimax_lag168` relies on `y_lag168` plus Kalman state dynamics without `y_lag24` or `y_prevday_*`. Because no controlled Monday-only feature ablation or interaction-isolation test was conducted, this mechanism is stated strictly as a hypothesis rather than a proven causal explanation.

---

## 11. Coverage-Band and Demand-Band Performance

Using predeclared development-only thresholds frozen before `A4.freeze`:
- **Demand Band (`dev P90 = 0.658620` kWh on `[2012-07-01, 2013-07-01)` `8,760`h):**
  - **High demand (`y_true >= 0.658620`, `513`h):** `xgboost` (`0.018511`) > `sarimax` (`0.020303`) > `ridge` (`0.022266`) > `yesterday` (`0.024713`) > `weekly` (`0.026095`) > `four_week` (`0.033400`) > `arima` (`0.302779`).
  - **Other demand (`< 0.658620`, `3,807`h):** `xgboost` (`0.016230`) > `sarimax` (`0.018628`) > `ridge` (`0.018906`) > `weekly` (`0.023241`) > `yesterday` (`0.024447`) > `four_week` (`0.026677`) > `arima` (`0.091478`).
- **Coverage Band (frozen Y4 F1-train `homes_complete` quartiles `4758.0, 5262.5, 5512.0` on actual hourly `homes_complete`):**
  - Because recorded complete-home counts in the London smart-meter panel were lower during late 2013 and early 2014 than in F1 training, **zero final test hours fell into `Q3` or `Q4`** (`Q1: 25`h with `homes_complete <= 4758`, `Q2: 4,295`h with `4758 < homes_complete <= 5262.5`).
  - **`Q1` (`25`h):** `xgboost` (`0.009798`) > `ridge` (`0.012451`) > `four_week` (`0.018558`) > `yesterday` (`0.022664`) > `sarimax` (`0.024996`) > `weekly` (`0.033721`) > `arima` (`0.160103`). Small sample support (`25`h) limits precision in `Q1`.
  - **`Q2` (`4,295`h):** Mirrors overall test rankings (`xgboost 0.016540` > `sarimax 0.018791` > `ridge 0.019345` > `weekly 0.023521`).

---

## 12. Representative Case Analysis (`v2/comparison/cases.csv`)

Deterministic selection rules (`xgboost` vs `weekly`, `phase="test"`, `n_hours=24`, linear quantiles of the 180 daily `xgboost` MAEs `P10 = 0.009088`, `P50 = 0.014621`, `P90 = 0.025806`, earliest-date tie-break):

*Important Interpretive Note:* Realized weather figures (from retrospective `ENRICH`) and UK calendar holiday coincidences below are **descriptive post-reveal context only** — neither weather nor a UK bank-holiday indicator entered any predictive model, and any suggested behavioral, weather, or holiday explanation is a **plausible hypothesis**, not a measured causal effect.

| Reason | Date (Day) | `xgboost` Daily MAE | `weekly` Daily MAE | Paired Δ (`xgb − wk`) | Measured Demand Levels & Retrospective Post-Reveal Context (Descriptive / Hypotheses Only) |
|---|---|---:|---:|---:|---|
| **`typical`** | `2013-09-10` (Tue) | `0.014676` | `0.029309` | `−0.014633` | Observed mean demand `0.3638` was closer to `d-1` (`0.3667`) than `d-7` (`0.3350`). Post-reveal temperature was `12.8°C` vs `d-7 18.4°C`; a plausible hypothesis is that recent-day lags tracked a week-over-week level shift that `weekly` could not reflect. |
| **`high_error`** | `2013-12-26` (Thu) | `0.025757` | `0.060365` | `−0.034608` | Coincides with UK Boxing Day (`y=0.4862`, `d-1` Christmas Day `0.5232`, `d-7` `0.4773`). A plausible hypothesis is non-standard holiday demand profiles (not modeled via a holiday indicator); `xgboost` still recorded `57.3%` lower MAE than `weekly`. |
| **`low_error`** | `2013-11-22` (Fri) | `0.009095` | `0.029821` | `−0.020726` | Observed mean demand `0.4801` closely matched `d-1` (`0.4852`; post-reveal `4.8°C` vs `d-1 5.0°C`) while lying above `d-7` (`0.4502`), consistent with `weekly` lagging a week-over-week level increase. |
| **`trained_win`** | `2014-01-08` (Wed) | `0.015889` | `0.087627` | **`−0.071738`** | Observed `d-7` (`2014-01-01`, `y=0.5132`) differed sharply from `2014-01-08` (`y=0.4606`), whereas `d-1` (`0.4700`) was close. Because `2014-01-01` coincides with New Year's Day, holiday-profile mismatch in `y[t-168h]` is a plausible explanation for the large `weekly` error, though not isolated by a controlled holiday test. |
| **`benchmark_win`** | `2014-01-13` (Mon) | `0.059857` | `0.008750` | **`+0.051106`** | Observed `d-1` (Sun Jan 12, `y=0.5330`, post-reveal `3.9°C`) was substantially higher than Mon Jan 13 (`y=0.4743`, post-reveal `6.9°C`), while `d-7` (Mon Jan 6, `y=0.4761`) nearly equaled Monday's level. A plausible hypothesis is upward pull from Sunday's `y_lag24`/`y_prevday_*` inputs combined with an unmodeled weather/day-type shift, not a proven causal attribution. |

All five categories (`typical`, `high_error`, `low_error`, `trained_win`, `benchmark_win`) are populated with exact `n_hours = 24` support.

---

## 13. Paired Moving-Block Bootstrap Uncertainty (`xgboost` vs. `weekly`)

Predeclared comparative uncertainty analysis on the `180` contiguous daily paired MAE differences `d_day = daily_MAE_xgboost - daily_MAE_weekly` (`2,000` replicates, `seed = 42`, `2.5` / `97.5` percentiles, overlapping contiguous blocks without wrap-around or gap crossing):

| Analysis | Block Length | Paired Days | Replicates | Observed Mean Δ MAE | 95% Bootstrap CI | Replicates `< 0` | Contracted Location |
|---|---:|---:|---:|---:|---|---:|---|
| **Primary** | **7 consecutive days** | 180 | 2,000 | **−0.007079** | **`[−0.010377, −0.004045]`** | 100.0% (`2,000/2,000`) | `v2/comparison/scores.csv` (`SCO`) |
| **Sensitivity** | **14 consecutive days** | 180 | 2,000 | **−0.007079** | **`[−0.010009, −0.003741]`** | 100.0% (`2,000/2,000`) | `v2/docs/findings.md` (`FIND`, here) |

- **Scientific interpretation:** Both the 7-day primary 95% confidence interval and the 14-day block-length sensitivity 95% confidence interval lie **entirely below zero** (`hi = −0.004045` and `−0.003741` respectively), supporting lower comparative daily MAE for validation-selected `xgboost` relative to `weekly` under weekly and biweekly temporal dependence across this 180-day period.
- **Scope caveat:** These intervals quantify uncertainty in the **comparative mean daily MAE difference** between two forecasting methods on this historical period; they are **not** hourly forecast prediction intervals, and the test period remains previously exposed in V1.

---

## 14. Model-Specific Explainability Insights (Non-Causal)

All `17,280` final test forecast points (`4` models × `4,320`h) reconciled within strict numerical tolerances (`<= 1e-6` ARIMA/SARIMAX/Ridge; `<= 1e-5` XGBoost). Global group magnitudes are computed by **summing signed component attributions per forecast and group BEFORE taking absolute values**, and remain **model-specific predictive decompositions relative to each model's defined reference** (non-causal; numeric scales are **not** directly interchangeable across model families):

| Model (`fit_id`) | Method & Reference | Max Additive Error (`4,320`h) | Primary Global Attribution Profile (Final Test, `all` horizons / `all` days) |
|---|---|---:|---|
| **ARIMA** (`arima_101_test`) | `last_innovation` (`observed - conditional_one_step_forecast` at `23:00`) | `0.000e+00` (`<= 1e-6`) | `state` mean abs revision `0.045386`, mean signed `−0.045386` (negative on all `4,320/4,320` hours). The relevant innovation is `y_{23:00} − E[y_{23:00} | prefix]` against the model's **conditional one-step-ahead forecast**, **not** against the unconditional fitted constant (`0.414827`, which observed `23:00` consumption actually exceeded on `121` of `180` final days). Because the nonseasonal `ARIMA(1,0,1)` filter carried late-evening load forward without a diurnal drop-off term, observed `23:00` fell below its conditional one-step forecast on all `180/180` origins (`mean innovation = −0.061314`, range `[−0.091361, −0.026470]`); multiplying this negative innovation by the strictly positive horizon impulse response (`IRF` decaying from `1.673` at `h=1` to `0.233` at `h=24`; `ar.L1=0.918, ma.L1=0.755`) produced uniformly negative forecast revisions across all 24 horizons. |
| **SARIMAX** (`sarimax_lag168_test`) | Cloned-state `reference_exog` (training transformed-exog mean) | `1.110e-16` (`<= 1e-6`) | `lag` (`y_lag168`) carries the largest exogenous attribution (`mean_abs = 0.106125`, coef `+0.1273`), followed by `calendar` (`0.014824`) and `interaction` (`0.000900`). State-space IRF decays from `0.898` (`h=1`) to `0.275` (`h=12`) then rebounds to **`0.582` at `h=24`** (`ar.S.L24 = 0.506`). |
| **Ridge** (`ridge_cal_int_lag_hist_a0p1_test`) | `linear_centered` (training transformed mean `z_bar`) | `2.220e-16` (`<= 1e-6`) | Within Ridge's `z_bar`-centered linear scale, `lag` (`y_lag24/48/168`) has the largest grouped magnitude (`mean_abs = 0.087393`), followed by `history` (`0.039508`), `calendar` (`0.017660`), and `interaction` (`0.003380`). Correlated lags and calendar harmonics must be interpreted jointly. |
| **XGBoost** (`xgb_cal_int_lag_hist_default_test`) | Native `pred_contribs=True` (`rounds=0..100`, tree-path background) | `4.168e-07` (`<= 1e-5`) | Within XGBoost's native TreeSHAP scale (which uses a distinct tree-path background not directly interchangeable with Ridge's `z_bar` scale), `lag` has the largest grouped magnitude (`mean_abs = 0.112738`), followed by `history` (`0.012565`), `calendar` (`0.007093`), and `interaction` (`0.005916`). |

---

## 15. Computational and Reproducibility Considerations

- **Final refit wall-clock cost (`10,248`h train):** `ridge` (`0.015s`), `xgboost` (`0.242s`), `arima_101` (`7.65s`), `sarimax_lag168` (`228.8s` L-BFGS MLE fit + ~`4.5` min for 180 sequential Kalman daily state updates). Direct ML methods are orders of magnitude faster to refit and score than seasonal state-space SARIMAX.
- **Persistence & fresh-process cold reload (`N6.verify`, `B5.verify`):** All four finalists were persisted at `v2/models/{arima,sarimax,ridge,xgboost}/{bundle.zip, metadata.json}` strictly in their initial pretest state (`state_cutoff = 2013-08-31T23:00:00`). Fresh subprocess cold reloads across 3 real final origins (`2013-09-01`, `2013-11-30`, `2014-02-27`, `288` points) achieved **`0.000e+00` maximum prediction error and `0.000e+00` maximum XAI error** across all 4 models with zero `.fit()` calls and verified missing-column rejection (independently corroborated in Codex Phase 3A audit).
- **Leakage invariance:** Real-final-origin future-target and future-weather perturbations at `2013-09-01` and `2014-01-15` (and independently at `2013-07-01`, `2013-09-01`, `2013-11-30` by Codex) confirmed exact `0.0` drift.
- **Reproducibility Boundaries (`v2/docs/operation_guide.md`, `v2/docs/scientific_release_decisions.md`):** This release is designed primarily for **Mode A — Operational Release** (loading verified canonical datasets, published prediction/XAI ledgers, persisted model bundles, and executed notebooks without retraining). Identical Python package versions alone do not guarantee bit-identical optimized `SARIMAX` L-BFGS parameters across differing BLAS/MKL numerical threading configurations (accepted limitation `P3-02`), and a clean canonical-inputs-only checkout cannot currently regenerate all development CV/validation ledgers via the delivered final-stage CLI commands alone (accepted limitation `P3-01`).

---

## 16. Scientific Limitations

1. **Historical V1 Final-Test Exposure (Mandatory Disclosure):** The final test window `[2013-09-01, 2014-02-28)` was previously exposed in V1 (`Task 3` report pp. 42–44). It is **not** a genuinely unseen holdout, even though V2 development selection was frozen strictly prior to final V2 scoring.
2. **Predictive Weather Exclusion & Clock Assumption:** Realized ERA5 weather lacked historical as-issued release/receipt timestamps and remains excluded from all predictive models under approved `A3.weather` fallback (retained for retrospective post-reveal EDA context only). Meter timestamps remain labeled `assumed_gmt` without external UTC verification.
3. **Cross-Family Feature & Preprocessing Confounding:** `ARIMA` (`0` exog), `SARIMAX` (`10` exog + Kalman `AR(1)×AR(24)`), `Ridge` (`15` scaled features), and `XGBoost` (`15` raw features) differ in feature availability, preprocessing, and structure. Cross-family performance differences must **not** be attributed solely to model architecture; matched-feature comparisons apply strictly to `Ridge` vs. `XGBoost` on `ALL_15` (even then differing in scaling).
4. **Absence of UK Bank-Holiday Indicator & Unisolated Transition Mechanisms:** None of the four models includes an explicit UK bank-holiday indicator. Observed high-error dates coinciding with public holidays (e.g., `2013-12-26`, `2014-01-08` referencing `2014-01-01`) or weekend-to-weekday transitions (`2014-01-13`) have plausible holiday, weather, or lag-carryover hypotheses, but no controlled causal ablation was performed to prove those mechanisms.
5. **Non-Causal Explainability & Scale Non-Interchangeability:** Local/global XAI decompositions reflect model-internal predictive attribution under model-specific reference backgrounds and must never be interpreted as causal effects on household consumption or compared numerically across model families.
6. **R² Interpretation:** Reported `R²` values are continuous regression variance-explained ratios (`1 - SSE/SST`), never classification accuracy.
7. **Preserved Non-Convergence, Historical Gaps & Panel Coverage:** `sarimax_installed_default` honestly failed MLE convergence across CV, validation, and test without an intercept; Ridge Regression had no historical Task 3 counterpart (confirmed from the recovered Task 3 PDF); recorded complete-home counts placed zero `Q3`/`Q4` coverage hours in the final test period.
8. **Accepted Operational/Reproducibility & Deferred Validation Boundaries (`v2/docs/scientific_release_decisions.md`):** Clean-checkout development-ledger regeneration (`P3-01`) and SARIMAX numerical-threading sensitivity (`P3-02`) are owner-accepted release limitations; local XAI validator hardening (`P3-03`) is deferred to mandatory website integration safeguards (while all `17,280` published final explanations passed independent Codex verification). Independent verification of `P3-04` and governance gates `A4.final`, `A5.slice`, `A5.candidate`, and `A6` remain strictly `Pending`.
