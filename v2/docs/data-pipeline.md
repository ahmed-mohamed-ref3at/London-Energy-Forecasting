[Hindcast London](../../README.md) / [Documentation](README.md)

# From half-hour readings to an hourly panel

A household can join or leave the trial, or miss a reading. Summing every available meter would mix changes in consumption with changes in how many homes reported. Hindcast London instead forecasts **average electricity use per home with complete readings in that hour**.

![Bronze ingestion through Silver audits and hourly Gold. The canonical panel branches into weather-enriched analytics and midnight-safe forecasting inputs.](assets/data-pipeline.svg)

## Follow the change in granularity

| Stage | What a row represents | Scale |
| --- | --- | ---: |
| [Trial readings](https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d) | A half-hour meter reading from a participating household | 167,932,474 readings across 5,561 homes |
| [Canonical history](../../Task%202/eda_hourly_history.parquet) | One recorded hour across the panel, with energy and coverage fields | 19,864 hours, 19,863 non-null targets |
| [Model rows](../data/derived/model_rows.parquet) | One target hour relative to its midnight forecast origin | 607 days × 24 = 14,568 |
| [Eligible origins](../data/derived/origins.csv) | A midnight with a complete day for scoring | 392 days × 24 = 9,408 hours |
| [Final historical evaluation](findings.md) | A shared target hour in the last replay period | 180 days × 24 = 4,320 hours per method |

The [release metadata](../web/backend/FRONTEND_INTEGRATION_GUIDE.md) reports 167,811,461 valid readings after checks. The 215 days before cross-validation supply the initial fitting window. The 392 scoring days comprise 150 cross-validation days, 62 validation days and 180 final days. They are subsets of the modelling timeline. Comparing more methods adds predictions for the same observations.

## Trace the 16 processing scripts

The original [Python and PySpark workflow](../../scripts/) separates data-quality checks from aggregation. The raw source and intermediate processing environment are separate from the web release.

| Scripts | Processing and evidence | Why it matters |
| --- | --- | --- |
| 01–03 | [Audit source files](../../scripts/01_raw_data_audit.py), ingest Bronze and [validate ingestion](../../scripts/03_bronze_validation.py) | Establish the raw input before cleaning. |
| 04–08 | Prepare duplicate buckets, run [global duplicate](../../scripts/05_global_duplicate_audit.py) and [clock checks](../../scripts/06_global_dst_check.py), then build and validate Silver | A repeated household timestamp can change the energy sum. The recorded clock also needs explicit treatment around daylight-saving changes. |
| 09–11 | Profile [household coverage](../../scripts/09_household_coverage_profile.py) and gaps, then [freeze the training cohort](../../scripts/11_freeze_training_cohort.py) | Separate cohort decisions from the number of homes complete at a particular hour. |
| 12–16 | [Build hourly Gold](../../scripts/12_build_hourly_gold_fixed.py), validate aggregates, prepare and merge EDA fragments, then [audit forecast readiness](../../scripts/16_gold_forecasting_readiness_audit.py) | Establish hourly continuity, counts and a consistent target for downstream work. |

[Gold outputs](../../gold/) remain in their original location. The release manifest designates **`Task 2/eda_hourly_history.parquet`** as `BASE`. Use that exact path when following the V2 workflow.

## The denominator is part of the data

For an hour with complete homes, `avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete`. Both halves of the hour must be present for a complete home-hour. The number of eligible homes varies, so dividing every total by 5,561 would change the target.

The [canonical validation record](../data_prep/README.md) checks 18 columns, unique ordered timestamps, hourly continuity, nonnegative energy, complete versus reporting counts and agreement with the ratio above.

- The series runs from 23 November 2011 at 09:00 to 28 February 2014 at 00:00 on the recorded meter clock.
- The final timestamp has zero complete homes. Its target stays null. That row remains in the history and the partial day stays outside scoring.
- Earlier observations before July 2012 supply lag history. The fitted and scored rows start on 1 July 2012.

## Two uses of the same history

**Historical analytics.** The [preparation workflow](../data_prep/run_y1_y2_y3.py) joins the [archived ERA5 extract](../data/raw_weather/source_extract.zip) to the panel, retaining 19,864 rows in the [enriched table](../data/derived/energy_weather_hourly.parquet). The [analytics builder](../analytics/build_analytics.py) produces [coverage](../analytics/coverage.csv), [weather bins](../analytics/weather_bins.csv) and [associations](../analytics/weather_assoc.csv). Follow `/api/analytics` through the [query layer](../web/backend/src/analyticsQuery.ts) to the [charts](../web/frontend/src/components/eda/).

**Forecast inputs.** The [origin builder](../data_prep/build_features_and_origins.py) checks when each source value is available. The recorded timestamps are timezone-naive and labelled `assumed_gmt`. Physical UTC alignment is unverified. Realised weather is excluded from predictors under the [weather eligibility decision](weather.md). [Follow a midnight prediction →](forecasting.md)

## Reproducibility

For the web replay, use the [43 registered artifacts](consumer_artifact_manifest.json) directly. For data preparation, the [workflow guide](../data_prep/README.md) documents the base-only audit, offline weather join, analytics build and feature generation with [separate dependencies](../data_prep/requirements.txt). These operations can regenerate derived files. Keep an untouched release checkout for comparisons. The [asset inventory](assets.md) distinguishes shared files from locally retained reports.
