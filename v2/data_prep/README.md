# Hindcast London V2 — Data Preparation & Modeling Handover (`v2/data_prep/README.md`)

> **Governance Notice:** All deliverables in this package follow draft scientific protocol `v2/config/protocol.json` (`version: 2.0-draft.2`, `status: draft`). The predictive weather fallback (`known_at_issue = false`) is implemented as the proposed mandatory fallback; formal `A2.lock`, `A3.weather`, and PR merge approvals remain separate project gates.

---

## 1. Environment, Dependencies & Build Order

### Dependencies (`v2/data_prep/requirements.txt`)
Install minimal runtime dependencies (Windows PowerShell / Command Prompt, from repository root):
```powershell
pip install -r v2/data_prep/requirements.txt
```
Tested environments:
- Python `3.11.2` (`pandas 2.2.3`, `numpy 2.1.3`, `pyarrow 26.0.0`)
- Python `3.14.6` (`pandas 3.0.3`, `numpy 2.4.6`, `pyarrow 23.0.1`)

### Required Repository Inputs (Read-Only)
1. `Task 2/eda_hourly_history.parquet` (`BASE`, canonical Git blob `ae8c0f3b9a79365153f217c5aa47f12e159b325f`, 19,864 × 18)
2. `v2/data/raw_weather/source_extract.zip` (`WXRAW`, retained unmodified Open-Meteo ERA5 archive + manifest)

### Reproducible Offline Build Sequence (Run from Repository Root)
```powershell
# 1. Task Y1 only — Certify canonical BASE read-only
python v2/data_prep/run_y1_y2_y3.py --base "Task 2/eda_hourly_history.parquet" --y1-only

# 2. Tasks Y1 + Y2 + Y3 — Offline read-only replay from retained WXRAW -> ENRICH + WEATHER
python v2/data_prep/run_y1_y2_y3.py --base "Task 2/eda_hourly_history.parquet" --wxraw-zip v2/data/raw_weather/source_extract.zip

# 3. Task Y4 — Standalone analytical tables & Joyce fixtures (reads ENRICH only; does NOT require model_rows.parquet)
python v2/analytics/build_analytics.py

# 4. Tasks Y5 + Y6 — Origins, issue-time candidate features, dictionary, availability & fold screening
python v2/data_prep/build_features_and_origins.py

# 5. Run full regression, anti-leakage, boundary & handover test suite
python v2/data_prep/tests/test_youssef_pipeline.py
```

---

## 2. Task Y1 — Canonical Baseline Certification (`BASE`)

Programmatically enforced by `verify_y1()` in `v2/data_prep/run_y1_y2_y3.py` without modifying `Task 2/eda_hourly_history.parquet`:

| Check | Contract Requirement | Verified Observed Result | Status |
| --- | --- | --- | :---: |
| Canonical Git Blob SHA-1 | `ae8c0f3b9a79365153f217c5aa47f12e159b325f` | Exact match | PASS |
| File SHA-256 | Recorded read-only | `a7a334693b8f92534b0367e4be83b0248a514d5fced7c6e78b64a84ac05a7dfe` | PASS |
| Row & column count/order | `19,864` × `18` exact order | Exact match (`hour_start` … `season`) | PASS |
| All 18 column dtypes | Naive `datetime64[us]`, `float64`, `int64`, `int32`, `bool`, string/category | Exact match across all 18 columns | PASS |
| Ordering, uniqueness & 1h continuity | Sorted ascending, unique, `0` non-1h gaps | `19,863` contiguous 1-hour steps (`2011-11-23 09:00:00` to `2014-02-28 00:00:00`) | PASS |
| Finite, nonnegative consumption | Finite `>= 0`; `E_complete <= E_observed` | All `19,864` rows pass | PASS |
| Participation & reading counts | `0 <= homes_complete <= homes_reporting`, `0 <= obs <= exp`, `exp > 0` | All `19,864` rows pass (`0` nulls) | PASS |
| Target ratio identity (`homes_complete > 0`) | Max abs diff `<= 1e-10` | `0.0` across `19,863` rows (`0` nulls) | PASS |
| Terminal null preservation (`homes_complete == 0`) | Preserved as `NaN` | Row `19,863` (`2014-02-28 00:00:00`) preserved as `NaN` | PASS |
| `Europe/London` DST windows | Check all 4 transitions (`00:00`–`03:00`) | `4` contiguous hours each on `2012-03-25`, `2012-10-28`, `2013-03-31`, `2013-10-27` | PASS |

---

## 3. Tasks Y2 & Y3 — Weather Acquisition, Offline Replay & Join

- **Retained Archive (`WXRAW`):** `v2/data/raw_weather/source_extract.zip` (`source.json`, `manifest.json`; original retrieval `2026-11-30T12:20:12Z`; Open-Meteo ERA5, CC-BY-4.0). Replaying via `--wxraw-zip` reads the archive read-only and preserves its exact bytes and `retrieval_utc`.
- **Enriched Output (`ENRICH`):** `v2/data/derived/energy_weather_hourly.parquet` (`19,864 × 26`), preserving all 18 `BASE` columns identically. Instantaneous fields match at `u = hour_start`; preceding-hour `wx_precip_mm` matches Open-Meteo `precipitation` at `u + 1h`.
- **Clock Convention & Sensitivity:** Labeled `clock_status = "assumed_gmt"` (physical UTC is **not** independently verified). Full 2012/2013 DST checks and the summer (`JJA`) GMT-vs-BST sensitivity analysis are documented in `v2/docs/weather.md`.
- **Predictive Eligibility Ruling (Proposed Fallback):** `known_at_issue = false`, `weather_available = False`, and all three `wx_hist_*` columns are `NaN`. Realized weather is used exclusively for retrospective EDA (`Y4`) and post-reveal UI context.

---

## 4. Tasks Y5 & Y6 — Downstream Handover Guide for Noura & Bishoy

### Exact Modeling & Metadata Paths
- **Modeling Table (`FEATURE`):** `v2/data/derived/model_rows.parquet` (`14,568` rows × `25` columns)
- **Common Scoring Calendar (`ORIG`):** `v2/data/derived/origins.csv` (`392` eligible scoring origins)
- **Feature Dictionary (`DICT`):** `v2/features/dictionary.csv` (`18` rows × `8` columns)
- **Availability Audit (`AVAIL`):** `v2/features/availability.csv` (`3,035` rows × `9` columns = `607 origins × 5 groups`)
- **Fold Screening (`SCREEN`):** `v2/features/screening.csv` (`90` rows × `8` columns = `5 folds × 18 features`)
- **Full Hourly Series (`BASE` / `ENRICH`):** `Task 2/eda_hourly_history.parquet` (`19,864 × 18`) / `v2/data/derived/energy_weather_hourly.parquet` (`19,864 × 26`)

### Schema Separation: Metadata & Target vs. Eligible Predictors
In `v2/data/derived/model_rows.parquet`:
- **Keys & Metadata (NEVER use as predictors):** `origin` (`timestamp[us]`), `target_ts` (`timestamp[us]`, equals `origin + (h - 1) hours`), `h` (`int8`, `1..24`), `phase` (`string`: `train`, `cv`, `validation`, `test`), `fold_id` (`string`: `F1`..`F5` or `none`), `weather_available` (`bool`, `False` everywhere).
- **Target Label (NEVER use as predictor):** `y_true` (`float64`, unit: `kWh per complete home-hour`, equal to `avg_kwh_per_complete_home`). Never impute `y_true`.
- **Active Unscaled Candidate Predictors (15 columns, 0 nulls in pinned dataset):**
  - *Calendar (7):* `hour_sin`, `hour_cos`, `dow_sin`, `dow_cos`, `month_sin`, `month_cos`, `is_weekend` (`int8`, `0`/`1`)
  - *Interaction (2):* `weekend_hour_sin`, `weekend_hour_cos`
  - *Lag (3):* `y_lag24`, `y_lag48`, `y_lag168`
  - *History (3):* `y_samehour_4w`, `y_prevday_mean`, `y_prevday_max`
- **Blocked Candidate Predictors (3 columns, 100% `NaN`, excluded per Y2 fallback):**
  - *Weather (3):* `wx_hist_temp_mean_c`, `wx_hist_cold_c`, `wx_hist_temp_evening`
- **Prohibited Predictors (Excluded from `model_rows.parquet`):** Forecast-day actuals, realized forecast-day `wx_*` weather, forecast-day `homes_reporting`/`homes_complete`/`coverage_pct_in_span`, raw `energy_kwh_*`, `y_true`, and `phase`.

### Chronological Windows & Required Date-Based Fit Predicate

> **CRITICAL FOR NOURA & BISHOY:** Do **NOT** filter expanding training prefixes using `phase == "train"` alone. Rows labeled `phase == "train"` cover only the initial F1 prefix `[2012-07-01, 2013-02-01)`. Earlier `cv` and `validation` rows enter later expanding fits strictly via the date predicate:
>
> `train_start <= target_ts < fit_cutoff` (with `train_start = 2012-07-01T00:00:00`).

| Phase | Fold ID | Window `[start, end)` | Origins | Model Rows | Scoring (`origins.csv`) | Fit Cutoff for That Scoring Window | Expanding Fit Rows |
| --- | --- | --- | ---: | ---: | :---: | --- | ---: |
| `train` | `none` | `[2012-07-01, 2013-02-01)` | 215 | 5,160 | No | — | — |
| `cv` | `F1` | `[2013-02-01, 2013-03-03)` | 30 | 720 | Yes (30/30) | `2013-02-01T00:00:00` | 5,160 |
| `cv` | `F2` | `[2013-03-03, 2013-04-02)` | 30 | 720 | Yes (30/30) | `2013-03-03T00:00:00` | 5,880 |
| `cv` | `F3` | `[2013-04-02, 2013-05-02)` | 30 | 720 | Yes (30/30) | `2013-04-02T00:00:00` | 6,600 |
| `cv` | `F4` | `[2013-05-02, 2013-06-01)` | 30 | 720 | Yes (30/30) | `2013-05-02T00:00:00` | 7,320 |
| `cv` | `F5` | `[2013-06-01, 2013-07-01)` | 30 | 720 | Yes (30/30) | `2013-06-01T00:00:00` | 8,040 |
| `validation` | `none` | `[2013-07-01, 2013-09-01)` | 62 | 1,488 | Yes (62/62) | `2013-07-01T00:00:00` | 8,760 |
| `test` | `none` | `[2013-09-01, 2014-02-28)` | 180 | 4,320 | Yes (180/180) | `2013-09-01T00:00:00` | 10,248 |
| **Total** | — | **`[2012-07-01, 2014-02-28)`** | **607** | **14,568** | **392 / 392** | — | — |

The terminal partial day `2014-02-28 00:00:00` (`homes_complete == 0`, `y = NaN`) is omitted from `origins.csv` and `model_rows.parquet` while remaining preserved in `BASE` and `ENRICH`. Pre-July history (`2011-11-23 09:00:00` to `2012-06-30 23:00:00`) supplies lag warm-up covariates only.

### Availability Schema, Screening & Modeling Boundaries
- **`availability.csv` Column Order:** `origin, feature_group, latest_source_time, latest_source_utc, available_utc, known_at_issue, n_valid_bins, evidence, cutoff_utc`. For energy groups (`lag`: 72 required lookups/origin; `history`: 120 required lookups/origin), `latest_source_utc` and `available_utc` are intentionally empty because `BASE` uses `clock_status = "assumed_gmt"` (unverified physical UTC). For `weather`, `known_at_issue = false` everywhere and `cutoff_utc` uses the conservative UK DST-aware cutoff (`O - 2h UTC` on 277 GMT origins, `O - 3h UTC` on 330 BST origins).
- **`screening.csv` Interpretation:** Computed strictly inside each fold prefix `[2012-07-01, fold_start)`. Excludes the 3 blocked weather columns; flags high-collinearity pairs (`|Spearman rho| > 0.90`: the 6 lag/history features in all 5 folds, plus `month_cos` in `F1`/`F2`/`F5`). Screening is advisory only — Noura (ARIMA/SARIMAX; keep ARIMA target-history-only) and Bishoy (Ridge/XGBoost) own final model-specific feature subset selection and fold-fitted scaling/imputation.

### Verified Executable Consumer Loader Example (Noura & Bishoy)
```python
import pandas as pd

mr = pd.read_parquet("v2/data/derived/model_rows.parquet")
origins = pd.read_csv("v2/data/derived/origins.csv")
screen = pd.read_csv("v2/features/screening.csv")

META_AND_TARGET = {"origin", "target_ts", "h", "phase", "fold_id", "y_true", "weather_available"}
ACTIVE_FEATURES = [
    c for c in mr.columns
    if c not in META_AND_TARGET and not c.startswith("wx_hist_")
]
assert len(ACTIVE_FEATURES) == 15

# Correct expanding-window fit slice for Fold F3 (cutoff = 2013-04-02)
train_start = pd.Timestamp("2012-07-01 00:00:00")
fit_cutoff = pd.Timestamp("2013-04-02 00:00:00")
fit_f3 = mr[(mr["target_ts"] >= train_start) & (mr["target_ts"] < fit_cutoff)]
score_f3 = mr[(mr["phase"] == "cv") & (mr["fold_id"] == "F3")]
assert len(fit_f3) == 6600 and len(score_f3) == 720

# Verify common scoring keys match origins.csv (392 origins x 24h = 9,408 scoring rows)
eligible_origins = pd.to_datetime(origins.loc[origins["eligible"], "origin"])
scoring_rows = mr[mr["origin"].isin(eligible_origins)]
assert len(scoring_rows) == 9408
```

---

## 5. Joyce Fixtures & Reveal-Safety Contract

Generated standalone from `ENRICH` by `v2/analytics/build_analytics.py` (no dependency on `model_rows.parquet`):
- **Authentic Dev-Day Slice (`synthetic: false`):** `v2/data_prep/joyce_dev_slice_20130204.json`
  - Cleanly separates `pre_reveal_payload` (explicit allowlist: `origin`, `target_ts`, `h`, `phase`, `fold_id`, `weekly_benchmark_pred`, `weather_available`, `features`) from `post_reveal_payload` (adds `y_true`, `weekly_signed_error`, `post_reveal_context`, and `reference_h20_check`).
  - Unrevealed API responses MUST serve only `pre_reveal_payload` and MUST omit `y_true`, `weekly_signed_error`, `post_reveal_context`, realized target-day weather/counts, and `reference_h20_check`.
  - Verified `h = 20` (`2013-02-04T19:00:00`) anchor in `post_reveal_payload`: `y_true = 0.802572132099`, `weekly_benchmark_pred = 0.830417486193`, `weekly_signed_error = +0.027845354094` kWh per complete home-hour.
- **Synthetic Contract Fixture (`synthetic: true`):** `v2/data_prep/joyce_synthetic_fixture.json`
  - `reveal_states.pre_reveal` omits protected outcome keys entirely (no `null` placeholders for `y_true`, `signed_error`, or `post_reveal_context`). Strictly for UI/API schema testing; never published as real results.
