# Complete Master Notebook — Source-to-Section Map

| Notebook section | Included evidence and implementation sources | Purpose |
| --- | --- | --- |
| 1. Executive handover | `docs/GUIDE_COMPLIANCE_REPORT.md`, `docs/UNRESOLVED_BLOCKERS.md` | N1–N6 status and restrictions. |
| 2. Dataset and input contract | `docs/DATASET_VERIFICATION_REPORT.{md,json}`, `contracts/features.csv`, `contracts/protocol_reference.json` | Dataset identity, target, schema, feature contract. |
| 3. N1 source inventory | `src/statistical/*.py` | Retained reusable implementation inventory. |
| 4. N2 ARIMA | `evidence/historical_training_window_audit.json`, `evidence/historical_prediction_lineage_audit.json`, `evidence/phase4/arima_cv_report.json` | Historical ARIMA evidence and explicit nonconformance disclosure. |
| 5. N3 SARIMAX | `evidence/phase4/sarimax_cv_report.json`, `evidence/phase10a/validation_metrics.json` | Staged CV and experimental SARIMAX interaction evidence. |
| 6. N4 Benchmarks | `evidence/phase4/benchmark_report.json`, `evidence/phase10a/benchmark_skill_summary.json` | Benchmark contract and experimental comparison context. |
| 7. Pre-test EDA | `evidence/pretest_eda/*` | Aggregate, non-final-test visual summaries. |
| 8. N5 XAI | `docs/GUIDE_COMPLIANCE_MATRIX.csv` | XAI scope, reconciliation requirement, and acceptance limitations. |
| 9. N6 verification | `evidence/phase10a/fresh_load_repeatability.json`, `evidence/phase10a/serialization_warning_investigation.json`, daily/horizon metrics | Experimental persistence/repeatability evidence with limitations. |
| 10. Artifact ledger | `docs/GUIDE_DELIVERABLE_AUDIT.csv`, `docs/GUIDE_COMPLIANCE_MATRIX.csv` | Contract-by-contract status. |
| 11. Governance handover | `docs/UNRESOLVED_BLOCKERS.md`, `docs/MASTER_SOURCE_MAP.csv` | External gates and follow-on work. |
| 12. Sign-off | Hashes of required evidence files | In-package existence and traceability check. |

The notebook intentionally links to rather than embeds model binaries, raw datasets, or prohibited final-test records. Those files are not required to review the factual handover and their omission prevents accidental use or redistribution.
