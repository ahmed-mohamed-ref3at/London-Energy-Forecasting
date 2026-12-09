# Phase 5 Functional Validation Report — Hindcast London Frontend (`F0`–`F6`)

**Date:** `2026-12-09`  
**Repository:** `ahmed-mohamed-ref3at/London-Energy-Forecasting`  
**Branch:** `ahmed/phase5-functional` (base commit `fe1b9dc43446e7ec98e4a6348ca7affa62e90f8b`, tree `5cfd95849c047c7185c8133f7094c12fe49aec2c`)  
**Release Served:** `a4-final-v2` (`DATA_MODE=release`, `synthetic: false`, 43 SHA-256 verified artifacts)  
**Runtime Environment:** Windows (`Node v24.22.1`, Vite `6.4.6`, TypeScript `5.8.2`, Microsoft Edge headless & interactive browser)

---

## 1. Executive Verdict

**PASS — Complete Functional Platform Verified Against Authentic `a4-final-v2` Release.**

All approved functional journeys across the Landing experience ("London at Midnight") and all seven workspaces (`/overview`, `/engineering`, `/analytics`, `/forecast`, `/models`, `/xai`, `/methods`) are implemented, typechecked, built cleanly, reconciled against the frozen scientific artifacts, and verified in both interactive live browser testing and automated headless browser suites with **zero console errors**, **zero backend/scientific modifications**, and **zero premature governance promotions**.

---

## 2. Functional Implementation Scope

| Milestone | Scope Completed | Key Files |
| --- | --- | --- |
| **F0** | Verified baseline commit `fe1b9dc4`, tree `5cfd9584`, clean branch `ahmed/phase5-functional`, backend build (`dist/`), and baseline frontend (`4/4` J3 tests). | — |
| **F1** | Typed contracts for all 14 backend routes, unified API client with envelope validation & `AbortError` handling, timezone-naive recorded clock formatters, `ReleaseContext`, accessible `LoadingPanel`/`ErrorBanner`/`EmptyState`/`UnavailableNotice`, responsive 7-workspace `Layout` with mobile menu & safety banners. | `src/types/api.ts`, `src/api/client.ts`, `src/utils/time.ts`, `src/context/ReleaseContext.tsx`, `src/components/States.tsx`, `src/components/Layout.tsx` |
| **F2** | Functional "London at Midnight" Landing with live blind `2013-02-01` XGBoost replay preview (no auto-opened benchmark), single verified scale headline, 7-workspace directory, live `OverviewPage`, and 100% preserved J3 `AnalyticsPage` + `components/eda/*`. | `src/components/ForecastReplayChart.tsx`, `src/pages/LandingPage.tsx`, `src/pages/OverviewPage.tsx`, `src/pages/AnalyticsPage.tsx` |
| **F3** | Full `ForecastPage` (all 392 origins, phase filters, pinned `2013-02-04`, all 7 primary methods + control configs, optional aligned multi-model compare, blind-by-default session-local reveal with reset on origin/release change, "One Hour, Two Questions" inspector linking to `/xai` and `/engineering`) and `ModelsPage` (4 tabs: Scores + exact filtered CSV export, keyboard-accessible 7×24 Weekday×Horizon error heatmap, 5 retrospective cases with replay links, frozen selection + 160-fit experiment ledger). | `src/pages/ForecastPage.tsx`, `src/pages/ModelsPage.tsx` |
| **F4** | Hybrid `XaiPage` (`scope=local | rule | global`) + interactive `XaiWaterfallChart` (`base` → signed components → `point`), All vs Grouped-by-Family exact-sum toggle, expandable 8-field `forecast_key` + SHA-256 reconciliation provenance, deterministic benchmark rule reconstruction, single-model global XAI with `homogeneous_scale` plotting guard, and sanitized `returnTo` back navigation. | `src/components/XaiWaterfallChart.tsx`, `src/pages/XaiPage.tsx` |
| **F5** | Interactive 6-stage `EngineeringPage` (grain/rules/scripts/evidence, verified counts, non-disjoint quarantine overlap warning, `unavailable_private` disclosures, clearly labeled illustrative example, live Gold/Enriched `target_ts` lookup including `2014-02-28T00:00:00` terminal null, 18-feature dictionary with `0/607` blocked weather & expandable 5-fold screening), expanded `MethodsPage` (live governance gates, selection rules, paired bootstrap, accepted limitations, saved model bundles), full 8-route `App.tsx`, and `vite.config.ts` preview proxy. | `src/pages/EngineeringPage.tsx`, `src/pages/MethodsPage.tsx`, `src/App.tsx`, `vite.config.ts` |
| **F6** | Full build, backend & frontend regressions, live interactive browser verification across `C01`–`C08`, 3 discovered defects fixed & regression-tested, self-contained release E2E suite added, documentation & project state updated. | `tests/functional-release.test.mjs`, `README.md`, `FUNCTIONAL_VALIDATION_REPORT.md`, `v2/docs/product/08_PROJECT_STATE.md` |

---

## 3. Source-to-Screen Scientific Reconciliation

Every figure below was independently observed on rendered browser pages backed by the live `DATA_MODE=release` (`a4-final-v2`) API and reconciled against the frozen `A4.final` artifacts:

| Check | Route | Verified Screen Value | Scientific Source / Contract | Status |
| --- | --- | --- | --- | --- |
| Release Identity | All routes (footer) | `a4-final-v2 (release)`, no synthetic banner | `GET /api/health` (`synthetic: false`) | **MATCH** |
| Scale Headline | `/`, `/overview`, `/engineering` | `167,932,474` raw readings · `5,561` households · `19,863` labels | `v2/docs/data_audit.md` / `BASE` | **MATCH** |
| Default Landing Origin | `/` → `/forecast` | `2013-02-01T00:00:00`, `xgboost`, blind, no auto-benchmark | `meta.default_origin` | **MATCH** |
| Pinned Anchor (`2013-02-04 h=20`) | `/forecast` (blind → reveal) | `y_pred = 0.829845` (blind); `y_true = 0.802572`, error `+0.027273`, `daily_mae = 0.043590`, `5,483` complete homes (post-reveal) | `v2/out/ml/predictions.parquet`, `ENRICH` | **MATCH** |
| Local XAI (`2013-02-04 h=20`) | `/xai?scope=local` | `XGBoost` `tree_contrib`, `point = 0.8298`, reconciliation `≤ 1.00e-5`; `ARIMA` 1 component `state`, `SARIMAX` `reference_exog`, `Ridge` `linear_centered` | `v2/out/{ml,stat}/local_xai.parquet` | **MATCH** |
| Benchmark Rule (`2013-02-04 h=20`) | `/xai?scope=rule` | `weekly_same_hour`: `y_pred(t) = y(t - 168h)`, saved & reconstructed `0.830417` | `v2/out/benchmarks/predictions.parquet` | **MATCH** |
| Global XAI Scale Guard | `/xai?scope=global` | `ridge` + `coefficient` detects mixed units (`homogeneous_scale: false`) and disables shared-axis plotting while showing tabular data | `P3-03` Safeguard #6 | **MATCH** |
| Final Test Headline MAEs | `/models`, `/overview` | XGBoost `0.016501`, SARIMAX `0.018827`, Ridge `0.019305`, Weekly `0.023580`, Yesterday `0.024478`, Four-Week `0.027476`, ARIMA `0.116570` | `v2/comparison/scores.csv` | **MATCH** |
| Weekday × Horizon Heatmap | `/models?tab=heatmap` | `168` interactive cells (`Fri/1`..`Sun/24`, e.g. `Wed/3 mae = 0.009812`) | `v2/comparison/scores.csv` (`slice=weekday_horizon`) | **MATCH** |
| Representative Cases & Fits | `/models?tab=cases`, `experiments` | `5` retrospective cases (`typical`, `high_error`, `low_error`, `trained_win`, `benchmark_win`); `160` fits (`25` ineligible/failed preserved) | `v2/comparison/cases.csv`, `fits.csv` | **MATCH** |
| Engineering Terminal Null & Features | `/engineering` | `2014-02-28T00:00:00` → `avg_kwh_per_complete_home = null` (`0 / 4,987` complete homes); `18` features (`15` selected, `3` weather blocked `0/607`); `unavailable_private` disclosed | `BASE`, `ENRICH`, `feature_availability_audit.csv` | **MATCH** |
| Governance Gates | `/overview`, `/methods` | `A2.lock`–`A4.final` **Approved**; `A5.slice`, `A5.candidate`, `A6` **Pending** | `v2/docs/acceptance.md` | **MATCH** |

---

## 4. Test Execution Summary

| Suite | Command | Result | Notes |
| --- | --- | --- | --- |
| Backend Regression Suite | `v2/web/backend`: `$env:LOG_LEVEL='silent'; npm test` | **77/77 PASS** (`0` fail, `0` skip, `28.6 s`) | Zero backend source modifications required. |
| Frontend Typecheck & Build | `v2/web/frontend`: `npm run build` | **PASS** (`tsc --noEmit` + `vite build`, `6.84 s`) | `dist/assets/index-*.js` (`577.88 kB`, `163.59 kB` gzip). |
| Preserved J3 Analytics Browser Tests | `v2/web/frontend`: `node --test tests/analytics-filter-state.test.mjs` | **4/4 PASS** (`0` fail) | Verified `trends`, `patterns`, `weather`, `diagnostics` in headless Edge. |
| Release-Backed Functional E2E Suite | `v2/web/frontend`: `node --test tests/functional-release.test.mjs` | **7/7 PASS** (`0` fail, self-contained against live `DATA_MODE=release`) | Verified `C01`–`C08`, direct-load regression, blind→reveal→reset, 168 heatmap cells, invalid origin error, and `375px` & `320px` zero-overflow + dark header contrast. |
| Combined Frontend Browser Run | `node --test tests/analytics-filter-state.test.mjs tests/functional-release.test.mjs` | **11/11 PASS** (`0` fail, `0` skip, `114.8 s`) | Clean self-contained run (spawns & terminates real release backend automatically). |
| Live Interactive Browser Audit | Interactive browser verification on `http://127.0.0.1:5173/` → `:4000` | **PASS** (`0` console errors, `0` unexpected failed HTTP requests) | Surfaced 3 defects below; all 3 fixed and verified via automated tests. |

### Defects Found & Fixed During Live Browser Verification

1. **Direct-Load Hydration Race on `/forecast` (Critical):** Initial `useEffect(..., [origin, release])` cleared `singleData` to `null` when `ReleaseContext` hydrated `release` from `null` → `"a4-final-v2"` after a fast `/api/forecast` response, intermittently leaving the chart blank on cold direct links. **Fix:** Replaced with ref-tracked origin/non-null-release change detection (`prevOriginRef` / `prevReleaseRef` + `releaseEpoch`) so reveal resets on genuine origin or release changes without wiping hydrated initial payloads. Covered by automated regression test `C02/C03`.
2. **Dark Header Mobile Menu Button Contrast on `/` (High):** Generic `.btn:hover:not(.btn-primary)` overrode the dark-header mobile menu button surface, risking low-contrast pale text on pale background. **Fix:** Added explicit high-contrast dark surface rules (`.app-header-midnight .btn.mobile-menu-btn` and explicit `:hover:not(.btn-primary)` overrides for dark/accent buttons). Verified in `C08`.
3. **Mobile Horizontal Overflow at `375px` on `/forecast` (Medium-High):** CSS Grid `1fr` tracks expanded `~21.8px` past `375px` due to intrinsic child widths. **Fix:** Switched grid tracks to `minmax(0, 1fr)` / `minmax(min(100%, ...), 1fr)` with `min-width: 0; max-width: 100%` containment across cards, controls, and scrollable chart/table wrappers. Verified `scrollWidth <= innerWidth` at both `375×812` and `320×568` in `C08`.
4. **Heatmap `slice_value` Format & Keyboard Support (Pre-Testing & Polish):** Extended `ModelsPage.tsx` `weekday_horizon` parser to match `Fri/1` slash format in `scores.csv` and added `role="button"`, `tabIndex={0}`, and Enter/Space handlers to all 168 heatmap cells.

---

## 5. Remaining Limitations & Pending Gates

- **Scientific & Operational Disclosures Preserved:** V1 final-test exposure (`v2/docs/protocol.json`), `WEATHER_FALLBACK` (`blocked_unverified_release`), `P3-01` (48h training-prefix coverage), `P3-02` (SARIMAX threading), `P3-03` (7 serving safeguards), and `NO_BANK_HOLIDAYS` remain disclosed verbatim.
- **Unavailable Private Upstream Files:** `data/raw/`, `reports/raw_audit_batched.csv`, and `v2/legacy/private/household_coverage_diagnostics.csv` remain honestly surfaced as `unavailable_private` in `/engineering`.
- **Governance Gates Unchanged:** `A5.slice`, `A5.candidate`, and `A6` remain **Pending** in `v2/docs/acceptance.md` pending owner review, premium UI/UX stage decision, and independent product audit.
- **Bundle Size Advisory:** Vite emits a non-blocking `>500 kB` single-chunk warning (`577.88 kB` minified / `163.59 kB` gzip). Route-level code splitting can be introduced during the premium polish/optimization pass if desired.
- **Docker Runtime Verification:** Still deferred pending a Docker-enabled host (unchanged from backend Phase 5 checkpoint).

---

## 6. Premium UI/UX Handoff Notes

The functional architecture is cleanly decoupled so the subsequent premium UI/UX stage can refine visual design without touching scientific logic, API contracts, or data integrity:

- **Design Tokens & Styling:** All functional styles live in `v2/web/frontend/src/styles/app.css` (and preserved J3 styles in `eda.css`) aligned to `v2/docs/product/Technical_Assets/design-tokens.json` (`#102831` midnight ink, `#FAF8F2` editorial paper, `#D2B477` brass accent, `#225885` forecast blue, `#246356` revealed actual green, `#205F55`/`#8D453A` signed XAI).
- **High-Leverage Visual Polish Candidates:**
  1. **Landing Hero ("London at Midnight"):** Enhance editorial typography hierarchy, atmospheric skyline/grid backdrop treatment, and smooth reduced-motion-safe reveal choreography while keeping the shared `ForecastReplayChart` component and blind-by-default preview semantics intact.
  2. **Chart Tooltips & Micro-Interactions:** Upgrade SVG hover tooltips/crosshairs on `ForecastReplayChart`, `XaiWaterfallChart`, and `ModelsPage` 7×24 error heatmap without altering keyboard focusability or accessible tabular fallbacks.
  3. **Code Splitting:** Introduce `React.lazy` route chunks + `manualChunks` in `vite.config.ts` to shrink Landing first-load JS below `200 kB` raw.
  4. **Preserved Guardrails:** Do not auto-open benchmarks on default entry, do not expose post-reveal actuals/weather before user reveal, do not combine incompatible global XAI units on one axis, and preserve all 5 Energy Analytics tabs (`tests/analytics-filter-state.test.mjs`) and release E2E invariants (`tests/functional-release.test.mjs`).


---

## 7. Owner-Feedback Refinements Addendum (`2026-12-09`)

Implemented on `ahmed/phase5-functional` (uncommitted) with zero backend, scientific artifact, or governance gate modifications:

1. **Overview Simplification (`OverviewPage.tsx`):** Removed the Governance Checkpoints table/section and technical Release Provenance block (`Serving release`, `Backend mode`, `Protocol`, `Verified artifacts`, `Manifest SHA-256`, `Source commit`); preserved a single clean **Primary Sources** card with all three approved links (`data.london.gov.uk`, `open-meteo.com/en/docs/historical-weather-api`, `open-meteo.com/en/licence`). Live governance gates remain preserved in `/methods`.
2. **Forecast Lab 24-Hour Forecast-Only Visualization (`ForecastReplayChart.tsx`, `ForecastPage.tsx`):** Introduced `displayMode="forecast-only"` for Forecast Lab so the chart spans 100% of plot width across `00:00`–`23:00` (24 hourly forecast points, blind predicted-only before Reveal, predicted + aligned actuals after Reveal, multi-model comparison and optional benchmarks preserved). Removed 168h history display, `Inspect 23:00 history` button, and pre-origin history dropdown from Forecast Lab while preserving XAI and reveal-safe Data Engineering links. Preserved `displayMode="with-history"` (168h compressed history + 24h forecast) untouched on the London at Midnight Landing page (`/`).
3. **Model Performance Metric Formatting (`ModelsPage.tsx`):** Formatted user-facing metric abbreviations in uppercase (`MAE`, `RMSE`, `MSE`, `R²`, `Paired MAE Delta`) across selectors, headings, tooltips, and tables without altering internal API query parameters; removed repeated `(4320h)` labels from the Primary Method Comparison bar chart while retaining full sample sizes (`180d / 4,320h`) in the detailed Score Table.
4. **Updated Navigation Order (`Layout.tsx`, `LandingPage.tsx`, `App.tsx`, `MethodsPage.tsx`):** Applied the exact 8-item sequence across desktop header, mobile menu, and workspace directories: `Overview → Energy Analytics → Forecast Lab → Model Performance → Explainable AI → Data Engineering → Methodology → Contributors`, plus a footer `Contributors` link.
5. **Contributors Page & Local WebP Assets (`ContributorsPage.tsx`, `public/images/contributors/*.webp`):** Built `/contributors` with three distinct sections (`Academic Mentorship`, `Project Leadership`, `Project Contributors`), exact approved roles/names/LinkedIn links (`target="_blank" rel="noopener noreferrer"`), initials fallback on image error, and six metadata-stripped `400×400` WebP avatars verified 1-to-1 by pixel match against the supplied photos (`ahmed-mohamed-refaat.webp`, `mohamed-hemdan.webp`, `joyce-george.webp`, `bishoy-ashraf.webp`, `noura-maher-elamin.webp`, `youssef-wael-mahmoud.webp`).
6. **Updated Verification Results:**
   - `npm run build` (`v2/web/frontend`): **PASS** (`tsc --noEmit` + `vite build`, `7.87 s`).
   - `node --test tests/analytics-filter-state.test.mjs tests/functional-release.test.mjs`: **12/12 PASS** (`4/4` J3 + `8/8` release E2E `C01`–`C09`, `0` fail, `0` skip).
   - Live interactive browser audit (`http://127.0.0.1:5173` → `:4000`): **PASS** across all 6 updated areas (`0` console errors, `0` failed HTTP requests, desktop `1280×900` and mobile `375×812` zero horizontal overflow).
