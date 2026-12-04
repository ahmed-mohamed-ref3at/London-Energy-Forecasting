# Release validation — v1.0.3

## v1.1.0 superseding validation

The v1.1.0 staging-root reports `public_release_validation_v1.1.0.json`, `zip_validation_v1.1.0.json`, and `master_notebook_execution_report.json` are the authoritative release checks for this package. The master notebook executes from a fresh kernel using only included aggregate evidence. It contains no model fitting, model binary, network, or final-test operation.

This package remains an evidence release, not an approved production model: historical ARIMA training-window nonconformance is disclosed, Phase 10A has negative benchmark skill, and governance gates remain unresolved.

## Historical v1.0.3 checks retained for provenance

- Python syntax compilation: 11 public-source modules compiled in memory successfully.
- Clean import check: `contracts`, `prerequisites`, `statistical`, `stage_pipeline`, `verify_staged`, and `public_release_validator` imported successfully.
- Unit tests: 5 passed (public release validator rules).
- Notebook: `notebooks/01_Public_Release_Evidence_Audit.ipynb` executed by nbclient in a fresh kernel; 6 cells, no cell errors, no model fitting, and no final-test access.
- Public-artifact scan: passed before manifest generation. The final report repeats this scan against the authoritative manifest.
- ZIP integrity and member equality: recorded in the final external validation report.

## Warnings and environment limitation

The notebook itself emitted no cell warnings. The Windows kernel host emitted a ZeroMQ selector-thread runtime warning and an unencrypted local TCP kernel warning outside the notebook; they do not alter results. `jupyter-nbconvert` was unavailable, so nbclient was used. The clean virtual-environment install check was `BLOCKED_NO_LOCAL_DISTRIBUTIONS` because offline installation could not locate `pytest`; no network was used. This does not invalidate the already-executed release checks, but it means a network-enabled install should be performed by the publisher.

Python used for validation: 3.14.7.
