[Hindcast London](../../README.md) / Documentation

# Explore Hindcast London

Start with a [two-hour campaign decision](planner.md), then follow its forecast back to the trial data. To use the deployed product directly, open [Campaign Planner](https://london-energy-forecasting.duckdns.org/) or [Advanced Mode](https://london-energy-forecasting.duckdns.org/advanced).

| I want to understand… | Start here | Check the evidence |
| --- | --- | --- |
| How providers choose campaign hours | [Product walkthrough](planner.md) | [Five timing strategies and metric definitions](planner.md#compare-strategies) |
| How millions of readings become hourly targets | [Data engineering pipeline](data-pipeline.md) | [Validation checks](../data_prep/README.md) · [Coverage tables](../analytics/coverage.csv) |
| What was knowable at midnight | [Forecasting pipeline](forecasting.md) | [Feature dictionary](../features/dictionary.csv) · [Availability](../features/availability.csv) |
| How a forecast became a recommendation | [Local and global explanations](forecasting.md#explaining-a-forecast) | [Hourly contributions](../out/ml/local_xai.parquet) · [A worked example](application.md#trace-one-prediction) |
| How the models were compared | [Selection and results](forecasting.md#selection-before-replay) | [Protocol](../config/protocol.json) · [Frozen selection](../comparison/selection.json) · [Findings](findings.md) |
| How the product runs | [Architecture and API](application.md) | [Release manifest](consumer_artifact_manifest.json) · [Tests and deployment](application.md#testing-and-deployment-evidence) |

## Root navigation

The root folders below are reading guides. Each opens with a link to the corresponding working directory under `v2/`. Use the `v2/` paths for commands, release inputs and deployment. The original `scripts/`, `gold/`, `notebooks/`, `Task 1/` and `Task 2/` folders still hold project files directly.

| Explore | Guides at the repository root |
| --- | --- |
| Data engineering | [data/](../../data/README.md) · [data_prep/](../../data_prep/README.md) · [analytics/](../../analytics/README.md) · [features/](../../features/README.md) |
| AI engineering | [config/](../../config/README.md) · [statistical/](../../statistical/README.md) · [ml/](../../ml/README.md) · [models/](../../models/README.md) |
| Results | [out/](../../out/README.md) · [comparison/](../../comparison/README.md) |
| Production engineering | [web/](../../web/README.md) · [API and deployment evidence](application.md#testing-and-deployment-evidence) |
| Product and history | [docs/](../../docs/README.md) · [legacy/](../../legacy/README.md) |

## Technology and repository map

Paths below follow the existing checkout. Python produces the analytical release. The web runtime consumes the saved files.

| Area | Paths and purpose |
| --- | --- |
| Ingestion and aggregation | [scripts/](../../scripts/) and [gold/](../../gold/) contain the raw-to-hourly workflow and outputs. [Python dependencies](../../requirements.txt) include PySpark. |
| Earlier analysis | [Task 1/](../../Task%201/), [notebooks/](../../notebooks/) and [Task 2/](../../Task%202/) preserve earlier EDA, feature work and splits. The canonical hourly file in Task 2 remains a current input. |
| Data preparation and storage | [v2/data_prep/](../data_prep/), [data/](../data/), [analytics/](../analytics/) and [features/](../features/) use pandas, NumPy and PyArrow. Parquet holds hourly tables, CSV holds tabular diagnostics, and JSON records metadata. |
| Experiments | [statistical/](../statistical/) and [ml/](../ml/) contain eight Jupyter notebooks, Python pipelines and pytest checks. The fitted methods use statsmodels, scikit-learn and XGBoost. |
| Release evidence | [models/](../models/) stores four bundles. [out/](../out/) contains prediction and explanation records. [comparison/](../comparison/) holds scores, cases and frozen selection. |
| API | [web/backend/](../web/backend/) uses TypeScript, Node.js, Express and hyparquet for read-only serving. [Release tests](../web/backend/tests/release.test.ts) cover artifact integration. |
| Interface and charts | [web/frontend/](../web/frontend/) uses React, React Router, TypeScript, SVG charts and Vite. [Browser tests](../web/frontend/tests/) accompany the interface. |
| Presentation | [Documentation images](assets/) are independent of the application's [UI assets](../web/UI_Assets/). |

## Original records

Use the [consumer manifest](consumer_artifact_manifest.json) for the release inputs and the [operations guide](operation_guide.md) for reproduction boundaries. The [weather record](weather.md), [release decisions](scientific_release_decisions.md), [acceptance log](acceptance.md) and [scientific findings](findings.md) retain the assumptions and qualifications behind the numbers.

The [team guides](guides/), [earlier product specifications](product/README.md), [asset inventory](assets.md) and [legacy notes](../legacy/README.md) document earlier stages. Some describe proposed routes, previous interfaces or approvals as of their writing. For today's planner, use the [walkthrough](planner.md) and [application guide](application.md).
