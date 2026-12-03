# Hindcast London V2 — Frontend Architecture & Product Specification (`UI`)

**Owner:** Joyce (`joyce/web`)  
**Current Milestone:** `J1` (Product journeys, desktop/mobile UX concept, and typed synthetic fixture contract)  
**Authoritative References:** [Master Project Plan](../../docs/guides/00_Master_Project_Plan.md) · [Joyce Execution Guide](../../docs/guides/02_Joyce_Execution_Guide.md) · [Draft Scientific Protocol](../../config/protocol.json) · [Synthetic Product Fixture](../fixtures/product.json)

---

## 1. Product Framing & Mandatory Global Rules

Every route shares a persistent top shell and scientific framing so an energy analyst or technical reviewer never misreads trial scope or units:

* **Shared Header:** `Historical London trial · Nov 2011–Feb 2014`
* **Primary Unit:** `kWh per complete home-hour` (`avg_kwh_per_complete_home = energy_kwh_complete_homes / homes_complete`)
* **Panel vs. City Distinction:** Always state that figures reflect the **participating London smart-meter trial panel** (households with two valid half-hour readings in the recorded hour), **not** live or total London city grid demand.
* **Clock & Weather Framing:** Timestamps are timezone-naive recorded meter timestamps (`YYYY-MM-DDTHH:MM:SS`, no offset). Weather enrichment uses Open-Meteo ERA5 mapped as `assumed_gmt` (not physically verified UTC); predictive weather is blocked unless formally approved, while all five realized weather fields remain available for retrospective analytics and post-reveal context.
* **Exposed Test Disclosure:** Every view displaying final test period results (`[2013-09-01, 2014-02-28)`, 180 days / 4,320 hours) carries an explicit notice that this historical window was previously exposed in V1.
* **Synthetic Banner Rule:** Whenever the backend returns `synthetic: true` (as in `J1` / `J2.fixture`), render a prominent non-dismissible synthetic-data banner. Final release builds (`J5.pack`+) refuse `synthetic: true` payloads.

---

## 2. Five Mandatory Sections & Journeys

| Route | Section | Primary Stakeholder & Goal | Core UI Elements, KPIs & Controls | Backend Operations (planned `J2`) |
| --- | --- | --- | --- | --- |
| `/` | **Overview** | First-time visitor chooses an analytical or forecasting question within one desktop screen (or short mobile scroll). | Platform purpose, panel-vs-city label, KPIs (audited raw readings `167,932,474`, valid households `5,561`, observed range `Nov 2011–Feb 2014`, 4 trained models when available), compact seasonal profile, and 2 entry CTAs: **Explore Energy & Weather** (`/analytics`) and **Inspect a Forecast** (`/forecast`). | `GET /api/meta`, `GET /api/analytics?view=profile`, `GET /api/comparison` |
| `/analytics` | **Energy Analytics** | Analyst explores winter evening peaks, panel participation, and weather covariation. | Time series / daily aggregate (`days`), 24h weekday/weekend profiles (`profile`), peak-hour distribution, participation & coverage curve (`coverage`), and 5-variable weather explorer (`wx_temp_c`, `wx_apparent_c`, `wx_rh_pct`, `wx_wind_ms`, `wx_precip_mm`) with `raw` vs. `calendar_residual` toggle (`weather_bins`, `weather_assoc`, `recurrence`). Display median, IQR, `n_hours`/`n_days`, and `n_missing`. Flag sparse cells (`n_hours < 30`) and disable unsupported filter combinations. | `GET /api/analytics?view={profile\|days\|coverage\|weather\|assoc\|recurrence}` |
| `/forecast` | **Energy Forecasting** | Analyst replays what a trained model issued at a historical midnight `O` (`00:00:00`). | Date selector (supported origins only), trained model selector (`arima`, `sarimax`, `ridge`, `xgboost`), optional benchmark (`yesterday`, `weekly`, `four_week`), 7-day history + midnight divider + 24h forecast (`h=1..24`), **Reveal actuals** button, hour selector (`h=1..24`), local XAI contribution chart/table (base shown once), and post-reveal actuals, signed error, daily MAE, and target-day population/weather context. Clear stale local XAI immediately on date/model change. | `GET /api/forecast`, `GET /api/xai?scope=local` |
| `/models` | **Model Intelligence** | Technical reviewer compares all 4 trained families and 3 benchmarks fairly. | CV / default / tuned / finalist comparison table, validation vs. exposed-test tabs, separate callouts for **best trained** and **best benchmark**, paired MAE difference + 7-day block bootstrap CI, horizon/weekday error heatmap, evening performance, model-specific global XAI (never mixing incompatible scales on one axis), deterministic case links into `/forecast` (labeled outcome-selected), and **Download filtered comparison CSV** (`J8`). | `GET /api/comparison`, `GET /api/xai?scope=global`, `GET /api/cases`, `GET /api/comparison/export` |
| `/methods` | **Data & Methodology** | Reviewer traces any displayed figure, exclusion, or artifact back to source within 2 navigation actions. | Dataset provenance & attribution (London Datastore + Open-Meteo CC-BY-4.0), energy target definition, legacy DE/EDA branches, 5 weather variables, `assumed_gmt` clock & blocked predictive-weather rationale, frozen F1 cutpoints, feature eligibility, evaluation windows, cold-reload instructions, and setup/runbook links. | `GET /api/meta`, `GET /api/methods` |

---

## 3. Desktop & Mobile (`360px`) Wireframes & UX Rules

### Layout Regions

| Screen Region | Energy Analytics (`/analytics`) | Energy Forecasting (`/forecast`) | Model Intelligence (`/models`) |
| --- | --- | --- | --- |
| **Top Bar** | Period · season · day type · weather field · adjustment · support (`n`) | Historical origin (`O`) · trained model · benchmark · reveal status | Phase (CV / Validation / Exposed Test) · models · metric · support (`n`) |
| **Main Panel** | Profile or binned weather chart with median & IQR | 7-day history → midnight divider → 24h forecast + **Reveal** button | Comparison table/bars, signed paired delta + CI, **Download CSV** |
| **Side / Below** | Weather source, population note, sparse-cell & observational caveats | Selected hour (`h`), baseline (once), signed local XAI chart & table | Global XAI (separate model-specific panels & units), interpretation notes |
| **Bottom** | Coverage / daily peak profile + link to `/methods` | Post-reveal actuals, daily MAE, realized weather/population context | Horizon × weekday error heatmap + ordinary/difficult case links |

### Responsive, Visual & Accessibility Standards
* **Desktop vs. Mobile (`360px`):**
  * Desktop keeps filter controls adjacent to their chart and explanations in a side panel.
  * Mobile (`360px`+) places filter controls **before** charts, explanations **immediately below** charts, and dense comparison grids in horizontally scrollable or stacked readable tables with touch-friendly controls (`≥ 44px` hit targets).
* **Shareable URL State:** Synchronize active filters, selected origin, model, benchmark, horizon (`h`), and tab state with URL query parameters so any analytical view or forecast replay is directly linkable.
* **Visual Encoding:**
  * Light reading surface with high-contrast typography.
  * Dark labeled actuals, solid forecast curve, dashed benchmark curve.
  * Distinct color **and** pattern/text sign (`+` / `−`) for positive vs. negative local XAI contributions.
  * Keep weather variables and energy consumption on **separate labeled axes or panels** whenever units differ.
* **Accessibility:**
  * Full keyboard navigation and visible focus rings on all filters, chart hour selectors, tabs, and export buttons.
  * Accessible tabular equivalent toggle/section for every chart.
  * Respect `prefers-reduced-motion` for transitions and loading skeletons.
* **State Handling (Desktop & `360px`):**
  * **Loading:** Chart-sized skeleton placeholders that preserve layout stability.
  * **Zero vs. Missing vs. Empty:** Never render `null` or missing weather/rain as `0`. Distinguish valid empty slice (`200` with explicit reason) from unavailable date/model (`404`), malformed filter (`422`), or unavailable release (`503`), with a clear retry action on transient failures.
  * **Reveal Safety:** Pre-reveal requests (`reveal=false`) never receive `y_true`, signed errors, or target-day realized weather/home counts from the backend. Toggling Reveal leaves `y_pred` and local XAI unchanged.

---

## 4. Planned Frontend & Backend Stack (Implemented in `J2`–`J8`)

* **Frontend (`v2/web/frontend/`):** React 18+ with TypeScript, Vite, React Router, typed API client matching `v2/web/fixtures/product.json`, accessible charting with tabular fallbacks, Vitest + React Testing Library (unit/component tests), and Playwright (for `J6` E2E, `360px` mobile, and keyboard QA).
* **Backend (`v2/web/backend/`, starting in `J2.fixture`):** Node.js (Express or Fastify) documented in `v2/web/backend/interface.md`, enforcing the response envelope, error mapping, pre-reveal payload stripping, and filtered CSV export (`J8`).

### Planned Directory Layout (`v2/web/frontend/`)
```text
v2/web/frontend/
├── README.md              # This specification (J1) and runtime guide (updated in J3–J8)
├── package.json           # Added when scaffolding React app (J3)
├── package-lock.json      # Versioned lockfile (J3)
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── main.tsx
│   ├── App.tsx            # Shared header, routes, synthetic banner, error boundary
│   ├── api/               # Typed Node.js backend client & contract validators
│   ├── components/        # Charts, tabular equivalents, XAI waterfalls, filter bars
│   ├── pages/             # Overview, Analytics, Forecast, Models, Methods
│   └── types/             # Shared PRED, LOCAL, GLOBAL, SCO, CAS, Analytics types
└── tests/                 # Unit, contract, accessibility, and E2E tests
```

### Planned Commands (once React app is scaffolded in `J3`)
```powershell
cd v2/web/frontend
npm ci
npm run dev       # Local development server against Node.js backend
npm run build     # Production TypeScript + Vite bundle
npm test          # Component, state, reveal, and accessibility unit tests
npm run test:e2e  # Real-data E2E, 360px mobile, keyboard, and CSV export QA (J6)
```

---

## 5. J1 Verification Checklist

* `v2/web/fixtures/product.json` declares `"synthetic": true` and includes `meta`, `analytics`, `predictions`, `local_xai`, `global_xai`, `scores`, `cases`, `reveal_states`, and `missing_case`.
* All 4 trained families (`arima`, `sarimax`, `ridge`, `xgboost`) + `weekly` benchmark cover all 24 horizons (`h=1..24`) for `2013-09-01T00:00:00` with aligned `y_true`.
* Every trained family has a mathematically reconciled local XAI sample at `h=20` (`base + Σcontribution == point == y_pred`) and a model-specific global XAI entry with explicit units/scales.
* All 5 weather fields (`wx_temp_c`, `wx_apparent_c`, `wx_rh_pct`, `wx_wind_ms`, `wx_precip_mm`), a missing-weather case, pre/post-reveal payloads (zero leaked outcome fields before reveal), and a missing-case payload are present.
