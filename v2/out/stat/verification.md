# Hindcast London V2 — Statistical Model Cold-Reload & Integrity Verification (`statQ`)

- **Owner:** Noura (`noura/statistical-modeling`)
- **Checkpoints Covered:** `N6.verify` (cold reload of final `arima` and `sarimax` bundles across 3 real final origins), `N5.final` reconciliation, and issue-time perturbation invariance.
- **Verification Scope:** Internal Phase 2D verification evidence (independent scientific review for `A4.final` remains Pending).
- **Locked Protocol (`v2/config/protocol.json` v2.0):** SHA-256 `2af7ae39290d97e9440bae67a213072afcbb06766aa69d97c69e20afd72c3331`
- **Frozen Selection (`v2/comparison/selection.json`):** SHA-256 `a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`
- **Environment:** Python `3.14.6`, `statsmodels==0.14.6`, `pandas==3.0.3`, `numpy==2.4.6`, `pyarrow==23.0.1`

---

## 1. Persisted Bundle Inventory (Initial Pretest State)

Both statistical models were persisted strictly in their initial pretest filtered state (`train_start = 2012-07-01T00:00:00`, exclusive `train_end = 2013-09-01T00:00:00`, `n_train = 10,248`h, inclusive initial `state_cutoff = 2013-08-31T23:00:00`) with ZERO final test observations serialized inside `fit.pkl`.

| Model | `config_id` | `fit_id` | Bundle Path | Bundle SHA-256 | Metadata SHA-256 | Tolerance (`atol`) |
|---|---|---|---|---|---|---:|
| ARIMA | `arima_101` | `arima_101_test` | `v2/models/arima/bundle.zip` | `b760759de7890751b15eb4333c8e9552e57c4c58f7ca4305e6708760b9c41a58` | `ee5839ce3d7faa44b6e3f7ebc8a80516849225c01fdcae997f33883e271e1dcb` | `1e-6` |
| SARIMAX | `sarimax_lag168` | `sarimax_lag168_test` | `v2/models/sarimax/bundle.zip` | `144826f12999db64e357ad4cdeed65f16452e565066f8c60ecca9b9714c62483` | `f6c27056d94ebd412457e0b73e9143b24b74713ad04f444102d741e44d462f90` | `1e-6` |

## 2. Fresh-Process Cold-Reload Commands (Zero `.fit()` Calls)

Executed from the repository root in isolated fresh Python subprocesses against original published `v2/out/stat/predictions.parquet` and `v2/out/stat/local_xai.parquet`:

```powershell
python v2/statistical/reload_check.py \
  --bundle v2/models/arima/bundle.zip \
  --metadata v2/models/arima/metadata.json \
  --history "Task 2/eda_hourly_history.parquet" \
  --predictions v2/out/stat/predictions.parquet \
  --local-xai v2/out/stat/local_xai.parquet \
  --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

python v2/statistical/reload_check.py \
  --bundle v2/models/sarimax/bundle.zip \
  --metadata v2/models/sarimax/metadata.json \
  --history v2/data/derived/model_rows.parquet \
  --predictions v2/out/stat/predictions.parquet \
  --local-xai v2/out/stat/local_xai.parquet \
  --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00
```

## 3. Cold-Reload Parity Results (2 Models × 3 Real Final Origins × 24 Horizons = 144 Points)

| Model | `fit_id` | Origin (`O`) | Replay Window | Horizons | Max Pred Abs Err | Max XAI Abs Err | `atol` | `.fit()` Called | Missing-Col Rejected | Result |
|---|---|---|---|---:|---:|---:|---:|---|---|---|
| `arima` | `arima_101_test` | `2013-09-01T00:00:00` | 0h (initial pretest state) | 24/24 | `0.000e+00` | `0.000e+00` | `1e-06` | `false` | N/A (univariate) | **PASS** |
| `arima` | `arima_101_test` | `2013-11-30T00:00:00` | 2,160h (90 revealed days) | 24/24 | `0.000e+00` | `0.000e+00` | `1e-06` | `false` | N/A (univariate) | **PASS** |
| `arima` | `arima_101_test` | `2014-02-27T00:00:00` | 4,296h (179 revealed days) | 24/24 | `0.000e+00` | `0.000e+00` | `1e-06` | `false` | N/A (univariate) | **PASS** |
| `sarimax` | `sarimax_lag168_test` | `2013-09-01T00:00:00` | 0h (initial pretest state) | 24/24 | `0.000e+00` | `0.000e+00` | `1e-06` | `false` | true | **PASS** |
| `sarimax` | `sarimax_lag168_test` | `2013-11-30T00:00:00` | 2,160h (90 revealed days) | 24/24 | `0.000e+00` | `0.000e+00` | `1e-06` | `false` | true | **PASS** |
| `sarimax` | `sarimax_lag168_test` | `2014-02-27T00:00:00` | 4,296h (179 revealed days) | 24/24 | `0.000e+00` | `0.000e+00` | `1e-06` | `false` | true | **PASS** |

## 4. Full Final XAI Reconciliation & Feature-Order Verification

- **ARIMA (`arima_101_test`, `last_innovation`):** All `4,320` final test forecast points (`180 × 24`) reconciled with maximum absolute additive error `0.000e+00 <= 1e-6`; `ordered_features = []` verified against `metadata.json` and `v2/out/stat/features.csv`.
- **SARIMAX (`sarimax_lag168_test`, cloned-state `reference_exog`):** All `4,320` final test forecast points (`43,200` component rows) reconciled with maximum absolute additive error `1.110e-16` and independent cloned-state counterfactual error `1.110e-16 <= 1e-6`. Exact 10-feature exogenous order `['hour_sin', 'hour_cos', 'dow_sin', 'dow_cos', 'month_sin', 'month_cos', 'is_weekend', 'weekend_hour_sin', 'weekend_hour_cos', 'y_lag168']` matched `fit.model.exog_names`, `metadata.json`, and `v2/out/stat/features.csv`; missing required exogenous columns raise `KeyError` (`missing_col_rejected = true`).

## 5. Issue-Time Future-Target & Future-Weather Perturbation Invariance

All target observations (`avg_kwh_per_complete_home * 7.5 + 999.0`) and all numeric realized weather fields (`+123.45`) at `target_ts >= origin` were mutated in memory for two real final origins (`2013-09-01T00:00:00` and `2014-01-15T00:00:00`). Issue-time features, statistical replay states, and 24-hour forecasts exhibited exact **`0.0` drift**:

| Origin | Feature Drift (15 cols) | ARIMA Drift | SARIMAX Drift | Yesterday Drift | Weekly Drift | Four-Week Drift | Result |
|---|---:|---:|---:|---:|---:|---:|---|
| `2013-09-01T00:00:00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | **PASS** |
| `2014-01-15T00:00:00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | `0.0e+00` | **PASS** |

## 6. Recorded Failures & Scientific Limitations

- **Honest Non-Convergence Preserved:** `sarimax_installed_default` (`SARIMAX(order=(1,0,0), seasonal_order=(0,0,0,0), trend=None)` on `CALENDAR_7`) failed MLE convergence on CV folds F1–F5, validation, and final test (`eligible = false` in `v2/out/stat/fits.csv`; zero invented predictions or relaxed optimizer overrides).
- **Historical Exposure Disclosure:** The final historical test window `[2013-09-01, 2014-02-28)` was previously exposed in V1 and is not a genuinely unseen holdout.
- **Weather Exclusion & Clock Labeling:** Predictive weather remains excluded under approved `A3.weather` fallback (`assumed_gmt`); ARIMA remains strictly univariate (nonseasonal) and retains strong lag-24/168 residual autocorrelation.
- **Non-Causal XAI:** Local and global attributions measure fixed-model forecast decomposition, not causal demand effects.
- **Pending Independent Review:** This report documents internal Phase 2D verification only; independent scientific review for `A4.final` remains Pending.
