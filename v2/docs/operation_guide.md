# Hindcast London V2 — Operational Release & Scientific Usage Guide

- **Document Path:** `v2/docs/operation_guide.md`
- **Release Scope:** Operational release of the independently audited Hindcast London V2 scientific deliverables (four trained model families, three deterministic benchmarks, cumulative CV/validation/final ledgers, local & global XAI, four persisted initial-pretest model bundles, eight executed notebooks, unified comparison, paired bootstrap, cases, and findings).
- **Related Governance & Disposition Records:** `v2/config/protocol.json` (v2.0, approved), `v2/docs/acceptance.md` (`A4.final`, `A5.slice`, `A5.candidate`, `A6` Pending), `v2/docs/scientific_release_decisions.md` (owner dispositions for Phase 3A findings `P3-01` through `P3-04`), `v2/docs/findings.md`.
- **Mandatory Historical Exposure Disclosure:** The historical final test window `[2013-09-01, 2014-02-28)` (`180` days / `4,320`h) was previously evaluated in V1 (`London_Energy_Forecasting_Task_3_Technical_Report.pdf`, pp. 42–44) and is not a genuinely unseen holdout. Predictive weather remains excluded under `A3.weather` (`assumed_gmt`).

---

## Operating Modes: Mode A vs. Mode B

This release explicitly distinguishes two operating modes:

### Mode A — Operational Release (Recommended Default)

Recommended for project users, reviewers, university demonstrations, and downstream website integration.

- **Uses:** Published canonical datasets (`BASE`, `FEATURE`, `ORIG`, `ENRICH`), existing verified CV/validation/final prediction and explanation ledgers (`v2/out/*`), unified comparison artifacts (`v2/comparison/*`), four persisted initial pretest model bundles (`v2/models/*`), and eight executed presentation-ready notebooks.
- **Requires zero model retraining.** Supports opening all eight executed notebooks directly, running fresh-process cold-reload verification on all four persisted models, running the automated `pytest` verification suite, and serving historical replay/XAI artifacts to the future website integration layer.

### Mode B — Scientific Experimentation (Existing Final-Stage Runners & Research Extension)

Describes the existing supported CLI commands in `v2/statistical/statistical_pipeline.py` and `v2/ml/ml_pipeline.py` and their exact prerequisites.

- **Important Boundary (`P3-01` Accepted Limitation):** A clean checkout containing **only** canonical inputs (`Task 2/eda_hourly_history.parquet`, `v2/data/derived/*`, `v2/config/protocol.json`, `v2/docs/acceptance.md`, `v2/comparison/selection.json`) **cannot currently regenerate every development (CV and validation) artifact using the delivered documented commands.**
- The delivered final-stage commands (`benchmarks-final`, `final-fit`, `final-xai`, `b6-final`) read and preserve existing CV and validation rows from `v2/out/{benchmarks,stat,ml}/` before appending final test outputs. Existing development ledgers are therefore mandatory prerequisites for running those cumulative final-stage commands.
- Running the eight notebooks does **not** retrain all models from scratch (Section 8 details exactly which cells load verified artifacts vs. execute live computations). Earlier development logic and historical staging evidence remain preserved for potential future research extension.

---

## 1. Project Architecture and Directory Structure

All commands assume the repository root directory containing `Task 2/eda_hourly_history.parquet` and `v2/`:

```text
<repo_root>/
├── Task 2/
│   └── eda_hourly_history.parquet          # Canonical BASE hourly energy history (Y1, 19,864 x 18)
└── v2/
    ├── analytics/                          # Youssef EDA & coverage tables (Y4)
    ├── comparison/                         # Frozen selection, unified 7-method scores & cases
    │   ├── selection.json                  # SEL (frozen pretest selection; immutable bytes)
    │   ├── scores.csv                      # SCO (67,639 rows across CV/Val/Test, 9 slices + 7d CI)
    │   └── cases.csv                       # CAS (5 deterministic representative final dates)
    ├── config/
    │   └── protocol.json                   # PROTOCOL v2.0 (approved)
    ├── data/
    │   ├── derived/                        # ENRICH, FEATURE (model_rows.parquet), ORIG (origins.csv)
    │   └── raw_weather/source_extract.zip  # Offline ERA5 archive (retrospective EDA only)
    ├── docs/
    │   ├── acceptance.md                   # Governance gate log (A4.final / A5.* / A6 Pending)
    │   ├── findings.md                     # Traceable scientific narrative (FIND, P3-04 corrected)
    │   ├── operation_guide.md              # This operational release guide
    │   ├── scientific_release_decisions.md # Owner dispositions for P3-01..P3-04
    │   ├── weather.md                      # Weather eligibility & mandatory fallback report
    │   └── guides/                         # Master plan & five contributor execution guides
    ├── features/                           # Y5 feature dictionary, availability & CV screening
    ├── models/                             # Four persisted initial-pretest final model bundles
    │   ├── arima/{bundle.zip, metadata.json}
    │   ├── sarimax/{bundle.zip, metadata.json}
    │   ├── ridge/{bundle.zip, metadata.json}
    │   └── xgboost/{bundle.zip, metadata.json}
    ├── out/
    │   ├── benchmarks/predictions.parquet  # BEN (28,224 rows: Yesterday, Weekly, Four-week)
    │   ├── stat/                           # statP, statF, statM, statS, statL, statG, statQ
    │   └── ml/                             # mlP, mlF, mlM, mlS, mlL, mlG, mlQ
    ├── statistical/                        # Noura's 4 notebooks, contracts, pipeline, reload CLI, tests
    ├── ml/                                 # Bishoy's 4 notebooks, contracts, pipeline, reload CLI, tests
    └── web/                                # Joyce's website workspace (deferred; untouched here)
```

---

## 2. Python Environment Setup and Tested Dependency Versions

Tested on **Python `3.14.6`** (Windows). Install exact tested versions from the repository root:

```powershell
pip install -r v2/statistical/requirements.txt
pip install -r v2/ml/requirements.txt
```

Pinned package versions verified across both tracks:
- Core data & visualization: `numpy==2.4.6`, `pandas==3.0.3`, `pyarrow==23.0.1`, `scipy==1.18.0`, `matplotlib==3.11.0`
- Modeling & serialization: `statsmodels==0.14.6`, `scikit-learn==1.9.0`, `xgboost==3.4.1`, `joblib==1.5.3`
- Notebooks & testing: `pytest==9.0.3`, `nbformat==5.10.4`, `nbclient==0.11.0`, `ipykernel==6.31.0`

*Note on numerical environments (`P3-02`):* Identical Python package versions alone do not guarantee bit-identical optimized `SARIMAX` L-BFGS parameters across differing BLAS/MKL numerical threading configurations. Mode A replay uses the persisted `v2/models/sarimax/bundle.zip` directly and reproduces all issued forecasts identically without re-optimization.

---

## 3. Required Canonical Datasets

| Artifact ID | Repository-Relative Path | Dimensions / Scope | Role |
|---|---|---|---|
| `BASE` | `Task 2/eda_hourly_history.parquet` | `19,864 × 18` | Canonical hourly target `avg_kwh_per_complete_home` and `homes_complete` |
| `FEATURE` | `v2/data/derived/model_rows.parquet` | `14,568 × 25` | Canonical issue-time features (`ALL_15`, `(month-1)/12` harmonics, `weather_available=False`) |
| `ORIG` | `v2/data/derived/origins.csv` | `392` eligible origins | Common scoring spine (`150` CV, `62` validation, `180` test) |
| `ENRICH` | `v2/data/derived/energy_weather_hourly.parquet` | `19,864 × 26` | Realized weather + energy for **post-reveal / retrospective EDA only** |
| `WXRAW` | `v2/data/raw_weather/source_extract.zip` | Offline ERA5 zip | Raw weather provenance archive (never predictive model input) |
| `DICT`/`AVAIL`/`SCREEN` | `v2/features/{dictionary,availability,screening}.csv` | Feature metadata | Y5 feature registry and CV-only screening records |
| `ANALYTICS` | `v2/analytics/{README.md,profiles.csv,days.parquet,coverage.csv,weather_bins.csv,weather_assoc.csv,recurrence.csv}` | Y4 EDA outputs | Exploratory profiles and frozen F1-train coverage quartile cutpoints `(4758.0, 5262.5, 5512.0)` |

---

## 4. Required Development and Final Scientific Artifacts

All artifacts below are required for **Mode A — Operational Release** (and development rows inside `statP`, `mlP`, `BEN`, `statF`, `mlF`, `statL`, `statG`, `mlL`, `mlG` are also required inputs for **Mode B** cumulative final-stage commands):

- **Governance & Comparison:** `v2/config/protocol.json`, `v2/docs/acceptance.md`, `v2/comparison/selection.json` (immutable frozen SHA-256 `a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`), `v2/comparison/scores.csv` (`67,639` rows), `v2/comparison/cases.csv` (`5` rows), `v2/docs/findings.md`.
- **Benchmarks (`N4`):** `v2/out/benchmarks/predictions.parquet` (`28,224` rows: `10,800` CV + `4,464` validation + `12,960` test).
- **Statistical Ledgers (`N1`–`N6`):** `v2/out/stat/{predictions.parquet, fits.csv, metrics.csv, features.csv, local_xai.parquet, global_xai.csv, verification.md}` (`59,280` prediction rows, `67` fit rows, `52` metric rows, `103,488` local XAI rows, `4,655` global XAI rows).
- **ML Ledgers (`B1`–`B5`):** `v2/out/ml/{predictions.parquet, fits.csv, metrics.csv, features.csv, local_xai.parquet, global_xai.csv, verification.md}` (`86,736` prediction rows, `93` fit rows, `83` metric rows, `282,240` local XAI rows, `8,505` global XAI rows).

---

## 5. Exact Repository-Relative File and Restore Paths

Run the CLI examples from the repository root. The reload utilities use the paths passed on the command line. When executing notebooks, start the kernel in the notebook’s own directory so the track contracts import and repository-root discovery succeeds. Restore handover packages directly into `<repo_root>/` preserving their exact relative paths:
- Noura statistical handover -> `v2/statistical/`, `v2/out/stat/`, `v2/out/benchmarks/`, `v2/models/{arima,sarimax}/`
- Bishoy ML & comparison handover -> `v2/ml/`, `v2/out/ml/`, `v2/models/{ridge,xgboost}/`, `v2/comparison/`, `v2/docs/findings.md`
- Ahmed governance handover -> `v2/config/protocol.json`, `v2/docs/{acceptance.md, operation_guide.md, scientific_release_decisions.md}`

*Line-ending note on `v2/config/protocol.json`:* The registered approved release bytes use CRLF line endings (SHA-256 `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`), whereas Git's normalized LF blob hashes to `e24aca7579aeb4f0d64548a46b0e7112a167083e93741f29d936123f538f699e`. Restore the registered release bytes when verifying the published SHA-256.

---

## 6. Required Model Bundles and Metadata

All four trained finalists are persisted strictly in their **initial pretest fitted state** (`train_window = [2012-07-01T00:00:00, 2013-09-01T00:00:00)`, `n_train = 10,248`h, inclusive `state_cutoff = 2013-08-31T23:00:00`; zero test observations serialized):

| Family | Frozen `config_id` | Final `fit_id` | Bundle Path | Metadata Path | Members | Tolerance (`atol`) |
|---|---|---|---|---|---|---:|
| ARIMA | `arima_101` | `arima_101_test` | `v2/models/arima/bundle.zip` | `v2/models/arima/metadata.json` | `fit.pkl`, `metadata.json` | `1e-6` |
| SARIMAX | `sarimax_lag168` | `sarimax_lag168_test` | `v2/models/sarimax/bundle.zip` | `v2/models/sarimax/metadata.json` | `fit.pkl`, `metadata.json` | `1e-6` |
| Ridge | `ridge_cal_int_lag_hist_a0p1` | `ridge_cal_int_lag_hist_a0p1_test` | `v2/models/ridge/bundle.zip` | `v2/models/ridge/metadata.json` | `pipeline.joblib`, `metadata.json` | `1e-6` |
| XGBoost | `xgb_cal_int_lag_hist_default` | `xgb_cal_int_lag_hist_default_test` | `v2/models/xgboost/bundle.zip` | `v2/models/xgboost/metadata.json` | `booster.ubj`, `metadata.json` | `1e-5` |

---

## 7. Opening the Eight Executed Notebooks Without Retraining (Mode A)

All eight notebooks contain genuine saved execution counts, tabular outputs, and embedded PNG figures and can be inspected read-only in **VS Code**, **JupyterLab / Notebook**, or **GitHub** without running any cell:
- Statistical track: `v2/statistical/01_ARIMA.ipynb`, `02_SARIMAX.ipynb`, `03_Benchmarks.ipynb`, `04_Statistical_XAI_and_Verification.ipynb`
- ML & comparison track: `v2/ml/01_Ridge_Regression.ipynb`, `02_XGBoost.ipynb`, `03_ML_XAI_and_Verification.ipynb`, `04_Unified_Model_Comparison.ipynb`

---

## 8. Executing Notebooks Using Existing Verified Artifacts

Running any notebook top-to-bottom operates in **Mode A** (no model training is triggered). Exact split between loaded artifacts and live in-kernel calculations:

| Notebook | Loaded Verified Artifacts | Live In-Kernel Computations Executed on Run |
|---|---|---|
| `01_ARIMA.ipynb` | `statP`, `statF`, `statM`, `statS`, `BEN`, `SEL`, `v2/models/arima/*` | Canonical `BASE` validation, train-only ADF/ACF/PACF, independent MAE recomputation (`<= 1e-10`), bundle contract check, plot rendering |
| `02_SARIMAX.ipynb` | `statP`, `statF`, `statM`, `statS`, `BEN`, `SEL`, `v2/models/sarimax/*` | Canonical `FEATURE` harmonic check, independent MAE recomputation, bundle contract check, plot rendering |
| `03_Benchmarks.ipynb` | `BASE`, `BEN` | Pinned `2013-02-04 h=20` hand check, **live recomputation of all 28,224 benchmark rows from `BASE`**, summary tables & plots |
| `04_Statistical_XAI_and_Verification.ipynb` | `statP`, `statL`, `statG`, `v2/models/{arima,sarimax}/*` | Local XAI reconciliation audit across all `103,488` rows, **live fresh-process `reload_check.py` subprocesses on 3 real final origins (`144` points)**, plots |
| `01_Ridge_Regression.ipynb` | `mlP`, `mlF`, `mlM`, `mlS`, `BEN`, `SEL`, `v2/models/ridge/*` | Canonical `FEATURE` check, independent MAE recomputation, bundle contract check, plot rendering |
| `02_XGBoost.ipynb` | `mlP`, `mlF`, `mlM`, `mlS`, `BEN`, `SEL`, `v2/models/xgboost/*` | Canonical `FEATURE` check, independent MAE recomputation, bundle contract check, plot rendering |
| `03_ML_XAI_and_Verification.ipynb` | `mlP`, `mlL`, `mlG`, `v2/models/{ridge,xgboost}/*` | Local XAI reconciliation audit across all `282,240` rows, **live fresh-process `reload_check.py` subprocesses on 3 real final origins (`144` points)**, plots |
| `04_Unified_Model_Comparison.ipynb` | `SEL`, `SCO`, `CAS`, `statP`, `mlP`, `BEN` | `SCO`/`CAS` contract validation, **live recomputation of 7-day & 14-day paired moving-block bootstraps (`2,000` replicates, `seed=42`)**, heatmaps & case plots |

---

## 9. Loading the Four Saved Models (Zero `.fit()` Calls)

Use the release manifest to verify the full SHA-256 of the trusted project bundle and its external metadata **before** calling either validator or deserializing. The statistical validator reads fit.pkl internally. Verify external `metadata.json` against the ZIP-embedded `metadata.json` before loading:
- **ARIMA / SARIMAX (`v2/statistical/stat_contracts.py`):**
  ```python
  import pickle, zipfile
  from pathlib import Path
  import sys; sys.path.insert(0, "v2/statistical")
  import stat_contracts as sc

  meta = sc.validate_bundle_metadata("v2/models/sarimax/bundle.zip", "v2/models/sarimax/metadata.json")
  with zipfile.ZipFile("v2/models/sarimax/bundle.zip") as zf:
      initial_state = pickle.loads(zf.read("fit.pkl"))  # state_cutoff = 2013-08-31T23:00:00
  # Advance chronologically to origin O > 2013-09-01 using initial_state.append(y_obs, exog=x_obs, refit=False)
  ```
- **Ridge (`v2/ml/ml_contracts.py`):**
  ```python
  import io, joblib, zipfile
  import sys; sys.path.insert(0, "v2/ml")
  import ml_contracts as mc

  meta = mc.validate_ml_bundle_metadata("v2/models/ridge/bundle.zip", "v2/models/ridge/metadata.json")
  with zipfile.ZipFile("v2/models/ridge/bundle.zip") as zf:
      pipeline = joblib.load(io.BytesIO(zf.read("pipeline.joblib")))
  # Predict with pipeline.predict(X[meta["ordered_features"]])
  ```
- **XGBoost (`v2/ml/ml_contracts.py`):**
  ```python
  import tempfile, zipfile
  from pathlib import Path
  import xgboost as xgb
  import sys; sys.path.insert(0, "v2/ml")
  import ml_contracts as mc

  meta = mc.validate_ml_bundle_metadata("v2/models/xgboost/bundle.zip", "v2/models/xgboost/metadata.json")
  with zipfile.ZipFile("v2/models/xgboost/bundle.zip") as zf, tempfile.TemporaryDirectory() as td:
      p = Path(td) / "booster.ubj"; p.write_bytes(zf.read("booster.ubj"))
      booster = xgb.Booster(); booster.load_model(str(p))
  cols = meta["ordered_features"]
  # Predict with booster.predict(xgb.DMatrix(X[cols], feature_names=cols), iteration_range=tuple(meta["iteration_range"]))
  ```

---

## 10. Supported Historical Inference & Cold-Reload Commands

Run from `<repo_root>/` in isolated fresh Python processes (zero `.fit()` calls; compares reloaded 24-hour predictions and local XAI against published ledgers on early, middle, and late real final origins):

```powershell
# ARIMA cold reload (72 points)
python v2/statistical/reload_check.py --bundle v2/models/arima/bundle.zip --metadata v2/models/arima/metadata.json --history "Task 2/eda_hourly_history.parquet" --predictions v2/out/stat/predictions.parquet --local-xai v2/out/stat/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

# SARIMAX cold reload (72 points + missing-column rejection)
python v2/statistical/reload_check.py --bundle v2/models/sarimax/bundle.zip --metadata v2/models/sarimax/metadata.json --history v2/data/derived/model_rows.parquet --predictions v2/out/stat/predictions.parquet --local-xai v2/out/stat/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

# Ridge cold reload (72 points + missing-column rejection)
python v2/ml/reload_check.py --bundle v2/models/ridge/bundle.zip --metadata v2/models/ridge/metadata.json --features v2/data/derived/model_rows.parquet --predictions v2/out/ml/predictions.parquet --local-xai v2/out/ml/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

# XGBoost cold reload (72 points + missing-column rejection)
python v2/ml/reload_check.py --bundle v2/models/xgboost/bundle.zip --metadata v2/models/xgboost/metadata.json --features v2/data/derived/model_rows.parquet --predictions v2/out/ml/predictions.parquet --local-xai v2/out/ml/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00
```

---

## 11. Accessing Benchmark Predictions

Read `v2/out/benchmarks/predictions.parquet` (`28,224` rows: `10,800` CV + `4,464` validation + `12,960` test) keyed by `(method_id, config_id, fit_id, phase, fold_id, origin, target_ts, h)` with `method_id ∈ {"yesterday", "weekly", "four_week"}`, `config_id = "rule_v1"`, `fit_id = "no_fit"`, `role = "benchmark"`.

---

## 12. Accessing Local and Global XAI

- **Statistical XAI:** `v2/out/stat/local_xai.parquet` (`103,488` rows) and `v2/out/stat/global_xai.csv` (`4,655` rows).
  - ARIMA (`last_innovation`): `base` = forecast under neutral `23:00` conditional one-step-ahead expectation (`zero final innovation`), `contribution` = horizon revision from observed `23:00` innovation.
  - SARIMAX (`reference_exog`): `base` = cloned-state forecast at training-mean transformed exog, `contribution` = exogenous deviation terms (`calendar`, `interaction`, `lag`).
- **ML XAI:** `v2/out/ml/local_xai.parquet` (`282,240` rows) and `v2/out/ml/global_xai.csv` (`8,505` rows).
  - Ridge (`linear_centered`): centered against training transformed mean `z_bar`.
  - XGBoost (`tree_contrib`): native `pred_contribs=True` (`rounds=0..100`, tree-path background).
- **Interpretive Rule:** All XAI outputs are model-specific, non-causal predictive decompositions; do not pool or compare numeric attribution scales across model families.

---

## 13. Accessing Model Comparison, Metrics, Cases, and Findings

- `v2/comparison/selection.json`: Frozen model recipes, validation leaders (`best_trained = xgboost` via within-1% lower-CV-MAE tie-break over raw validation min `sarimax_lag168`; `best_benchmark = weekly`), role aliases, dev P90 (`0.658620`), Y4 coverage quartile edges, and V1 exposure disclosure.
- `v2/comparison/scores.csv`: Matched 7-method scores (`67,639` rows) across `cv` (`F1..F5` + pooled `all`), `validation`, and `test`, across 9 slices (`all`, `horizon`, `weekday`, `month`, `season`, `evening`, `demand_band`, `coverage_band`, `weekday_horizon`). The single 7-day primary bootstrap CI sits on `(phase="test", fold_id="none", method_id="xgboost", ref_id="weekly", slice="all", slice_value="all", metric="paired_mae_delta")`.
- `v2/comparison/cases.csv`: Five deterministic final test dates (`typical` `2013-09-10`, `high_error` `2013-12-26`, `low_error` `2013-11-22`, `trained_win` `2014-01-08`, `benchmark_win` `2014-01-13`).
- `v2/docs/findings.md`: Full 16-section traceable narrative (including the 14-day sensitivity CI and Phase 3B `P3-04` narrative corrections).

---

## 14. Existing Supported Scientific Execution Commands

Only the exact CLI stages implemented in the repository are supported:

```powershell
# Automated verification test suite (17 tests; add --basetemp if Windows restricts system temp)
python -m pytest -v v2/statistical/tests v2/ml/tests

# Mode B — Final-stage statistical runner (REQUIRES existing CV/validation rows in v2/out/stat/ & v2/out/benchmarks/)
python v2/statistical/statistical_pipeline.py --stage benchmarks-final
python v2/statistical/statistical_pipeline.py --stage final-fit --max-workers 4
python v2/statistical/statistical_pipeline.py --stage final-xai
python v2/statistical/statistical_pipeline.py --stage all-final --max-workers 4

# Mode B — Final-stage ML & unified comparison runner (REQUIRES existing CV/validation rows in v2/out/ml/, plus statP/BEN for b6-final)
python v2/ml/ml_pipeline.py --stage final-fit
python v2/ml/ml_pipeline.py --stage final-xai
python v2/ml/ml_pipeline.py --stage b6-final
python v2/ml/ml_pipeline.py --stage all-final
```

*Important:* No CLI stage exists in `statistical_pipeline.py` or `ml_pipeline.py` to regenerate CV (`F1..F5`) or validation (`N6.val`, `B5.val`) ledgers from canonical inputs alone. Running final-stage commands overwrites final rows in `v2/out/*` and `v2/models/*` — in Mode A, use `reload_check.py` and `pytest` instead of rerunning fit stages.

---

## 15. Common Missing-File and Dependency Troubleshooting

| Symptom | Cause | Resolution |
|---|---|---|
| `FileNotFoundError: Could not locate repository root` | Command executed outside a tree containing `Task 2/eda_hourly_history.parquet` and `v2/` | `cd` into `<repo_root>` or pass `--repo-root <path>` where supported, and ensure `BASE` is restored at `Task 2/eda_hourly_history.parquet`. |
| `FileNotFoundError` opening `v2/out/benchmarks/predictions.parquet` (or `statP`/`mlP`) during final-stage CLI | Attempted Mode B final-stage CLI on a canonical-inputs-only checkout lacking existing CV/validation ledgers (`P3-01`) | Restore the verified development/cumulative ledgers from the Noura/Bishoy release handovers before running final-stage commands. |
| `PermissionError: [WinError 5]` during `pytest` fixture setup on Windows | Restricted permissions on system `pytest-of-*` temp directory | Re-run with an explicit writable temp folder: `python -m pytest -v --basetemp=.pytest_tmp v2/statistical/tests v2/ml/tests`. |
| `GateBlockedError` on `A4.freeze` | `v2/comparison/selection.json` missing, not `"frozen"`, or SHA-256 absent from `v2/docs/acceptance.md` | Restore the unmodified frozen `selection.json` and `acceptance.md`. |
| `protocol.json` SHA-256 differs after Git checkout | Git CRLF-to-LF normalization (`e24aca75...` LF vs `2af7ae39...` registered CRLF) | Restore the registered CRLF release bytes when checking the published SHA-256. |
| `KeyError` or `ValueError` in `reload_check.py` | Missing required feature column or non-finite value | Intentional contract enforcement (`missing_policy = reject_missing_or_nonfinite_inputs`); supply complete finite canonical features. |

---

## 16. Future Backend and Frontend Integration Prerequisites (Phase 5)

Website implementation (`v2/web/`) is deferred and remains untouched in Phase 3B (`A5.slice`, `A5.candidate`, `A6` Pending). Before importing or serving scientific artifacts in Phase 5, the integration layer must satisfy:

1. **Consumer Artifact Inventory:** Consume the exact precomputed artifacts indexed in `handover/JOYCE_CONSUMER_ARTIFACT_MANIFEST.md` and `.json` — never retrain models during user interactions and never concatenate the isolated `slice_20130204` preview into primary ledgers.
2. **Pre-Reveal vs. Post-Reveal Isolation:** Never expose forecast-day `y_true`, signed errors, realized weather (`ENRICH`), or observed `homes_complete` prior to reveal.
3. **Mandatory Deferred `P3-03` XAI Integration Safeguards:** Because hardening `validate_local_xai_df` in `v2/ml/ml_contracts.py` and `v2/statistical/stat_contracts.py` is explicitly deferred for this fixed-artifact release (`v2/docs/scientific_release_decisions.md`), the website import/serving layer **must** verify every imported scientific XAI artifact before serving:

1. Verify each artifact’s identity, exact restore path and full SHA-256 against the release inventory before import.
2. Declare the prediction scope before filtering explanations. Match its exact set of (method_id, config_id, fit_id, phase, fold_id, origin, target_ts, h) keys in both directions. Support explicitly declared valid slices, including a specified origin, date range or horizon. Full-day scopes require all 24 horizons.
3. Use recorded midnight and integer h from 1 through 24. Enforce target_ts = origin + (h - 1) hours. Horizons 1 and 24 refer to 00:00 and 23:00 on the issuance date.
4. Require finite base, contribution, point and linked y_pred before aggregation. Require one consistent base and point across all component rows for each forecast.
5. Reject duplicate (forecast key, component) records. Match explanation_method and the exact component names for the selected family and fit. ARIMA last_innovation has state. SARIMAX reference_exog uses the 10 ordered_features. Ridge linear_centered uses the 15 transformed_order names. XGBoost tree_contrib uses the 15 ordered_features. These counts apply to the primary finalists. For an explicitly selected preview or control, use its own fitted feature contract.
6. For every key require both abs(base + sum(contribution) - point) and abs(point - y_pred) to be within the family’s absolute tolerance in kWh per complete home-hour. Use 1e-6 for ARIMA, SARIMAX and Ridge, and 1e-5 for XGBoost.
7. Reject or refuse to serve the affected scope on missing, extra, malformed or non-finite records, identity mismatch, or failed reconciliation. Preserve valid declared slices. Do not fill missing components or rescale contributions.

The forecast API exposes points[].y_pred from PRED.y_pred. The local explanation response carries forecast_key, explanation_method, base, point and reference at the top level of its data payload. Each components[] item carries component, group, contribution, source_ts and source_utc from LOCAL. Target-day actuals, errors, realized weather and observed home counts require reveal.

---

## 17. Operational and Research Reproducibility Boundaries

- **Verified Operational Reproducibility (Mode A):** All 58 registered Phase 2D artifacts, 4 persisted pretest bundles, 288 fresh-process cold-reload points, 17,280 final local explanations, 67,639 unified scores, 7-day/14-day paired bootstraps, 5 deterministic cases, and 8 executed notebooks passed independent verification in the Phase 3A Codex audit.
- **Explicit Research Reproducibility Boundaries:**
  1. **Development-Stage Regeneration (`P3-01`, Accepted Limitation):** Clean inputs-only regeneration of CV and validation ledgers is not exposed as a unified CLI route in this operational release; existing verified development ledgers are required prerequisites for Mode B final-stage runners.
  2. **SARIMAX Numerical Environment Sensitivity (`P3-02`, Accepted Limitation):** Identical Python package versions do not guarantee identical point-level optimized `SARIMAX` L-BFGS forecasts across differing numerical threading environments; exact reproduction requires matching the production runtime environment, while Mode A replay reproduces all forecasts identically from `v2/models/sarimax/bundle.zip`.
  3. **XAI Validator Scope (`P3-03`, Deferred):** Published final XAI artifacts were independently verified in full, while hardening the shared Python validators is deferred to mandatory website integration safeguards.
  4. **Historical Exposure & Weather Boundaries:** Final test dates `[2013-09-01, 2014-02-28)` were previously evaluated in V1; predictive weather is excluded (`assumed_gmt`).

## Phase 3C erratum to the Phase 3B closure report

Sections 5, 6 and 13 of the historical closure report are superseded for operational use by §16 above and the Phase 3A refit evidence. The maximum single-thread SARIMAX differences were 0.000233845 on F5 and 0.000205709 on final predictions. Final MAE changed by +0.000002288. Both scopes matched exactly under the verified default MKL environment. These figures describe refitting. Persisted replay remains verified.
