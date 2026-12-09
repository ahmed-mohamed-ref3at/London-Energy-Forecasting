# Hindcast London V2 — React + TypeScript Frontend

**Platform Stage:** Phase 5 Complete Functional Product (`F0`–`F6`)\
**Authoritative Contracts:** [Backend OpenAPI](../backend/openapi.yaml) · [Frontend Integration Guide](../backend/FRONTEND_INTEGRATION_GUIDE.md) · [Backend Runbook](../backend/RUNBOOK.md) · [Functional Validation Report](FUNCTIONAL_VALIDATION_REPORT.md) · [Product Specs](../../docs/product/01_PRODUCT_AND_USER_JOURNEY.md)

---

## 1. Product Framing & Scientific Guardrails

Every route renders inside the shared `Layout` shell (`src/components/Layout.tsx`) backed by `ReleaseContext` (`src/context/ReleaseContext.tsx`):

- **Authentic Release Binding:** Connects to `GET /api/health` and `GET /api/meta` on `DATA_MODE=release` (`a4-final-v2`, `synthetic: false`, 43 SHA-256 verified `A4.final` artifacts). Never substitutes hardcoded or synthetic scientific results.
- **Primary Unit & Clock:** `kWh per complete home-hour` (`avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete`) on timezone-naive recorded meter clock (`assumed_gmt`).
- **Panel vs. City Scope:** Explicitly distinguishes the participating London smart-meter trial panel (`5,561` valid households) from total London city grid demand.
- **Historical Replay & Blind Reveal:** All 392 eligible midnight forecast origins open **blind** (actual usage, error metrics, and retrospective weather/homes context remain hidden until the user voluntarily clicks **Reveal Observed Usage**). Changing origin or release resets reveal state immediately.
- **Optional Benchmark Comparison:** Benchmarks (`weekly`, `yesterday`, `four_week`) are never auto-opened in the default Landing → Forecast Lab introductory flow; multi-model alignment (`1..7` methods via `/api/forecast/compare`) is user-controlled.
- **Model-Specific XAI & Weather Disclosure:** Preserves separate local attribution methods per family (`last_innovation`, `reference_exog`, `linear_centered`, `tree_contrib`), enforces non-causal interpretation and single-model global scale guards (`homogeneous_scale`), and keeps archived Open-Meteo ERA5 weather strictly descriptive/post-reveal (`blocked_unverified_release`).
- **Safety Banners:** Automatically renders a non-dismissible warning banner if `synthetic: true` or if the backend release is unavailable (with Retry action).

---

## 2. Implemented Routes (Landing + Eight Navigation Destinations)

Navigation order is consistent across desktop header, mobile menu, and the Landing workspace directory:

| Route | Section | Component | Primary Backend Endpoints |
| --- | --- | --- | --- |
| `/` | **Landing ("London at Midnight")** | `src/pages/LandingPage.tsx` | `GET /api/meta`, `GET /api/forecast` (blind default `2013-02-01` `xgboost` with 168h historical replay) |
| `/overview` | **Overview** | `src/pages/OverviewPage.tsx` | `GET /api/meta`, `GET /api/analytics?view=profile` (scale, headline scores, 24h profile & Primary Sources) |
| `/analytics` | **Energy Analytics** (preserved J3) | `src/pages/AnalyticsPage.tsx` | `GET /api/analytics?view={profile\|weather\|assoc\|days\|coverage\|coverage_details\|recurrence\|acf\|heatmap}` |
| `/forecast` | **Forecast Lab** | `src/pages/ForecastPage.tsx` | `GET /api/forecast`, `GET /api/forecast/compare` (full-width 24h forecast-only `00:00–23:00` replay) |
| `/models` | **Model Performance** | `src/pages/ModelsPage.tsx` | `GET /api/comparison`, `GET /api/comparison/export`, `GET /api/cases`, `GET /api/experiments` |
| `/xai` | **Explainable AI** | `src/pages/XaiPage.tsx` | `GET /api/xai?scope={local\|rule\|global}` |
| `/engineering` | **Data Engineering** | `src/pages/EngineeringPage.tsx` | `GET /api/engineering`, `GET /api/features` |
| `/methods` | **Methodology** | `src/pages/MethodsPage.tsx` | `GET /api/methods` (includes live governance gates & limitations) |
| `/contributors` | **Contributors** | `src/pages/ContributorsPage.tsx` | Static local profile assets (`public/images/contributors/*.webp`) |

---

## 3. Directory Structure

```text
v2/web/frontend/
├── README.md
├── FUNCTIONAL_VALIDATION_REPORT.md
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts                       # Proxies /api -> http://localhost:4000 in both dev and preview
├── public/
│   └── images/contributors/             # 6 local stripped 400x400 WebP contributor avatars
├── tests/
│   ├── analytics-filter-state.test.mjs  # Preserved J3 4-tab headless browser state/race tests
│   └── functional-release.test.mjs      # Release-backed E2E browser tests (C01-C09 + mobile 375/320px)
└── src/
    ├── main.tsx
    ├── App.tsx                          # ReleaseProvider + Layout + 8 routes + 404 fallback
    ├── api/client.ts                    # Typed client for all 14 backend routes + envelope guards
    ├── context/ReleaseContext.tsx       # Shared /api/health + /api/meta provider
    ├── types/api.ts                     # Complete typed API contracts
    ├── utils/time.ts                    # Timezone-naive recorded clock formatters & semantic tokens
    ├── components/
    │   ├── Layout.tsx                   # Responsive shell, mobile menu, banners, live release footer
    │   ├── States.tsx                   # LoadingPanel, ErrorBanner, EmptyState, UnavailableNotice
    │   ├── Charts.tsx                   # Shared QuantileChart & line charts
    │   ├── ForecastReplayChart.tsx      # Dual-scale 168h history + 24h forecast SVG replay chart
    │   ├── XaiWaterfallChart.tsx        # Interactive signed additive attribution waterfall SVG
    │   └── eda/                         # Preserved J3 Energy Analytics 5-tab module
    ├── pages/
    │   ├── LandingPage.tsx
    │   ├── OverviewPage.tsx
    │   ├── EngineeringPage.tsx
    │   ├── AnalyticsPage.tsx
    │   ├── ForecastPage.tsx
    │   ├── ModelsPage.tsx
    │   ├── XaiPage.tsx
    │   └── MethodsPage.tsx
    └── styles/
        ├── app.css                      # Functional semantic tokens, responsive & zero-overflow rules
        └── eda.css                      # Preserved J3 analytics styles
```

---

## 4. Reproducible Local Launch Instructions

Requires **Node.js >= 20** (verified on Node `v24.22.1`) and an existing checkout of the approved `A4.final` repository.

### Step 1 — Build & Start the Authentic Release Backend (`v2/web/backend/`)

```powershell
cd v2/web/backend
npm ci
npm run build
$env:DATA_MODE="release"
$env:HOST="127.0.0.1"
$env:PORT="4000"
npm run start:release
```

Wait until `/api/health` responds with `status: "ready"`, `mode: "release"`, `release: "a4-final-v2"`, `synthetic: false` (~10–13 seconds on cold start while all 43 SHA-256 digests are verified).

### Step 2 — Build & Launch the Frontend (`v2/web/frontend/`)

Development mode (hot reload, `/api` proxied to `http://localhost:4000`):

```powershell
cd v2/web/frontend
npm ci
npm run dev
```

Or production preview mode (also proxies `/api` to `http://localhost:4000` via `vite.config.ts`):

```powershell
cd v2/web/frontend
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 5173
```

Open **http://127.0.0.1:5173/** in your browser. Override the backend proxy target if needed using `VITE_API_PROXY=http://127.0.0.1:4000` (or `VITE_API_BASE_URL` for cross-origin serving).

---

## 5. Automated Verification Commands

All tests use Node's built-in `node:test` runner and headless Microsoft Edge/Chromium (`CHROME_BIN` overrides the browser executable path on Linux/macOS):

```powershell
# 1. Backend regression suite (77 tests)
cd v2/web/backend
$env:LOG_LEVEL="silent"
npm test

# 2. Frontend typecheck + production bundle + all 12 browser tests
cd ../frontend
npm run build
npm run test:analytics   # 4 preserved J3 analytics filter/race tests
npm run test:e2e         # 8 self-contained release-backed E2E tests (C01-C09 + mobile 375/320px)
```

To reuse an already-running release backend during `test:e2e`, set `$env:API_BASE_URL="http://127.0.0.1:4000"`.
