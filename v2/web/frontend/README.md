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
* **URL Query-Param Sync:** Active view and filters (`view`, `period`, `season`, `day_type`, `weekday`, `field`, `adjustment`, `time_band`, `count_band`) synchronize with the URL for shareable views.
* **Filter-Matrix Guidance:** Disables/resets mutually incompatible combinations from `v2/analytics/README.md` (e.g., `season` vs. `day_type` on weather views, `weekday` vs. `season`/`day_type` on profiles) and handles backend `400 UNSUPPORTED_FILTER_COMBINATION` and `503 RELEASE_UNAVAILABLE` errors gracefully with a retry action.
* **5 Weather Fields & Separate Axes:** Supports `wx_temp_c`, `wx_apparent_c`, `wx_rh_pct`, `wx_wind_ms`, and `wx_precip_mm` with `raw` vs. `calendar_residual` toggle, median/Q25/Q75/IQR, `n_hours`, `n_days`, `n_missing`, and **Sparse Cell Warning** badges whenever `n_hours < 30`.
* **Accessibility & Mobile (`360px`):** Controls render before charts on narrow viewports, all charts include accessible tabular equivalents, visible keyboard focus rings, touch-friendly `≥ 44px` controls, chart-sized loading skeletons, and `prefers-reduced-motion` support.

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
