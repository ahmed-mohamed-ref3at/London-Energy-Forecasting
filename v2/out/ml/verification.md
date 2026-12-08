# Hindcast London V2 — ML Model Cold-Reload & Integrity Verification (`mlQ`)

- **Owner:** Bishoy (`bishoy/ml-modeling`)
- **Checkpoints Covered:** `B5.verify` (cold reload of final `ridge` and `xgboost` bundles across 3 real final origins), `B4.final` reconciliation, missing-column rejection, and issue-time perturbation invariance.
- **Verification Scope:** Internal Phase 2D verification evidence (independent scientific review for `A4.final` remains Pending).
- **Locked Protocol (`v2/config/protocol.json` v2.0):** SHA-256 `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`
- **Frozen Selection (`v2/comparison/selection.json`):** SHA-256 `a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`
- **Environment:** Python `3.14.6`, `scikit-learn==1.9.0`, `xgboost==3.4.1`, `joblib==1.5.3`, `pandas==3.0.3`, `numpy==2.4.6`, `pyarrow==23.0.1`

---

## 1. Persisted Bundle Inventory (Initial Pretest Fitted Models)

Both ML finalists were fitted once strictly on `[2012-07-01T00:00:00, 2013-09-01T00:00:00)` (`n_train = 10,248`h, inclusive `state_cutoff = 2013-08-31T23:00:00`) with zero final test observations exposed during fitting or preprocessing.

| Model | `config_id` | `fit_id` | Bundle Path | Bundle SHA-256 | Metadata SHA-256 | Tolerance (`atol`) |
|---|---|---|---|---|---|---:|
| Ridge | `ridge_cal_int_lag_hist_a0p1` | `ridge_cal_int_lag_hist_a0p1_test` | `v2/models/ridge/bundle.zip` | `051a0eee1ad89503768df2e1d1f8655d8716e0857852f6ac0238c11f3e6f9acb` | `0dc1b60e25ae36dc03151400efc23da3c4f682fba31ece894e19e698c5f540bd` | `1e-6` |
| XGBoost | `xgb_cal_int_lag_hist_default` | `xgb_cal_int_lag_hist_default_test` | `v2/models/xgboost/bundle.zip` | `61b11fd6d5c26bf9a44ffbea662cc04179b9fc67b27a54728dcf1a98bad55f79` | `2fd3f53c757f62dc55a2229ac8ee0e84441c047810a26827c0aa0c3c1c497e61` | `1e-5` |

## 2. Fresh-Process Cold-Reload Commands (Zero `.fit()` Calls)

Executed from the repository root in isolated fresh Python subprocesses against original published `v2/out/ml/predictions.parquet` and `v2/out/ml/local_xai.parquet`:

```powershell
python v2/ml/reload_check.py \
  --bundle v2/models/ridge/bundle.zip \
  --metadata v2/models/ridge/metadata.json \
  --features v2/data/derived/model_rows.parquet \
  --predictions v2/out/ml/predictions.parquet \
  --local-xai v2/out/ml/local_xai.parquet \
  --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

python v2/ml/reload_check.py \
  --bundle v2/models/xgboost/bundle.zip \
  --metadata v2/models/xgboost/metadata.json \
  --features v2/data/derived/model_rows.parquet \
  --predictions v2/out/ml/predictions.parquet \
  --local-xai v2/out/ml/local_xai.parquet \
  --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00
```

## 3. Cold-Reload Parity Results (2 Models × 3 Real Final Origins × 24 Horizons = 144 Points)

| Model | `fit_id` | Origin (`O`) | Horizons | Max Pred Abs Err | Max XAI Abs Err | Reloaded XAI Recon Err | `atol` | `.fit()` Called | Missing-Col Rejected | Result |
|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| `ridge` | `ridge_cal_int_lag_hist_a0p1_test` | `2013-09-01T00:00:00` | 24/24 | `0.000e+00` | `0.000e+00` | `5.551e-17` | `1e-06` | `false` | `true` | **PASS** |
| `ridge` | `ridge_cal_int_lag_hist_a0p1_test` | `2013-11-30T00:00:00` | 24/24 | `0.000e+00` | `0.000e+00` | `1.110e-16` | `1e-06` | `false` | `true` | **PASS** |
| `ridge` | `ridge_cal_int_lag_hist_a0p1_test` | `2014-02-27T00:00:00` | 24/24 | `0.000e+00` | `0.000e+00` | `1.110e-16` | `1e-06` | `false` | `true` | **PASS** |
| `xgboost` | `xgb_cal_int_lag_hist_default_test` | `2013-09-01T00:00:00` | 24/24 | `0.000e+00` | `0.000e+00` | `1.678e-07` | `1e-05` | `false` | `true` | **PASS** |
| `xgboost` | `xgb_cal_int_lag_hist_default_test` | `2013-11-30T00:00:00` | 24/24 | `0.000e+00` | `0.000e+00` | `2.389e-07` | `1e-05` | `false` | `true` | **PASS** |
| `xgboost` | `xgb_cal_int_lag_hist_default_test` | `2014-02-27T00:00:00` | 24/24 | `0.000e+00` | `0.000e+00` | `1.524e-07` | `1e-05` | `false` | `true` | **PASS** |

## 4. Full Final XAI Reconciliation, Feature Order & Booster Verification

- **Ridge (`ridge_cal_int_lag_hist_a0p1_test`, `linear_centered`):** All `4,320` final test forecast points (`64,800` component rows) reconciled with maximum absolute additive error `2.220e-16 <= 1e-6`. Verified exact 15-feature raw input order (`ALL_15`), exact transformed order (14 `StandardScaler` continuous features followed by passthrough `is_weekend`), and training-prefix reference vector `z_bar` stored in `metadata.json`.
- **XGBoost (`xgb_cal_int_lag_hist_default_test`, native `pred_contribs=True` `tree_contrib`):** All `4,320` final test forecast points (`64,800` component rows) reconciled with maximum absolute additive error `4.168e-07 <= 1e-5`. Confirmed served regression prediction matches raw prediction margin (`output_margin=True`) within tolerance on native `booster.ubj` using exact saved `iteration_range = [0, 100]` (`num_boosted_rounds = 100`).
- **Missing-Column Rejection:** Both Ridge and XGBoost predictors explicitly reject missing required columns (`KeyError`) and non-finite inputs (`ValueError`) with zero silent imputation (`missing_policy = reject_missing_or_nonfinite_inputs`).

## 5. Issue-Time Future-Target & Future-Weather Perturbation Invariance

Mutating all target observations (`avg_kwh_per_complete_home * 7.5 + 999.0`) and numeric realized weather columns (`+123.45`) at `target_ts >= origin` produced exact **`0.0` drift** across all 15 reconstructed features and both reloaded ML bundles:

| Origin | Feature Drift (15 cols) | Ridge Drift | XGBoost Drift | Result |
|---|---:|---:|---:|---|
| `2013-09-01T00:00:00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | **PASS** |
| `2014-01-15T00:00:00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | **PASS** |

## 6. Recorded Failures, Historical Reference Notes & Scientific Limitations

- **Historical Reference Closure:** `xgb_cal_reference` implements the authenticated historical Task 3 `XGBoost-09` configuration (`max_depth=6, learning_rate=0.03, n_estimators=150, CALENDAR_7` with train-prefix cyclical `StandardScaler`). Ridge Regression was absent from the Task 3 technical report; no fabricated historical Ridge recipe or unsupported alias is claimed.
- **Historical Exposure Disclosure:** The final historical test window `[2013-09-01, 2014-02-28)` was previously exposed in V1 and is not a genuinely unseen holdout.
- **Weather Exclusion & Clock Labeling:** Predictive weather remains excluded under approved `A3.weather` fallback (`assumed_gmt`).
- **Non-Causal XAI & Scale Incomparability:** Ridge `linear_centered` and XGBoost native `pred_contribs=True` measure model-specific predictive decompositions on different reference backgrounds and must not be interpreted causally or pooled across model families.
- **Pending Independent Review:** This report documents internal Phase 2D verification only; independent scientific review for `A4.final` remains Pending.
