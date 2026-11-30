# Hindcast London | Master project plan

Coordination handbook for Ahmed Refaat and the five-person delivery team. All six files use the same paths, task IDs and scientific contracts.

**Contents**  
[Final audit and distribution readiness](#part-1) · [Scope and authority](#part-2) · [Existing implementation and architecture](#part-3) · [Repository restructuring and initial distribution](#part-4) · [Scientific protocol](#part-5) · [Four-family explanations and product acceptance](#part-6) · [Required task register](#part-7) · [Dependency gates and handovers](#part-8) · [Master deliverables matrix](#part-9) · [Canonical schemas and examples](#part-10) · [Submission, launch and portfolio](#part-11)

<a id="part-1"></a>


## Final audit and distribution readiness

**Binding amendment and focused verification — passed for distribution.** Noura and Bishoy own independent implementations. Ahmed supplies the required data, DE/EDA lineage and guide contracts. Historical model code, environments and fitted artifacts are optional references on request. GitHub is the primary sharing platform. Authorized private transfer is an exception for oversized or restricted assets. The optional demo video has no bearing on website testing, deployment or release acceptance.

| Verification area | Result across the six guides |
| --- | --- |
| Starting work and individual accountability | N1 and B1 consume ASSETS and the draft PROTOCOL. Neither requires a Task 3 package, a helper, or the other modeler’s code. Each owner documents and tests their own implementation. |
| Shared science and support | Both owners use the approved target, splits, five folds, forecast-time rules, freeze and failed-fit rules. Qualification requires two-sided key coverage, matching actuals, full horizons and the approved tolerances. |
| Model-specific choices and fair comparison | Owners select admissible features and fit-only preprocessing within the approved family rules. They document model-appropriate tuning. Previously reported scores remain separately attributed. |
| Output compatibility and independent review | All 66 catalogued outputs retain their paths, producers and recipients. Of these, 65 are required and the demo video is optional. All four families require fresh fitting, evaluation, global and local explanations, persistence and independent reload verification. Bishoy, Joyce and Ahmed retain the contracted evidence and access. |
| Workflow and scope | All 32 tasks and 53 checkpoints remain in place. The required DE/EDA, data, prediction, comparison and review handovers remain connected. No mandatory legacy modeling step or unresolved scientific decision was identified in this amendment. |

**A1 checkpoint reported by Ahmed.** The collaborative checkout at `E:\Hindcast-London-collab` matches the inspected baseline. Ahmed preserved `E:\London-Energy-Forecasting`, created `ahmed/integration` and confirmed that the canonical 18-column Parquet is byte-identical across the two locations. He updated and validated `.gitignore`, created the initial V2 directory structure, copied the six guides into `v2/docs/guides/` and created the initial root `README.md`. Resume A1 by replacing those six copies with this revision. Complete the required asset and lineage notes, check guide links, confirm branch permissions and obtain the named consumers’ acknowledgments on the baseline PR.

**Distribution verdict: ready as an execution plan.** The audit traced all six source documents, all 32 tasks, all 65 original file contracts and the dependency path from Ahmed’s existing assets to final acceptance. The corrected catalogue contains 66 output identities, including the retained source weather archive. The master matrix and member guides share one definition for each relevant output. Delivery stages within the same task do not create new assignments.

| Confirmed defect or ambiguity | Correction and affected work |
|---|---|
| The weather request could be replayed but the exact extract was not a deliverable. Raw and calendar-adjusted weather bins could collide, and some plots lacked dimensions. | Y2–Y4, J3/J5 and B6 now retain WXRAW, distinguish adjustment, hour and measure in the relevant keys, publish thresholds and define support and missingness. |
| The ML feature handover lacked Youssef in the selected-feature artifact recipients and included an ARIMA-specific validation rule. Requests also looked like completed selections. | N1/B1, Y5/Y6, N2/N3, B2/B3 distinguish requests and selected decisions; ML requirements refer to Ridge/tree inputs. All affected contracts and guide copies updated. |
| Contract approval, validation freeze, final fit/XAI and web checks could be interpreted as circular. No complete dependency path for the early preview was established. | The stage table binds artifacts to their actual producing checkpoint. It includes a fully specified F1 Ridge day, review before final scoring, separate final-fit/explanation/cold-verification stages, export before web QA and the launch gate. All five guides include their own stages. |
| Some local model/state requirements, CV aggregation rules, representative-case selection and release access rules were underspecified. | A2/A4, both modelers and Joyce now distinguish forecast identity from cross-method join keys, declare support and nulls, preserve model state/feature dependencies, test baseline reconstruction, and exclude unreconciled XAI. |
| Consumer acceptance could depend on files only present after merge. Legacy inventory appeared to be a prerequisite for unrelated work. | A1–A6 and each producer now use scoped existing assets, pre-merge PR revisions and restorable candidate packages. Coordinated schema changes include producer, reader, tests, approved guides and release package. |

**What was checked.** Both passes examined task ownership, staged inputs, paths, recipients, schemas, clock conventions, numerical rules, core website behavior and submission criteria. The corrected directed dependency graph has a valid topological order. A lightweight contract dry run checked endpoint lags, scoring-window lengths, prediction pairing, weather-bin key uniqueness, local attribution arithmetic and release order. The four models, three benchmarks, forecast scope and evaluation dates were preserved. Numerical model fitting and the website were outside this audit.

**What still requires execution.** Ahmed completes the outstanding required input and access notes from the A1 checkpoint. Youssef confirms the metering clock or labels the scenario, source bytes, completeness and weather admissibility. Noura and Bishoy establish actual convergence, full common support, forecast error, faithful explanations and fresh-process parity. Joyce verifies authentic data, filtered export, accessibility and launch. A task passes implementation only after its versioned output and consumer evidence satisfy the gate. An inaccessible artifact, invalid fit or failed numerical reconciliation cannot be certified by this plan.

**Read-only baseline verification.** The actual published Parquet contained 19,864 consecutive hourly timestamps, from 2011-11-23 09:00 through 2014-02-28 00:00. All 19,863 defined labels matched complete-home energy divided by complete homes; the terminal hour was the only null. All five 720-hour folds, 1,488 validation hours and 4,320 final hours had measured labels and all required benchmark predecessors. The staged dry run covered 53 checkpoints under the same 32 task IDs.

**Read-only reference values from the pinned 18-column BASE.** For 2013-02-04 h=20, the measured target is 0.802572132099, the previous-week value is 0.830417486193, and signed weekly error (prediction minus actual) is +0.027845354094 kWh per complete home-hour. Keep full-precision source values in code. Compare rounded display separately. These establish the benchmark and revealed outcome only; the modeler must produce the actual F1 Ridge forecast and its own explanation.

<a id="part-2"></a>


## Scope and authority

**Hindcast London · Energy Analytics & Explainable Forecasting Platform**

This implementation manual supersedes the prior five-person plan together with its five companion guides. Existing assets, measured historical results and proposed V2 deliverables are identified separately. The A1 checkpoint above records Ahmed’s reported workspace progress. Scientific and product acceptance require the evidence specified in this plan.


| Member | Required task register | Authority |
| --- | --- | --- |
| Ahmed Refaat | A1, A2, A3, A4, A5, A6 | Leadership, Git, scientific review, integration and acceptance. No web implementation. |
| Joyce | J1, J2, J3, J4, J5, J6, J7, J8 | Full-stack product design, development, testing and deployment. |
| Noura | N1, N2, N3, N4, N5, N6 | ARIMA/SARIMAX and benchmarks; both statistical explanations, selection, persistence. |
| Bishoy | B1, B2, B3, B4, B5, B6 | Ridge/XGBoost and their explanations, persistence, seven-method comparison. |
| Youssef | Y1, Y2, Y3, Y4, Y5, Y6 | Weather, EDA, non-leaking candidates, preliminary screening, stakeholder-ready tables. |

- [00_Master_Project_Plan.md](00_Master_Project_Plan.md)
- [01_Ahmed_Execution_Guide.md](01_Ahmed_Execution_Guide.md)
- [02_Joyce_Execution_Guide.md](02_Joyce_Execution_Guide.md)
- [03_Noura_Execution_Guide.md](03_Noura_Execution_Guide.md)
- [04_Bishoy_Execution_Guide.md](04_Bishoy_Execution_Guide.md)
- [05_Youssef_Execution_Guide.md](05_Youssef_Execution_Guide.md)

<a id="part-3"></a>


## Existing implementation and architecture

### Assets and prior results to retain

The team confirms the original notebooks were executed. The PDFs are exports. The project-wide audit totals 167,932,474 half-hour source rows across 168 raw files, 5,560 missing kWh entries and 167,811,461 valid readings across 5,561 households in the available diagnostics. These counts refer to different populations from the publisher's 5,567 participating households and the historically reported 5,566 source IDs. The fixed 5,104-household cohort uses a separate Gold target and is preserved. The panel target for this release uses households with both half-hours in the specific hour. Track A reported median complete homes of 41 in Nov 2011 and 5,526 in Nov 2012, a typical 19:00 peak at 0.6721 and 04:00 trough at 0.2314 kWh per complete home-hour. Level correlations at 24/168 hours were 0.9644/0.9531. Track B reported median complete household-day energy 7.844 kWh/day. These are descriptive reports, not V2 benchmark results.

The Task 2 notebook used 14,055 training hours; the merged Task 3 study used 8,760. Its saved final SARIMAX/weekly MAE were 0.02404/0.02358 over 4,320 hours, with SARIMAX winning 93 of 180 days and reported HAC p=0.79137. A separate version reported SARIMAX final MAE 0.02398569. Keep versions separate. Neither figure demonstrates a V2 improvement or a root cause. Retain the completed EDA and its DE inputs. Youssef starts from the verified tracked `Task 2/eda_hourly_history.parquet`. Ahmed reports the same bytes in the original and collaborative Windows workspaces.

Evidence: raw_audit_batched.csv, household_coverage_diagnostics.csv, 01_historical_time_series_eda_40_pages.pdf pp. 10–40, 02_household_statistical_eda.pdf pp. 10–31, London_Energy_Forecasting_Task_2.pdf pp. 1–17, London_Energy_Forecasting_Task_3_Technical_Report.pdf pp. 25–59 and London_Energy_Forecasting_Senior_ML_Review.pdf. The original data source is [SmartMeter Energy Consumption Data in London Households](https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d).

The analyst moves from a supported historical pattern to one aggregate hourly forecast and its explanation, then examines whether similar errors recur across days. Hindcast London covers trial-panel behavior and comparative hindcasting. It does not estimate today's London grid demand. A React frontend and functional backend are mandatory. Other technologies, internal notebook organization, fitting libraries and deployment approach belong to their owners.

```mermaid
flowchart TD
  S["Existing Silver"] --> G["Preserved fixed-cohort Gold"]
  S --> E["Historical hourly EDA"]
  E --> H["Canonical Task 2 history"]
  W["Hourly realized weather"] --> J["Energy and weather join"]
  H --> J
  J --> A["Retrospective analytics"]
  J --> F["Origin-safe features and keys"]
  F --> N["Statistical fits and benchmarks"]
  F --> B["Ridge and XGBoost"]
  N --> C["Paired scores and XAI"]
  B --> C
  A --> X["Functional backend and React"]
  C --> X
```

Research outputs cross team boundaries as files with stable keys. Each modeler can write and test an independent fitter. Joyce can choose a database, static columnar resources behind a service, or another practical serving representation, provided reveal controls and all five interactions work against authentic data. Release data travel as a portable package with a manifest. The release requires tested setup, dependencies and either a working deployment or verified local execution.

**Outside the current release:** monthly parameter refitting, residual Ridge, another fixed-cohort experiment, predictive intervals, causal tariff analysis, additional families, individual household forecasts, live feeds and elaborate MLOps. Comparative uncertainty remains required. New work requires explicit scope agreement from Ahmed.

<a id="part-4"></a>


## Repository restructuring and initial distribution

### Repository evidence and migration

**Evidence boundary.** Ahmed identifies `E:\London-Energy-Forecasting` as the complete working project. This Windows volume is not mounted in the review environment. Its current directory tree, uncommitted work and mapping to Git cannot be certified here. Current local structure verified directly: none below the reported root. The data/ and reports/ subpaths in the plan are verified references in remote script source; their physical presence on E: is still to be checked. The public Git remote **was inspected** by reading the advertised refs, the complete Git tree, file blobs, notebook source, dependency declarations and Parquet footers. Only `main` was advertised as a branch, at `e7ca2cafdc209a4990493d74ac91734c79d3c396` (“Add Gold hourly history datasets”). All 35 tracked files appear below. No protection settings, permissions or local execution were inferred. [Inspected commit](https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting/tree/e7ca2cafdc209a4990493d74ac91734c79d3c396)

**Main findings.** Exactly three tracked 904,658-byte copies of the 18-column input have the same Git blob. The Task 2 copy sits beside the notebook that reads that basename. The two 9-column parts are also byte-identical, as are the two pairs of notebooks. Git deduplicates equal blobs internally; the immediate problem is ambiguity about which copy to open. The 24-column file on GitHub also equals the feature Parquet supplied in the review workspace byte for byte. Footers confirm **19,864 rows** for each distinct 9-, 18- and 24-column file. This does not authenticate a particular earlier Task 3 run. A directory named `gold` in this snapshot contains EDA history; it is distinct from the fixed-cohort Gold product. At the inspected commit, the Git tree had no root README, tracked Task 3, raw audit report, second EDA notebook, or complete raw/Bronze/Silver datasets. Ahmed’s later byte comparison covers the canonical 18-column input. For other files, confirm a difference against the relevant Windows copy before describing it as outdated.

### Current Git inventory and disposition


| Verified source → unchanged destination | Bytes | Disposition and dependency |
| --- | --- | --- |
| `.gitignore` | 470 | Size at the inspected commit. Ahmed reports that the collaborative checkout’s updated rules passed validation. Include that change in the A1 PR. |
| `Task 1/Notebook and  hourly history parquet file/01_historical_time_series_eda.ipynb` | 1,750,377 | Canonical task-folder notebook. Keep beside its relative input(s). |
| `Task 1/Notebook and  hourly history parquet file/part-00000-cc27d2b9-c47c-428f-bcfd-3f53458990d4-c000.snappy.parquet` | 803,449 | Nine-column source part, identical at both tracked paths. Preserve Task 1 notebook basename. |
| `Task 1/output from notebook/eda_hourly_history.parquet` | 904,658 | Byte-identical copy of canonical 18-column input; retain, index as alias. |
| `Task 2/Feature Engineering and Data Spliting.ipynb` | 67,697 | Canonical task-folder notebook. Keep beside its relative input(s). |
| `Task 2/data/ml/task2/preprocessing_bundle.joblib` | 1,182 | Historical prepared split or fitted preprocessing. Keep at original relative path; do not use old learned transforms for new folds. |
| `Task 2/data/ml/task2/test_prepared.parquet` | 85,026 | Historical prepared split or fitted preprocessing. Keep at original relative path; do not use old learned transforms for new folds. |
| `Task 2/data/ml/task2/train_prepared.parquet` | 168,017 | Historical prepared split or fitted preprocessing. Keep at original relative path; do not use old learned transforms for new folds. |
| `Task 2/data/ml/task2/validation_prepared.parquet` | 32,754 | Historical prepared split or fitted preprocessing. Keep at original relative path; do not use old learned transforms for new folds. |
| `Task 2/eda_hourly_history.parquet` | 904,658 | Canonical V2 input, 18 columns. Already committed; read only. |
| `Task 2/eda_hourly_history_features.parquet` | 910,063 | 24-column prepared candidate; preserve separately; V2 starts with 18-column data. |
| `gold/eda_hourly_history.parquet` | 904,658 | Byte-identical copy of canonical 18-column input; retain, index as alias. |
| `gold/eda_hourly_history/._SUCCESS.crc` | 8 | Historic Spark metadata sidecar. Preserve in place; exclude new housekeeping copies. |
| `gold/eda_hourly_history/.part-00000-cc27d2b9-c47c-428f-bcfd-3f53458990d4-c000.snappy.parquet.crc` | 6,288 | Historic Spark metadata sidecar. Preserve in place; exclude new housekeeping copies. |
| `gold/eda_hourly_history/_SUCCESS` | 0 | Historic Spark metadata sidecar. Preserve in place; exclude new housekeeping copies. |
| `gold/eda_hourly_history/part-00000-cc27d2b9-c47c-428f-bcfd-3f53458990d4-c000.snappy.parquet` | 803,449 | Nine-column source part, identical at both tracked paths. Preserve Task 1 notebook basename. |
| `notebooks/01_historical_time_series_eda.ipynb` | 1,750,377 | Verified byte-identical notebook alias. Preserve; link to task-folder copy with working-directory context. |
| `notebooks/Feature Engineering and Data Spliting.ipynb` | 67,697 | Verified byte-identical notebook alias. Preserve; link to task-folder copy with working-directory context. |
| `requirements.txt` | 1,586 | Keep historical UTF-16 pinned dependency list. Add V2-specific environment instructions; do not overwrite legacy. |
| `scripts/01_raw_data_audit.py` | 8,043 | Keep in place. Current script 01, legacy review 02 (class A). |
| `scripts/02_full_bronze_ingestion.py` | 8,863 | Keep in place. Current script 02, legacy review 07 (class A). |
| `scripts/03_bronze_validation.py` | 4,398 | Keep in place. Current script 03, legacy review 08 (class A). |
| `scripts/04_prepare_duplicate_buckets.py` | 5,181 | Keep in place. Current script 04, legacy review 10 (class A). |
| `scripts/05_global_duplicate_audit.py` | 9,732 | Keep in place. Current script 05, legacy review 11 (class A). |
| `scripts/06_global_dst_check.py` | 6,647 | Keep in place. Current script 06, legacy review 14 (class A). |
| `scripts/07_full_silver_ingestion.py` | 11,307 | Keep in place. Current script 07, legacy review 15 (class A). |
| `scripts/08_silver_final_validation.py` | 8,787 | Keep in place. Current script 08, legacy review 16 (class A). |
| `scripts/09_household_coverage_profile.py` | 13,783 | Keep in place. Current script 09, legacy review 17 (class A). |
| `scripts/10_training_window_gap_profile.py` | 14,202 | Keep in place. Current script 10, legacy review 21 (class A). |
| `scripts/11_freeze_training_cohort.py` | 8,755 | Keep in place. Current script 11, legacy review 22 (class A). |
| `scripts/12_build_hourly_gold_fixed.py` | 18,786 | Keep in place. Current script 12, legacy review 24 fixed (class A). |
| `scripts/13_gold_hourly_validation.py` | 16,262 | Keep in place. Current script 13, legacy review 25 (class A). |
| `scripts/14_prepare_eda_hourly_fragments.py` | 12,121 | Keep in place. Current script 14, legacy review 26 prepare (class A). |
| `scripts/15_merge_eda_buckets.py` | 30,899 | Keep in place. Current script 15, legacy review 26 merge (class A). |
| `scripts/16_gold_forecasting_readiness_audit.py` | 10,817 | Keep in place. Current script 16, legacy review 27 (class A). |


All existing tracked paths remain in place during the first migration. The map above identifies redundant aliases for documentation; retire one later only after verifying consumers, relative notebook working directories and recovery from Git. The empty Spark success marker and checksum files belong to the legacy export and can remain intact. Do not hand-edit them or upload more generated checksum files. 

### Focused Windows asset verification

Ahmed’s A1 asset checks cover required DE/EDA sources, datasets and consumer access. Record each relevant version, working directory and restore destination. The canonical Parquet byte comparison is complete according to Ahmed. The read-only commands below are available if a required source is later missing or differs.

```powershell
$root = 'E:\London-Energy-Forecasting'
git ls-remote --symref https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting.git HEAD
$needed = @('Task 2/eda_hourly_history.parquet','Task 2/Feature Engineering and Data Spliting.ipynb','scripts/07_full_silver_ingestion.py','scripts/15_merge_eda_buckets.py','reports/raw_audit_batched.csv')
foreach ($rel in $needed) {
  $p = Join-Path $root $rel
  if (Test-Path -LiteralPath $p -PathType Leaf) {
    [pscustomobject]@{Path=$rel;Bytes=(Get-Item -LiteralPath $p).Length;GitBlob=(git hash-object --no-filters -- "$p")}
  } else { [pscustomobject]@{Path=$rel;Bytes=$null;GitBlob='resolve original with Ahmed'} }
}
```

For changed bytes, compare the relevant cells, schema, working directory and version before replacing anything. The three tracked 18-column aliases have Git blob ae8c0f3b9a79365153f217c5aa47f12e159b325f at the inspected commit. An identical basename cannot establish which historical modeling run produced a reported score. Keep an unverified association labeled in the historical notes.

### Initial distribution and file sharing


| Existing asset or evidence | Action / destination | Minimum distribution |
| --- | --- | --- |
| Existing remote 16 files under scripts/ plus requirements.txt | Same paths on Git. Verify local file versions against blob IDs before considering any updates. | Ahmed custodian; Youssef reads 09/14/15; both modelers and Joyce need only lineage notes. |
| Remote Task 1/Notebook and  hourly history parquet file/01_historical_time_series_eda.ipynb (25 cells) and adjacent part-00000-cc27d2b9-c47c-428f-bcfd-3f53458990d4-c000.snappy.parquet; Task 1/output from notebook/eda_hourly_history.parquet and gold/ aliases | Retain current paths; Task 1 notebook’s working dir must contain the exact snappy basename. | Youssef; Ahmed. Joyce receives aggregate tables/captions. |
| Remote Task 2/Feature Engineering and Data Spliting.ipynb (29 cells); Task 2/eda_hourly_history.parquet, Task 2/eda_hourly_history_features.parquet and Task 2/data/ml/task2/{train_prepared.parquet,validation_prepared.parquet,test_prepared.parquet,preprocessing_bundle.joblib} | Same paths; validated 18-column input for all V2 data work. Retain the 24-column variant, old splits and fitted preprocessor as historical lineage only. V2 learned preprocessing is fitted within each approved fit window. | Youssef and both modelers get notebook/input via clone. Joyce needs schema and real aggregate samples. |
| Historical Task 3 notebooks and helpers. Review names include `Task_3_Final_Merged (1).ipynb`, `Task_3_ML_London_Energy_Forecasting_updated(3).ipynb`, `Task_3_Final.ipynb` and `task3_helpers(3).py`. The merged report’s c07 writes `task3_core.py`. `task3_helpers.py` is also covered by this rule. | Reference on request. Historical versions and helper compatibility remain distinct. The reserved Task 3 folders can stay empty. | Optional for either modeler. Ahmed has no retrieval, inspection, validation, packaging, migration or distribution duty for these assets. |
| Review files 01_historical_time_series_eda_40_pages.pdf and 02_household_statistical_eda.pdf; working household-level EDA notebook supplied by Ahmed | Keep the PDF exports as v2/legacy/eda/01_historical_time_series_eda_40_pages.pdf and v2/legacy/eda/02_household_statistical_eda.pdf. Restore the household notebook with its dependencies below v2/legacy/eda/household/ using the original basename and relative layout recorded in LEGACY. | Youssef, Ahmed. No need to reconstruct an executed notebook from its PDF. |
| London_Energy_Forecasting_Task_2.pdf, London_Energy_Forecasting_Task_3_Technical_Report.pdf, London_Energy_Forecasting_Senior_ML_Review.pdf, london_energy_forecasting_scripts_review_and_cleanup_safety_assessment.md | Proposed v2/legacy/reports/<same filename> for cleared small documents; otherwise document authorized access in ASSETS. | Ahmed and relevant scientific owners. Joyce reads the sources/limits used in Methods. |
| raw_audit_batched.csv and household_coverage_diagnostics.csv (provided), Tariffs.xlsx | Restore raw_audit_batched.csv to reports/raw_audit_batched.csv. Provide authorized household_coverage_diagnostics.csv as v2/legacy/private/household_coverage_diagnostics.csv. Keep Tariffs.xlsx with Ahmed as historical context. | Youssef/Ahmed; modelers only receive aggregate validation or count strata. |
| Raw half-hour files, Bronze/Silver, quarantine, duplicate buckets, per-file markers, frozen cohort, Gold partials/validation, household-day products | Keep at current local data/ and reports/ paths confirmed for the specific dependency. No bulk Git upload. If a necessary legacy subset is shared privately, preserve relative paths in the archive. | Ahmed retains. Youssef needs existing aggregate derivative and summaries; raw households are unnecessary for the other four. |
| Historical fitted models, preprocessing and state, predictions, run directories, metadata and modeling environments | Reference on request at their existing locations. No legacy runtime or restore package is required. | All four V2 fitted bundles, predictions and reload records come from their respective V2 owners. |
| Prior technical handover, strategic plan and five-person execution plan | Retain historical documentation in place/local archive. Six new guide paths are authoritative for V2. | Ahmed; individual members receive their own guide plus reachable master. |


**Distribution rule.** Use the existing GitHub repository and PRs for collaboration and all suitable files, including datasets, models, predictions, explanations and serving outputs. Keep the approved paths. If an authorized asset is too large or restricted for the repository, share that specific version privately with its authorized recipients and use the same restore path. Record source, version, destination, access and verification in the existing `v2/docs/assets.md`. A GitHub path and commit identify a tracked file. For a private file give the owner and retrieval instructions, and keep private links out of public commits. No Google Drive, Git LFS or additional storage infrastructure is required. Preserve Ahmed’s originals and the existing restrictions on household-level data. [Original London Datastore record](https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d)

### Proposed structure and ownership

The existing root remains the root used by DE. Add **one `v2/` namespace** for new work. Files in the inventory above keep their exact locations. The tree below is a destination map. Paths labeled existing are present at the cited Git commit. Local legacy layers must be verified in place. The output catalogue supplies the exact filenames inside each new folder.


| Owner | Branch | Exclusive write areas; paths relative to repository root |
| --- | --- | --- |
| Ahmed Refaat | ahmed/integration | main integration, README.md, .gitignore, v2/config/, v2/docs/{assets.md,acceptance.md}, v2/docs/guides/, v2/legacy/ and admission of legacy evidence. Member guide corrections coordinated with its named owner. |
| Joyce | joyce/web | v2/web/, v2/release/. All application code, tests, access to production data, deployment and any optional demo video. |
| Noura | noura/statistical-modeling | v2/statistical/, v2/out/stat/, v2/out/benchmarks/, v2/models/arima/, v2/models/sarimax/. |
| Bishoy | bishoy/ml-modeling | v2/ml/, v2/out/ml/, v2/comparison/, v2/models/ridge/, v2/models/xgboost/, v2/docs/findings.md. |
| Youssef | youssef/data-preparation | v2/data_prep/, v2/data/, v2/features/, v2/analytics/, v2/docs/weather.md. Baseline legacy data read-only. |


| Final folder / tree branch | Exact required entries or policy |
| --- | --- |
| / (existing root) | README.md (created in the collaborative checkout); .gitignore, requirements.txt (existing); existing scripts/, notebooks/, Task 1/, Task 2/, gold/ as inventoried. Retain relative data/, reports/ and archive locations on Windows; these are not all in Git. |
| v2/legacy/eda/, v2/legacy/task3/canonical/, v2/legacy/task3/variants/, v2/legacy/reports/ | Preserve the listed DE/EDA evidence and reports. The two Task 3 locations are reserved for optional references. |
| v2/analytics/ | README.md, coverage.csv, days.parquet, profiles.csv, recurrence.csv, weather_assoc.csv, weather_bins.csv |
| v2/comparison/ | cases.csv, scores.csv, selection.json |
| v2/config/ | protocol.json |
| v2/data/derived/ | energy_weather_hourly.parquet, model_rows.parquet, origins.csv |
| v2/data/raw_weather/ | source_extract.zip |
| v2/data_prep/ | README.md |
| v2/docs/ | acceptance.md, assets.md, findings.md, weather.md |
| v2/docs/guides/ | 00_Master_Project_Plan.md, 01_Ahmed_Execution_Guide.md, 02_Joyce_Execution_Guide.md, 03_Noura_Execution_Guide.md, 04_Bishoy_Execution_Guide.md, 05_Youssef_Execution_Guide.md |
| v2/features/ | availability.csv, dictionary.csv, screening.csv |
| v2/legacy/ | README.md |
| v2/ml/ | README.md |
| v2/models/arima/ | bundle.zip, metadata.json |
| v2/models/ridge/ | bundle.zip, metadata.json |
| v2/models/sarimax/ | bundle.zip, metadata.json |
| v2/models/xgboost/ | bundle.zip, metadata.json |
| v2/out/benchmarks/ | predictions.parquet |
| v2/out/ml/ | features.csv, fits.csv, global_xai.csv, local_xai.parquet, metrics.csv, predictions.parquet, verification.md |
| v2/out/stat/ | features.csv, fits.csv, global_xai.csv, local_xai.parquet, metrics.csv, predictions.parquet, verification.md |
| v2/release/ | serving.zip, optional demo.mp4 |
| v2/statistical/ | README.md |
| v2/web/ | RUN.md, export.md, verification.md |
| v2/web/backend/ | interface.md |
| v2/web/fixtures/ | product.json |
| v2/web/frontend/ | README.md |
| Within v2/data_prep/, v2/analytics/, v2/statistical/, v2/ml/, v2/web/frontend/ and v2/web/backend/ | Commit actual implementations, executable tests and matching dependency specifications. Each owner’s entry document must name exact files and runnable commands. Internal file names and libraries are free; published interfaces are fixed. |


Contributors propose amendments to their own guide via PR; Ahmed owns the shared guide set and its published contracts. Ahmed owns shared configuration, admission of legacy copies, root navigation, access inventory and acceptance. Youssef owns the published data/analytics definitions, Noura owns statistical and benchmark outputs, Bishoy owns ML outputs and comparison, Joyce owns all web source, integration code and deployment. Other contributors submit changes to shared files via the owning member or with that member’s review. Noura and Bishoy decide their own final features. The contract allows independently written implementations.

### Recommended root ignore policy

At the inspected commit, the root `.gitignore` began with `/*` and allowed a small set of root folders. Ahmed reports that he has updated and validated the collaborative copy. The block below records the policy for future PRs. Apply file-specific exceptions when an artifact is delivered. Existing allowed paths, environment/cache rules, and final private/bulk exclusions retain their precedence.

```gitignore
!/v2/
!/v2/**
!/README.md
/data/
/artifacts_private/
/v2/legacy/private/
**/*.sqlite
**/*.sqlite-wal
**/*.sqlite-shm
**/.env
**/.env.*
!**/.env.example
**/*.pem
**/*.pfx
**/*.key
**/__pycache__/
**/.ipynb_checkpoints/
**/.venv/
**/node_modules/
**/dist/
**/build/
*.log
*.crc
```

Keep `v2/docs/assets.md` and the four model metadata files visible. Track suitable datasets, model bundles, predictions, explanations, weather extracts and serving outputs at their contracted paths. When an individual artifact is oversized or restricted, ignore that specific local path and document how authorized recipients can restore the reviewed version. The existing checks of staged files and ignore rules apply. If an existing rule would hide a suitable file, narrow it when that file is delivered.

### Ahmed’s ordered migration and rollback procedure

1. **Continue from the recorded checkpoint.** Use the inspected commit and Ahmed’s existing A1 work. Check the current branch and pending diff before staging. Keep the original Windows tree and any local-only materials intact.
2. **Use the existing collaborative checkout.** Continue in `E:\Hindcast-London-collab` on `ahmed/integration`. Preserve the original tree and the repository’s commit ancestry.
3. **Prepare the A1 baseline PR.** Replace the six existing `v2/docs/guides/` copies with this amended set. Complete ASSETS and LEGACY, link the canonical 18-column input and its aliases from the existing README as appropriate, check relative links and review the staged diff. Include the existing ignore-policy and layout changes.
4. **Stage the required DE/EDA and data references.** Preserve path-sensitive sources and distinguish verified data or notebook versions. Keep historical model results attributed to their reports. Optional historical modeling assets may stay in their original location. Preserve originals on E:. A historical B/C/D classification alone never authorizes deletion.
5. **Verify the legacy layout statically.** Compare each of the 16 script blobs with the baseline, root depth and referenced `data/` and `reports/` paths. Resolve notebook relative file paths from the correct working directories. For Silver verify the references to raw audit, 64 bucket reports, and 168 DST reports. Preserve Gold manifests/checkpoints/partials; preserve the two 26-series EDA producers from the historical numbering via the actual Git 14/15 equivalents. Inspect shell/notebook references before retiring any alias. Do not import project scripts to inspect paths; some create directories or start work at import.
6. **Record the completed BASE byte check.** Y1 still certifies the canonical shape, hourly keys, null mask and target identity. Record any unresolved required DE/EDA dependency for its consumer.
7. **Complete branch access and alignment.** Retain Ahmed’s existing integration branch. After baseline acceptance, create or track only outstanding personal branches. Ahmed manages existing GitHub access and retains sole merger authority. Each member checks out their branch in their own clone, syncs accepted `main`, edits/tests their owned paths and opens PRs targeting `main`. Use GitHub protection where available; disallow direct contributor pushes to `main`. A domain owner reviews Ahmed’s own changes. A1 recipients can review the baseline branch or PR head before their own branches exist. Confirm that a consumer can test a candidate artifact before merge, and every authorized recipient can read their required assets and locate the proposed destination.
8. **Review before merging each small PR.** Verify diffs, filenames, provenance, secret/bulk exclusion, historical paths and consumer tests. Merge incrementally. If an accepted migration causes a failure, revert its PR through a normal corrective PR, restore the prior matching data/package and recheck the original contract. Preserve history and local masters. A producer corrects their own implementation.

**Continuing the Git workflow.** In the existing `E:\Hindcast-London-collab` checkout, use `git branch --show-current` and `git status --short --branch` to review the pending A1 changes. On `ahmed/integration`, stage the named files, inspect `git diff --cached --name-status`, commit and publish the branch if needed, then open or update the A1 PR. After baseline acceptance, each owner fetches `origin` and tracks their existing personal branch or creates the missing branch from accepted `origin/main` using the ownership table. For subsequent PRs, sync accepted `main`, test the owned change, review the staged files and push the personal branch. Target `main`. Include task IDs, inputs, outputs, validation, compatibility or dependency changes, limitations and named consumer acknowledgment. Ahmed controls merging.

<a id="part-5"></a>


## Scientific protocol

### Forecast and split contract

The target is avg_kwh_per_complete_home, the sum of kWh from homes with two valid half-hour readings in the recorded hour divided by their number. Count zero yields a null label. Participation changes hourly. At recorded midnight O issue **all 24 predictions** for h=1…24, target interval starting t=O+(h−1) hours. No outcome, realized weather or observed home count from the forecast day enters these predictions. After reveal, advance history to the next origin. Statistical parameters stay fixed between scheduled fits. The simulated issue assumes completed prior energy intervals are known by midnight. The historical meter clock and physical weather UTC are distinct.

| Phase | Historical boundaries (end exclusive) | Fitting and selection |
|---|---|---|
| Train | [2012-07-01, 2013-07-01), 8,760 h | Expanding prefixes. Document any earlier history used solely for lag warm-up, apply identical support across paired ablations. |
| CV | Boundaries in 2013: Feb 1, Mar 3, Apr 2, May 2, Jun 1, Jul 1. Five consecutive F1–F5 score folds of 30 days/720 hours. | Fit only on each prior prefix, update history daily after reveal. Choose configurations and features within each family through development. |
| Validation | [2013-07-01, 2013-09-01), 62 days/1,488 h | Fit through June using frozen CV choices. Select best trained family and strongest benchmark separately. |
| Exposed final test | [2013-09-01, 2014-02-28), 180 days/4,320 h | Lock decisions; refit each selected family on train plus validation. Earlier experiments saw this period. Name its exposure in every final comparison. |

**Independent model implementations.** Noura owns ARIMA and SARIMAX. Bishoy owns Ridge and XGBoost. Each may start from scratch or reuse code they judge scientifically valid. Each chooses their libraries, environment, preprocessing implementation and source layout within their owned paths, and supplies their own setup instructions, dependency versions, tests and corrections. They can begin N1/B1 from ASSETS and the draft PROTOCOL. Neither modeler needs the other’s internal code or environment, or any historical modeling asset. Each family must be freshly trained, evaluated, explained at global and local levels, saved and cold-reloaded by an independent reviewer using its producer’s instructions. Reviewers retain access to source, bundles and evidence. Bishoy recomputes comparisons from the two producers’ contracted prediction and evaluation records. Joyce reads standardized outputs. Ahmed verifies results, reproducibility and compatibility.

**Fair tuning and interpretation.** Within Youssef’s screened candidate space and the approved family-specific experiments, each owner chooses eligible inputs and fold-fitted preprocessing for their model. Keep ARIMA target-history-only. Use model-appropriate development search effort and document the search space, configurations actually evaluated, failures, selection rationale and effective settings in the existing source documentation, fit and selection records. Trial counts and search methods may differ. Use the same five folds, eligible origins, actuals, metrics, selection rules and pretest freeze. The default, reference, untuned and tuned roles remain as specified. An observed difference can reflect inputs, preprocessing, tuning and model family together.

**Historical and V2 results.** Label a score quoted from a Task 3 report by its historical version. A V2 reference score comes from a new fit of the documented configuration with the V2 data and protocol. Keep the official comparison reproducible from the V2 ledgers. A direct historical comparison requires verified agreement on data, target and units, splits, origins, information available at issue, scoring keys, measured actuals and metric aggregation. Where these conditions are unverified, present the historical figures separately.

Report installed default, independently fitted V2 reference using documented historical settings, selected-block untuned and tuned final configurations. ARIMA uses target history only and compares order/differencing. In CV, select among eligible candidates by lowest mean fold MAE; within 1% of the minimum prefer fewer feature groups, lower complexity/cost, then lexical configuration ID. On validation take lowest MAE among the four finalists; within 1% prefer lower CV MAE, then simpler, then lexical ID. For benchmark exact ties use weekly, yesterday, four_week in that order. Any default/tuned final controls must be declared before scoring. When a fit satisfies multiple roles, record aliases in selection metadata and score its rows once.

All five folds require aligned finite predictions. ARIMA/SARIMAX require positive innovation variance, finite estimates and optimizer convergence free of unresolved convergence warnings; Ridge must solve with finite coefficients; trees must complete recorded rounds. Keep failed fit records with a reason. Use only development data to repair a failed specification. Do not discard difficult dates.

**Benchmarks.** Yesterday = y[t−24h], weekly = y[t−168h], four_week = mean of four y[t−168j hours], j=1…4, requiring all four. For O=2013-09-01 and h=20, t is 19:00, and weekly reads 2013-08-25 19:00. Test both horizon endpoints and a missing predecessor.

**Metrics and uncertainty.** With e=prediction−actual, report MAE=mean(|e|), RMSE=√mean(e²), bias=mean(e), R²=1−Σe²/Σ(y−ȳ)², and skill=1−MAE_model/MAE_ref. Undefined denominators yield null. MAE/RMSE/bias are in kWh per complete home-hour. Report sample counts and pooled scores separately from fold summaries. Analyze evening/off-peak, horizon, weekday, season, coverage bands and high demand (development P90). At midnight forecast lead and recorded hour coincide. On tied daily peaks use the earliest. For the validation-selected trained model vs weekly, take model-minus-weekly daily mean absolute-loss differences on all 180 paired days. Draw 2,000 moving-block bootstrap replicates with seed 42: sample contiguous seven-day blocks with replacement, concatenate, trim to 180, compute mean and take 2.5/97.5 percentiles. Repeat with 14-day blocks. Preserve paired days and avoid crossing gaps. This interval describes method-performance differences, not uncertainty around a single hourly point. Report actual final ranking without changing selection.

**Endpoint and support checks.** The last completed source interval at midnight starts O−1h and ends at O. At h=1 lag24 uses O−24h, weekly uses O−168h and the earliest four-week input is O−672h. At h=24 lag24 uses O−1h, weekly O−145h and the earliest four-week input is O−649h. Previous-day mean/max always use [O−24h,O). Pre-July history may supply past covariates only; it never adds training labels outside the fixed training window. Require continuous, sorted, unique hours, finite nonnegative measured consumption, 0≤homes_complete≤homes_reporting and exact null/denominator consistency (absolute ratio tolerance 1e−10). An omitted row is a gap, not a 24-hour lag. Preserve valid outliers.

**Equal information and fold handling.** Fit transformations separately for each training prefix. Validate each fitted SARIMAX exog row, Ridge vector and tree input as of its own issuance, even for training examples. Fit on eligible training rows and record support; never drop interior hours to compress a state-space time index. Trim common leading warm-up or retain missing endog on its original grid using a documented supported filter; build finite admissible exog or reject that specification. On the historical scored grid require one source-defined eligible set across methods. Do not remove a difficult hour after a forecast fails. Mark the fit/phase ineligible, record missing/extra key counts, and withhold official paired results until corrected. State updates consume all 24 revealed observations with their original issue-time exog, in order, with parameters fixed. A default reference that fails eligibility stays visible in fits and the UI, without invented scores. After the pretest freeze an implementation defect requires recorded invalidation/correction and exposure disclosure; a weak score alone never reopens selection.

**Weather rule at source and issue time.** For the predictive mean, use 24 elapsed UTC hour bins ending at conservative issue cutoff minus two hours. Choose at most one genuine observation per bin (latest observation in the bin whose release or defensible contemporary upper bound was ≤ cutoff; break ties by actual published version). The latest source END and publication must pass the cutoff. For each origin retain the eligible historical value/vintage in WXRAW and the receipt/cutoff evidence in AVAIL. If source-level proof is absent, exclude weather at all scored origins. With proven provenance but <20 bins, use null plus a fitted-training-only handling rule and indicator; if the model cannot issue a full forecast, reject that recipe. Compute overall and per-month coverage for admission on development origins only. Freeze the model’s weather decision before validation/final use; never choose a source, model subset or scored period by subsequent outcome coverage. Realized weather stays available to retrospective analytics and post-reveal context.

**Comparative support.** For any claimed complete seven-method evaluation there must be 24 aligned hours per method per eligible origin, with phase, fold and identical measured y. Under the pinned baseline, five folds give 3,600 CV hours, validation 1,488 and final 4,320 per eligible method/config. Folds are scored on disjoint dates despite overlapping training prefixes. Join across methods only by (phase,fold_id,origin,target_ts,h) after selecting exactly one eligible fit/config per method. K is the within-method identity used to join explanations, not a cross-method key. Record zero/missing MAE or variance denominators as undefined. For daily block resampling there must be a contiguous set of complete paired days: for a source/version mismatch that breaks the documented 180-day study, withhold its planned interval and document the deviation rather than treating gaps as contiguous. Report the sign, n, comparison period and block-length sensitivity. Any two-sided interval spanning zero does not establish equivalence.

### Historical weather and predictive eligibility

Use one offline hourly ERA5 extract from Open-Meteo. Central London 51.5074, −0.1278 is a grid proxy for the panel. Retain the exact original extract and manifest at v2/data/raw_weather/source_extract.zip, accessible through ASSETS before PR merge. A reproducible query uses archive-api.open-meteo.com/v1/archive, model era5, timezone GMT, 2011-11-21 through 2014-03-02 to pad endpoints, Celsius, wind_speed_unit=ms and precipitation_unit=mm. Request temperature_2m, apparent_temperature, relative_humidity_2m, wind_speed_10m and precipitation. Record returned location, elevation, query, source, units, retrieval and attribution. [Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) · [Attribution](https://open-meteo.com/en/licence)

1. Verify original keys, order, target, null mask and duplicates. Normalize weather UTC, flag conflicting same-key values until resolved. Require RH 0–100%, nonnegative wind/rain and distinguish missing rain from dry weather.
2. With authoritative meter-clock evidence use its mapping. Otherwise keep recorded time as UTC reference, label assumed_gmt, inspect one winter and one summer case plus both DST transitions against Europe/London civil time. Leave ambiguous or nonexistent civil keys unresolved. Compare one summer weather association if sensitive; disclose any change. Document checks in one weather report.
3. For energy hour [u,u+1h), match four instantaneous fields at u. Open-Meteo precipitation at u+1h covers the preceding hour. Left join from energy and preserve every original value, type, key and row. Hand-check a wet interval and disclose missing counts by variable.
4. **Preferred predictor:** admit a past-temperature summary only if existing project/provider evidence supports historical as-issued values, elapsed observation bins, release/receipt by the earliest plausible UTC issue instant, units, time coverage and a reproducible revision policy. For 24 hourly bins ending two hours before that conservative cutoff, use at most the last eligible observation per bin; require ≥20 bins. The buffer itself proves no historical availability. Log latest receipt and n. Evaluate on identical held-out keys; for a scored weather recipe require ≥90% development days and ≥80% each scored development month, with a declared fit-only missingness policy capable of serving all official origins.
5. **Mandatory fallback:** if historical vintage, receipt or coverage cannot be substantiated, retain all five realized fields for EDA, mark the predictive block blocked and use only eligible energy/calendar predictors. Modern reanalysis alone typically leads here. No multi-provider search, parallel weather warehouse, or future realized weather in scored models. This decision completes the weather task either way.

### Candidate definitions and the feature-selection boundary

Unscaled candidates are generated by Youssef. Units for energy values are kWh per complete home-hour. The canonical modeling label is y_true = avg_kwh_per_complete_home.

| Group and candidate columns | Formula, availability and null rule | Direct check |
|---|---|---|
| calendar: hour_sin, hour_cos, dow_sin, dow_cos, month_sin, month_cos, is_weekend | Sine/cosine of 2πk/P for recorded hour, Monday-index weekday, month−1 with periods 24/7/12; weekend=1 on Sat/Sun. Known at issue. | Midnight/noon, Monday/Sunday, January and December. |
| interaction: weekend_hour_sin, weekend_hour_cos | Weekend × daily harmonics. | Zero on weekdays. |
| lag: y_lag24, y_lag48, y_lag168 | Exact timestamp lookup y[t−k h]. Absent predecessor → null. Even at h=24 all source intervals end by O. | First/last horizon plus a missing predecessor. |
| history: y_samehour_4w, y_prevday_mean, y_prevday_max | Mean of four weekly same-hour observations (672h warm-up), or mean/max of all 24 y in [O−24h,O). Require every term. | Hand check and verify repeated daily scalars over all h. |
| weather: wx_hist_temp_mean_c, wx_hist_cold_c, wx_hist_temp_evening | Origin-safe mean defined in the weather eligibility rule; max(0,15−mean) in °C; mean×indicator for recorded hours 17–21. If inadmissible leave null and record reason. | Test cold hinge at 10°C and 20°C, valid bins, latest receipt and evening gate. |

Youssef screens constants, duplicate definitions, train-only missingness and correlations in each fold. Absolute Spearman above 0.9 flags related features for review. Noura/Bishoy compare nested feature blocks on equal support, choose their own ordered subsets, and fit any scaler/imputer only on that fit’s rows. Never impute y, backfill across origins, or select columns using final scores. Mutate future y and realized weather and recheck every earlier feature/prediction. Exclude target-hour participation/consumption and outcome weather from X. A fit-specific missing flag belongs in its saved ordered features and explanation.

**Dimensions and support.** BINS and ASSOC distinguish adjustment=raw (original y) from calendar_residual (y minus a fixed hour-of-day × weekday/weekend development reference median). Freeze that descriptive reference and bin boundaries using the initial F1 training prefix; document units/counts and a missing reference stratum as unavailable. A residual association is descriptive and is never a forecast. Use recorded hour_bin when claiming a same-hour stratum; use all only for a declared pooled statistic. The five exhaustive bands are overnight 00–05, morning 06–11, afternoon 12–16, evening 17–21 and late 22–23. For each requested group n_hours is the number entering the statistic, n_days counts distinct contributing days, n_missing counts base hours in that group excluded for missing required inputs. In a dedicated missing-weather bin, count hours with a defined response separately; missing rain is never a physical zero. For adjusted views with no valid reference, expose null/empty and reason. Record edges, closure and ties in EDA. For coverage/demand score strata, Bishoy joins released y/homes_complete on target_ts, applies the frozen cutpoints and uses the same keys for all methods. Aggregate profiles and binned sensitivities use available y; suppress or flag unsupported cells. A total over varying panel means is not London-wide energy.

<a id="part-6"></a>


## Four-family explanations and product acceptance

### Model-specific global and local explanations

| Model · accountable | Local method and chart | Global method, interpretation and fidelity test |
|---|---|---|
| ARIMA · Noura | For each origin start from fitted parameters and the filtered state just before the last observed hour. Forecast that observation from the prefix. Clone state twice: update with the actual last observation versus its conditional mean (zero final innovation). From each issue the same 24-step forecast. Local base = forecast after the neutral update, contribution = change caused by the last observed innovation. Show the last observation, expected value, baseline trajectory and signed revision at selected h. Earlier history and drift remain jointly in the base. | Report order, estimated dynamics, horizon-dependent forecast revision for a unit innovation and distribution of realized revisions across origins. For a white-noise/intercept-only fit, legitimate dynamic impact can be zero. Check the actual-update branch against the original point and a zero-innovation fixture for all h. This conditional reconstruction is narrower and more defensible than invented feature importances for a target-only model. |
| SARIMAX · Noura | With the same pre-origin filtered state, compute full day and a reference day with future exogenous vector set to its training reference, using the fitted transformed design. For fixed linear coefficients, component per group = Σβj(xj−xref,j). Base = reference exog forecast including full historical state. Show calendar, lag and admitted weather groups only when present. Exogenous lag inputs are pre-origin even if supplied as future-design columns. | Plot response of the seasonal/state process and mean absolute grouped exog contributions by hour. Report reference vector, scaled units, collinearity and weather availability. Verify numerically against explicit reference forecasts with a cloned state, term sums and neutral-input tests. Never treat model residual or forecast error as a state attribution. |
| Ridge · Bishoy | Transform the actual feature row via the persisted preprocessing pipeline. Base = intercept + Σβj mean_train(zj). Terms = βj(zj−mean_train(zj)); sum groups for the waterfall. Include missing flags and interactions in named groups. No extra postprocessing unless the displayed point and decomposition both reconcile. | Plot group mean absolute contributions and signed distributions by day type/horizon; show standardized coefficients with unit caveat. Verify exact sum before rounding, signs on controlled inputs and stable transformed order after reload. Explain correlated features jointly. |
| XGBoost · Bishoy | Use exact tree contributions on the fitted regressor in raw prediction margin, e.g. XGBoost native `pred_contribs=True` on the same DMatrix and iteration range or validated TreeSHAP. Separate bias/base column and group lag, calendar, history and weather terms. For squared-error regression confirm raw margin equals the served point. | Aggregate per forecast before computing mean absolute grouped contribution. Publish dependence/reference assumption, sample sizes and distribution of signed contributions at peaks. Compare base + terms to original predictions at float tolerance on **all** exposed hours. Tree split gain alone cannot explain an individual forecast. [TreeSHAP reference](https://shap.readthedocs.io/en/latest/generated/shap.TreeExplainer.html) |

Reconcile every published finalist-hour before rounding to the issued forecast; use the identical state, feature order, fit and reference. Reload three real final origins, all 24 horizons per model. Absolute tolerance is 1e−6 for statistical models/Ridge and 1e−5 for XGBoost. Use a development fold’s actual fit or mark explanations unavailable for that scope. Synthetic Ridge check: base .50 + calendar .08 + lag .06 − history .02 = .62. Revealed y=.65 gives signed error −.03; the point and its explanation stay unchanged.

**Implementation validity checks.** For ARIMA, use parameters from the actual issuing fit and the state immediately *before* the last observed update, including initialization, covariance and differencing history. When this state is unavailable, re-filter the observed prefix with the saved parameters; never smooth using future observations or refit a counterfactual. Neutralize only the last innovation, update both branches with identical filter mechanics, forecast each to the same target and verify the actual branch equals the published point. The base contains all earlier history. A zero revision can be valid. For SARIMAX, the simple β·Δx decomposition requires a linear fixed-coefficient observation regression with compatible original output scale, constant historical state and intercept/trend; do not difference away or inverse-transform a component independently. With these assumptions, check the actual-vs-reference paths numerically at each lead. For a valid alternative SARIMAX parameterization, replace one exogenous group at a time along a declared fixed path from reference to actual and use successive original-scale forecast differences; the terms must telescope. Disclose order dependence where applicable. An inadmissible weather group has no contribution. [State-space regression specification](https://www.statsmodels.org/stable/generated/statsmodels.tsa.statespace.sarimax.SARIMAX.html)

For Ridge, fix the exact transformed vector, centering, intercept, column order and missing indicators. For XGBoost, retain base margin, bias column, objective, iteration range, DMatrix features and missing-value behavior of the served predict call. Sum contributions on that exact scale before rounding; a squared-error identity link permits point-scale additivity. Native contributions and alternative explainer backgrounds can have different expected values; record the convention actually used. Check all selectable final hours and cold-load three representative days. A failed reconciliation blocks that explanation and the four-family XAI release until corrected. [XGBoost prediction semantics](https://xgboost.readthedocs.io/en/stable/prediction.html)

### Website data interface

**Five product sections.** Overview introduces trial scale, population and entry points. Energy Analytics shows seasonal profiles, weather relationships, peaks and reporting coverage. Energy Forecasting replays a selected midnight and explains the selected hour. Model Intelligence compares all four trained families and three benchmarks, shows error heatmaps, global explanations and cases, and exports a filtered CSV. Data & Methodology explains units, source layers, weather assumptions, feature eligibility, evaluation exposure and reproducibility.

The operation names below describe API behavior. Joyce documents the actual route names, framework and storage in API. Encoding is JSON unless CSV is requested. Each successful response has release:str, synthetic:bool, applied_filters:object and data; errors have code:str, message:str, field:str?. Recorded timestamps are returned without offsets. All four trained families must be selectable on the supported final period. Phase, config and fit must resolve to one row before exposure.

| Capability | Inputs → required response data | Check |
|---|---|---|
| Metadata / Methods | No filter → target, unit, historical range, evidence counts and population, method IDs, clock, sources/links, feature and weather limits, release and available forecast dates | Sources, windows and attribution match those in project documentation. |
| Analytics | view, supported period/season/day type/field/time band → matching documented analytical rows, support and units | Filtered median is read for exactly that group or recomputed from source; valid empty returns reason. |
| Forecast replay | origin, method_id, benchmark_id, reveal → {origin,method_id,config_id,fit_id,history:[{target_ts,y}],points:[{target_ts,h,y_pred,benchmark_pred?}],unit,revealed}. On reveal add y_true, signed error and scores. | Exactly 24 points. Before reveal omit actuals, outcome-day weather/counts/errors from payload as well as screen. |
| Local / global XAI | method_id, phase, origin and h for local or fit/scope for global → LOCAL or GLOBAL data with stated units, reference and explanation method. | One prediction key; no stale state after changing date/model. |
| Comparison / cases | phase, methods, metric and supported slices → SCO/CAS rows plus SEL identities and interpretation | Return support and only applicable paired interval. Link case to correct real replay. |
| Export / health | Same filters as comparison → UTF-8 CSV with exact SCO header/order; health returns ready/absent release indication. | Empty CSV has header; unavailable release returns service error. |

Map malformed inputs to 422 or documented equivalent, unavailable date/model to 404, valid empty to 200 with reason and unavailable release to 503. Implement equivalent behaviors for pending/error/empty states at 360px and desktop. Provide visible keyboard focus, table alternatives, loading and retry states, informative units and responsible privacy/attribution. No API trains models or depends on a live weather feed.

<a id="part-7"></a>


## Required task register

| ID | Named owner | Required work | Prerequisite / staged review | Primary result IDs |
| --- | --- | --- | --- | --- |
| A1 | Ahmed Refaat | Baseline the existing repository and distribute starting assets | A1 continues on Ahmed’s existing integration branch from the reported checkpoint. Each checkpoint consumes only the outputs listed in the stage table. | HOME, IGNORE, ASSETS, LEGACY, GUIDE0, GUIDE1, GUIDE2, GUIDE3, GUIDE4, GUIDE5 |
| A2 | Ahmed Refaat | Approve the forecast protocol and interfaces | A2.draft after A1; A2.lock after A2.draft, Y1, N1, B1, J1. Each checkpoint consumes only the outputs listed in the stage table. | PROTOCOL, REVIEW |
| A3 | Ahmed Refaat | Accept energy, weather and feature evidence | A3.weather after Y1, Y2, Y3; A3.features after Y1, Y5, Y6, A3.weather; A3.data after A3.features, Y4, Y5, Y6, A3.weather. Each checkpoint consumes only the outputs listed in the stage table. | REVIEW |
| A4 | Ahmed Refaat | Accept scientific comparisons and the final freeze | A4.cv after N2.cv, N3.cv, B2.cv, B3.cv, A2.lock; A4.freeze after B6.select, A4.cv; A4.final after A4.freeze, B6.final, N6.verify, B5.verify, N5.final, B4.final. Each checkpoint consumes only the outputs listed in the stage table. | REVIEW |
| A5 | Ahmed Refaat | Reconcile the integrated website | A5.slice after J4.slice, B2.slice, B4.slice, N4.slice, Y1; A5.candidate after J6, J5.pack, J8, B6.final, N5.final, B4.final. Each checkpoint consumes only the outputs listed in the stage table. | REVIEW |
| A6 | Ahmed Refaat | Accept submission and preserve release evidence | A6 after J7, A5.candidate, A4.final, A3.data, A1, B6.final, N6.verify, B5.verify, J6. Each checkpoint consumes only the outputs listed in the stage table. | HOME, ASSETS, REVIEW |
| J1 | Joyce | Define product journeys and fixture records | J1 after A1, A2.draft, Y1, N1, B1. Each checkpoint consumes only the outputs listed in the stage table. | FIX, UI |
| J2 | Joyce | Implement and verify backend interfaces | J2.fixture after J1, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | API |
| J3 | Joyce | Build Overview, Analytics and Data & Methodology | J3 after J2.fixture, Y4, Y3, A1. Each checkpoint consumes only the outputs listed in the stage table. | UI, API |
| J4 | Joyce | Build historical forecast replay with local XAI | J4.slice after J2.fixture, B2.slice, B4.slice, N4.slice, Y1, A2.lock; J4.final after J4.slice, N6.fit, B5.fit, N4.final, N5.final, B4.final, Y6, Y1, Y3. Each checkpoint consumes only the outputs listed in the stage table. | UI, API |
| J5 | Joyce | Deliver Model Intelligence and real serving package | J5.dev after J2.fixture, B6.select, B4.dev, N5.dev; J5.pack after J5.dev, J4.final, J3, J8, B6.final, B6.select, N5.final, B4.final, Y3, Y4, A4.final. Each checkpoint consumes only the outputs listed in the stage table. | API, UI, SERV |
| J6 | Joyce | Verify accessibility and real end-to-end behavior | J6 after J5.pack, J8, B6.final, J4.final, A5.slice. Each checkpoint consumes only the outputs listed in the stage table. | WEBQA |
| J7 | Joyce | Deliver verified launch | J7 after A5.candidate, J6, J5.pack, A1. Each checkpoint consumes only the outputs listed in the stage table. | RUN (required), DEMO (optional) |
| J8 | Joyce | Export the current comparison filter as CSV | J8 after J5.dev, B6.select. Each checkpoint consumes only the outputs listed in the stage table. | EXPORT, UI, API |
| N1 | Noura | Define independent statistical inputs and references | N1 after A1, A2.draft. Each checkpoint consumes only the outputs listed in the stage table. | statSRC, statS |
| N2 | Noura | Fit and compare univariate ARIMA | N2.cv after N1, Y1, Y6.keys, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | statP, statF, statM, statS, statSRC |
| N3 | Noura | Fit seasonal SARIMAX and select exogenous blocks | N3.cv after N1, Y5, Y6, A3.features, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | statP, statF, statM, statS, statSRC |
| N4 | Noura | Produce yesterday, weekly and four-week references | N4.slice after Y1, A2.lock; N4.dev after N4.slice, Y1, Y6.keys, A2.lock; N4.final after A4.freeze, N4.dev, Y6, Y1. Each checkpoint consumes only the outputs listed in the stage table. | BEN, statSRC |
| N5 | Noura | Explain ARIMA and SARIMAX at both scales | N5.dev after N2.cv, N3.cv, Y6; N5.final after N6.fit, N5.dev, Y6. Each checkpoint consumes only the outputs listed in the stage table. | statL, statG, statSRC |
| N6 | Noura | Refit, persist and cold-reload statistical families | N6.val after A4.cv, N3.cv, N2.cv, Y6, Y1; N6.fit after A4.freeze, B6.select, N6.val, Y6, Y1, A2.lock; N6.verify after N6.fit, N5.final, Y1, Y6. Each checkpoint consumes only the outputs listed in the stage table. | statP, statF, statM, statS, arimaPK, arimaMD, sarimaxPK, sarimaxMD, statQ |
| B1 | Bishoy | Define ML inputs and typed examples | B1 after A1, A2.draft. Each checkpoint consumes only the outputs listed in the stage table. | mlSRC, mlS |
| B2 | Bishoy | Develop direct Ridge regression | B2.slice after Y1, B1, A2.lock; B2.cv after B1, B2.slice, Y5, Y6, A3.features, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | mlP, mlF, mlS, mlM, mlSRC |
| B3 | Bishoy | Develop direct XGBoost | B3.cv after B1, Y5, Y6, A3.features, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | mlP, mlF, mlM, mlS, mlSRC |
| B4 | Bishoy | Explain linear and boosted forecasts | B4.slice after B2.slice; B4.dev after B2.cv, B3.cv, Y6; B4.final after B5.fit, B4.dev, Y6. Each checkpoint consumes only the outputs listed in the stage table. | mlL, mlSRC, mlG |
| B5 | Bishoy | Persist and replay both learned models | B5.val after A4.cv, B3.cv, B2.cv, Y6; B5.fit after A4.freeze, B6.select, B5.val, Y6, A2.lock; B5.verify after B5.fit, B4.final, Y6. Each checkpoint consumes only the outputs listed in the stage table. | mlP, mlF, mlM, mlS, ridgePK, ridgeMD, xgboostPK, xgboostMD, mlQ |
| B6 | Bishoy | Recompute the seven-method comparison and select cases | B6.select after N6.val, B5.val, N4.dev, Y6, Y1, A2.lock; B6.final after B6.select, A4.freeze, N6.fit, B5.fit, N4.final, Y1, Y6, Y4, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | SCO, SEL, mlSRC, CAS, FIND |
| Y1 | Youssef | Resolve and certify the hourly baseline | Y1 after A1. Each checkpoint consumes only the outputs listed in the stage table. | BASE, PREP |
| Y2 | Youssef | Acquire five weather fields and decide availability | Y2 after A1, A2.draft. Each checkpoint consumes only the outputs listed in the stage table. | WXRAW, WEATHER, PREP |
| Y3 | Youssef | Join weather without changing energy history | Y3 after Y1, Y2, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | ENRICH, WEATHER, PREP |
| Y4 | Youssef | Produce analytical tables and supported insights | Y4 after Y1, Y3, A1. Each checkpoint consumes only the outputs listed in the stage table. | EDA, PROFILE, DAYS, COVER, BINS, ASSOC, RECUR |
| Y5 | Youssef | Build issue-time candidate features | Y5.energy after Y1, A2.lock, N1, B1; Y5 after Y5.energy, Y1, Y3, N1, B1, A2.lock, A3.weather. Each checkpoint consumes only the outputs listed in the stage table. | FEATURE, DICT, AVAIL, PREP |
| Y6 | Youssef | Lock score origins and perform preliminary screening | Y6.keys after Y1, A2.lock; Y6 after Y6.keys, Y1, Y5, A2.lock. Each checkpoint consumes only the outputs listed in the stage table. | ORIG, PREP, SCREEN, FEATURE |

<a id="part-8"></a>


## Dependency gates and handovers

| Dependency gate | Work that can run together | Required handover and acceptance |
| --- | --- | --- |
| Baseline and draft contracts | A1; J1 wireframes; Y1 baseline/Y2 weather; N1/B1 input requirements. | Ahmed distributes read access, five personal branches and guides. Counterparts parse the same synthetic example. A2 freezes cutoffs, keys and roles. |
| First genuine vertical slice | N4.slice lookup, B2.slice Ridge, B4.slice local explanation and J2/J4. Weather enrichment can run independently. | Use a supported development day such as 2013-02-04, its actual issuing fold and 24 real points. Joyce serves h=20 plus weekly source and one matching explanation. Ahmed reconciles it. |
| Data and independent development | Y4/Y5/Y6: analytics, keys and candidate features. N2/N3, B2/B3 fit their own methods; N5/B4 prepare explanations; Joyce builds screens. | A3 approves original-row equality, weather eligibility and leakage checks. Modelers accept features and origin set; Joyce accepts analytical tables. |
| Select before final evaluation | B6 dev compares with Noura; N2/N3/B2/B3 complete CV, validation and predeclared control definitions. | Ahmed A4 signs SEL before any V2 final scoring. Same recipe, support and selection must be used thereafter. |
| Final evidence | N6/B5 refit/reload; N5/B4 produce final local/global XAI; B6 finishes unified scoring; J4/J5 complete real-data integration; J8 export is retested on the final candidate. | Four cold-loadable fits plus three benchmark methods, reconciled keys, genuine date cases and filtered CSV. |
| Release | J6/J7 real-data QA and launch; owners correct their own defects. A5 and A6 verify. | Reviewer independently retrieves release, reproduces a historical forecast, launches the product and follows the evidence. Final acceptance is recorded. |


**First authentic slice.** Use the recorded midnight 2013-02-04 in F1. Fit the calendar-only Ridge recipe, including its scaler, on the F1 training prefix [2012-07-01 00:00, 2013-02-01 00:00). That fit stays fixed for the example. The seven calendar covariates are calculated from t, so the slice can proceed before weather and the full feature dataset. Noura’s weekly rule reads 2013-01-28 at the matching recorded hour. Supply 24 unique keys h=1…24; h=1 is Feb 4 00:00, h=20 is 19:00 and h=24 is 23:00. Bishoy supplies a LOCAL record group for h=20 using precisely that fit’s transformed row. Joyce serves the preview from real producer files; only supported hours have explanations in this preview. Ahmed checks the weekly source, baseline + signed terms, actual from BASE and signed error independently. Keep preview role=reference in an isolated candidate snapshot. When the official five-fold ledger exists, validate the real day against its corresponding recipe and exclude duplicate preview rows. No final XAI, final metrics, weather snapshot or saved final model is a predecessor.

**Read-only reference values from the pinned 18-column BASE.** For 2013-02-04 h=20, the measured target is 0.802572132099, the previous-week value is 0.830417486193, and signed weekly error (prediction minus actual) is +0.027845354094 kWh per complete home-hour. Keep full-precision source values in code. Compare rounded display separately. These establish the benchmark and revealed outcome only; the modeler must produce the actual F1 Ridge forecast and its own explanation.


| Task checkpoint | Action | Predecessor checkpoint → inputs used here | Publish or update | Advance after |
| --- | --- | --- | --- | --- |
| A1 | Distribute existing assets and guides | Existing Windows assets, pinned Git snapshot and six guides | HOME, IGNORE, ASSETS, LEGACY, GUIDE0, GUIDE1, GUIDE2, GUIDE3, GUIDE4, GUIDE5 | Amended guides, required DE/EDA lineage, BASE pointer and consumer access acknowledged against the candidate. Y1 certifies BASE. |
| A2.draft | Circulate draft and common sample key | A1 → GUIDE0, ASSETS | PROTOCOL | Draft permits design and sample exchanges only. |
| Y1 | Certify the measured series and send a fixture row | A1 → LEGACY, ASSETS | BASE, PREP | Verify dynamic target and terminal null; record synthetic input for J1 separately from real day. |
| N1 | Issue statistical feature request and fixture examples | A1 → ASSETS; A2.draft → PROTOCOL | statSRC, statS | Request-stage rows include target-only ARIMA and ordered SARIMAX exog blocks. No selected fit is claimed. |
| B1 | Issue ML feature request and fixture examples | A1 → ASSETS; A2.draft → PROTOCOL | mlSRC, mlS | Give Youssef the exact ML candidate groups; give Joyce synthetic Ridge/tree terms. |
| Y2 | Retain the weather source and propose admissibility | A1 → ASSETS; A2.draft → PROTOCOL | WXRAW, WEATHER, PREP | Fetch can begin on confirmed source independently of model decisions. Supply elapsed-window evidence or explicit blocked verdict. |
| J1 | Assemble typed synthetic product fixtures | A1 → GUIDE0; A2.draft → PROTOCOL; Y1 → PREP; N1 → statSRC; B1 → mlSRC | FIX, UI | Assemble examples from all three producers; UX sketching starts independently at A1. |
| A2.lock | Approve protocol before decision-bearing work | A2.draft → PROTOCOL; Y1 → BASE; N1 → statS; B1 → mlS; J1 → FIX | PROTOCOL, REVIEW | Both modelers and Joyce agree on O/h/t, fold keys, roles and reveal rules. |
| Y3 | Join weather and verify original rows | Y1 → BASE; Y2 → WXRAW, WEATHER; A2.lock → PROTOCOL | ENRICH, WEATHER, PREP | One-to-one energy-hour preservation; retain missingness and offsets. |
| Y5.energy | Publish energy/calendar blocks | Y1 → BASE; A2.lock → PROTOCOL; N1 → statSRC, statS; B1 → mlSRC, mlS | FEATURE, DICT, AVAIL, PREP | Build raw calendar/history features before weather arrives. Label as a development projection; merge the reviewed weather decision in Y5. |
| Y6.keys | Publish the target and benchmark scoring spine | Y1 → BASE; A2.lock → PROTOCOL | ORIG, PREP | Independent of weather and EDA. Freeze scored dates and check label/benchmark support so ARIMA and the benchmark owner can start. |
| J2.fixture | Build the API against fixture data | J1 → FIX; A2.lock → PROTOCOL | API | No final scientific files needed. Check backend reveal boundaries. |
| N4.slice | Issue a real weekly lookup for the slice | Y1 → BASE; A2.lock → PROTOCOL | BEN, statSRC | F1 midnight 2013-02-04; verify both horizon endpoints. |
| B2.slice | Produce a real F1 Ridge forecast | Y1 → BASE; B1 → mlSRC; A2.lock → PROTOCOL | mlP, mlF, mlS | Fit calendar-only Ridge and its scaler to the F1 prefix through Jan 31. Derive the seven deterministic calendar inputs under the common contract from BASE. Validate one real origin. |
| A3.weather | Accept clock, join and weather decision | Y1 → BASE; Y2 → WXRAW; Y3 → ENRICH, WEATHER | REVIEW | Approve retrospective mapping and allow or block predictive use. Do not wait for Y5/Y6. |
| Y4 | Deliver six analytical views | Y1 → BASE; Y3 → ENRICH, WEATHER; A1 → LEGACY | EDA, PROFILE, DAYS, COVER, BINS, ASSOC, RECUR | Counters and units match the underlying eligible samples. |
| N2.cv | Complete official ARIMA development | N1 → statSRC; Y1 → BASE; Y6.keys → ORIG; A2.lock → PROTOCOL | statP, statF, statM, statS, statSRC | Five folds, eligibility and configurations documented. |
| N4.dev | Complete three development references | N4.slice → BEN; Y1 → BASE; Y6.keys → ORIG; A2.lock → PROTOCOL | BEN, statSRC | CV and validation lookups; final benchmark scores stay sealed until A4.freeze. |
| B4.slice | Explain the slice fit | B2.slice → mlP, mlF, mlS | mlL, mlSRC | At least one exact local decomposition for h=20; keep correct F1 fit and reference. |
| Y5 | Deliver issue-time feature candidates | Y5.energy → FEATURE, DICT, AVAIL; Y1 → BASE; Y3 → ENRICH, WEATHER; N1 → statSRC, statS; B1 → mlSRC, mlS; A2.lock → PROTOCOL; A3.weather → REVIEW | FEATURE, DICT, AVAIL, PREP | Energy-only candidate work can start on Y1; final publication applies approved weather ruling. |
| J3 | Bind genuine descriptive views | J2.fixture → API; Y4 → EDA, PROFILE, DAYS, COVER, BINS, ASSOC, RECUR; Y3 → ENRICH, WEATHER; A1 → HOME, LEGACY | UI, API | Serve real context, supported filters, accessible tables and Methods. |
| J4.slice | Serve and show the first real day | J2.fixture → API; B2.slice → mlP; B4.slice → mlL; N4.slice → BEN; Y1 → BASE; A2.lock → PROTOCOL | UI, API | Load the preview inputs by their commit/version, serve 24 points and a reconciled h=20; suppress unsupported controls for the preview. |
| Y6 | Deliver common origin spine and screening | Y6.keys → ORIG; Y1 → BASE; Y5 → FEATURE, DICT, AVAIL; A2.lock → PROTOCOL | ORIG, SCREEN, FEATURE, PREP | For each phase document expected and eligible keys; both modelers reproduce y and a lag. |
| A5.slice | Independently check source to screen | J4.slice → API, UI; B2.slice → mlP; B4.slice → mlL; N4.slice → BEN; Y1 → BASE | REVIEW | Recalculate benchmark from original y, add signed terms and verify the revealed forecast error. No final fit or weather prerequisite. |
| A3.features | Accept the modeling feature delivery | Y1 → BASE; Y5 → DICT, AVAIL; Y6 → FEATURE, ORIG, SCREEN; A3.weather → REVIEW | REVIEW | Validate model inputs without waiting for completed analytical charts. |
| A3.data | Accept feature and EDA delivery | A3.features → REVIEW; Y4 → EDA, PROFILE, DAYS, COVER, BINS, ASSOC, RECUR; Y5 → DICT, AVAIL; Y6 → FEATURE, ORIG, SCREEN; A3.weather → REVIEW | REVIEW | Accept arithmetic, eligibility, development-only screening and table definitions. |
| N3.cv | Complete official SARIMAX development | N1 → statSRC; Y5 → DICT, AVAIL; Y6 → FEATURE, SCREEN, ORIG; A3.features → REVIEW; A2.lock → PROTOCOL | statP, statF, statM, statS, statSRC | Evaluate eligible exog sets and order; retain the training feature layout. |
| B2.cv | Complete official Ridge development | B1 → mlSRC; B2.slice → mlF; Y5 → DICT, AVAIL; Y6 → FEATURE, SCREEN, ORIG; A3.features → REVIEW; A2.lock → PROTOCOL | mlP, mlF, mlM, mlS, mlSRC | All official keys; preview belongs to its own snapshot, never blindly append it. |
| B3.cv | Complete official tree development | B1 → mlSRC; Y5 → DICT, AVAIL; Y6 → FEATURE, SCREEN, ORIG; A3.features → REVIEW; A2.lock → PROTOCOL | mlP, mlF, mlM, mlS, mlSRC | Every round/feature order declared; eligible finite outputs. |
| N5.dev | Validate statistical explanation methods | N2.cv → statP, statF; N3.cv → statP, statF, statS; Y6 → FEATURE | statL, statG, statSRC | Explain a real development origin with its own fit and cutoff. |
| B4.dev | Validate ML explanations | B2.cv → mlP, mlF; B3.cv → mlP, mlF, mlS; Y6 → FEATURE | mlL, mlG, mlSRC | Validate linear and tree methods on genuine development examples. |
| A4.cv | Lock one config per family before validation | N2.cv → statF, statM, statS; N3.cv → statF, statM, statS; B2.cv → mlF, mlM, mlS; B3.cv → mlF, mlM, mlS; A2.lock → PROTOCOL | REVIEW | Identify four chosen CV configs and predeclared controls; retain this decision before examining validation comparisons. |
| N6.val | Issue fixed statistical validation forecasts | A4.cv → REVIEW; N3.cv → statS; N2.cv → statS; Y6 → FEATURE, ORIG; Y1 → BASE | statP, statF, statM, statS | Fit through June, issue July–August daily, publish both finalists plus declared controls. |
| B5.val | Issue fixed ML validation forecasts | A4.cv → REVIEW; B3.cv → mlS; B2.cv → mlS; Y6 → FEATURE, ORIG | mlP, mlF, mlM, mlS | Validation-only delivery; final fit/persistence is not a prerequisite. |
| B6.select | Rescore development and propose frozen selection | N6.val → statP, statF, statS; B5.val → mlP, mlF, mlS; N4.dev → BEN; Y6 → ORIG; Y1 → BASE; A2.lock → PROTOCOL | SCO, SEL, mlSRC | Use cumulative CV+validation ledgers. Noura verifies a pair. Pass proposed decision to Ahmed; no final scores yet. |
| A4.freeze | Approve immutable final comparison | B6.select → SEL, SCO; A4.cv → REVIEW | REVIEW | Record exact selection commit and predeclared control list. This is the only release gate for final scoring. |
| J5.dev | Preview model comparison and global explanations | J2.fixture → API; B6.select → SCO, SEL; B4.dev → mlG; N5.dev → statG | API, UI | Clearly label development output; show unavailable phases/cases until actual deliveries. |
| N4.final | Release final reference predictions | A4.freeze → REVIEW; N4.dev → BEN; Y6 → ORIG; Y1 → BASE | BEN | Append final methods and validate 180 × 24 for each rule. |
| N6.fit | Persist and issue final statistical models | A4.freeze → REVIEW; B6.select → SEL; N6.val → statS; Y6 → FEATURE, ORIG; Y1 → BASE; A2.lock → PROTOCOL | statP, statM, statF, statS, arimaPK, arimaMD, sarimaxPK, sarimaxMD | Freeze parameters/state through Aug 31; emit final issue-time predictions. Final explanations and verification are still pending. |
| B5.fit | Persist and issue final ML models | A4.freeze → REVIEW; B6.select → SEL; B5.val → mlS; Y6 → FEATURE, ORIG; A2.lock → PROTOCOL | mlP, mlF, mlM, mlS, ridgePK, ridgeMD, xgboostPK, xgboostMD | Refit frozen recipes once, save ordered preprocessing and state/history assets. |
| J8 | Implement filtered CSV export | J5.dev → API, UI; B6.select → SCO | EXPORT, UI, API | Exercise development filters and empty export; verify again on real release in J6. |
| N5.final | Compute final statistical XAI | N6.fit → statP, statF, statS, arimaPK, sarimaxPK; N5.dev → statSRC; Y6 → FEATURE | statL, statG, statSRC | Match final fit IDs, replay state at each O, reconcile all published hours. |
| B4.final | Compute final ML XAI | B5.fit → mlP, mlF, mlS, ridgePK, xgboostPK; B4.dev → mlSRC; Y6 → FEATURE | mlL, mlG, mlSRC | Validate transformed vectors and actual selected rounds on all final points. |
| B6.final | Publish matched seven-method results | B6.select → SEL, SCO; A4.freeze → REVIEW; N6.fit → statP, statF; B5.fit → mlP, mlF; N4.final → BEN; Y1 → BASE; Y6 → ORIG; Y4 → COVER, DAYS, EDA; A2.lock → PROTOCOL | SCO, CAS, FIND, mlSRC | Recompute from matched keys; use actual hourly homes_complete for strata, predeclared thresholds, both interval block lengths and deterministic case rules. |
| N6.verify | Cold-reload both statistical fits and verify | N6.fit → statP, arimaPK, arimaMD, sarimaxPK, sarimaxMD; N5.final → statL, statG; Y1 → BASE; Y6 → FEATURE | statQ | Three independent final origins, all 24h; reconciliation, feature handling and absence of refit. |
| B5.verify | Cold-reload the two ML fits and verify | B5.fit → mlP, ridgePK, ridgeMD, xgboostPK, xgboostMD; B4.final → mlL, mlG; Y6 → FEATURE | mlQ | Three independent final origins, matching transformations and no refit. |
| J4.final | Provide real four-model replay | J4.slice → API, UI; N6.fit → statP; B5.fit → mlP; N4.final → BEN; N5.final → statL; B4.final → mlL; Y6 → ORIG; Y1 → BASE; Y3 → ENRICH | UI, API | Correct key and reveal state for every selectable final origin. |
| A4.final | Accept scientific evidence | A4.freeze → REVIEW; B6.final → SCO, CAS, FIND; N6.verify → statQ; B5.verify → mlQ; N5.final → statL; B4.final → mlL | REVIEW | Result review recognizes weak models or a leading benchmark without changing the frozen selection. |
| J5.pack | Build complete serving package | J5.dev → API; J4.final → API, UI; J3 → API; J8 → EXPORT; B6.final → SCO, CAS, FIND; B6.select → SEL; N5.final → statG; B4.final → mlG; Y3 → ENRICH; Y4 → EDA; A4.final → REVIEW | SERV, UI, API | Load the cumulative authentic release tables, including local XAI and benchmark lookups already integrated by J4.final. Package remains reproducible. |
| J6 | Test the release candidate | J5.pack → SERV, API, UI; J8 → EXPORT; B6.final → SCO; J4.final → API; A5.slice → REVIEW | WEBQA | Three authentic journeys; before/after reveal, export, mobile and keys agree. |
| A5.candidate | Accept integrated candidate | J6 → WEBQA; J5.pack → SERV, API, UI; J8 → EXPORT; B6.final → SCO, CAS; N5.final → statL; B4.final → mlL | REVIEW | Independent source-to-screen checks; owners fix failures before any signoff. |
| J7 | Verify launch | A5.candidate → REVIEW; J6 → WEBQA; J5.pack → SERV, UI, API; A1 → ASSETS | RUN (required), DEMO (optional) | Clean launch with authentic data and deployment or verified local execution. |
| A6 | Accept and submit | J7 → RUN; A5.candidate → REVIEW; A4.final → REVIEW; A3.data → REVIEW; A1 → ASSETS; B6.final → FIND; N6.verify → statQ; B5.verify → mlQ; J6 → WEBQA | HOME, ASSETS, REVIEW | Resolve all pointers, reproduce one supported day, check all mandatory evidence and approve the recorded release. |


### Failure decisions

| Failure during implementation | Accountable | Action and acceptance decision |
| --- | --- | --- |
| Missing weather cells / no historic receipt proof | Youssef, with Noura/Bishoy and Ahmed | Keep all five nullable weather fields and missing counts, verify interval alignment, block unproven predictors and fit admissible energy/calendar recipes. Accept upon conserved energy rows and documented eligibility branch. |
| Versions of an existing source differ | Ahmed and relevant producer | For required data or DE/EDA inputs, record source version, working directory and compatibility before adopting a different copy. Attribute any historical modeling result to its reported version and disclose an unverified match. V2 implementation proceeds independently. |
| Statistical optimizer fails or issues non-finite points | Noura | Log attempted fit, warning and eligibility; repair or simplify on development only. Statistical release waits for a valid chosen model on required support. |
| Incomplete or incompatible prediction records | Producing modeler; Bishoy verifies | Reconcile both key directions, clock, roles, label, phase and snapshot. Re-export from the correct fit. Accept paired scores only once all expected rows match. |
| Benchmark leads the final ranking | Bishoy and Ahmed | Report the observed gap, paired uncertainty and frozen validation choices separately. Accept honest performance; no new grid or hindsight reselection. |
| A local explanation fails fidelity or a reload changes a forecast | Relevant modeler | Compare saved state, transforms, inputs, bias and iteration range. Withhold that release, correct and rerun all affected comparisons/fidelity and three independent reloads. |
| Candidate artifact is inaccessible or PR conflicts | Producer and Ahmed | Grant recipient read access, provide exact candidate ID, resolve on producer branch with file owner, retest on current SHA. Hold merge until acknowledged. |
| Schema change breaks a consumer | Schema owner, all affected producers/readers, Ahmed | Coordinate the shared change as described in pre-merge rules; regenerate dependent tables/fixtures and demonstrate an actual matched row before acceptance. |
| Joyce lacks final results or a displayed value differs | Joyce; scientific producer checks source | Build and test with explicitly synthetic fixtures or labeled real development preview. For mismatches trace release, K, filtering and rounding; retest both API and UI against the ledger. No synthetic release. |
| No public hosting or a member needs help | Joyce for launch; task owner and Ahmed for non-web issues | If hosting is unavailable, accept the independently tested clean local launch of the real application. Owner records the technical blocker and verifies the correction. Ahmed reviews or assists a bounded non-web issue. |



| Producer / certifier | Named receivers | Output, location and delivery stages | Receipt and acceptance |
| --- | --- | --- | --- |
| Ahmed Refaat | Bishoy, Joyce, Noura, Youssef | HOME `README.md` [A1, A6]; IGNORE `.gitignore` [A1]; ASSETS `v2/docs/assets.md` [A1, A6]; GUIDE0 `v2/docs/guides/00_Master_Project_Plan.md` [A1]; PROTOCOL `v2/config/protocol.json` [A2.draft, A2.lock]; REVIEW `v2/docs/acceptance.md` [A2.lock, A3.weather, A5.slice, A3.features, A3.data, A4.cv, A4.freeze, A4.final, A5.candidate, A6]; LEGACY `v2/legacy/README.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Ahmed Refaat | Ahmed Refaat | GUIDE1 `v2/docs/guides/01_Ahmed_Execution_Guide.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Ahmed Refaat | Joyce | GUIDE2 `v2/docs/guides/02_Joyce_Execution_Guide.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Ahmed Refaat | Noura | GUIDE3 `v2/docs/guides/03_Noura_Execution_Guide.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Ahmed Refaat | Bishoy | GUIDE4 `v2/docs/guides/04_Bishoy_Execution_Guide.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Ahmed Refaat | Youssef | GUIDE5 `v2/docs/guides/05_Youssef_Execution_Guide.md` [A1] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Youssef | Ahmed Refaat, Bishoy, Joyce, Noura | BASE `Task 2/eda_hourly_history.parquet` [Y1]; PREP `v2/data_prep/README.md` [Y1, Y2, Y3, Y5.energy, Y6.keys, Y5, Y6]; WEATHER `v2/docs/weather.md` [Y2, Y3]; ENRICH `v2/data/derived/energy_weather_hourly.parquet` [Y3]; DICT `v2/features/dictionary.csv` [Y5.energy, Y5]; AVAIL `v2/features/availability.csv` [Y5.energy, Y5]; ORIG `v2/data/derived/origins.csv` [Y6.keys, Y6] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Youssef | Ahmed Refaat, Bishoy, Joyce | EDA `v2/analytics/README.md` [Y4]; PROFILE `v2/analytics/profiles.csv` [Y4]; DAYS `v2/analytics/days.parquet` [Y4]; COVER `v2/analytics/coverage.csv` [Y4]; BINS `v2/analytics/weather_bins.csv` [Y4]; ASSOC `v2/analytics/weather_assoc.csv` [Y4]; RECUR `v2/analytics/recurrence.csv` [Y4] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Youssef | Ahmed Refaat, Bishoy, Noura | FEATURE `v2/data/derived/model_rows.parquet` [Y5.energy, Y5, Y6]; SCREEN `v2/features/screening.csv` [Y6]; WXRAW `v2/data/raw_weather/source_extract.zip` [Y2] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Noura | Ahmed Refaat, Bishoy, Joyce, Youssef | statSRC `v2/statistical/README.md` [N1, N4.slice, N2.cv, N4.dev, N3.cv, N5.dev, N5.final]; statS `v2/out/stat/features.csv` [N1, N2.cv, N3.cv, N6.val, N6.fit] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Noura | Ahmed Refaat, Bishoy, Joyce | statP `v2/out/stat/predictions.parquet` [N2.cv, N3.cv, N6.val, N6.fit]; statF `v2/out/stat/fits.csv` [N2.cv, N3.cv, N6.val, N6.fit]; statM `v2/out/stat/metrics.csv` [N2.cv, N3.cv, N6.val, N6.fit]; statL `v2/out/stat/local_xai.parquet` [N5.dev, N5.final]; statG `v2/out/stat/global_xai.csv` [N5.dev, N5.final]; statQ `v2/out/stat/verification.md` [N6.verify]; arimaPK `v2/models/arima/bundle.zip` [N6.fit]; arimaMD `v2/models/arima/metadata.json` [N6.fit]; sarimaxPK `v2/models/sarimax/bundle.zip` [N6.fit]; sarimaxMD `v2/models/sarimax/metadata.json` [N6.fit]; BEN `v2/out/benchmarks/predictions.parquet` [N4.slice, N4.dev, N4.final] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Bishoy | Ahmed Refaat, Joyce, Noura, Youssef | mlSRC `v2/ml/README.md` [B1, B4.slice, B2.cv, B3.cv, B4.dev, B6.select, B4.final, B6.final]; mlS `v2/out/ml/features.csv` [B1, B2.slice, B2.cv, B3.cv, B5.val, B5.fit] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Bishoy | Ahmed Refaat, Joyce, Noura | mlP `v2/out/ml/predictions.parquet` [B2.slice, B2.cv, B3.cv, B5.val, B5.fit]; mlF `v2/out/ml/fits.csv` [B2.slice, B2.cv, B3.cv, B5.val, B5.fit]; mlM `v2/out/ml/metrics.csv` [B2.cv, B3.cv, B5.val, B5.fit]; mlL `v2/out/ml/local_xai.parquet` [B4.slice, B4.dev, B4.final]; mlG `v2/out/ml/global_xai.csv` [B4.dev, B4.final]; mlQ `v2/out/ml/verification.md` [B5.verify]; ridgePK `v2/models/ridge/bundle.zip` [B5.fit]; ridgeMD `v2/models/ridge/metadata.json` [B5.fit]; xgboostPK `v2/models/xgboost/bundle.zip` [B5.fit]; xgboostMD `v2/models/xgboost/metadata.json` [B5.fit]; SEL `v2/comparison/selection.json` [B6.select]; SCO `v2/comparison/scores.csv` [B6.select, B6.final]; CAS `v2/comparison/cases.csv` [B6.final]; FIND `v2/docs/findings.md` [B6.final] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Joyce | Ahmed Refaat, Bishoy, Noura, Youssef | FIX `v2/web/fixtures/product.json` [J1]; API `v2/web/backend/interface.md` [J2.fixture, J3, J4.slice, J5.dev, J8, J4.final, J5.pack]; UI `v2/web/frontend/README.md` [J1, J3, J4.slice, J5.dev, J8, J4.final, J5.pack]; RUN `v2/web/RUN.md` [J7] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |
| Joyce | Ahmed Refaat | SERV `v2/release/serving.zip` [J5.pack]; WEBQA `v2/web/verification.md` [J6]; optional DEMO `v2/release/demo.mp4` [J7]; EXPORT `v2/web/export.md` [J8] | Review the GitHub PR at its tested commit. For an oversized or restricted artifact, restore the privately shared version at the listed path. Apply the contracted check at the indicated stage and acknowledge the revision in the PR. |


A task is accepted after the owner tests it, its consumer can read it at the contracted path, and Ahmed approves the PR to main. If a blocker occurs, identify the failing record or dependency, preserve the evidence, agree the smallest valid correction with the consumer and retest. Use the explicit weather fallback where needed. Change a scientific definition or interface only in a reviewed contract PR with producers and consumers before regenerating affected results. Ahmed can help with difficult non-web technical issues; owners retain responsibility for implementation and corrections. Joyce owns all website changes.

**Pre-merge access.** Use the existing GitHub PR for the tested commit, input version, output paths, test evidence and named consumer acknowledgment. A reviewer checks the PR head or matching Git blob before merge and runs the relevant key, unit, version or cold-load test. If size or access restrictions prevent committing an artifact, the owner privately provides the matching bytes to authorized reviewers at the contracted restore path. Identify its version in the PR and ASSETS. A changed commit or artifact requires renewed checks for the affected outputs. Ahmed merges after acknowledgment. Keep the accepted version retrievable.

**Shared changes.** The owner proposes any incompatible field change before producing data. Ahmed and the relevant model/data/web owners approve its semantics. Update PROTOCOL and the master schema, each affected guide, producer writers and consumer readers/tests, synthetic fixtures, public API/export mapping and release version as applicable. Review paired PR heads together when one needs another, merge in dependency order (or use backward-compatible readers first), and never mix incompatible snapshots. Re-run the affected numerical fixture and real-day slice. On a merge conflict the producer synchronizes with main, resolves with the affected file owner and repeats consumer tests on the new head. Ahmed is sole merger. Joyce corrects web implementation; other members correct their own outputs.

<a id="part-9"></a>


## Master deliverables matrix

| Output ID | Producer | Task IDs | Exact destination | Format | Named recipients | Delivery | Acceptance test | Reviewer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HOME | Ahmed Refaat | A1 / A6 | `README.md` | Markdown | Joyce, Noura, Bishoy, Youssef | Git | Follow each local link from a clean clone. | Domain reader + Ahmed |
| IGNORE | Ahmed Refaat | A1 | `.gitignore` | Git patterns | Joyce, Noura, Bishoy, Youssef | Git | Check an included guide, an excluded private file and existing tracked files. | Domain reader + Ahmed |
| ASSETS | Ahmed Refaat | A1 / A6 | `v2/docs/assets.md` | Markdown | Joyce, Noura, Bishoy, Youssef | Git | Named consumer can obtain one authorized real input and compare shape/version. | Domain reader + Ahmed |
| GUIDE0 | Ahmed Refaat | A1 | `v2/docs/guides/00_Master_Project_Plan.md` | Markdown | Joyce, Noura, Bishoy, Youssef | Git | Relative links and branch names agree across all six. | Domain reader + Ahmed |
| GUIDE1 | Ahmed Refaat | A1 | `v2/docs/guides/01_Ahmed_Execution_Guide.md` | Markdown | Ahmed Refaat | Git | Relative links and branch names agree across all six. | Domain reader + Ahmed |
| GUIDE2 | Ahmed Refaat | A1 | `v2/docs/guides/02_Joyce_Execution_Guide.md` | Markdown | Joyce | Git | Relative links and branch names agree across all six. | Domain reader + Ahmed |
| GUIDE3 | Ahmed Refaat | A1 | `v2/docs/guides/03_Noura_Execution_Guide.md` | Markdown | Noura | Git | Relative links and branch names agree across all six. | Domain reader + Ahmed |
| GUIDE4 | Ahmed Refaat | A1 | `v2/docs/guides/04_Bishoy_Execution_Guide.md` | Markdown | Bishoy | Git | Relative links and branch names agree across all six. | Domain reader + Ahmed |
| GUIDE5 | Ahmed Refaat | A1 | `v2/docs/guides/05_Youssef_Execution_Guide.md` | Markdown | Youssef | Git | Relative links and branch names agree across all six. | Domain reader + Ahmed |
| PROTOCOL | Ahmed Refaat | A2.draft / A2.lock | `v2/config/protocol.json` | JSON | Joyce, Noura, Bishoy, Youssef | Git | Dates, signs, ranking/tie rules and 24h convention match science section. Draft files serve interface design; only approved version authorizes scientific scoring. | Domain reader + Ahmed |
| REVIEW | Ahmed Refaat | A2.lock / A3.weather / A5.slice / A3.features / A3.data / A4.cv / A4.freeze / A4.final / A5.candidate / A6 | `v2/docs/acceptance.md` | Markdown | Joyce, Noura, Bishoy, Youssef | Git | Every mandatory gate links to verifiable evidence and any scientific restriction. | Domain reader + Ahmed |
| LEGACY | Ahmed Refaat | A1 | `v2/legacy/README.md` | Markdown | Joyce, Noura, Bishoy, Youssef | Git | A recipient can locate a required DE/EDA input at its documented path. | Domain reader + Ahmed |
| BASE | Existing team asset; Youssef certifies | Y1 | `Task 2/eda_hourly_history.parquet` | Parquet | Ahmed Refaat, Joyce, Noura, Bishoy | Existing tracked | Compare original keys and values; validate y = complete energy / complete homes where positive and terminal null where zero. | Ahmed Refaat |
| PREP | Youssef | Y1 / Y2 / Y3 / Y5.energy / Y6.keys / Y5 / Y6 | `v2/data_prep/README.md` | Markdown | Ahmed Refaat, Noura, Bishoy, Joyce | Git source | Independent user can build and inspect the declared outputs. Source-only PR first, extend with Y2–Y6. | Ahmed Refaat |
| WEATHER | Youssef | Y2 / Y3 | `v2/docs/weather.md` | Markdown | Ahmed Refaat, Noura, Bishoy, Joyce | Git | Reproduce the five-variable join from WXRAW without a new download; check the exact clock scenario, wet-hour lookup, missing counts and predictive verdict. | Ahmed Refaat |
| ENRICH | Youssef | Y3 | `v2/data/derived/energy_weather_hourly.parquet` | Parquet | Ahmed Refaat, Noura, Bishoy, Joyce | GitHub or authorized private transfer | One-to-one left join. Verify winter/summer, DST and rain at u+1. Count nonnulls per field. On true local-time ambiguous/nonexistent rows without fold evidence keep weather null and clock_status=ambiguous; on assumed_gmt retain explicit scenario label. | Ahmed Refaat |
| EDA | Youssef | Y4 | `v2/analytics/README.md` | Markdown | Ahmed Refaat, Bishoy, Joyce | Git source | Regenerate tables, verify existing profile medians against reported rounding. | Ahmed Refaat |
| PROFILE | Youssef | Y4 | `v2/analytics/profiles.csv` | CSV | Joyce, Bishoy, Ahmed Refaat | Git | Median and interquartile profile by hour and day type; sum hourly means only for complete days. Match one filtered cell to the eligible hourly input and report counts. | Ahmed Refaat |
| DAYS | Youssef | Y4 | `v2/analytics/days.parquet` | Parquet | Joyce, Bishoy, Ahmed Refaat | Git | 24 defined hours for daily sum/peak; earliest hour on equal maxima. | Ahmed Refaat |
| COVER | Youssef | Y4 | `v2/analytics/coverage.csv` | CSV | Joyce, Bishoy, Ahmed Refaat | Git | Median homes reporting/complete; pooled coverage = 100 × sum observed / sum expected (positive denominator). Match one filtered cell to the eligible hourly input and report counts. | Ahmed Refaat |
| BINS | Youssef | Y4 | `v2/analytics/weather_bins.csv` | CSV | Joyce, Bishoy, Ahmed Refaat | Git | Both adjustments can coexist with distinct keys. For temperature verify a raw cell and its adjusted counterpart. Report actual support; missing rain is a separate missing bin. Match one filtered cell to the eligible hourly input and report counts. | Ahmed Refaat |
| ASSOC | Youssef | Y4 | `v2/analytics/weather_assoc.csv` | CSV | Joyce, Bishoy, Ahmed Refaat | Git | Spearman on pairwise-valid rows; constant or insufficient support yields null. Match one filtered cell to the eligible hourly input and report counts. | Ahmed Refaat |
| RECUR | Youssef | Y4 | `v2/analytics/recurrence.csv` | CSV | Joyce, Bishoy, Ahmed Refaat | Git | Matched exact 24/168-hour timestamp pairs; exclude undefined differences. Match one filtered cell to the eligible hourly input and report counts. | Ahmed Refaat |
| FEATURE | Youssef | Y5.energy / Y5 / Y6 | `v2/data/derived/model_rows.parquet` | Parquet | Noura, Bishoy, Ahmed Refaat | GitHub or authorized private transfer | Timestamp key arithmetic and perturbation tests; warm-up and undefined targets retained with flags/eligibility. | Ahmed Refaat |
| DICT | Youssef | Y5.energy / Y5 | `v2/features/dictionary.csv` | CSV | Noura, Bishoy, Ahmed Refaat, Joyce | Git | Every candidate has an implementable formula and as-of rule. | Ahmed Refaat |
| AVAIL | Youssef | Y5.energy / Y5 | `v2/features/availability.csv` | CSV | Noura, Bishoy, Ahmed Refaat, Joyce | Git | Forbidden weather stays false. Deterministic calendar may have null measurement timestamps. For weather report the latest admissible receipt and bin count; if blocked leave measurement fields null and state why. | Ahmed Refaat |
| ORIG | Youssef | Y6.keys / Y6 | `v2/data/derived/origins.csv` | CSV | Noura, Bishoy, Joyce, Ahmed Refaat | Git | Five sets of 30 CV days; 62 validation and 180 test if documented input matches. Expand to 24 keys per eligible day. Count source exclusions once for all methods. Never use one method’s missing forecast as a reason to change the spine. | Ahmed Refaat |
| SCREEN | Youssef | Y6 | `v2/features/screening.csv` | CSV | Noura, Bishoy, Ahmed Refaat | Git | No test statistics influence recommendations. Model owners record final decision. | Ahmed Refaat |
| statSRC | Noura | N1 / N4.slice / N2.cv / N4.dev / N3.cv / N5.dev / N5.final | `v2/statistical/README.md` | Markdown | Youssef, Bishoy, Joyce, Ahmed Refaat | Git source | Peer can run a fixture and map a real origin to 24 points. | Ahmed Refaat |
| statP | Noura | N2.cv / N3.cv / N6.val / N6.fit | `v2/out/stat/predictions.parquet` | Parquet | Bishoy, Joyce, Ahmed Refaat | Git | Complete keyed ledger for owned methods, aligned labels, finite points; development rows handed over before final stage. | Ahmed Refaat |
| statF | Noura | N2.cv / N3.cv / N6.val / N6.fit | `v2/out/stat/fits.csv` | CSV | Bishoy, Joyce, Ahmed Refaat | Git | Record failed fits and explain failure; all scored fits resolve. | Ahmed Refaat |
| statM | Noura | N2.cv / N3.cv / N6.val / N6.fit | `v2/out/stat/metrics.csv` | CSV | Bishoy, Joyce, Ahmed Refaat | Git | Recompute from PRED; r2 null only when undefined. | Ahmed Refaat |
| statS | Noura | N1 / N2.cv / N3.cv / N6.val / N6.fit | `v2/out/stat/features.csv` | CSV | Bishoy, Joyce, Ahmed Refaat, Youssef | Git | Youssef maps exogenous requests to DICT. ARIMA has an empty exogenous array; SARIMAX selected ordered regressors match the fitted design and transform for the stated configuration. | Ahmed Refaat |
| statL | Noura | N5.dev / N5.final | `v2/out/stat/local_xai.parquet` | Parquet | Bishoy, Joyce, Ahmed Refaat | GitHub or authorized private transfer | Every released finalist/hour reconciles; base constant across components. | Ahmed Refaat |
| statG | Noura | N5.dev / N5.final | `v2/out/stat/global_xai.csv` | CSV | Bishoy, Joyce, Ahmed Refaat | Git | Check support, units, baseline and matching fit; show interpretation by model. | Ahmed Refaat |
| statQ | Noura | N6.verify | `v2/out/stat/verification.md` | Markdown | Bishoy, Joyce, Ahmed Refaat | Git | Three distinct real final origins (early/middle/late) pass every horizon with model tolerance. | Ahmed Refaat |
| mlSRC | Bishoy | B1 / B4.slice / B2.cv / B3.cv / B4.dev / B6.select / B4.final / B6.final | `v2/ml/README.md` | Markdown | Youssef, Noura, Joyce, Ahmed Refaat | Git source | Peer can run a fixture and map a real origin to 24 points. | Ahmed Refaat |
| mlP | Bishoy | B2.slice / B2.cv / B3.cv / B5.val / B5.fit | `v2/out/ml/predictions.parquet` | Parquet | Noura, Joyce, Ahmed Refaat | Git | Complete keyed ledger for owned methods, aligned labels, finite points; development rows handed over before final stage. | Ahmed Refaat |
| mlF | Bishoy | B2.slice / B2.cv / B3.cv / B5.val / B5.fit | `v2/out/ml/fits.csv` | CSV | Noura, Joyce, Ahmed Refaat | Git | Record failed fits and explain failure; all scored fits resolve. | Ahmed Refaat |
| mlM | Bishoy | B2.cv / B3.cv / B5.val / B5.fit | `v2/out/ml/metrics.csv` | CSV | Noura, Joyce, Ahmed Refaat | Git | Recompute from PRED; r2 null only when undefined. | Ahmed Refaat |
| mlS | Bishoy | B1 / B2.slice / B2.cv / B3.cv / B5.val / B5.fit | `v2/out/ml/features.csv` | CSV | Noura, Joyce, Ahmed Refaat, Youssef | Git | Youssef can map every requested ML block to DICT or a documented blocked reason. For selected Ridge/XGBoost inputs verify the stored feature groups and ordered raw columns against that exact configuration, and the transformed order against its saved fit. | Ahmed Refaat |
| mlL | Bishoy | B4.slice / B4.dev / B4.final | `v2/out/ml/local_xai.parquet` | Parquet | Noura, Joyce, Ahmed Refaat | GitHub or authorized private transfer | Every released finalist/hour reconciles; base constant across components. | Ahmed Refaat |
| mlG | Bishoy | B4.dev / B4.final | `v2/out/ml/global_xai.csv` | CSV | Noura, Joyce, Ahmed Refaat | Git | Check support, units, baseline and matching fit; show interpretation by model. | Ahmed Refaat |
| mlQ | Bishoy | B5.verify | `v2/out/ml/verification.md` | Markdown | Noura, Joyce, Ahmed Refaat | Git | Three distinct real final origins (early/middle/late) pass every horizon with model tolerance. | Ahmed Refaat |
| arimaPK | Noura | N6.fit | `v2/models/arima/bundle.zip` | ZIP | Ahmed Refaat, Bishoy, Joyce | GitHub or authorized private transfer | Cold load without training and reproduce the published 24h vectors. | Ahmed Refaat |
| arimaMD | Noura | N6.fit | `v2/models/arima/metadata.json` | JSON | Ahmed Refaat, Bishoy, Joyce | Git | Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation. | Ahmed Refaat |
| sarimaxPK | Noura | N6.fit | `v2/models/sarimax/bundle.zip` | ZIP | Ahmed Refaat, Bishoy, Joyce | GitHub or authorized private transfer | Cold load without training and reproduce the published 24h vectors. | Ahmed Refaat |
| sarimaxMD | Noura | N6.fit | `v2/models/sarimax/metadata.json` | JSON | Ahmed Refaat, Bishoy, Joyce | Git | Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation. | Ahmed Refaat |
| ridgePK | Bishoy | B5.fit | `v2/models/ridge/bundle.zip` | ZIP | Ahmed Refaat, Noura, Joyce | GitHub or authorized private transfer | Cold load without training and reproduce the published 24h vectors. | Ahmed Refaat |
| ridgeMD | Bishoy | B5.fit | `v2/models/ridge/metadata.json` | JSON | Ahmed Refaat, Noura, Joyce | Git | Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation. | Ahmed Refaat |
| xgboostPK | Bishoy | B5.fit | `v2/models/xgboost/bundle.zip` | ZIP | Ahmed Refaat, Noura, Joyce | GitHub or authorized private transfer | Cold load without training and reproduce the published 24h vectors. | Ahmed Refaat |
| xgboostMD | Bishoy | B5.fit | `v2/models/xgboost/metadata.json` | JSON | Ahmed Refaat, Noura, Joyce | Git | Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation. | Ahmed Refaat |
| BEN | Noura | N4.slice / N4.dev / N4.final | `v2/out/benchmarks/predictions.parquet` | Parquet | Bishoy, Joyce, Ahmed Refaat | Git | Three rows per O/h across methods; test 24/168/672 lookups including h=24. | Ahmed Refaat |
| SEL | Bishoy | B6.select | `v2/comparison/selection.json` | JSON | Noura, Joyce, Ahmed Refaat | Git | Agree with validation scores; record freeze before opening final V2 results. Keep frozen configuration bytes immutable following approval; identify the signoff and final-fit linkage in REVIEW and model metadata. | Ahmed Refaat |
| SCO | Bishoy | B6.select / B6.final | `v2/comparison/scores.csv` | CSV | Noura, Joyce, Ahmed Refaat | Git | Recompute paired forecasts; intervals only for declared contrast; never average subgroup medians. | Ahmed Refaat |
| CAS | Bishoy | B6.final | `v2/comparison/cases.csv` | CSV | Noura, Joyce, Ahmed Refaat | Git | Select the closest daily MAE to the median, P90 and P10 for typical/high_error/low_error, and largest trained win/loss if present. Use linear quantiles, deterministic earliest-date ties, 24 issued keys and frozen trained/benchmark IDs. Document an absent win category in FIND; a single date may serve multiple reasons. | Ahmed Refaat |
| FIND | Bishoy | B6.final | `v2/docs/findings.md` | Markdown | Noura, Joyce, Ahmed Refaat | Git | Every reported number traceable to score and support; separate selected trained and leading benchmark. | Ahmed Refaat |
| FIX | Joyce | J1 | `v2/web/fixtures/product.json` | JSON | Youssef, Bishoy, Noura, Ahmed Refaat | Git | One sample per trained explanation type, all five weather fields, consistent values and keys. Only defined preview methods/hours are exposed; labels/fixture flags survive transport. | Ahmed Refaat |
| API | Joyce | J2.fixture / J3 / J4.slice / J5.dev / J8 / J4.final / J5.pack | `v2/web/backend/interface.md` | Markdown | Youssef, Noura, Bishoy, Ahmed Refaat | Git source | Source builds; contract and error-case tests pass for fixture then authentic data. | Ahmed Refaat |
| UI | Joyce | J1 / J3 / J4.slice / J5.dev / J8 / J4.final / J5.pack | `v2/web/frontend/README.md` | Markdown | Ahmed Refaat, Noura, Bishoy, Youssef | Git source | Routes, interactions, XAI, export and accessibility pass against backend. | Ahmed Refaat |
| SERV | Joyce | J5.pack | `v2/release/serving.zip` | ZIP | Ahmed Refaat | GitHub or authorized private transfer | Load real outputs and reconcile one plot, score and explanation per model; no fixture records. | Ahmed Refaat |
| WEBQA | Joyce | J6 | `v2/web/verification.md` | Markdown | Ahmed Refaat | Git | All required journeys and output checks pass on authentic data. | Ahmed Refaat |
| RUN | Joyce | J7 | `v2/web/RUN.md` | Markdown | Ahmed Refaat, Noura, Bishoy, Youssef | Git | Independent launch from clean checkout and matching data succeeds. | Ahmed Refaat |
| DEMO | Joyce | J7 | `v2/release/demo.mp4` | MP4 (optional) | Ahmed Refaat | GitHub or authorized private transfer | If a video is supplied, the reviewer can play it and repeat the steps in the working product. | Ahmed Refaat |
| EXPORT | Joyce | J8 | `v2/web/export.md` | Markdown | Ahmed Refaat | Git | Exported keys and unrounded numbers equal the filtered API response end to end. | Ahmed Refaat |
| WXRAW | Youssef | Y2 | `v2/data/raw_weather/source_extract.zip` | ZIP | Ahmed Refaat, Noura, Bishoy | GitHub or authorized private transfer | A recipient opens the actual source bytes, checks manifest/member coverage and reconstructs an instant and preceding-hour precipitation without relying on a fresh API call. | Ahmed Refaat |

<a id="part-10"></a>


## Canonical schemas and examples

### Shared file conventions

Paths are relative to the existing repository root. New V2 outputs use `v2/` except root `README.md` and `.gitignore`. BASE stays under `Task 2/`. Git means a file tracked on GitHub. Git source includes executable source, dependencies, tests and documentation. For data, model bundles and other artifacts, use GitHub when suitable. Use authorized private transfer only for oversized or restricted files, with the same restore path, evidence and checks. The existing PR and ASSETS entry suffice. Google Drive, Git LFS and additional storage infrastructure are optional.

Notation: untyped identifiers/labels are UTF-8 strings; i8/i16/i64 are signed integers; f64 is finite double precision; bool is true/false. A question mark means nullable; all other listed fields are required. CSV uses UTF-8/header, empty cell for null, booleans true/false, JSON arrays/objects encoded as valid quoted CSV fields. Parquet uses typed values. JSON null is explicit. rt is timezone-naive recorded timestamp (text YYYY-MM-DDTHH:MM:SS); utc is offset-aware UTC (text ends Z); date is YYYY-MM-DD. Store full precision, round at display only. Fields preserve order in CSV export. Use all for an aggregated dimension and none for a non-CV fold (all denotes pooled CV in SCO only) or absent reference. Model IDs: arima,sarimax,ridge,xgboost; benchmark IDs: yesterday,weekly,four_week. Phase cv,validation,test; train only in modeling inputs. Fold F1…F5 for cv; otherwise none. Config and fit IDs are stable nonempty strings chosen by their owner. A config identifies its recipe, fit identifies actual trained parameters/state at the window. No reuse of a fit ID for a different fit.

**PRED** columns in order: method_id:str, config_id:str, fit_id:str, phase:str, fold_id:str, origin:rt, target_ts:rt, h:i8, y_true:f64, y_pred:f64, role:str. Forecast key K=(method_id,config_id,fit_id,phase,fold_id,origin,target_ts,h). Unique K, h=1…24, target_ts=origin+(h−1) hours; one complete vector for each canonical recipe per official eligible origin. For a recipe serving several roles, use finalist on validation/test if it is its family representative. Otherwise prefer default, then reference, then candidate in that order. In CV, default precedes reference and candidate. SEL lists alternate roles for the same canonical records per phase; do not drop defaults from the comparison display. Benchmark always has its own role. A shared fit must still support a default-versus-finalist display via these aliases. role ∈ default (installed defaults), reference (historical/control recipe), candidate (development alternative), finalist (frozen family representative), benchmark (fixed rule). Aliases to the same issued points are recorded once and resolved in selection metadata. Each release finalist method has exactly one fit/config per origin; exclude control roles when building the seven-method leaderboard. Historical facts y_true never exposed in unrevealed API responses.

**LOCAL** columns in order: K in the given order plus explanation_method:str,component:str,group:str,base:f64,contribution:f64,point:f64,source_ts?:rt,source_utc?:utc,reference:str. Unique K+component. Group is state,calendar,interaction,lag,history,weather,missing, or other with documented meaning; method is last_innovation,reference_exog,linear_centered,tree_contrib or a scientifically justified equivalent declared by the owner in protocol before publication. One baseline repeated over terms; sum it once. Base + Σcontributions equals y_pred for every selectable hour in kWh per complete home-hour (absolute tolerance 1e−6 for ARIMA/SARIMAX/Ridge, 1e−5 for XGBoost). Legitimate zero contribution is explicit. Source time can be null for a parameter or deterministic calendar term. Never explain the observed error as if it contributed to the forecast.

**GLOBAL** columns: method_id,config_id,fit_id,phase,fold_id,group,stat,value:f64,unit,n_forecasts:i64,h_or_all,day_type,reference,interpretation. Unique (method_id,config_id,fit_id,phase,fold_id,group,stat,h_or_all,day_type). h_or_all is all or 1…24 as text. stat ∈ impulse_response,parameter,mean_abs_revision,mean_abs_contribution,mean_signed_contribution,coefficient. Use each statistic in the appropriate units and fit scope; parameter/coefficients include their term identifier in group. Scope-specific folds remain distinct. For fixed estimator parameters evaluated on daily rolling states, fit_id identifies the fixed parameters while origin identifies the exact history cutoff. Refit/append differences must be recorded in model metadata. Joyce must not present a unit impulse, standardized coefficient and mean absolute attribution as a common scale.

**Analytical and score dimensions.** For analytical exports, date is recorded local key, value is f64?, n_hours,n_days are i64 direct support. period is all, train, cv, validation, test, or recorded YYYY-MM/month or YYYY (document exact covered dates); season DJF,MAM,JJA,SON,all; day_type weekday,weekend,all; weekday Mon…Sun/all; hour_bin 00…23/all; time_band overnight 00–05, morning 06–11, afternoon 12–16, evening 17–21, late 22–23, or all. Five weather field IDs are the exact wx_* analytical column names. bin/count_band are frozen labeled bands with edges and closure in EDA README (Q1…Q4, missing, rain dry/wet, temperature 5°C left-closed intervals). adjustment raw or calendar_residual; stat median,q25,q75,mean,pooled_coverage_pct,spearman,paired_difference, or documented qualified statistic e.g. median_homes_complete/median_homes_reporting. Record units, weighting, masks and sparse cells in the definitions. Distinguish a valid zero from no support. Avoid aggregating medians or correlations over preaggregated bins. If Joyce cannot recompute a requested slice from authentic data, disable it or return empty with reason.

SCO metric enum mae,rmse,bias,r2,skill,peak_hour_abs_error,paired_mae_delta. slice ∈ all,horizon,weekday,month,season,evening,demand_band,coverage_band,weekday_horizon; slice_value uses the actual label (weekday_horizon e.g. Mon/20), all for a pooled score. CIs only for the predeclared paired comparison; the main interval uses seven-day blocks and the 14-day check is identified separately in findings. Use a two-sided key-coverage check before any paired calculation. Require y_true agreement to 1e−10. Recomputed scores should match unrounded source within 1e−10 on the same inputs. Ratings and ranks are derived by phase from explicit SCO rows. Use integer horizon labels as strings, calendar months YYYY-MM, demand bands high/other, coverage bands Q1–Q4/missing, evening in/out. Skill and paired differences require a named ref_id; scalar model scores use ref_id=none. Counts mean distinct origins/dates and actual issue-hour pairs. Reject duplicate or extra keys, non-finite forecasts, or incomplete official vectors before publishing. Each mandatory output is versioned within one release; do not join mismatched releases.

**Growth of producer files.** A task checkpoint publishes a named, retrievable revision of its file. During development, statP/mlP/statF/mlF and feature/metric tables accumulate both owned families, folds and eligible configurations. The final release contains CV, validation and final rows, with fit identity for each phase. Merge by the declared key; reject conflicting duplicate rows; do not overwrite earlier phases when exporting final rows. Modelers record explicit ordered transforms separate from raw columns. Shared guide copies and asset pointers refer to a named candidate/release. Only frozen final bundles are required as release models; a development preview must retain its actual fit state long enough for verification, never substitute a final model.

**Local/group XAI.** A local API response repeats the baseline only for transport; visualization shows it once. Publish a fixed time-valid group reference even for a zero revision. Preserve phase/fit/role resolution and underlying sample support. For global day-type views retain day_type=weekday,weekend,all; for horizon use h_or_all. A coefficient or state parameter cites its model-specific term in group; a scalar statistic may be shown beside a distribution of hourly local contributions computed from LOCAL. Parameter uncertainty and prediction intervals are outside scope. Each point is compared at full precision with rtol=0 and the model-specific atol.

**Serving joins.** Only expose recorded historical years and permitted date ranges. A fit-local explanation must join to precisely one PRED by K; LOCAL has one row per K+component, repeated base and point identical across terms. The final UI can derive event context and missing counts from ENRICH; protect realized target-day weather and home counts until reveal. Evidence may be stored in separate files or tables, but the pre-reveal server payload must omit protected fields. Missing calibration/reference intelligence should produce a precise unavailable state, never a convenient zero.

**Forecast-time exclusions:** keep outcome truth separate from the served point. Peak timing error is the absolute difference of the two recorded hour indices on the same day (hours, range 0–23). Four-week, weekly and yesterday references are deterministic, with h alignment in the recorded clock. These rules also govern error heatmaps and CSV export.

### Contract examples (synthetic)

For one illustrative forecast, the first eleven PRED fields in contract order are: ridge, cal_hist_v1, ridge_aug, test, none, 2013-09-01T00:00:00, 2013-09-01T19:00:00, 20, 0.65, 0.62, finalist. The matching LOCAL rows carry that exact K and, for example, (group,base,contribution,point) = (calendar,.50,+.08,.62), (lag,.50,+.06,.62), (history,.50,−.02,.62). A GLOBAL record can report mean_abs_contribution grouped by lag/fit/test/all with n_forecasts=4320, unit kWh per complete home-hour and a train-centering reference. A one-point illustrative error is −.03, absolute error .03. Official metrics require complete origins.

An energy hour with 500 complete homes and 245 kWh of complete-home energy has y=.49. Adding wx_temp_c=6.2, wx_apparent_c=3.7, wx_rh_pct=83, wx_wind_ms=3.1, wx_precip_mm=0.4 must leave .49 intact. A monthly coverage row records percentage and support, e.g. period=2013-02, count_band=all, stat=pooled_coverage_pct, value=98.1, n_hours=672, n_days=28, unit=percent. An unavailable weather feature at a midnight has known_at_issue=false, available_utc=null and a reason such as “historical publication time unverified.” An origin row can be 2013-02-01T00:00:00,cv,F1,true,complete_day. These are parsing and arithmetic examples, never published as trial measurements.

**HOME** · `README.md` · Git

Markdown: objectives, historical panel/unit/date range, product routes, verified scale and sources, setup links, contributors, limitations, results, guide index and a demo link if available. One root entry point. **Verify:** Follow each local link from a clean clone.

**IGNORE** · `.gitignore` · Git

Ordered root allowlist plus V2 and narrow private/bulk exclusions in migration section. Root policy. **Verify:** Check an included guide, an excluded private file and existing tracked files.

**ASSETS** · `v2/docs/assets.md` · Git

One row per asset: logical ID, status, actual source/version, repo or restore path, original working directory, licence/access, size, custodian, permitted recipients, retrieval and verification. Use unknown for unresolved originals. Unique logical ID plus version; includes release name and access procedure. **Verify:** Named consumer can obtain one authorized real input and compare shape/version.

**GUIDE0** · `v2/docs/guides/00_Master_Project_Plan.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**GUIDE1** · `v2/docs/guides/01_Ahmed_Execution_Guide.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**GUIDE2** · `v2/docs/guides/02_Joyce_Execution_Guide.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**GUIDE3** · `v2/docs/guides/03_Noura_Execution_Guide.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**GUIDE4** · `v2/docs/guides/04_Bishoy_Execution_Guide.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**GUIDE5** · `v2/docs/guides/05_Youssef_Execution_Guide.md` · Git

Markdown, named scope, task IDs, acceptance and exact output paths; master includes all contracts. One approved revision per guide. **Verify:** Relative links and branch names agree across all six.

**PROTOCOL** · `v2/config/protocol.json` · Git

JSON object: version:str, target:str, unit:str, h_min:int=1, h_max:int=24, clock:str, train_start:rt, cv_windows:array of five [start,end_exclusive] pairs, validation_window and test_window:each [start,end_exclusive], selection_rule:str, tolerance:object, benchmark_ids:string array, weather_rule:str, exposure:str. Include status=draft or approved; naming for experiments/roles, common fit-support rules, data eligibility, CV controls and date predicates, validated missing-weather policy, per-method XAI tolerance and tie handling. No dependency on final results. One approved version per comparison; frozen before model selection. **Verify:** Dates, signs, ranking/tie rules and 24h convention match science section. Draft files serve interface design; only approved version authorizes scientific scoring.

**REVIEW** · `v2/docs/acceptance.md` · Git

Append sections A2–A6: task/version, producer, expected vs observed, sample key, test command, outcome pass/fail/blocked, recipient, reviewer, limitation and decision. Include final submission checklist and release commit. Distinguish draft, CV choices, validation-only selection, signed pretest freeze, scientific verification, real UI checks and release acceptance. Consumer comments may link to a tested PR revision without duplicating the log. One entry per evidence check and version. **Verify:** Every mandatory gate links to verifiable evidence and any scientific restriction.

**LEGACY** · `v2/legacy/README.md` · Git

Index the required historical datasets, DE/EDA sources, canonical paths and aliases, versions, working directories, relative layout, access and known limitations. Record the published scientific references. Modelers receive this index for context. It carries no historical modeling prerequisite. **Verify:** A recipient can locate a required DE/EDA input at its documented path.

**BASE** · `Task 2/eda_hourly_history.parquet` · Existing tracked

hour_start:rt; energy_kwh_observed,energy_kwh_complete_homes,avg_kwh_per_complete_home?:f64 kWh (last per complete home); homes_reporting,homes_complete,readings_observed,readings_expected_in_span:i64; coverage_pct_in_span:f64 percent; year,month,day,hour,dayofweek:i32; year_month,day_name:utf8; season:categorical string; is_weekend:bool. The pinned file stores naive datetime64[us] for hour_start. Exact physical column order: hour_start, energy_kwh_observed, energy_kwh_complete_homes, homes_reporting, homes_complete, readings_observed, readings_expected_in_span, coverage_pct_in_span, avg_kwh_per_complete_home, year, month, year_month, day, hour, day_name, dayofweek, is_weekend, season. Retain original representations and ordering. Key hour_start, 19,864 hourly rows in pinned version. **Verify:** Compare original keys and values; validate y = complete energy / complete homes where positive and terminal null where zero.

**PREP** · `v2/data_prep/README.md` · Git source

Run instructions plus committed acquisition, join and feature source in this directory (internal filenames free). Document working dir, dependencies and exact commands for Y1–Y6; preserve input. Include the Y1 source/null/ratio checks, Y5 feature-mutation checks, Y6 per-phase expected counts and exclusions, and the actual fixture row supplied to Joyce. The real source path and synthetic examples are explicitly separate. One reproducible entry document and its implementation. **Verify:** Independent user can build and inspect the declared outputs. Source-only PR first, extend with Y2–Y6.

**WEATHER** · `v2/docs/weather.md` · Git

Source URL/query, coordinates, returned grid, dates, timezone, units, rain interval, retrieval date, attribution; clock rationale, focused DST check, match/missing/duplicate counts and strict predictive verdict with evidence, fallback and recipients. Name the exact WXRAW release/restore path. For partially missing weather publish counts per variable and flag conflicts; do not label an unverified physical time as verified. One versioned source and quality report, updated by Y3/Y6. **Verify:** Reproduce the five-variable join from WXRAW without a new download; check the exact clock scenario, wet-hour lookup, missing counts and predictive verdict.

**ENRICH** · `v2/data/derived/energy_weather_hourly.parquet` · GitHub or authorized private transfer

BASE fields unchanged plus wx_temp_c?,wx_apparent_c?,wx_rh_pct?,wx_wind_ms?,wx_precip_mm?:f64; wx_utc_candidate?:utc,clock_status:str {verified_utc,verified_local,assumed_gmt,ambiguous},wx_match_status:str {full,partial,missing,ambiguous}. Units °C, °C, %, m/s, mm per energy hour. Key hour_start, all input rows in input order; preserve source types and nulls. **Verify:** One-to-one left join. Verify winter/summer, DST and rain at u+1. Count nonnulls per field. On true local-time ambiguous/nonexistent rows without fold evidence keep weather null and clock_status=ambiguous; on assumed_gmt retain explicit scenario label.

**EDA** · `v2/analytics/README.md` · Git source

Methods, actual notebook/script path under analytics/, run command, definitions/filters, chart captions with results and sample support, limitations, source and units, date and weighting conventions. Include numerical weather-bin and homes_complete quartile cutpoints, sample dates, closure and ties, supported combinations, calendar-residual baseline, missing counts and rounding. Bishoy and Joyce use these exact edges for slices and display. One reproducible analytical entry and its source. **Verify:** Regenerate tables, verify existing profile medians against reported rounding.

**PROFILE** · `v2/analytics/profiles.csv` · Git

period,season,day_type,weekday,hour_bin,measure,stat,value?,n_hours,n_days,unit. measure ∈ hourly_panel_energy,evening_minus_overnight. hour_bin=all for a daily contrast. Support is contributing hours and distinct days. Key period,season,day_type,weekday,hour_bin,measure,stat. **Verify:** Median and interquartile profile by hour and day type; sum hourly means only for complete days. Match one filtered cell to the eligible hourly input and report counts.

**DAYS** · `v2/analytics/days.parquet` · Git

date:date,daily_panel_sum?:f64,peak_hour?:i8,peak_level?:f64,evening_mean?:f64,offpeak_mean?:f64,n_hours:i16; types and enumerations in analytical conventions. One row per date. **Verify:** 24 defined hours for daily sum/peak; earliest hour on equal maxima.

**COVER** · `v2/analytics/coverage.csv` · Git

period,count_band,stat,value?,n_hours,n_days,unit; types and enumerations in analytical conventions. One row per period,count_band,stat. **Verify:** Median homes reporting/complete; pooled coverage = 100 × sum observed / sum expected (positive denominator). Match one filtered cell to the eligible hourly input and report counts.

**BINS** · `v2/analytics/weather_bins.csv` · Git

period,season,day_type,time_band,hour_bin,field,bin,adjustment,stat,value?,n_hours,n_days,n_missing:i64,unit. adjustment ∈ raw,calendar_residual. Other types per analytical conventions. Key period,season,day_type,time_band,hour_bin,field,bin,adjustment,stat. One observed-y or residual summary at exactly that grain. **Verify:** Both adjustments can coexist with distinct keys. For temperature verify a raw cell and its adjusted counterpart. Report actual support; missing rain is a separate missing bin. Match one filtered cell to the eligible hourly input and report counts.

**ASSOC** · `v2/analytics/weather_assoc.csv` · Git

period,season,day_type,time_band,hour_bin,field,adjustment,stat,value?,n_hours,n_days,n_missing:i64,unit. Same dimensions as BINS, without bin. stat=spearman and unit=dimensionless. Key period,season,day_type,time_band,hour_bin,field,adjustment,stat. **Verify:** Spearman on pairwise-valid rows; constant or insufficient support yields null. Match one filtered cell to the eligible hourly input and report counts.

**RECUR** · `v2/analytics/recurrence.csv` · Git

period,season,day_type,lag_hours:i16,measure,stat,value?,n_hours,n_days,unit. lag_hours ∈ 24,168. measure ∈ level_pair,lag_difference; level_pair uses stat=pearson, unit=dimensionless; lag_difference uses median,q25,q75, unit=kWh/complete-home-hour. Key period,season,day_type,lag_hours,measure,stat. **Verify:** Matched exact 24/168-hour timestamp pairs; exclude undefined differences. Match one filtered cell to the eligible hourly input and report counts.

**FEATURE** · `v2/data/derived/model_rows.parquet` · GitHub or authorized private transfer

origin:rt,target_ts:rt,h:i8,phase:str,fold_id:str,y_true?:f64,weather_available:bool, plus exact candidate columns in feature table as f64? except is_weekend (0/1). Units per dictionary. Never expose target/phase as predictors. For a fixed candidate table keep forecast-day features labelled by O even when used later for training. Use phase=train,fold_id=none for initial fitting-only rows; an earlier CV/validation row can enter a later fit through the date predicate t<fit_cutoff. Never filter later fits to rows labelled train alone. Omit out-of-window partial days from modeled score spines while preserving BASE. One origin,h; phase=train,cv,validation,test (CV row may be historical fit data for a later fold). **Verify:** Timestamp key arithmetic and perturbation tests; warm-up and undefined targets retained with flags/eligibility.

**DICT** · `v2/features/dictionary.csv` · Git

feature:str,source:str,formula:str,unit:str,dtype:str,latest_allowed:str,missing_rule:str,model_candidates:JSON string array. One row per candidate. **Verify:** Every candidate has an implementable formula and as-of rule.

**AVAIL** · `v2/features/availability.csv` · Git

origin:rt,feature_group:str,latest_source_time?:rt,latest_source_utc?:utc,available_utc?:utc,known_at_issue:bool,n_valid_bins?:i16,evidence:str. Groups calendar, lag, history, interaction, weather. latest_source_time is the latest recorded source interval START across h=1…24; test each energy interval END ≤ O. known_at_issue applies to all required inputs in that group for this origin. For an incomplete lag group keep available individual cells and their nulls; DICT and per-row masks resolve exact h. Add cutoff_utc?:utc used for weather eligibility. Log future-safe missingness, not a fabricated receipt. Key origin,feature_group. Both clock types distinguished. **Verify:** Forbidden weather stays false. Deterministic calendar may have null measurement timestamps. For weather report the latest admissible receipt and bin count; if blocked leave measurement fields null and state why.

**ORIG** · `v2/data/derived/origins.csv` · Git

origin:rt,phase:str,fold_id:str,eligible:bool,reason:str. Exactly one row per scheduled midnight in the five CV windows, validation and test. Outside CV use none. eligible=true only for a complete measured 24h label vector and calculable benchmark inputs on the fixed common design; missing forecast from a model can never change this flag. Log the terminal partial day outside score windows in PREP. Scoring key is phase,fold_id,origin,h after expansion. Unique origin in disjoint score windows. Keep eligible=false with reason for an actual source issue; disclose any resulting deviation from planned support. **Verify:** Five sets of 30 CV days; 62 validation and 180 test if documented input matches. Expand to 24 keys per eligible day. Count source exclusions once for all methods. Never use one method’s missing forecast as a reason to change the spine.

**SCREEN** · `v2/features/screening.csv` · Git

fold_id:str,feature:str,n_fit:i64,missing_n:i64,constant:bool,redundant_with?:str,proposed_action:str {retain,flag,exclude},reason:str. Key fold_id,feature, computed inside fold training. **Verify:** No test statistics influence recommendations. Model owners record final decision.

**statSRC** · `v2/statistical/README.md` · Git source

Entrypoint, dependency pins/lock reference, commands for development runs, complete final replay and cold reload; required feature groups for Youssef; committed implementation and tests in this directory. Document early synthetic examples destined for Joyce and committed source/test entry points. The adjacent features.csv contains staged feature requests for Youssef. One entry document with its independently implemented source. **Verify:** Peer can run a fixture and map a real origin to 24 points.

**statP** · `v2/out/stat/predictions.parquet` · Git

PRED. One forecast per full forecast key; development rows first, frozen final rows after A4 approval. **Verify:** Complete keyed ledger for owned methods, aligned labels, finite points; development rows handed over before final stage.

**statF** · `v2/out/stat/fits.csv` · Git

method_id,config_id,fit_id,phase,fold_id,train_start:rt,train_end:rt,n_train:i64,params:JSON object,warnings:JSON string array,converged?:bool,eligible:bool,elapsed_s:f64,reason:str. Set convergence null for algorithms without an optimizer convergence flag; eligible/finite checks remain required. Use measured elapsed seconds for each attempt, zero only if truly measured. Fit ID distinguishes attempts. Key method_id,config_id,fit_id,phase,fold_id. **Verify:** Record failed fits and explain failure; all scored fits resolve.

**statM** · `v2/out/stat/metrics.csv` · Git

method_id,config_id,phase,fold_id,role,n_origins:i64,n_hours:i64,mae:f64,rmse:f64,bias:f64,r2?:f64. Key method_id,config_id,phase,fold_id,role. **Verify:** Recompute from PRED; r2 null only when undefined.

**statS** · `v2/out/stat/features.csv` · Git

method_id,config_id,stage,group,ordered_features:JSON string array,chosen?:bool,evidence_window?:str,reason:str. stage=request or selected. At request use config_id=request_v1, null chosen/evidence_window and a named candidate group. At selection use the actual config ID, decision, development interval and reason. Univariate ARIMA uses group=target_history with an empty exogenous array. SARIMAX lists actual ordered exogenous inputs. Key method_id,config_id,stage,group. **Verify:** Youssef maps exogenous requests to DICT. ARIMA has an empty exogenous array; SARIMAX selected ordered regressors match the fitted design and transform for the stated configuration.

**statL** · `v2/out/stat/local_xai.parquet` · GitHub or authorized private transfer

LOCAL. Key full forecast key plus component. **Verify:** Every released finalist/hour reconciles; base constant across components.

**statG** · `v2/out/stat/global_xai.csv` · Git

GLOBAL, including day_type and h_or_all. Use matching phase/fit; no pooling of coefficients across incompatible fits. Unique method_id,config_id,fit_id,phase,fold_id,group,stat,h_or_all,day_type. One statistic for the exact group and scope. **Verify:** Check support, units, baseline and matching fit; show interpretation by model.

**statQ** · `v2/out/stat/verification.md` · Git

Markdown: exact version and commands, inputs, test dates, all-24h cold reload max errors, future-mutation test, XAI tests, feature-order check, failures and limitations. Name the exact fit bundle/release and three O values. For each origin record recomputed max absolute point and XAI discrepancies, 24/24 coverage and issue-time input cutoff. Correct failures before releasing that model. One evidence report per producer, updated after final. **Verify:** Three distinct real final origins (early/middle/late) pass every horizon with model tolerance.

**mlSRC** · `v2/ml/README.md` · Git source

Entrypoint, dependency pins/lock reference, commands for development runs, complete final replay and cold reload; required feature groups for Youssef; committed implementation and tests in this directory. Document early synthetic examples destined for Joyce and committed source/test entry points. The adjacent features.csv contains staged feature requests for Youssef. One entry document with its independently implemented source. **Verify:** Peer can run a fixture and map a real origin to 24 points.

**mlP** · `v2/out/ml/predictions.parquet` · Git

PRED. One forecast per full forecast key; development rows first, frozen final rows after A4 approval. **Verify:** Complete keyed ledger for owned methods, aligned labels, finite points; development rows handed over before final stage.

**mlF** · `v2/out/ml/fits.csv` · Git

method_id,config_id,fit_id,phase,fold_id,train_start:rt,train_end:rt,n_train:i64,params:JSON object,warnings:JSON string array,converged?:bool,eligible:bool,elapsed_s:f64,reason:str. Set convergence null for algorithms without an optimizer convergence flag; eligible/finite checks remain required. Use measured elapsed seconds for each attempt, zero only if truly measured. Fit ID distinguishes attempts. Key method_id,config_id,fit_id,phase,fold_id. **Verify:** Record failed fits and explain failure; all scored fits resolve.

**mlM** · `v2/out/ml/metrics.csv` · Git

method_id,config_id,phase,fold_id,role,n_origins:i64,n_hours:i64,mae:f64,rmse:f64,bias:f64,r2?:f64. Key method_id,config_id,phase,fold_id,role. **Verify:** Recompute from PRED; r2 null only when undefined.

**mlS** · `v2/out/ml/features.csv` · Git

method_id,config_id,stage,group,ordered_features:JSON string array,chosen?:bool,evidence_window?:str,reason:str. stage=request or selected. At request use config_id=request_v1, null chosen/evidence_window and a named candidate group. At selection use the actual config ID, decision, development interval and reason. Ridge/XGBoost list ordered raw inputs and group mapping; the fitted transformed order, derived indicators and train centering belong to the corresponding saved fit. Key method_id,config_id,stage,group. **Verify:** Youssef can map every requested ML block to DICT or a documented blocked reason. For selected Ridge/XGBoost inputs verify the stored feature groups and ordered raw columns against that exact configuration, and the transformed order against its saved fit.

**mlL** · `v2/out/ml/local_xai.parquet` · GitHub or authorized private transfer

LOCAL. Key full forecast key plus component. **Verify:** Every released finalist/hour reconciles; base constant across components.

**mlG** · `v2/out/ml/global_xai.csv` · Git

GLOBAL, including day_type and h_or_all. Use matching phase/fit; no pooling of coefficients across incompatible fits. Unique method_id,config_id,fit_id,phase,fold_id,group,stat,h_or_all,day_type. One statistic for the exact group and scope. **Verify:** Check support, units, baseline and matching fit; show interpretation by model.

**mlQ** · `v2/out/ml/verification.md` · Git

Markdown: exact version and commands, inputs, test dates, all-24h cold reload max errors, future-mutation test, XAI tests, feature-order check, failures and limitations. Name the exact fit bundle/release and three O values. For each origin record recomputed max absolute point and XAI discrepancies, 24/24 coverage and issue-time input cutoff. Correct failures before releasing that model. One evidence report per producer, updated after final. **Verify:** Three distinct real final origins (early/middle/late) pass every horizon with model tolerance.

**arimaPK** · `v2/models/arima/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**arimaMD** · `v2/models/arima/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**sarimaxPK** · `v2/models/sarimax/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**sarimaxMD** · `v2/models/sarimax/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**ridgePK** · `v2/models/ridge/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**ridgeMD** · `v2/models/ridge/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**xgboostPK** · `v2/models/xgboost/bundle.zip` · GitHub or authorized private transfer

Archive of trusted model-native state, fitted preprocessing, feature order, state/history cutoff and minimal replay dependencies, as enumerated in metadata. Internal format selected by owner. Supply everything needed for a fresh-process invocation: serialized fitted estimator and transforms, ordered raw/transformed features, training references for XAI, parameters, dependency pins and versioned history sources. For statistical replay include end-August filtered state/initialization and exog history or an equivalent deterministic fixed-parameter replay from the pinned prefix. For ML include required lag warm-up and feature-building rules or exact versioned external dependency references. Retain the issue-time design, with missing flags and availability, needed for intervening state updates. Do not serialize future test state as the start state. One bundle per frozen finalist for this release. **Verify:** Cold load without training and reproduce the published 24h vectors.

**xgboostMD** · `v2/models/xgboost/metadata.json` · Git

method_id,config_id,fit_id,train_start,train_end,clock,unit,ordered_features:string[],bundle_members:string[],environment:object,history_and_state:str,preprocessing:str,missing_policy:str,reload_command:str,atol:f64. Add history_assets:array of {output_id,release,restore_path}, fit_id alias resolution, feature_dtypes:object, transformed_order:string[], reference_values:object, state_cutoff:rt, dependency_pins:object. Record tree iteration range where applicable. If a column is missing, reject it or apply only the policy learned by that fit. One JSON object, matches the final fit. **Verify:** Verify all members exist, pin versions; pretest state never contains future test observations. On cold reload check fit ID, units, the exact issue cutoffs and original-scale prediction parity without any fit operation.

**BEN** · `v2/out/benchmarks/predictions.parquet` · Git

PRED. Three method IDs yesterday, weekly, four_week. Constant config_id=rule_v1, fit_id=no_fit, role=benchmark. Full forecast key; no fitted weights. **Verify:** Three rows per O/h across methods; test 24/168/672 lookups including h=24.

**SEL** · `v2/comparison/selection.json` · Git

version:str,decision_date:date,finalists:object keyed by four method IDs each with config_id,features and CV/validation scores, best_trained:str, best_benchmark:str, rule:str, approved_by:str, exposure:str, role_aliases:array of {method_id,config_id,phase,canonical_role,also_represents:string[]}. Include locked_controls by family, chosen_cv and validation metric/support per config, and status=proposed or frozen. Bishoy owns the bytes; Ahmed approves the frozen content and records its commit in REVIEW before final scoring. No final ranking or final fit IDs need to exist when SEL is frozen. One pre-final decision approved by Ahmed. **Verify:** Agree with validation scores; record freeze before opening final V2 results. Keep frozen configuration bytes immutable following approval; identify the signoff and final-fit linkage in REVIEW and model metadata.

**SCO** · `v2/comparison/scores.csv` · Git

phase,fold_id,method_id,config_id,role,ref_id,slice,slice_value,metric,value?:f64,n_days:i64,n_hours:i64,interval_low?:f64,interval_high?:f64,unit:str. For pooled CV only, fold_id=all (never in PRED); include fold scores F1…F5. Use slice=all,slice_value=all for the primary seven-day contrast; the 14-day sensitivity is a separately labeled number in FIND. Store the absolute hour difference between predicted and actual daily peak for peak_hour_abs_error, unit hours. Key phase,fold_id,method_id,config_id,role,ref_id,slice,slice_value,metric. **Verify:** Recompute paired forecasts; intervals only for declared contrast; never average subgroup medians.

**CAS** · `v2/comparison/cases.csv` · Git

date:date,method_id,ref_id,phase,reason,day_mae:f64,ref_mae:f64,n_hours:i16. reason in typical,high_error,trained_win,benchmark_win,low_error. Key phase,method_id,ref_id,reason. Ties earliest date. **Verify:** Select the closest daily MAE to the median, P90 and P10 for typical/high_error/low_error, and largest trained win/loss if present. Use linear quantiles, deterministic earliest-date ties, 24 issued keys and frozen trained/benchmark IDs. Document an absent win category in FIND; a single date may serve multiple reasons.

**FIND** · `v2/docs/findings.md` · Git

Development choices, matched seven-method rankings, defaults vs tuned, paired differences and uncertainties, support, peak/coverage/horizon errors, case rules, exposure, feature/model limitations. One evidence narrative linked to SCO/CAS. **Verify:** Every reported number traceable to score and support; separate selected trained and leading benchmark.

**FIX** · `v2/web/fixtures/product.json` · Git

synthetic:true, meta:object, analytics:array, predictions:array(PRED), local_xai:array(LOCAL), global_xai:array(GLOBAL), scores:array, cases:array. Include reveal states and missing case. Include the Y1, N1 and B1 contributions at J1. Fixture test keys intentionally match within a scenario; synthetic=true is enforced at loader/package level. Final releases reject fixture and mixed-release inputs. Small contract-shaped fixture; never used as release data. **Verify:** One sample per trained explanation type, all five weather fields, consistent values and keys. Only defined preview methods/hours are exposed; labels/fixture flags survive transport.

**API** · `v2/web/backend/interface.md` · Git source

Operation, parameters, response fields/types, filters, error mapping, reveal policy, example per operation. Commit working backend source and its chosen dependency lock within web/backend/. One documented public interface; actual route names documented here. **Verify:** Source builds; contract and error-case tests pass for fixture then authentic data.

**UI** · `v2/web/frontend/README.md` · Git source

React source, versioned dependency specification/lock, start/build commands and five working sections; paths for entry point and UI tests. Includes J4,J5,J8 changes. One runnable frontend with its source. **Verify:** Routes, interactions, XAI, export and accessibility pass against backend.

**SERV** · `v2/release/serving.zip` · GitHub or authorized private transfer

Portable archive with manifest.json (release:str,synthetic:false,clock:str,unit:str,methods:string[],origin_min:rt,origin_max:rt,files:string[]) and chosen real serving tables or data import projection. Secrets excluded. Required logical content is historical profile and hourly views, six analytical datasets or equivalent projections, supported origins, all four finalist and three benchmark curves, both XAI scopes, score/case/selection rows, source metadata and evidence links. Include inputs needed for seven-day historical context and revealed outcome overlays. Derivations must reproduce original keys, counts and units. One reproducible release input independent of internal storage choice. **Verify:** Load real outputs and reconcile one plot, score and explanation per model; no fixture records.

**WEBQA** · `v2/web/verification.md` · Git

Test commands/results, build/version, real forecast keys and reconciled values, mobile and keyboard journeys, valid empty/errors, reveal tests and filtered export round trip. One verification report. **Verify:** All required journeys and output checks pass on authentic data.

**RUN** · `v2/web/RUN.md` · Git

Clean setup, versions/lockfile paths, retrieval and restore, build/run steps, health check, exposure/limits, deployment or tested local launch, rollback. One reproducible runbook. **Verify:** Independent launch from clean checkout and matching data succeeds.

**DEMO** · `v2/release/demo.mp4` · Optional · GitHub or authorized private transfer

Optional MP4 of the working product showing authentic analytics, a complete forecast, XAI, comparison, Methods, attribution and test exposure. **Verify if supplied:** Play the recording and reproduce the shown steps in the released product. J7 and A6 can pass without a recording.

**EXPORT** · `v2/web/export.md` · Git

CSV download specification for the filtered comparison table; header and row content exactly SCO with same filters and displayed precision policy. UTF-8 with header, original numeric precision, no synthetic rows. One row per filtered SCO key; empty allowed with header. **Verify:** Exported keys and unrounded numbers equal the filtered API response end to end.

**WXRAW** · `v2/data/raw_weather/source_extract.zip` · GitHub or authorized private transfer

ZIP containing source.json (unmodified historic provider response for the specified single request; if retrieved in contiguous pieces use source/0001.json etc), plus manifest.json with source_url, query parameters, retrieval_utc, grid coordinates/elevation, coverage, units, provider/version, member names and attribution. If predictive weather is admitted, include the exact as-issued input records and supporting release/receipt evidence in the same archive. One archive per release, restored read-only. Preserve original values and missingness before any clock or unit conversion. **Verify:** A recipient opens the actual source bytes, checks manifest/member coverage and reconstructs an instant and preceding-hour precipitation without relying on a fresh API call.

<a id="part-11"></a>


## Submission, launch and portfolio

| Mandatory submission | Evidence and owner | Acceptance |
| --- | --- | --- |
| Organized source, reproducible environment and instructions | HOME/ASSETS (Ahmed); PREP/EDA (Youssef), statSRC/mlSRC and metadata (modelers), UI/API/RUN (Joyce). | Clean checkout; sources, environments and exact commands resolve. |
| Objectives, business problem and original data | HOME, LEGACY, WEATHER, EDA; Ahmed and Youssef. | Unit, trial panel, sources, time coverage, quality decisions and physical-clock limits visible. |
| Advanced EDA, feature engineering and selection | PROFILE/DAYS/COVER/BINS/ASSOC/RECUR, DICT/SCREEN/AVAIL; Youssef; model-specific decisions Noura/Bishoy. | Support, warm-up and leakage tests traceable to original rows. |
| Training, defaults vs tuned, four trained and three benchmarks | Producer fits/metrics/PRED, BEN, SEL, SCO; Noura and Bishoy. | All methods on equal eligible keys, exposed test labeled, uncertainty and errors reported. |
| Global/local explainability, reliability, cases | statL/G and mlL/G, CAS/FIND, statQ/mlQ; Noura and Bishoy. | All four have faithful explanations with model-specific references; model reloads and scores reproduce. |
| Saved trained model + fitted preprocessing | Four fitted bundles and four committed JSON metadata files; Noura/Bishoy. | Fresh process, no retraining, 3 × 24 per model pass tolerance. |
| Real React + backend, website integration and deployment | UI/API/SERV/EXPORT/WEBQA/RUN; Joyce. | Five sections, accessible interactions, working CSV export and verified launch. |
| Written documentation and final scientific review | Six guides, HOME, producer entry docs, REVIEW; Ahmed and all producers. | Evidence accessible, authors credited, limitations recorded; Ahmed accepts release. |


Use **Hindcast London — From 168 Million Smart Meter Readings to an Explainable Energy Intelligence Platform** once the working product is demonstrable. The 167,932,474 count is source half-hour rows; the canonical hourly model input has 19,864 rows. A README or LinkedIn demo can follow: trial population and scale → one measured weather/coverage association → one actual historical day forecast and local explanation → matched model results → working application and reproducibility links. Record contributors’ real work, error exposure and limitations alongside the figures. Never imply present-day forecasts, measured commercial savings or guaranteed superiority. Capture screenshots from the released application.

- [ ] The required E: assets, published commit and version-sensitive dependencies are recorded.
- [ ] Five branches/roles and authenticated artifact access confirmed; Ahmed alone merges accepted PRs to main.
- [ ] Leakage, selection freeze, equal keys, XAI and cold-reload evidence reviewed.
- [ ] Serving figures match originals; owners correct their own defects; all required submission items accessible.
