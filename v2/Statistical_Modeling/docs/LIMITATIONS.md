# Limitations and evidence boundaries

## Historical ARIMA training-window discrepancy

The approved fitting lower bound is `2012-07-01T00:00:00`. Historical ARIMA fit evidence includes eligible records beginning `2011-11-23T09:00:00`. Those records may have used pre-bound training labels. This release does not publish that historical prediction ledger as accepted evidence. The machine-readable audit is `evidence/historical_training_window_audit.json`.

## Current experimental evidence is distinct

Phase 10A evidence concerns only the experimental SARIMAX Interaction candidate and validation. It is not combined with older ARIMA 101 / SARIMAX Seasonal MA final-test, XAI, or cold-reload results. Those historical materials are deliberately excluded.

## Additional limits

- Weather remains excluded: no verified historical as-issued availability/provenance.
- No exposed final-test predictions, metrics, XAI, model bundles, or raw dataset are included.
- Fresh-load repeatability is retained as historical experimental evidence; it is not an approval or production-readiness decision.
- Human governance gates remain unresolved: A2.lock, A3.features, A4.cv, B6.select, A4.freeze, A6.

The read-only lineage audit found 24 affected historical ARIMA fit records and 19,632 prediction rows traceable to them (13,680 CV; 5,952 validation). These counts describe excluded historical evidence, not current experimental results.
