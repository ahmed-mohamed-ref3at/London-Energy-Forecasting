# Dataset Verification Report

**Status:** `VERIFIED` (table-content identity); Parquet byte identity is intentionally reported separately as `NOT_IDENTICAL`.

**Scope:** Read-only identity verification before this preserved-copy package was created. No dataset was transformed, filtered, replaced, or regenerated. No model was fitted and no final-test result was accessed.

## Supplied dataset

| Field | Evidence |
| --- | --- |
| Requested filename | `energy_weather_hourly(3).parquet` |
| Located supplied file | `C:\Users\noura\Downloads\Telegram Desktop\energy_weather_hourly.parquet` |
| `(3)` filename | Not present at the supplied directory; verification therefore used the identically named uploaded file that was present. |
| Bytes | 1,133,261 |
| SHA-256 | `ef2f5bf1cea54a2a176be4043bc51f5994243977aea83def8c00e8d22bbd4cdc` |
| Rows | 19,864 |
| Timestamp column and range | `hour_start`; `2011-11-23 09:00:00` through `2014-02-28 00:00:00` |
| Target | `avg_kwh_per_complete_home` (`float64`), 19,863 non-null values |
| Schema | 26 fields: hourly energy/coverage fields, calendar fields, target, and weather/provenance fields. |

## Project datasets compared

| Dataset | Location | Rows | SHA-256 | Result |
| --- | --- | ---: | --- | --- |
| Derived operational dataset | `v2/data/derived/energy_weather_hourly.parquet` | 19,864 | `51ac9a1c28170fc3755209c8b287f79faec9af5bb7bb05ff135d860c8982ec06` | Same ordered 26-field schema; identical timestamps and every stored table value, including the target. |
| BASE dataset cited by final release notebook | `Task 2/eda_hourly_history.parquet` | 19,864 | `a7a334693b8f92534b0367e4be83b0248a514d5fced7c6e78b64a84ac05a7dfe` | Same timestamps and all 18 shared fields, including the target, are identical. BASE deliberately has no weather/provenance fields. |

The supplied and derived files have different byte hashes and sizes, so they are **not byte-identical Parquet serializations**. Their dataframes are exactly equal after deterministic timestamp ordering: all 26 ordered columns match, all timestamps match, and `max(abs(upload.target - derived.target)) = 0.0`. This establishes dataset identity at the schema-and-data level rather than relying on a filename.

## Notebook and supporting-artifact path reconciliation

| Item | Declared data source | Reconciliation |
| --- | --- | --- |
| `notebooks/Noura_Statistical_Modeling_FINAL.ipynb` | `Task 2/eda_hourly_history.parquet` | The release notebook uses the BASE temporal/target contract. Its full shared schema and target values match the supplied dataset exactly. |
| `notebooks/Noura_Statistical_Modeling_Master_Submission.ipynb` | `Task 2/eda_hourly_history.parquet` | Same as above. |
| Historical operational notebooks under `v2/statistical/notebooks/` | `v2/data/derived/energy_weather_hourly.parquet` | The derived source matches the supplied dataset across all 26 fields exactly. |

The final release package intentionally does not embed a raw dataset. Its README/notebooks should be run only with the corresponding project data layout. This report supplies the traceable mapping rather than silently substituting a local upload path.

## Conclusion and limitations

`VERIFIED` means the located uploaded file is content-identical to the derived operational dataset, and its target/time spine is content-identical to the BASE dataset used by the final release notebook. It does **not** mean the files share the same Parquet bytes, nor does it grant any scientific approval or alter the release's documented governance/experimental limitations.

This report is an added documentation artifact in the v1.1.3 preserved-copy package. Earlier releases and all original project datasets remain unchanged.
