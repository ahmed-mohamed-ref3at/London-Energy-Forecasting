# Hindcast London · Smarter Energy Campaigns

[![Live Demo](https://img.shields.io/badge/Live_Demo-Campaign_Planner-0F766E?style=flat-square)](https://london-energy-forecasting.duckdns.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)](v2/web/backend/package.json)
[![React + TypeScript](https://img.shields.io/badge/React_19-TypeScript_5.8-61DAFB?style=flat-square&logo=react&logoColor=black)](v2/web/frontend/package.json)
[![Python + PySpark](https://img.shields.io/badge/Python-PySpark_%7C_XGBoost_%7C_statsmodels-3776AB?style=flat-square&logo=python&logoColor=white)](v2/docs/forecasting.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

**[Open Campaign Planner](https://london-energy-forecasting.duckdns.org/)** &nbsp; · &nbsp; **[Advanced Mode](https://london-energy-forecasting.duckdns.org/advanced)** &nbsp; · &nbsp; [Product Tour](v2/docs/planner.md) &nbsp; · &nbsp; [Engineering Guides](v2/docs/README.md) &nbsp; · &nbsp; [API Spec](v2/web/backend/openapi.yaml) &nbsp; · &nbsp; [Run Locally](#installation--setup)

> **Which two hours should households shift electricity use away from?**
> Hindcast London is an end-to-end energy forecasting, explainable AI (XAI), and historical demand-response simulation platform built on **167.9 million half-hourly smart-meter readings** from **5,561 London households**.

![Which two hours? Hindcast London Campaign Planner](v2/docs/assets/which-two-hours.jpg)

---

## Project Overview

Peak residential electricity demand strains distribution networks when thousands of households run flexible appliances simultaneously. Fixed peak schedules struggle as evening peak hours shift across seasons and weekdays.

**Hindcast London** solves this as a transparent, leakage-free **midnight 24-hour-ahead forecasting and campaign timing replay**:
1. **Data Engineering (PySpark & Pandas):** Transforms 167,932,474 raw half-hourly readings (Low Carbon London trial) into a validated 19,864-hour panel (`avg_kwh_per_complete_home`) with duplicate, DST/clock, and cohort-coverage audits.
2. **Leakage-Safe Forecasting & XAI (Python):** Evaluates four fitted model families (**XGBoost**, **SARIMAX**, **Ridge**, **ARIMA**) against three deterministic baselines (**Weekly Naive**, **Yesterday Naive**, **Four-Week Mean**) across 5 expanding-window CV folds, a 62-day validation split, and a 180-day final historical replay (4,320 hours) with reconciled local **TreeSHAP** and linear explanations.
3. **Production Serving API (Node.js + Express + TypeScript):** Verifies **43 SHA-256 manifest-locked release artifacts** at startup (failing closed on any integrity violation), enforces strict pre-reveal blindness, and serves 16 read-only REST endpoints with gzip compression and strict security headers.
4. **Interactive Web Platform (React 19 + TypeScript + Vite):** Delivers **Campaign Planner** (Standard Mode) for human-in-the-loop window selection, post-reveal verification, and 5-strategy comparison, plus **Advanced Mode** (Forecast Lab, Historical Analytics, Model Performance, XAI Inspector, and Governance).

---

## One Day in Campaign Planner

On **10 February 2014**, the midnight XGBoost forecast pointed to **19:00–21:00** because those two consecutive hours carried the largest combined predicted demand. Yesterday's consumption had the largest positive local TreeSHAP contribution to that window.

![Campaign Planner with the two-hour suggestion, forecast curve and a user-selected Incentive campaign before reveal](v2/docs/assets/planner.webp)

Choose **Awareness**, **Incentive**, or **No Campaign**, accept or adjust the suggested 1–4 hour window, and click **Reveal actual demand** to overlay realized London smart-meter readings against the midnight forecast.

![After reveal the chart overlays actual and forecast consumption. The selected hours caught the peak and achieved 100% coverage.](v2/docs/assets/reveal.webp)

*Try the featured day live: [10 February 2014 in Campaign Planner](https://london-energy-forecasting.duckdns.org/?day=2014-02-10).*

---

## Verified Results & Evaluation

All seven forecasting methods and five campaign timing strategies are evaluated on the exact same **180-day final historical replay** (`2013-09-01` through `2014-02-27`, **4,320 hours**).

### Forecast Accuracy (4,320 Hours)

| Method | Family | MAE (kWh/home-hr) | RMSE (kWh/home-hr) | MAE Skill vs. Weekly Naive |
| :--- | :--- | ---: | ---: | ---: |
| **XGBoost** *(Selected Leader)* | Gradient Boosted Trees | **0.016501** | **0.024626** | **+30.02%** |
| **SARIMAX** | Seasonal State-Space | 0.018827 | 0.028612 | +20.16% |
| **Ridge Regression** | Regularized Linear | 0.019305 | 0.027804 | +18.13% |
| **Weekly Naive** *(Benchmark Leader)* | Same hour 7 days prior | 0.023580 | 0.035091 | 0.00% |
| **Yesterday Naive** | Same hour 24 hours prior | 0.024478 | 0.039530 | −3.81% |
| **Four-Week Mean** | Mean of 4 prior weeks | 0.027476 | 0.039463 | −16.52% |
| **ARIMA** | Univariate ARIMA(1,0,1) | 0.116570 | 0.149529 | −394.35% |

- **Daily win rate:** XGBoost beat Weekly Naive on daily MAE on **125 of 180 days**.
- **Model selection discipline:** SARIMAX achieved marginally lower validation MAE (`0.009783` vs. `0.009837`), within the frozen protocol's 1% tolerance; XGBoost won the pre-registered CV tie-break (`0.021154` vs. `0.022093` mean fold MAE) prior to final test replay.

![Model Performance with all seven MAE bars on a shared scale](v2/docs/assets/models.webp)

### Campaign Peak Capture (180 Days, 1-Hour & 2-Hour Windows)

| Timing Strategy | 1-Hr Peaks Captured | 1-Hr Capture Rate | 1-Hr Mean Demand Coverage | 2-Hr Peaks Captured |
| :--- | ---: | ---: | ---: | ---: |
| **Ridge Forecast** | **148 / 180** | **82.2%** | **99.7%** | **179 / 180** |
| **XGBoost Forecast** | 145 / 180 | 80.6% | 99.6% | **179 / 180** |
| **Same Day Last Week** | 144 / 180 | 80.0% | 99.4% | — |
| **Fixed at 18:00** | 57 / 180 | 31.7% | 97.2% | 175 / 180 |
| **Fixed at 20:00** *(Summer Val. Winner)* | 4 / 180 | 2.2% | 94.0% | — |

![One-hour comparison with all five strategies and their peak counts](v2/docs/assets/strategies.webp)

> **Key insight:** Ridge captured the single peak hour slightly more often (**148/180** vs. **145/180**), while XGBoost tracked the full 24-hour curve most accurately (**30.02%** MAE reduction). Both forecast-driven strategies overwhelmingly outperformed fixed-hour rules (**148/180** and **145/180** vs. **57/180** at 18:00 and **4/180** for the summer-selected 20:00 schedule).

---

## System Architecture

![Offline processing turns London meter readings into an hourly panel and forecast artifacts. Express serves the release to a React planner where a person chooses hours and reveals demand.](v2/docs/assets/system.svg)

### Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Data Engineering** | Python 3.12, PySpark 4.2, Pandas, NumPy, PyArrow (Parquet) |
| **Statistical & ML Modeling** | XGBoost (native TreeSHAP), scikit-learn (Ridge), statsmodels (ARIMA, SARIMAX) |
| **Backend Serving API** | Node.js 20+, TypeScript 5.8, Express 5.1, `hyparquet`, built-in `node:zlib` gzip, OpenAPI 3.1 |
| **Frontend Web Platform** | React 19, TypeScript 5.8, React Router 7, Vite 6, Lucide icons, custom SVG charts |
| **Containerization & QA** | Multi-stage Alpine Docker + Compose, Node test runner (`node --test`), `pytest` |

---

## Project Structure

```text
London-Energy-Forecasting/
├── README.md                          # Project overview and quick start
├── LICENSE                            # MIT license + third-party data attribution
├── requirements.txt                   # Root Python / PySpark dependencies
├── scripts/                           # 16 PySpark Bronze -> Silver -> Gold ETL & audit scripts
├── gold/                              # Gold hourly parquet outputs
├── Task 1/ & Task 2/                  # Early EDA and canonical BASE hourly panel
├── reports/                           # Audit, implementation, security, performance, test & delivery reports
└── v2/
    ├── config/protocol.json           # Frozen evaluation protocol & tolerances
    ├── data/ & data_prep/             # Weather join, midnight-safe feature & origin generation
    ├── analytics/                     # Precomputed EDA profiles, coverage, ACF, weather tables
    ├── features/                      # Feature dictionary, availability & fold screening
    ├── statistical/ & ml/             # 8 modeling notebooks, pipelines, contracts & pytest suites
    ├── models/                        # 4 persisted model bundles (ARIMA, SARIMAX, Ridge, XGBoost)
    ├── out/ & comparison/             # Predictions, local/global XAI, scores & frozen selection
    ├── docs/                          # Product tour, data/forecasting/app guides & 43-file manifest
    └── web/
        ├── start-local.js             # One-command loopback launcher (API + Vite)
        ├── backend/                   # Express 5 + TypeScript read-only API, OpenAPI 3.1, Docker
        └── frontend/                  # React 19 + TypeScript + Vite Campaign Planner & Advanced Mode
```

---

## Installation & Setup

### Prerequisites
- **Node.js 20+** and **npm** (the web app serves verified saved release artifacts directly—no Python training step is required to run locally).
- Complete repository checkout with the 43 manifest-tracked files intact at their original paths.

### Option 1: Two-Terminal Local Setup (Recommended)

**Terminal 1 — Build & start the release API (port 4000):**
```powershell
cd v2/web/backend
npm ci
npm run build
npm run start:release
```

**Terminal 2 — Start the React frontend (port 5173):**
```powershell
cd v2/web/frontend
npm ci
npm run dev
```

Verify API readiness at `http://localhost:4000/api/health`, then open **`http://localhost:5173`**.

### Option 2: Single-Command Local Launcher (Ports 4178 / 5178)

After installing dependencies and building the backend (`cd v2/web/backend && npm ci && npm run build`) and installing frontend dependencies (`cd v2/web/frontend && npm ci`):

```powershell
cd v2/web
npm run start:local
```

### Option 3: Docker Backend Deployment

```powershell
docker compose -f v2/web/backend/docker-compose.yml up --build
```

Copy `v2/web/backend/.env.example` or `v2/web/frontend/.env.example` to customize ports, CORS origins, or proxy targets.

---

## Testing & Verification

| Suite | Command | Verified Scope |
| :--- | :--- | :--- |
| **Backend API, Integrity & Security** | `cd v2/web/backend && npm test` | **79/79 passing** — SHA-256 manifest verification (43 artifacts), fail-closed tampering tests, reveal boundary isolation, XAI reconciliation, planner/strategy math, CORS & security headers |
| **Frontend Build & Typecheck** | `cd v2/web/frontend && npm run build` | Zero TypeScript errors; code-split Vite production bundle (`index.js` + lazy `Advanced.js`) |
| **Frontend Logic Unit Tests** | `cd v2/web/frontend && node --test tests/planner-logic.test.mjs tests/model-performance-scale.test.mjs` | **11/11 passing** — window optimization, end-exclusive boundaries, tie-breaking, Option C XAI aggregation, diverging chart scales |
| **Python Statistical & ML Suites** | `python -m pytest -v v2/statistical/tests v2/ml/tests` | Requires pinned Python environments in `v2/statistical/requirements.txt` and `v2/ml/requirements.txt` |

See [reports/TESTING_REPORT.md](reports/TESTING_REPORT.md) and [reports/PERFORMANCE_REPORT.md](reports/PERFORMANCE_REPORT.md) for full execution logs and benchmark results.

---

## Limitations & Scientific Disclosures

- **Historical replay only:** Simulates participating London trial homes; does not forecast the live grid, dispatch notifications, or measure behavioral elasticity/financial savings.
- **V1 test-period exposure:** The 180-day final test window (`2013-09-01` to `2014-02-27`) was previously examined during V1 exploration and is explicitly disclosed as a non-blind historical replay.
- **Weather exclusion from predictors:** ERA5 reanalysis lacks verified historical as-issued forecast timestamps; weather is strictly excluded from predictive features and used only in retrospective analytics and post-reveal context.
- **No UK bank-holiday indicator:** The frozen 15-feature calendar/lag/history specification does not encode UK public holidays (e.g., Boxing Day `2013-12-26` appears as the representative high-error case).

---

## Documentation & Reports

- **Product & Engineering Guides:** [Product Tour](v2/docs/planner.md) · [Data Pipeline](v2/docs/data-pipeline.md) · [Forecasting & XAI](v2/docs/forecasting.md) · [Application & API](v2/docs/application.md) · [Scientific Findings](v2/docs/findings.md)
- **Technical Audit & Delivery Reports:** [Project Audit](reports/PROJECT_AUDIT.md) · [Implementation Report](reports/IMPLEMENTATION_REPORT.md) · [Security Review](reports/SECURITY_REVIEW.md) · [Performance Report](reports/PERFORMANCE_REPORT.md) · [Testing Report](reports/TESTING_REPORT.md) · [Final Delivery Report](reports/FINAL_DELIVERY_REPORT.md)

---

## Contributors & Acknowledgments

### Project Contributors
- **Ahmed Mohamed Refaat** — [GitHub](https://github.com/ahmedmohamedrefaat1) · [LinkedIn](https://www.linkedin.com/in/ahmedmohamedrefaat1/)
- **Noura Maher Elamin**
- **Joyce George**
- **Bishoy Ashraf**
- **Youssef Wael Mahmoud**

### Data Sources & Credits
- **[Low Carbon London Smart-Meter Trial](https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d)** via London Datastore (UK Open Government Licence).
- **[Open-Meteo ERA5](v2/docs/weather.md)** derived from Copernicus Climate Change Service reanalysis ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), retrospective analytics only.
- [Visual Credits](v2/docs/planner.md#visual-credits) · [Methodology & Governance](https://london-energy-forecasting.duckdns.org/methods)
