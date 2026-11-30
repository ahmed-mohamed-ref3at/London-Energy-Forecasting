# Legacy Implementation

## Purpose

This directory documents the completed V1 implementation
and its relationship to Hindcast London V2.

The original project and historical Git history remain preserved.

## Existing Implementation

| Component | Location | V2 Usage |
|---|---|---|
| Data Engineering | scripts/ | Preserve and reuse existing outputs |
| Historical EDA | Task 1/ | Reference and extend |
| Feature Engineering | Task 2/ | Reference and improve |
| Hourly History | Task 2/eda_hourly_history.parquet | Canonical input |
| Historical Gold | gold/ | Preserve existing assets |
| Task 3 Modeling | Original local project | Non-mandatory reference |

## Canonical Dataset

The V2 project uses the existing 18-column hourly history:

Task 2/eda_hourly_history.parquet

Git blob:
ae8c0f3b9a79365153f217c5aa47f12e159b325f

The original local copy and the collaborative repository
copy have been verified as byte-identical.

Do not overwrite the canonical input.

The duplicate historical paths remain preserved for
backward compatibility.

## Independent Modeling

Noura and Bishoy may independently implement their
assigned models from scratch.

Legacy Task 3 notebooks, helper modules, trained models,
fitted preprocessing artifacts and historical runs are
reference material only.

No mandatory legacy modeling dependency is required.
No mandatory cross-modeler code dependency is required.

All four V2 models must be newly trained, evaluated,
explained, saved and verified.

Implementation freedom does not override the shared
scientific protocol or standardized output contracts.

## Historical Results

Previously reported configurations and results remain
historical scientific references.

Do not present historical results as newly evaluated
V2 results.

Required reference configurations must be evaluated
under the approved V2 protocol.

## Data Preservation

- Preserve original Data Engineering scripts.
- Preserve historical notebooks and their relative paths.
- Preserve original datasets.
- Do not reuse previously fitted preprocessing in V2 training.
- Do not upload private or unnecessary bulk data.
- Do not rebuild existing data layers without justification.

## Documentation

- [Project Home](../../README.md)
- [Asset Inventory](../docs/assets.md)
- [Master Project Plan](../docs/guides/00_Master_Project_Plan.md)

The updated execution guides define the authoritative
V2 implementation requirements.
