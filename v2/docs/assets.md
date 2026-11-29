# Project Asset Inventory

Status: Final guides installed; consumer verification pending.

## Asset Distribution Policy

The original project remains preserved.
The collaborative repository contains approved shared assets.

Legacy modeling implementations are reference material only.
Noura and Bishoy may develop their models independently.

## Shared Starting Assets

| ID | Asset / Version | Location | Recipients | Verification Status |
|---|---|---|---|---|
| BASE | Canonical 18-column hourly history | Task 2/eda_hourly_history.parquet | Ahmed, Youssef, Noura, Bishoy | Local and GitHub hashes match |
| TASK1 | Historical time-series EDA | Task 1/ | Ahmed, Youssef | Git baseline available |
| TASK2 | Historical feature engineering notebook | Task 2/ | Ahmed, Youssef, Noura, Bishoy | Git baseline available; local variant differs |
| DE | Existing 16 Data Engineering scripts | scripts/ | Ahmed, Youssef | Git baseline available |
| GUIDES | Six execution documents | v2/docs/guides/ | All members | Final approved guides installed |
| PROTOCOL | Shared scientific evaluation protocol | v2/config/protocol.json | All members | Pending A2 |

## Canonical Dataset

- File: Task 2/eda_hourly_history.parquet
- Size: 904658 bytes
- Columns: 18
- Rows: 19864, according to the approved audit
- Git blob: ae8c0f3b9a79365153f217c5aa47f12e159b325f
- Custodian: Ahmed Refaat
- Usage: Read-only canonical V2 input

## Local and External Assets

| ID | Asset | Source / Restore Path | Custodian | Recipients | Status |
|---|---|---|---|---|---|
| AUDIT | Raw data audit | reports/raw_audit_batched.csv | Ahmed | Youssef | Local file identified |
| COVERAGE | Household coverage diagnostics | v2/legacy/private/household_coverage_diagnostics.csv | Ahmed | Youssef | Available privately from Ahmed |
| EDA | Historical household EDA | To be confirmed | Ahmed | Youssef | Available from Ahmed |
| REPORTS | Historical technical reports | v2/legacy/reports/ | Ahmed | Relevant members | Available to team; contact Ahmed if missing |

## Legacy Modeling References

The previous Task 3 notebooks, helper modules, trained models,
preprocessing artifacts and experiment runs remain preserved.

They may be provided upon request as historical references.

They are not prerequisites for independent V2 model development.

All four V2 models must be newly trained, evaluated, explained,
saved and verified under the approved shared protocol.

## External Storage

- Storage provider: GitHub first; private transfer only when necessary
- Custodian: Ahmed Refaat
- Access: Authorized team members only
- Logical location:
  HindcastLondon/V2/<release>/<repo-relative-path>

Private links must not be committed to the public repository.

## Asset Acceptance Rules

Before an asset is accepted for distribution, record:

- Exact source and version
- File size and verification hash
- Repository or external restore path
- Required working directory
- Custodian and permitted recipients
- Licence and redistribution restrictions
- Retrieval instructions
- Consumer access and verification evidence

Do not mark an asset as verified until the relevant checks pass.

## Original Data Source

https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d

Redistribution rights must be checked before publishing additional data.


