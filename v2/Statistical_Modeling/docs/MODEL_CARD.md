# Model card — SARIMAX Interaction research candidate

**Status:** `EXPERIMENTAL_NON_PROMOTABLE`

**Family:** SARIMAX interaction candidate, order `(1,0,0)`, seasonal order `(1,0,0,24)`, trend `c`.

**Target and issue protocol:** `avg_kwh_per_complete_home`; recorded-midnight origins issue 24 horizons (`target_ts = origin + h - 1 hour`). Weather is excluded because historical as-issued provenance was not established.

## Exploratory validation evidence

On 62 validation origins / 1,488 forecast hours, the candidate recorded MAE **0.0148051171**, RMSE **0.0219255225**, bias **0.0034482900**, and R² **0.9272063353**. It underperformed all reported benchmarks on MAE: yesterday **0.0133880130**, weekly **0.0102851128**, and four-week **0.0124160523**. Skills are negative: -0.10585, -0.43947, and -0.19242 respectively.

## Intended and prohibited uses

Use this package to audit code, reproduce safe release checks, and inspect aggregate experimental evidence. Do **not** deploy, select, freeze, or present this candidate as an approved or winning model. No model binary is distributed.

## Governance limits

Missing gates are A2.lock, A3.features, A4.cv, B6.select, A4.freeze, and A6. The evidence does not establish any of them.
