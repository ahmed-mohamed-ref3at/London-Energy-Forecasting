# Hindcast London V2 — Backend API Interface (`API`)

**Current Milestone:** Phase 5 Complete Production Backend (`B0`–`B5`, unified `DATA_MODE=release` on frozen `A4.final` artifacts alongside preserved `analytics` and `fixture` modes)\
**Executable OpenAPI Spec:** [openapi.yaml](openapi.yaml)\
**Operations & Launch Guide:** [RUNBOOK.md](RUNBOOK.md)\
**Frontend Integration Guide:** [FRONTEND_INTEGRATION_GUIDE.md](FRONTEND_INTEGRATION_GUIDE.md)\
**Validation Evidence:** [VALIDATION_REPORT.md](VALIDATION_REPORT.md)\
**Consumer Artifact Manifest:** [consumer_artifact_manifest.json](../../docs/consumer_artifact_manifest.json)

---

## 1. Runtime Stack, Structure & Commands

- **Runtime & Framework:** Node.js (`>=20`, verified on `v24.22.1`), Express 5, TypeScript 5 (`NodeNext` ESM), `hyparquet` (pure-JS Parquet reader for all 9 SNAPPY Parquet files). No database, Redis, or sidecar services required.
- **Directory Layout:**
  ```text
  v2/web/backend/
  ├── interface.md                 # This API contract overview
  ├── openapi.yaml                 # Final reconciled OpenAPI 3.1 specification (14 paths, 24 schemas)
  ├── RUNBOOK.md                   # Native & Docker launch, env vars, health probes, troubleshooting
  ├── FRONTEND_INTEGRATION_GUIDE.md # Route-by-route contract guide for all 7 product areas
  ├── VALIDATION_REPORT.md         # Test results, scientific reconciliation, runtime benchmarks
  ├── Dockerfile                   # Multi-stage non-root production image (node:22-alpine)
  ├── Dockerfile.dockerignore      # Minimal build context filter
  ├── docker-compose.yml           # Read-only container compose recipe
  ├── package.json                 # Dependencies and scripts
  ├── package-lock.json            # Locked dependency versions
  ├── tsconfig.json                # Strict TypeScript compiler configuration
  ├── src/
  │   ├── types.ts                 # Canonical PRED, LOCAL, GLOBAL, SCO, CAS, manifest & release types
  │   ├── loader.ts                # Legacy J2 fixture loader & synthetic-in-release guard
  │   ├── analyticsLoader.ts       # Real Y3/Y4 + J3 analytical CSV/Parquet loader
  │   ├── analyticsQuery.ts        # Filter-matrix validator (400), IQR summary & sparse-cell flags
  │   ├── releaseLoader.ts         # 43-artifact SHA-256 verifier, all 7 P3-03 safeguards & O(1) indexes
  │   ├── validators.ts            # Recorded timestamps, enums, bounds, opaque cursors & error redaction
  │   ├── csv.ts                   # Exact SCO CSV serializer (UTF-8, unrounded, header-only empty)
  │   ├── app.ts                   # Express route handlers (14 routes), CORS allowlist, caching & error mapping
  │   └── server.ts                # HTTP server entrypoint (release | analytics | fixture) + graceful shutdown
  └── tests/
      ├── api.test.ts              # J2.fixture contract, reveal-boundary, CSV export & regression tests (53)
      ├── analytics.test.ts        # J3 real Y3/Y4 analytics, filter-matrix, sparse-cell & isolation tests (12)
      └── release.test.ts          # Phase 5 unified A4.final release, P3-03, pagination & negative fixtures (12)
  ```

### Build, Test & Run Commands
```powershell
cd v2/web/backend
npm ci
npm run build            # Compiles TypeScript into dist/
npm test                 # Builds and runs all node:test suites (77 tests across 9 suites)
npm run start:release    # Production unified A4.final release mode (DATA_MODE=release, synthetic=false)
npm run start:analytics  # Legacy J3 real Y3/Y4 analytics-only mode (DATA_MODE=analytics, synthetic=false)
npm start                # Legacy J2 synthetic fixture mode (DATA_MODE=fixture, synthetic=true)
```

---

## 2. Route Summary (14 Production Routes)

| Method & Path | Mode Support | Summary |
|---|---|---|
| `GET /api/live` | All modes | Process liveness (`200 { status: "alive" }`), independent of readiness. |
| `GET /api/health` | All modes | Readiness & subsystem status (`200` ready / `503 RELEASE_UNAVAILABLE` fail-closed). |
| `GET /api/meta` | All modes | Study scope, `392` eligible origins, `default_origin`, `primary_configs`, `headline_metrics`, live `milestones`, sources. |
| `GET /api/methods` | All modes | Protocol `2.0`, `assumed_gmt` clock, weather alignment/fallback, windows, tolerances, live `governance_gates`, accepted limitations (`P3-01`–`P3-03`, V1 exposure). |
| `GET /api/analytics` | All modes | All 11 real Y3/Y4 + J3 analytical views (`400` on matrix violation, `sparse_cell` flags). |
| `GET /api/forecast` | `release`, `fixture` | Single-method 24h replay for all 7 primary methods + optional `config_id` control & `benchmark_id`, strict pre/post reveal isolation. |
| `GET /api/forecast/compare` | `release`, `fixture` | Aligned multi-model comparison (`1..7` methods) on shared 168h history & exact keys, strict reveal isolation. |
| `GET /api/xai` | `release`, `fixture` | `scope=local` (verified full 8-field key + reconciliation proof, blind-safe), `scope=rule` (deterministic benchmark lags), `scope=global` (paginated, scale-labeled). |
| `GET /api/comparison` | `release`, `fixture` | Filtered, deterministically sorted `SCO` rows (`67,639` in release) with filter-bound opaque cursor pagination (`limit 1..500`). |
| `GET /api/comparison/export` | `release`, `fixture` | Exact `SCO` UTF-8 CSV across all matching pages (unrounded precision, header-only on empty). |
| `GET /api/cases` | `release`, `fixture` | All 5 outcome-selected `CAS` test dates with `replay_link` (`outcome_selected: true`) and `retrospective_note`. |
| `GET /api/engineering` | `release` | 6-stage pipeline lineage, documented source-audit counts, Silver quarantine rules, unavailable private evidence markers, optional documented `BASE`/`ENRICH` aggregate lookup. |
| `GET /api/features` | `release` | Paged 18-feature dictionary (15 selected + 3 blocked weather) joined with availability audit, 5-fold screening & model dispositions. |
| `GET /api/experiments` | `release` | Paged 160 fit & metric records (including `converged=false` / `eligible=false`), frozen `selection_summary`, and 4 persisted model bundle metadata summaries. |

---

## 3. Shared Security, Caching & Error Policies

- **Envelope & Headers:** JSON responses use `{ release, synthetic, applied_filters, data }` plus `X-Release`, `X-Synthetic`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- **Reveal Cache Isolation:** Pre-reveal `/api/forecast` and `/api/forecast/compare` emit `X-Reveal-State: pre_reveal` and `Cache-Control: public, max-age=300`. Post-reveal responses emit `X-Reveal-State: post_reveal` and `Cache-Control: private, no-store`.
- **CORS:** Restricted to configured `CORS_ORIGINS` allowlist; disallowed preflight origins receive `403 CORS_ORIGIN_DENIED`.
- **Input & Error Safety:** Rejects repeated scalar params, invalid timestamps/enums/cursors (`422`), unsupported analytics filter combinations (`400`), oversized payloads (`413`, >16 KB) and URLs (`414`, >2048 chars). Internal OS paths and stack traces are strictly redacted from HTTP responses.
- **Normative Schema Reference:** See [openapi.yaml](openapi.yaml) for full parameter definitions and component schemas.
