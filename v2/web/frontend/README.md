# Hindcast London V2 — React + TypeScript Frontend (`UI`)

**Owner:** Joyce (`joyce/web`)  
**Current Milestone:** `J3` (Overview, Energy Analytics, and Data & Methodology connected to authentic `Y3`/`Y4` backend analytics)  
**Authoritative References:** [Master Project Plan](../../docs/guides/00_Master_Project_Plan.md) · [Joyce Execution Guide](../../docs/guides/02_Joyce_Execution_Guide.md) · [Backend Interface](../backend/interface.md) · [Analytics Reference](../../analytics/README.md) · [Weather Documentation](../../docs/weather.md)

---

## 1. Product Framing & Mandatory Global Rules

Every route renders inside the shared `Layout` shell (`src/components/Layout.tsx`):
* **Shared Header:** `Historical London trial · Nov 2011–Feb 2014`
* **Primary Unit:** `kWh per complete home-hour` (`avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete`)
* **Panel vs. City Distinction:** Explicitly states that figures describe the participating London trial panel (`homes_complete`), **not** live or total London city grid demand.
* **Clock & Weather Framing:** Timezone-naive recorded meter clock (`assumed_gmt`); Open-Meteo ERA5 weather retained for retrospective EDA and post-reveal context only (`blocked_unverified_release`).
* **Synthetic Banner Rule:** Automatically renders a non-dismissible warning banner whenever `GET /api/health` returns `synthetic: true`.

---

## 2. Implemented Routes & J3 Coverage

| Route | Section | J3 Status | Live Backend Endpoints |
| --- | --- | --- | --- |
| `/` | **Overview** (`src/pages/OverviewPage.tsx`) | **Implemented (J3)** | `GET /api/meta`, `GET /api/analytics?view=profile` |
| `/analytics` | **Energy Analytics** (`src/pages/AnalyticsPage.tsx`) | **Implemented (J3)** | `GET /api/analytics?view={profile\|weather\|assoc\|days\|coverage\|recurrence}` |
| `/methods` | **Data & Methodology** (`src/pages/MethodsPage.tsx`) | **Implemented (J3)** | `GET /api/methods` |
| `/forecast` | **Energy Forecasting** (`src/pages/PlaceholderPage.tsx`) | Scheduled (`J4.slice` / `J4.final`) | Awaits model producer prediction & local XAI ledgers |
| `/models` | **Model Intelligence** (`src/pages/PlaceholderPage.tsx`) | Scheduled (`J5.dev` / `J5.pack` / `J8`) | Awaits comparison scores, global XAI & cases |

### Energy Analytics (`/analytics`) Highlights
* **Five-Tab Analytical Architecture:** Organizes the full Track A EDA notebook (`A1`–`A8`) and Youssef's `Y4` tables into five keyboard-accessible tabs (`?tab=trends|patterns|weather|coverage|diagnostics`, with backward-compatible deep-link resolution for legacy `?view=...` links):
  1. **Historical Trends (`trends`):** Monthly median & IQR evolution paired with 0-anchored complete-home cohort bars (`A1`), zoomable/brushable 829-day panel series & peak-hour stability distribution (`DAYS`), and matched 2012 vs. 2013 year-over-year monthly seasonality (`A2`) with explicit partial-year guardrails.
  2. **Consumption Patterns (`patterns`):** 24-hour intraday profile with peak/trough ratio (`A3`), weekday vs. weekend behavioral contrast (`A4`), interactive `7 × 24` weekday × recorded-hour heatmap (`A5`), and four-season meteorological profiles with interactive legend toggles (`A6`).
  3. **Weather & Energy (`weather`):** All 5 realized ERA5 weather variables (`wx_temp_c`, `wx_apparent_c`, `wx_rh_pct`, `wx_wind_ms`, `wx_precip_mm`) with `calendar_residual` vs. `raw` binned quantile explorer, side-by-side Spearman rank correlation comparison, sparse-cell (`n_hours < 30`) warnings, and `assumed_gmt` / BST sensitivity notes.
  4. **Data Quality & Coverage (`coverage`):** Three-phase household participation rollout & recomputed observed-span coverage (`100 * sum(readings_observed) / sum(readings_expected_in_span)`, `A7`), metric disambiguation (reporting vs. complete homes vs. missing half-hours vs. `2014-02-28 00:00` cut-off null), and frozen F1 participation quartile bands.
  5. **Time Series Diagnostics (`diagnostics`):** Contiguous-grid raw and 24-hour seasonally differenced (`Δ24`) autocorrelation correlograms across lags `0..336h` (`A8`) alongside Youssef's timestamp-matched 24h vs. 168h recurrence and lag-difference dispersion (`RECUR`).
* **Accessibility & Mobile (`360px`):** Controls render before charts on narrow viewports, all charts include accessible tabular equivalents, visible keyboard focus rings, arrow-key tab navigation, touch-friendly controls, chart-sized loading skeletons, and `prefers-reduced-motion` support.

---

## 3. Directory Structure

```text
v2/web/frontend/
├── README.md
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts           # Proxies /api to http://localhost:4000 during dev
└── src/
    ├── main.tsx
    ├── App.tsx              # BrowserRouter, routes, health check
    ├── api/
    │   └── client.ts        # Typed fetch client + ApiClientError (400/422/404/503)
    ├── components/
    │   ├── Layout.tsx       # Shared header, nav, skip link, synthetic banner, footer
    │   └── Charts.tsx       # Responsive accessible SVG quantile & line charts
    ├── pages/
    │   ├── OverviewPage.tsx
    │   ├── AnalyticsPage.tsx
    │   ├── MethodsPage.tsx
    │   └── PlaceholderPage.tsx
    ├── styles/
    │   └── app.css          # Light editorial theme, 360px responsive, focus & reduced-motion
    └── types/
        └── api.ts           # Canonical API envelope, meta, methods & analytics types
```

---

## 4. Setup, Build & Local Run Commands

### 1. Start the Real-Analytics Backend (`v2/web/backend/`)
```powershell
cd v2/web/backend
npm ci
npm run build
npm run start:analytics   # Serves authentic Y3/Y4 analytics on http://localhost:4000
```

### 2. Install, Build & Run the Frontend (`v2/web/frontend/`)
```powershell
cd v2/web/frontend
npm ci
npm run build             # Runs `tsc --noEmit && vite build`
npm run dev               # Starts Vite dev server on http://localhost:5173 (proxies /api -> :4000)
```
