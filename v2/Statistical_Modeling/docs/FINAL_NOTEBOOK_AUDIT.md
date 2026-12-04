# Final notebook audit

## Scope

This audit compares the uploaded notebook backup, the exact v1.1.1 release, and the corrected v1.1.2 preserved copy. It uses release-relative contracts and aggregate evidence only. No final-test ledger, model binary, or model fitting operation was read or executed.

## Source reconciliation

- Uploaded notebook: 56 cells, 19 code cells, 0 stored error outputs.
- v1.1.1 master: 32 cells, 12 code cells, 0 stored error outputs.
- Corrected v1.1.2 master: 35 cells, 13 code cells before fresh execution.
- v1.1.1 manifest file hashes were checked before copying; the reconciliation CSV records every included source family.

## Findings

1. Existing package evidence correctly keeps Phase 10A as `EXPERIMENTAL_NON_PROMOTABLE` and records negative benchmark skill.
2. Historical ARIMA lower-bound nonconformance remains disclosed; affected historical evidence is not accepted.
3. Exact output schemas exist in the original workspace, but their existence is not treated as guide acceptance.
4. The prior master notebook required an explicit final-readiness verdict and a stronger separation of accepted, historical, experimental, documented-only, and blocked work. The corrected copy adds that separation.
5. Final selection, freeze, refit, final XAI, and accepted three-origin N6 reload cannot be claimed because the required gates remain absent.

## Numerical reconciliation

The copied Phase 10A aggregate evidence matches the original staged source byte-for-byte. The validation candidate has MAE `0.014805117081107462`, RMSE `0.021925522455829773`, Bias `0.0034482899768163025`, and R2 `0.9272063352664758` over 62 origins / 1,488 hours. Its benchmark skills are negative: four-week `-0.1924174195479762`, weekly `-0.43947056210547175`, and yesterday `-0.10584872395810785`. The notebook correctly treats these as underperformance by MAE rather than evidence of selection.

## Verdict

**NOT READY FOR SUBMISSION as a guide-accepted final statistical release.** It is ready only as a transparent evidence-and-methodology submission with unresolved blockers disclosed.
