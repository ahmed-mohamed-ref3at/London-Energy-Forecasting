# Release validation — v1.0.3

## Actual checks

- Python syntax compilation: 11 public-source modules compiled in memory successfully.
- Clean import check: `contracts`, `prerequisites`, `statistical`, `stage_pipeline`, `verify_staged`, and `public_release_validator` imported successfully.
- Unit tests: 5 passed (public release validator rules).
- Notebook: `notebooks/01_Public_Release_Evidence_Audit.ipynb` executed by nbclient in a fresh kernel; 6 cells, no cell errors, no model fitting, and no final-test access.
- Public-artifact scan: passed before manifest generation. The final report repeats this scan against the authoritative manifest.
- ZIP integrity and member equality: recorded in the final external validation report.

## Warnings and environment limitation

The notebook itself emitted no cell warnings. The Windows kernel host emitted a ZeroMQ selector-thread runtime warning and an unencrypted local TCP kernel warning outside the notebook; they do not alter results. `jupyter-nbconvert` was unavailable, so nbclient was used. The clean virtual-environment install check was `BLOCKED_NO_LOCAL_DISTRIBUTIONS` because offline installation could not locate `pytest`; no network was used. This does not invalidate the already-executed release checks, but it means a network-enabled install should be performed by the publisher.

Python used for validation: 3.14.7.
