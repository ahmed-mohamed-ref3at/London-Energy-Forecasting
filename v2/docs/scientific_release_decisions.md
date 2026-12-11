# Hindcast London V2 — Scientific Release Decisions & Deferred Work Record

- **Document Path:** `v2/docs/scientific_release_decisions.md`
- **Authorizing Owner:** Ahmed Refaat (Project Owner — explicit Phase 3B release-closure authorization on `2026-12-07`)
- **Governance Status:** Authorizes Phase 3B minimal release-closure dispositions only. **`A4.final`, `A5.slice`, `A5.candidate`, and `A6` remain strictly `Pending`** awaiting targeted Phase 3C independent verification and separate owner sign-off.
- **No Unconditional Approval Claimed:** Owner dispositions below define the accepted scope of the current operational release; they do **not** invalidate the independent Codex audit findings, alter original severity classifications, or imply that accepted/deferred findings (`P3-01`, `P3-02`, `P3-03`) have been technically resolved.

---

## 1. Original Independent Audit Baseline (Phase 3A — Codex)

- **Independent Audit Verdict (Preserved Verbatim):** **`CONDITIONALLY READY — REQUIRED FOCUSED CORRECTIONS`**
- **Audit Summary:** Zero Critical findings, 1 High finding (`P3-01`), and 3 Medium findings (`P3-02`, `P3-03`, `P3-04`). Independent recalculation confirmed all 58 Phase 2D artifact hashes, frozen `selection.json` immutability (`a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177`), pretest local Git freeze (`696e1ed6bfc2034b0d68c4af74a46d543262477d`), zero leakage across real-origin perturbations, all `67,639` unified scores (`<= 4.55e-13`), 7-day & 14-day paired moving-block bootstraps, 5 deterministic cases, all `17,280` final local explanations, all `288` fresh-process cold-reload points, and all 8 executed notebooks.
- **Original Audit Evidence Fingerprints (Read-Only, Unmodified):**
  - `A4_FINAL_INDEPENDENT_REVIEW_PACKAGE.md` (`6,151` B, SHA-256 `538594a0242d7ba5b4b60689ba0946cbc9134c6a29efd06409996b66cbfd35a3`)
  - `Hindcast_London_Phase_3_Independent_Scientific_Audit.md` (`31,076` B, SHA-256 `f66d5536c408b3cf10d0d829fefef7905da5b53780f6deccc68c5cc54a64bb9c`)
  - `INDEPENDENT_AUDIT_FINDINGS.md` (`7,428` B, SHA-256 `e496e8891a6944c4a53f639a41e269c9d4cd8d4cfc3ee40a8f97f57a2ef27917`)
  - `independent_audit_results.json` (`161,889` B, SHA-256 `73aa5ec0a30265246d3e2b147f1275ff6bf5e3d628972234dabf5353da739ebc`)

---

## 2. Owner-Approved Finding Dispositions (`2026-12-07`)

| Finding ID | Original Title | Original Severity | Owner Disposition | Technical Implementation Changed? | Phase 3B Action Completed |
|---|---|---|---|---|---|
| **P3-01** | Clean checkout cannot regenerate published development evidence through documented commands | **High** | **Accepted limitation with operational documentation** | **No** (no new CV/Val pipeline built; zero model refits) | Created `v2/docs/operation_guide.md` and updated `v2/statistical/README.md` & `v2/ml/README.md` distinguishing **Mode A — Operational Release** vs. **Mode B — Scientific Experimentation** and documenting exact development-ledger prerequisites. |
| **P3-02** | SARIMAX point-level refit reproducibility depends on unrecorded numerical threading | **Medium** | **Accepted technical limitation** | **No** (SARIMAX config, optimizer, bundle, and forecasts untouched) | Preserved complete Codex single-thread vs. default-MKL evidence (`F5 max Δ 0.000234`, `Final max Δ 0.000206`, `MAE Δ +2.29e-6` under single-thread vs. exact `0.0` reproduction under default 6-thread MKL); documented here without claiming package versions alone guarantee identical optimized SARIMAX parameters across all environments. |
| **P3-03** | Local explanation validators accept incomplete coverage and a non-finite base | **Medium** | **Deferred with integration safeguards** | **No** (`stat_contracts.py` & `ml_contracts.py` untouched; published XAI untouched) | Preserved all `17,280` independently verified final explanations; documented mandatory import/serving XAI verification safeguards in `v2/docs/operation_guide.md` (§16) and `handover/JOYCE_CONSUMER_ARTIFACT_MANIFEST.{md,json}`. |
| **P3-04** | Several explanations of model error exceed the evidence | **Medium** | **Corrected, pending targeted independent verification** | **Narrative only** (zero metric, model, or figure changes) | Corrected `v2/docs/findings.md` (ARIMA conditional one-step innovation vs. `121/180` above fitted constant; Monday/holiday/weather mechanisms qualified as hypotheses; non-causal & non-interchangeable XAI preserved) and aligned Markdown cells across all 8 notebooks while keeping code cells, execution counts, outputs, and embedded PNG figures 100% identical. |

---

## 3. Operational Release Scope & Rationale

The owner authorized an **operational release strategy** focused on product completion (historical forecasting, 7-method comparison, and 4-model explainability platform) using the independently verified Phase 2D scientific artifacts rather than expanding into full clean-checkout development-pipeline reconstruction:
- **Mode A (Operational Release)** is the primary operating contract: it consumes canonical datasets (`BASE`, `FEATURE`, `ORIG`, `ENRICH`), verified CV/validation/final ledgers, four persisted initial pretest bundles (`v2/models/*`), and eight executed notebooks without requiring model retraining.
- **Preserved Scientific Results:** All protected scientific artifacts — including frozen `v2/comparison/selection.json`, locked `v2/config/protocol.json`, `v2/comparison/{scores.csv, cases.csv}`, all prediction/fit/metric/XAI ledgers, all 4 model bundles/metadata, benchmark ledgers, and canonical datasets — remain 100% byte-unchanged from Phase 2D and Phase 3A.

---

## 4. Accepted Scientific & Technical Limitations

1. **Development-Stage Clean-Checkout Regeneration (`P3-01`, High — Accepted):** Delivered CLI commands (`statistical_pipeline.py`, `ml_pipeline.py`) operate on final stages and require existing CV and validation ledgers in `v2/out/{stat,ml,benchmarks}/`; a canonical-inputs-only checkout cannot currently rebuild all development ledgers through documented CLI commands. Earlier development source and staging evidence remain preserved for future extension.
2. **SARIMAX Numerical Environment Sensitivity (`P3-02`, Medium — Accepted):** Under single-thread BLAS/OMP overrides (`OPENBLAS_NUM_THREADS=1`, `OMP_NUM_THREADS=1`), independent SARIMAX refitting differed by up to `0.000233845` on F5 and `0.000205709` on final test (MAE delta `+0.000002288`, ranking unaffected), whereas default six-thread Intel MKL reproduced both F5 and all `4,320` final test predictions exactly (`0.0`). Identical Python package versions alone do not guarantee bit-identical optimized SARIMAX parameters across all numerical runtimes; Mode A cold reload from `v2/models/sarimax/bundle.zip` is unaffected (`0.0` error).
3. **Deferred Local XAI Validator Hardening (`P3-03`, Medium — Deferred):** `validate_local_xai_df` in `v2/ml/ml_contracts.py` and `v2/statistical/stat_contracts.py` remains unmodified in this release (it does not currently reject truncated prediction subsets or all-NaN bases prior to reduction). All `17,280` published final local explanations were independently verified by Codex as complete, finite, and reconciled.
4. **Protocol Scientific Boundaries (Previously Accepted):** Final test window `[2013-09-01, 2014-02-28)` was previously evaluated in V1 (not an unseen holdout); predictive weather is excluded under `A3.weather` (`assumed_gmt`); `sarimax_installed_default` honestly fails convergence without an intercept; Ridge Regression had no historical Task 3 counterpart; no UK bank-holiday indicator is modeled; XAI attributions are model-specific and non-causal; the recorded complete-home counts placed zero `Q3`/`Q4` hours in final test; local pretest freeze commit awaits Phase 4 remote GitHub integration.

---

## 5. Mandatory Deferred Integration Safeguards (`P3-03` — Phase 5 Website Prerequisite)

Before importing or serving any scientific XAI artifact in Phase 5 (`v2/web/` remains untouched in Phase 3B), Joyce's integration layer **must** enforce:
1. Verify each artifact’s identity, exact restore path and full SHA-256 against the release inventory before import.
2. Declare the prediction scope before filtering explanations. Match its exact set of (method_id, config_id, fit_id, phase, fold_id, origin, target_ts, h) keys in both directions. Support explicitly declared valid slices, including a specified origin, date range or horizon. Full-day scopes require all 24 horizons.
3. Use recorded midnight and integer h from 1 through 24. Enforce target_ts = origin + (h - 1) hours. Horizons 1 and 24 refer to 00:00 and 23:00 on the issuance date.
4. Require finite base, contribution, point and linked y_pred before aggregation. Require one consistent base and point across all component rows for each forecast.
5. Reject duplicate (forecast key, component) records. Match explanation_method and the exact component names for the selected family and fit. ARIMA last_innovation has state. SARIMAX reference_exog uses the 10 ordered_features. Ridge linear_centered uses the 15 transformed_order names. XGBoost tree_contrib uses the 15 ordered_features. These counts apply to the primary finalists. For an explicitly selected preview or control, use its own fitted feature contract.
6. For every key require both abs(base + sum(contribution) - point) and abs(point - y_pred) to be within the family’s absolute tolerance in kWh per complete home-hour. Use 1e-6 for ARIMA, SARIMAX and Ridge, and 1e-5 for XGBoost.
7. Reject or refuse to serve the affected scope on missing, extra, malformed or non-finite records, identity mismatch, or failed reconciliation. Preserve valid declared slices. Do not fill missing components or rescale contributions.

---

## 6. Remaining Independent Verification Requirements (Phase 3C)

A focused Codex Phase 3C verification (using the existing independent audit session — **not** a new full audit) is required to verify only:
1. Corrected `P3-04` scientific narrative in `v2/docs/findings.md` and notebook Markdown cells.
2. Accurate `P3-01` operational documentation in `v2/docs/operation_guide.md` and updated track READMEs (`Mode A` vs. `Mode B` honesty, valid paths and commands).
3. Accurate recording of owner-approved accepted (`P3-01`, `P3-02`) and deferred (`P3-03`) limitations in this record without falsely claiming technical resolution.
4. Byte-for-byte preservation of all protected scientific artifacts, frozen `selection.json`, locked `protocol.json`, persisted bundles, numerical outputs, and notebook figures.
5. Consistency of refreshed handover packages (`ahmed_governance_final/`, `noura_statistical_final/`, `bishoy_ml_final/`) and Joyce consumer manifest (`JOYCE_CONSUMER_ARTIFACT_MANIFEST.{md,json}`).
6. Strict preservation of pending governance gates (`A4.final`, `A5.slice`, `A5.candidate`, `A6`).

Separate owner authorization of `A4.final` follows successful Phase 3C review.
