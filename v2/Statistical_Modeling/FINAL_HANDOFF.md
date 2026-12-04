# Final handoff

**Release state:** `GITHUB_READY_WITH_DOCUMENTED_LIMITATIONS`

This is a technically validated public evidence package, not an approved scientific or production release. It contains no raw source data, final-test ledger, final-test metric/XAI artifact, deployable model binary, or final bundle.

The current SARIMAX Interaction result is `EXPERIMENTAL_NON_PROMOTABLE`: validation MAE 0.0148051171, worse by MAE than yesterday (0.0133880130), weekly (0.0102851128), and four-week (0.0124160523). Negative skills are retained in the evidence; no winning-model claim is made.

Historical ARIMA evidence with pre-2012-07-01 fitting windows is disclosed and excluded from accepted evidence. External governance gates remain A2.lock, A3.features, A4.cv, B6.select, A4.freeze, and A6.

See `docs/RELEASE_VALIDATION.md`, `docs/LIMITATIONS.md`, and the staging validation report before publication.
