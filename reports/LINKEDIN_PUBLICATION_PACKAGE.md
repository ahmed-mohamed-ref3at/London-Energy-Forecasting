# LinkedIn Publication Package — Hindcast London

**Target Profile:** `https://www.linkedin.com/in/ahmedmohamedrefaat1/`
**Status:** Ready to copy and paste directly into LinkedIn. No remote changes made.

---

## 1. LinkedIn Project Entry

### Project Title
`Hindcast London — End-to-End Smart-Meter Energy Forecasting, Explainable AI & Campaign Planner`

### Project Link
`https://github.com/ahmedmohamedrefaat1/london-energy-forecasting` *(update if a different repo slug is chosen)*
Live Demo: `https://london-energy-forecasting.duckdns.org/`

### Project Description (Copy-Paste Ready)
Built collaboratively with Noura Maher Elamin, Joyce George, Bishoy Ashraf, and Youssef Wael Mahmoud, Hindcast London is an end-to-end energy forecasting, explainable AI (XAI), and historical demand-response simulation platform built on 167.9 million half-hourly smart-meter readings from 5,561 London households (Low Carbon London trial).

• Data Engineering: Engineered a 16-script PySpark Bronze-to-Silver-to-Gold pipeline with duplicate, DST/clock, and cohort-coverage audits, producing a 19,864-hour panel (`avg_kwh_per_complete_home`) that prevents household-attrition distortion.
• Leakage-Safe Forecasting & XAI: Enforced strict midnight-origin feature availability (excluding retrospective ERA5 weather from predictors) and benchmarked XGBoost, SARIMAX, Ridge, and ARIMA against three naive baselines across 5 expanding-window CV folds, 62 validation days, and a 180-day final replay (4,320 hours).
• Verified Results: XGBoost achieved the lowest overall MAE (0.016501 kWh/complete home-hour, 30.02% below Weekly Naive, winning 125/180 days), while Ridge and XGBoost each captured 179/180 daily peaks in 2-hour windows (and 148/180 and 145/180 in 1-hour windows vs. 57/180 for a fixed 18:00 schedule).
• Production Web Platform: Built a fail-closed TypeScript/Express API verifying 43 SHA-256 manifest-locked artifacts at startup (79/79 passing tests, up to 92% gzip payload reduction) serving a React 19 + Vite Campaign Planner and Advanced Mode with reconciled TreeSHAP local explanations and strict pre-reveal isolation.

### Recommended LinkedIn Skills
`Machine Learning` · `Time Series Forecasting` · `Data Engineering` · `PySpark` · `XGBoost` · `Explainable AI (XAI)` · `Python` · `TypeScript` · `React` · `Node.js` · `Express.js` · `REST APIs` · `Docker`

### Recommended Media to Attach (in Order)
1. `v2/docs/assets/which-two-hours.jpg` — Project cover banner
2. `v2/docs/assets/planner.webp` — Campaign Planner pre-reveal forecast & suggestion
3. `v2/docs/assets/reveal.webp` — Post-reveal actual vs. forecast overlay (100% coverage example)
4. `v2/docs/assets/models.webp` — 7-method MAE comparison chart
5. `v2/docs/assets/system.svg` — End-to-end system architecture diagram

---

## 2. LinkedIn Announcement Post (Copy-Paste Ready)

Which two hours should households shift electricity use away from?

When thousands of homes run flexible appliances at the same time, evening demand spikes—and the busiest hours shift across seasons and weekdays. Fixed peak schedules miss that movement.

Together with Noura Maher Elamin, Joyce George, Bishoy Ashraf, and Youssef Wael Mahmoud, we built **Hindcast London**, an end-to-end smart-meter forecasting, explainable AI, and historical campaign-planning platform built on **167.9 million half-hourly readings from 5,561 London households**.

**What we engineered:**
• **Data Pipeline (PySpark & Parquet):** Audited duplicates, daylight-saving clock behavior, and household completeness to produce a 19,864-hour panel measured per complete home-hour—avoiding panel-size distortion.
• **Leakage-Safe Modeling & XAI (Python):** Evaluated XGBoost, SARIMAX, Ridge, and ARIMA against three naive baselines under a strict midnight-origin protocol (5 expanding-window CV folds + 62-day validation + 180-day historical replay) with additive TreeSHAP and linear local explanations. ERA5 reanalysis weather was deliberately excluded from predictors because historical as-issued forecast timestamps were unavailable.
• **Production Serving & UI (TypeScript, Express, React 19, Docker):** Built a read-only API that verifies **43 SHA-256 manifest-locked release artifacts** at startup and enforces strict pre-reveal blindness so users plan a 1–4 hour window before revealing actual demand.

**Verified 180-day replay outcomes (4,320 hours):**
• **XGBoost** led overall curve accuracy with **0.016501 kWh/home-hr MAE** (**30.02% lower** than Weekly Naive, winning **125/180 days**).
• For 1-hour peak capture, **Ridge caught 148/180 peaks (82.2%)** and **XGBoost caught 145/180 (80.6%)**—compared to **57/180 (31.7%)** for a fixed 18:00 schedule and **4/180 (2.2%)** for a summer-tuned 20:00 schedule. At 2 hours, both models caught **179/180 peaks**.
• Verified with **79/79 automated backend tests** (including fail-closed tampering checks), **11/11 frontend unit tests**, and up to **92% API bandwidth reduction** via gzip compression.

**Key lesson:** Optimizing for the lowest hourly MAE does not always equal the highest single-hour peak capture—Ridge slightly edged out XGBoost on 1-hour peak hits even though XGBoost tracked the full daily curve more accurately. Designing evaluation around the real operational decision made that trade-off visible.

Try the live historical replay: https://london-energy-forecasting.duckdns.org/
Explore the code & engineering docs: https://github.com/ahmedmohamedrefaat1/london-energy-forecasting

#DataEngineering #MachineLearning #TimeSeries #ExplainableAI #EnergyAnalytics #PySpark #XGBoost #TypeScript #React
