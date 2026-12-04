# Source curation and legacy boundary

The public `src/statistical` tree includes the current contracts, prerequisites, staged pipeline, verifier, and Phase 4–6 preparation utilities. `verify_staged.py` preserves the distinction between `staged_valid`, `staged_invalid`, `staged_blocked`, and `staged_not_accepted`; technical validity is never human acceptance.

The immutable source package retains, but this release intentionally excludes, `cv_validation.py`, `seasonal_cv_validation.py`, `final_refit.py`, `final_xai.py`, `cold_reload_final.py`, `development_xai.py`, `run_statistical.py`, and `repair_contract_schema.py`. They are historical or final-test-capable workflows and would make a public release misleading or unsafe without the unresolved governance gates.
