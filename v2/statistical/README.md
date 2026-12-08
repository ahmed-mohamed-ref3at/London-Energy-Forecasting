# Hindcast London V2 — Statistical Modeling (`v2/statistical/`, `statSRC`)

- **Track Owner:** Noura (`noura/statistical-modeling`)
- **Consolidated Operational Guide:** See **`v2/docs/operation_guide.md`** for full setup, restore paths, Mode A vs. Mode B boundaries, troubleshooting, and future website integration prerequisites, and **`v2/docs/scientific_release_decisions.md`** for Phase 3B owner dispositions (`P3-01`–`P3-04`).
- **Provenance:** Core scientific contracts, benchmark rules, ARIMA last-innovation counterfactual logic, and state-space rolling issuance recovered from Noura's PR #9 (`b598136`), relocated to `v2/statistical/`, and completed through final refit, XAI, model persistence, and cold-reload verification.

---

## 1. Operating Modes & Boundaries (`P3-01`, `P3-02`)

- **Mode A — Operational Release (Recommended):** Open the four executed notebooks without retraining, load persisted initial pretest bundles (`v2/models/{arima,sarimax}/`), run fresh-process cold-reload checks (`reload_check.py`), and run `pytest` against the verified ledgers (`v2/out/stat/*`, `v2/out/benchmarks/predictions.parquet`).
- **Mode B — Scientific Experimentation:** `v2/statistical/statistical_pipeline.py` supports final-stage execution (`--stage benchmarks-final | final-fit | final-xai | all-final`) and **requires existing CV and validation ledgers** in `v2/out/stat/` and `v2/out/benchmarks/predictions.parquet`. A canonical-inputs-only checkout cannot currently regenerate all CV/validation ledgers via the delivered CLI commands (`P3-01`, accepted operational limitation). Running the four notebooks loads verified ledgers and executes live verification/reload checks rather than retraining models from scratch. Identical Python package versions alone do not guarantee bit-identical optimized `SARIMAX` L-BFGS parameters across differing numerical threading environments (`P3-02`, accepted limitation); Mode A replay uses the persisted pretest bundle directly.

## 2. Primary Notebooks & Supporting Utilities

| File | Role | Checkpoints |
| --- | --- | --- |
| `v2/statistical/01_ARIMA.ipynb` | Univariate `ARIMA(1,0,1)+c` overview, diagnostics, CV/Val/Test verification, persistence & limitations | `N1`, `N2.cv`, `N6.val`, `N6.fit` |
| `v2/statistical/02_SARIMAX.ipynb` | Seasonal `SARIMAX(1,0,0)x(1,0,0,24)+c` (`sarimax_lag168`), controls (`sarimax_installed_default`, `sarimax_order000_c`, `sarimax_reference`), CV/Val/Test verification & persistence | `N1`, `N3.cv`, `N6.val`, `N6.fit` |
| `v2/statistical/03_Benchmarks.ipynb` | Deterministic benchmarks (`yesterday`, `weekly`, `four_week`), pinned `2013-02-04` check & full 28,224-row recomputation | `N4.slice`, `N4.dev`, `N4.final` |
| `v2/statistical/04_Statistical_XAI_and_Verification.ipynb` | ARIMA `last_innovation` & SARIMAX `reference_exog` XAI audit (`103,488` rows) + live fresh-process cold reload (`statQ`) | `N5.dev`, `N5.final`, `N6.verify` |
| `v2/statistical/stat_contracts.py` | Canonical loaders, schema/bundle validators, strict CSV serializer, and live governance gate checks (`P3-03` validator hardening deferred to integration safeguards) | Shared |
| `v2/statistical/statistical_pipeline.py` | Supported Mode B final-stage CLI (`benchmarks-final`, `final-fit`, `final-xai`, `all-final`; requires existing dev ledgers) | `N4.final`, `N6.fit`, `N5.final` |
| `v2/statistical/reload_check.py` | Isolated fresh-process cold-reload CLI (zero `.fit()` calls; `atol = 1e-6`; missing-column rejection for SARIMAX) | `N6.verify` |
| `v2/statistical/tests/test_statistical_foundation.py` | Automated `pytest` regression suite (`10` statistical tests) | QA |

## 3. Verified Runnable Commands (Run from Repository Root)

```powershell
# Environment setup (Python 3.14.6 tested)
pip install -r v2/statistical/requirements.txt

# Mode A — Automated regression tests (use --basetemp=.pytest_tmp if Windows restricts default temp)
python -m pytest -v v2/statistical/tests

# Mode A — Fresh-process cold-reload verification (zero .fit() calls, 3 real final origins x 24h)
python v2/statistical/reload_check.py --bundle v2/models/arima/bundle.zip --metadata v2/models/arima/metadata.json --history "Task 2/eda_hourly_history.parquet" --predictions v2/out/stat/predictions.parquet --local-xai v2/out/stat/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00
python v2/statistical/reload_check.py --bundle v2/models/sarimax/bundle.zip --metadata v2/models/sarimax/metadata.json --history v2/data/derived/model_rows.parquet --predictions v2/out/stat/predictions.parquet --local-xai v2/out/stat/local_xai.parquet --origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00

# Mode B — Final-stage CLI (REQUIRES existing CV & validation rows in v2/out/stat/ and v2/out/benchmarks/)
python v2/statistical/statistical_pipeline.py --stage benchmarks-final
python v2/statistical/statistical_pipeline.py --stage final-fit --max-workers 4
python v2/statistical/statistical_pipeline.py --stage final-xai
```

## 4. Required Exogenous Feature Groups (`v2/out/stat/features.csv`)

Preserves both `stage=request` (`config_id=request_v1`) and `stage=selected` rows:
- `arima` (`arima_101`): `target_history` (`[]` — strictly univariate, zero exogenous regressors).
- `sarimax` (`sarimax_lag168`): `calendar` (7), `interaction` (2), `lag` (`y_lag168`, train-prefix standardized); `weather` excluded under `A3.weather` (`assumed_gmt`).

## 5. Synthetic Statistical XAI Examples (`N1` Interface Reference — Explicitly Synthetic)

```json
{
  "synthetic": true,
  "arima_local_example": {
    "method_id": "arima",
    "config_id": "arima_100",
    "fit_id": "synthetic_arima_fit",
    "phase": "cv",
    "fold_id": "F1",
    "origin": "2013-02-04T00:00:00",
    "target_ts": "2013-02-04T19:00:00",
    "h": 20,
    "explanation_method": "last_innovation",
    "component": "state",
    "group": "state",
    "base": 0.4410,
    "contribution": 0.0085,
    "point": 0.4495,
    "source_ts": "2013-02-03T23:00:00",
    "source_utc": null,
    "reference": "zero final innovation"
  },
  "sarimax_local_example": {
    "method_id": "sarimax",
    "config_id": "sarimax_interaction",
    "fit_id": "synthetic_sarimax_fit",
    "phase": "cv",
    "fold_id": "F1",
    "origin": "2013-02-04T00:00:00",
    "target_ts": "2013-02-04T19:00:00",
    "h": 20,
    "explanation_method": "reference_exog",
    "base": 0.5200,
    "grouped_contributions": {
      "calendar": 0.2400,
      "interaction": -0.0150,
      "lag": 0.0450
    },
    "point": 0.7900,
    "reference": "training transformed-exog mean"
  }
}
```
