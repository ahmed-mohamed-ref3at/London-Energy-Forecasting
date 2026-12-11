# Hindcast London V2 — Machine Learning & Unified Comparison (`v2/ml/`, `mlSRC`)

- **Track Owner:** Bishoy (`bishoy/ml-modeling`)
- **Consolidated Operational Guide:** See **`v2/docs/operation_guide.md`** for full setup, restore paths, Mode A vs. Mode B boundaries, troubleshooting, and future website integration prerequisites, and **`v2/docs/scientific_release_decisions.md`** for Phase 3B owner dispositions (`P3-01`–`P3-04`).
- **Provenance:** Reconstructed cleanly from the governing specifications (`00_Master_Project_Plan.md`, `04_Bishoy_Execution_Guide.md`, `v2/config/protocol.json`) and completed through Task 3 historical reference closure (`XGBoost-09` authenticated as `xgb_cal_reference`; Ridge confirmed absent in Task 3), frozen pretest selection (`A4.freeze`), final refits, XAI, bundle persistence, cold-reload verification, paired moving-block bootstrap, deterministic cases, and scientific findings.

---

## 1. Operating Modes & Boundaries (`P3-01`, `P3-03`)

- **Mode A — Operational Release (Recommended):** Open the four executed notebooks without retraining, load persisted final bundles (`v2/models/{ridge,xgboost}/`), run fresh-process cold-reload verification (`reload_check.py`), and run `pytest` against the verified ledgers (`v2/out/ml/*`, `v2/comparison/*`).
- **Mode B — Scientific Experimentation:** `v2/ml/ml_pipeline.py` supports final-stage execution (`--stage final-fit | final-xai | b6-final | all-final`) and **requires existing CV and validation ledgers** in `v2/out/ml/` (plus `v2/out/stat/predictions.parquet` and `v2/out/benchmarks/predictions.parquet` for `b6-final`). A canonical-inputs-only checkout cannot currently regenerate all CV/validation ledgers via the delivered CLI commands (`P3-01`, accepted operational limitation). Running the four notebooks loads verified ledgers and runs live verification/bootstrap/reload checks rather than retraining models from scratch. Hardening `ml_contracts.py::validate_local_xai_df` is deferred to mandatory website integration safeguards (`P3-03`; see `v2/docs/operation_guide.md` §16).

## 2. Primary Notebooks & Supporting Utilities

| File | Role | Checkpoints |
| --- | --- | --- |
| `v2/ml/01_Ridge_Regression.ipynb` | Pooled direct Ridge (`ridge_cal_int_lag_hist_a0p1`), train-prefix continuous `StandardScaler`, CV/Val/Test verification & bundle persistence | `B1`, `B2.slice`, `B2.cv`, `B5.val`, `B5.fit` |
| `v2/ml/02_XGBoost.ipynb` | Pooled direct `XGBRegressor` (`xgb_cal_int_lag_hist_default`), authenticated Task 3 `XGBoost-09` (`xgb_cal_reference`), CV/Val/Test verification & `.ubj` persistence | `B3.cv`, `B5.val`, `B5.fit` |
| `v2/ml/03_ML_XAI_and_Verification.ipynb` | Ridge `linear_centered` (`<= 1e-6`) & XGBoost native `pred_contribs=True` (`<= 1e-5`) XAI audit (`282,240` rows) + live fresh-process cold reload (`mlQ`) | `B4.slice`, `B4.dev`, `B4.final`, `B5.verify` |
| `v2/ml/04_Unified_Model_Comparison.ipynb` | Frozen `SEL` audit, 7-method `SCO` (`67,639` rows, 9 slices), live 7d/14d moving-block bootstrap recomputation, 5 deterministic cases (`CAS`), & `FIND` summary | `B6.select`, `B6.final` |
| `v2/ml/ml_contracts.py` | Schema/bundle validators, canonical loaders, frozen Y4 coverage edges, strict CSV serializer, and governance gate checks (`P3-03` deferred) | Shared |
| `v2/ml/ml_pipeline.py` | Supported Mode B final-stage CLI (`final-fit`, `final-xai`, `b6-final`, `all-final`; requires existing dev ledgers) | `B5.fit`, `B4.final`, `B6.final` |
| `v2/ml/reload_check.py` | Isolated fresh-process cold-reload & missing-column rejection CLI (zero `.fit()` calls) | `B5.verify` |
| `v2/ml/tests/test_ml_foundation.py` | Automated `pytest` regression suite (`7` ML/comparison tests) | QA |

## 3. Verified Runnable Commands (Run from Repository Root)

```powershell
# Environment setup (Python 3.14.6 tested)
pip install -r v2/ml/requirements.txt

# Mode A — Automated regression tests (use --basetemp=.pytest_tmp if Windows restricts default temp)
python -m pytest -v v2/ml/tests

# Mode A — Fresh-process cold-reload verification (zero .fit() calls, 3 real final origins x 24h)
python v2/ml/reload_check.py --bundle v2/models/ridge/bundle.zip --metadata v2/models/ridge/metadata.json --features v2/data/derived/model_rows.parquet --predictions v2/out/ml/predictions.parquet --local-xai v2/out/ml/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00
python v2/ml/reload_check.py --bundle v2/models/xgboost/bundle.zip --metadata v2/models/xgboost/metadata.json --features v2/data/derived/model_rows.parquet --predictions v2/out/ml/predictions.parquet --local-xai v2/out/ml/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

# Mode B — Final-stage CLI (REQUIRES existing CV & validation rows in v2/out/ml/, plus statP/BEN for b6-final)
python v2/ml/ml_pipeline.py --stage final-fit
python v2/ml/ml_pipeline.py --stage final-xai
python v2/ml/ml_pipeline.py --stage b6-final
```

## 4. Feature Selection & Historical Reference Notes

- `v2/out/ml/features.csv` preserves all 10 `B1` (`stage=request`, `config_id=request_v1`) requests alongside the 10 `stage=selected` rows (`ridge_cal_int_lag_hist_a0p1` and `xgb_cal_int_lag_hist_default`, `ALL_15`; `weather` excluded under `A3.weather`).
- **Task 3 Historical Reference Closure:** `xgb_cal_reference` implements authenticated Task 3 `XGBoost-09` (`max_depth=6, learning_rate=0.03, n_estimators=150, CALENDAR_7` with train-prefix cyclical `StandardScaler`); prior regularized control is preserved as `xgb_cal_reg_control`. Ridge Regression was absent from Task 3 (no historical Ridge recipe fabricated or aliased).

## 5. Synthetic Contract Examples (`B1` Interface Reference — Explicitly Synthetic)

```json
{
  "synthetic": true,
  "ridge_local_example": {
    "method_id": "ridge",
    "config_id": "cal_hist_v1",
    "fit_id": "ridge_aug",
    "phase": "test",
    "fold_id": "none",
    "origin": "2013-09-01T00:00:00",
    "target_ts": "2013-09-01T19:00:00",
    "h": 20,
    "explanation_method": "linear_centered",
    "base": 0.50,
    "grouped_contributions": {
      "calendar": 0.08,
      "lag": 0.06,
      "history": -0.02
    },
    "point": 0.62,
    "revealed_y_true": 0.65,
    "signed_error": -0.03
  },
  "xgboost_local_example": {
    "method_id": "xgboost",
    "config_id": "xgb_cal_hist_v1",
    "fit_id": "xgboost_aug",
    "phase": "test",
    "fold_id": "none",
    "origin": "2013-09-01T00:00:00",
    "target_ts": "2013-09-01T19:00:00",
    "h": 20,
    "explanation_method": "tree_contrib",
    "base": 0.48,
    "grouped_contributions": {
      "calendar": 0.09,
      "lag": 0.07,
      "history": -0.01
    },
    "point": 0.63,
    "revealed_y_true": 0.65,
    "signed_error": -0.02
  },
  "comparison_fixture_row": {
    "phase": "test",
    "fold_id": "none",
    "method_id": "ridge",
    "config_id": "cal_hist_v1",
    "role": "finalist",
    "ref_id": "weekly",
    "slice": "all",
    "slice_value": "all",
    "metric": "paired_mae_delta",
    "value": -0.008,
    "n_days": 180,
    "n_hours": 4320,
    "interval_low": -0.012,
    "interval_high": -0.004,
    "unit": "kWh per complete home-hour"
  }
}
```
