# Noura Statistical Modeling — public reproducibility release

This repository is a compact, evidence-led release for the Hindcast London statistical forecasting workstream (N1–N6). It is **not a production model release**.

## Problem and protocol

The target is `avg_kwh_per_complete_home` (kWh per complete home-hour). At each recorded-midnight origin, the protocol issues 24 forecasts: horizon `h=1..24` targets `origin + (h-1) hours`. The package documents ARIMA/SARIMAX staged workflows and three benchmarks: yesterday (`y[t-24]`), weekly (`y[t-168]`), and strict four-week mean (`y[t-168j]`, j=1..4, only when all four values exist).

## Current status

The included Phase 10A SARIMAX Interaction result is `EXPERIMENTAL_NON_PROMOTABLE`: validation MAE 0.0148051171 over 62 origins / 1,488 hours, with negative skill against yesterday, weekly, and four-week benchmarks. It is not selected, frozen, approved, or deployable. No model binary, raw dataset, final-test ledger, final-test metric, final XAI, or production bundle is included.

Historical ARIMA / seasonal-SARIMAX computational evidence is distinct from current experimental evidence. A historical ARIMA fitting-window discrepancy is disclosed in `docs/LIMITATIONS.md`; the affected ledger is excluded from accepted public evidence.

## Layout

- `src/statistical/` — curated staged-workflow code and public-release validator.
- `notebooks/` — read-only evidence audit notebook.
- `tests/` — public-validator regression tests.
- `contracts/` — feature and protocol references.
- `evidence/` — aggregate Phase 4 and Phase 10A evidence; no final test or source data.
- `docs/` — model card, limitations, execution, validation, and source-curation notes.

## Install, test, and inspect

See `docs/EXECUTION_GUIDE.md`. Use `python -m pytest -q` for release tests. The notebook is safe to execute because it reads only included aggregate validation evidence.

## Governance and handover

External gates A2.lock, A3.features, A4.cv, B6.select, A4.freeze, and A6 are not present and are not simulated. Bishoy may use documented evidence for comparison review; Joyce receives no serving artifact; Ahmed retains approval authority. See `docs/MODEL_CARD.md` and `docs/LIMITATIONS.md`.
