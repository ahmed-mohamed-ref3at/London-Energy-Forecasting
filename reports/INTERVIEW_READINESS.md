# Technical Interview Readiness Guide — Hindcast London

This guide prepares **Ahmed Mohamed Refaat** to explain and defend every architectural, data-engineering, modeling, serving, and testing decision in **Hindcast London** with precision grounded strictly in the actual codebase.

---

## 1. Architecture & System Design

**Q1: Why does the web backend serve precomputed Parquet/CSV artifacts instead of running XGBoost or SARIMAX live on every HTTP request?**
> **Model Answer:** Forecasting in Hindcast London is a deterministic historical replay over 392 midnight origins (2013–2014). Separating offline Python training/evaluation from online Node.js serving gives us sub-15 ms p95 API latency, zero Python runtime dependency in the web container, and cryptographic reproducibility: at startup, `releaseLoader.ts` verifies the SHA-256 digests of all 43 artifacts in `v2/docs/consumer_artifact_manifest.json` and fails closed (HTTP `503`) if any file is tampered with or out of schema.

**Q2: How do you guarantee that the Campaign Planner cannot accidentally leak future actual demand before the user clicks "Reveal"?**
> **Model Answer:** Blindness is enforced at the API contract boundary, not merely hidden in CSS. `GET /api/planner/day` returns `revealed: false`, sets `X-Reveal-State: pre_reveal`, and only emits predicted demand (`points`), pre-origin 7-day history, 30-day prior daily peaks (`date < origin`), and blind-safe local XAI contributions. Realized demand (`y_true`) and errors are only returned when the client explicitly calls `/api/forecast?reveal=true`. Automated tests in `planner.test.ts` and `release.test.ts` assert that no future keys appear in pre-reveal payloads.

---

## 2. Data Engineering & Leakage Prevention

**Q3: Why is the target `avg_kwh_per_complete_home` rather than total kWh across all 5,561 households?**
> **Model Answer:** Households joined and left the Low Carbon London trial over time, and individual meters occasionally dropped half-hour readings. Summing total kWh would confound true consumption changes with panel-size fluctuations. Requiring both half-hour readings within an hour (`homes_complete`) and dividing `energy_kwh_complete_homes / homes_complete` keeps the target denominator consistent across all 19,863 valid hours.

**Q4: Why did you exclude weather features from the forecasting models when you have ERA5 weather data in the repository?**
> **Model Answer:** ERA5 is retrospective climate reanalysis, not archived historical weather forecasts with verified as-issued timestamps. Using realized weather for a midnight 24-hour-ahead forecast would introduce look-ahead leakage. Under our approved weather governance decision (`v2/docs/weather.md`), weather is strictly excluded from predictors (`v2/features/dictionary.csv` marks weather fields blocked) and used exclusively for retrospective EDA and post-reveal context.

**Q5: How does the 24-hour lag work at midnight without leaking intraday data?**
> **Model Answer:** At midnight origin `T` (`YYYY-MM-DDT00:00:00`), lead `h ∈ {1..24}` predicts target timestamp `T + (h - 1) hours`. For `h = 20` (19:00 on day `T`), the 24-hour lag looks up 19:00 on day `T - 1`, which is strictly `< T` and already observed at midnight. `v2/data_prep/build_features_and_origins.py` verifies source availability for every origin and lead.

---

## 3. Machine Learning, Model Selection & XAI

**Q6: SARIMAX had a lower validation MAE (`0.009783`) than XGBoost (`0.009837`). Why was XGBoost selected as the trained leader?**
> **Model Answer:** Our pre-registered protocol (`v2/config/protocol.json`) specifies a 1% validation tolerance tie-break to avoid overfitting selection to a single 62-day summer validation window. XGBoost was within 0.55% of SARIMAX on validation (`0.009837` vs `0.009783`), triggering the tie-break on expanding-window CV mean fold MAE, where XGBoost outperformed SARIMAX (`0.021154` vs `0.022093`). This selection was frozen in `v2/comparison/selection.json` before evaluating the 180-day test replay, where XGBoost went on to achieve the lowest test MAE (`0.016501` vs `0.018827`).

**Q7: Why did Ridge capture slightly more 1-hour peaks (`148/180`) than XGBoost (`145/180`) despite having a worse overall MAE (`0.019305` vs `0.016501`)?**
> **Model Answer:** MAE averages absolute error across all 24 hours of the day, whereas 1-hour peak capture only depends on whether the argmax hour matches the realized peak hour. Two models can differ in off-peak accuracy while having very close evening-peak ranking. Presenting both metrics highlights why operational KPIs should be evaluated alongside statistical error metrics.

**Q8: How do you ensure local explanations in the Campaign Planner are mathematically faithful and never hallucinated?**
> **Model Answer:** For each hour in the suggested window, `plannerService.ts` and `plan.ts` sum the exact TreeSHAP baseline (`base`) and signed feature-group contributions from `local_xai.parquet`, then verify additive reconciliation (`|base + sum(contributions) - y_pred| <= tolerance`). If reconciliation fails, the UI falls back cleanly to showing only the arithmetic window sum without inventing narrative drivers.

---

## 4. Backend, Performance, Security & Testing

**Q9: How does the backend protect against data corruption, path traversal, and large payload bottlenecks?**
> **Model Answer:** `releaseLoader.ts` validates all 43 artifact paths and SHA-256 digests before marking `/api/health` ready; negative fixture tests prove tampered files or path traversal return `503`. Express enforces strict CORS allowlisting, security headers (`nosniff`, `DENY`, `no-referrer`, `Permissions-Policy`), 16 KB body limits, URL length caps, and error-message redaction. For bandwidth efficiency, `sendEnvelope` applies built-in `node:zlib` gzip compression to JSON responses ≥ 10 KB, cutting `/api/analytics?view=profile` from 3.65 MB to 292 KB (−91.98%).

**Q10: What are the honest limitations of this project, and how would you evolve it for a live utility deployment?**
> **Model Answer:** Three honest limitations are explicitly disclosed: (1) the 180-day test window was previously examined in V1, so it is a historical replay rather than a truly unseen holdout; (2) no UK bank-holiday feature was included (e.g., Boxing Day `2013-12-26` is the representative high-error case); and (3) the replay does not model customer behavioral response or financial savings. For live utility deployment, I would integrate archived numerical weather prediction (NWP) forecasts with as-issued timestamps, add a UK bank-holiday calendar feature, introduce probabilistic quantile forecasts (P10/P50/P90) for peak-risk sizing, and pair the serving layer with a live meter ingestion pipeline and A/B randomized uplift measurement.

---

## 5. Key Numbers to Have Ready

- **Raw Scale:** 167,932,474 half-hour readings · 5,561 households · 19,864 hourly panel rows (19,863 non-null targets)
- **Evaluation Split:** 215 initial train days + 5×30-day CV folds (150 days) + 62 validation days + 180 final replay days (4,320 hours)
- **XGBoost Test Accuracy:** `0.016501` MAE (`+30.02%` skill vs. Weekly Naive `0.023580`), `0.024626` RMSE, beats Weekly on `125/180` days
- **Peak Capture (180 days):** 1-hr: Ridge `148/180` (82.2%), XGBoost `145/180` (80.6%), Fixed 18:00 `57/180` (31.7%), Summer-frozen 20:00 `4/180` (2.2%) · 2-hr: Ridge & XGBoost `179/180`
- **Release Integrity & QA:** 43 SHA-256 locked artifacts · 16 REST endpoints · 79/79 backend tests · 11/11 frontend unit tests · 91.98% gzip reduction on analytics profile payload
