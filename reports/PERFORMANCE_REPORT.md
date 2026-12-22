# Performance Benchmark & Optimization Report — Hindcast London

**Date:** 2026-12-22
**Environment:** Windows, Node.js v26.9.0, `DATA_MODE=release` (43 SHA-256 verified artifacts loaded into memory)

---

## 1. Backend Startup & Endpoint Latency Baseline (Uncompressed)

Measured against a live `DATA_MODE=release` Express server (`10` sequential requests per endpoint after readiness):

- **Cold-start & SHA-256 Verification Time:** **21.79 s** (verifies all 43 manifest digests, parses Parquet & CSV tables via `hyparquet`, and indexes 392 origins × 7 methods × 24 hours + 37,632 local XAI keys in memory).

| Endpoint | HTTP Status | Payload Size (Raw) | Avg Latency | p50 Latency | p95 Latency |
| :--- | :---: | ---: | ---: | ---: | ---: |
| `GET /api/live` | 200 | 18 B | 3.35 ms | 3.06 ms | 4.79 ms |
| `GET /api/health` | 200 | 660 B | 2.10 ms | 2.14 ms | 3.01 ms |
| `GET /api/meta` | 200 | 41,361 B | 5.83 ms | 5.27 ms | 11.00 ms |
| `GET /api/planner/day` | 200 | 26,896 B | 9.13 ms | 8.73 ms | 14.05 ms |
| `GET /api/planner/strategies` | 200 | 28,126 B | 7.89 ms | 2.28 ms | 58.85 ms *(1st call compute + cache)* |
| `GET /api/forecast` (blind) | 200 | 12,041 B | 1.64 ms | 1.44 ms | 3.52 ms |
| `GET /api/forecast` (reveal) | 200 | 19,561 B | 1.57 ms | 1.26 ms | 2.77 ms |
| `GET /api/comparison` | 200 | 2,437 B | 3.12 ms | 2.77 ms | 6.87 ms |
| `GET /api/analytics?view=profile` | 200 | **3,649,629 B** | 76.05 ms | 74.95 ms | 112.02 ms |

---

## 2. Optimization Implemented: Zero-Dependency HTTP Gzip Compression

Added built-in `node:zlib` (`gzipSync`) compression in `v2/web/backend/src/app.ts` (`sendEnvelope`) for JSON responses ≥ 10 KB when the client advertises `Accept-Encoding: gzip`, setting `Content-Encoding: gzip` and `Vary: Origin, Accept-Encoding`.

### Measured Before vs. After Wire Size

| Endpoint | Raw Size | Gzip Wire Size | Bandwidth Reduction | Encoding Verified |
| :--- | ---: | ---: | ---: | :---: |
| `GET /api/analytics?view=profile` | 3,649,629 B | **292,752 B** | **−91.98%** | `gzip` |
| `GET /api/planner/strategies` | 28,334 B | **3,249 B** | **−88.53%** | `gzip` |
| `GET /api/meta` | 41,365 B | **5,900 B** | **−85.74%** | `gzip` |
| `GET /api/planner/day?origin=2014-02-10T00:00:00` | 26,896 B | **7,643 B** | **−71.58%** | `gzip` |

**Impact:** Cuts the largest analytics payload from **3.65 MB** down to **292 KB** over the network while keeping sub-10 KB responses uncompressed to avoid unnecessary CPU overhead.

---

## 3. Frontend Production Bundle Profile (`vite build`)

`tsc --noEmit && vite build` completed in **8.21 s** (197 modules transformed):

| Bundle Asset | Raw Size | Gzip Size | Notes |
| :--- | ---: | ---: | :--- |
| `dist/index.html` | 0.89 kB | 0.48 kB | Entry HTML |
| `dist/assets/index-*.js` | 398.13 kB | **116.56 kB** | Standard Mode (Campaign Planner) main bundle |
| `dist/assets/Advanced-*.js` | 371.11 kB | **94.64 kB** | Lazy-loaded code-split chunk (`React.lazy`) |
| `dist/assets/index-*.css` | 145.50 kB | **29.80 kB** | Main stylesheet |
| `dist/assets/Advanced-*.css` | 27.71 kB | **5.00 kB** | Lazy-loaded Advanced Mode stylesheet |
| Background `.webp` illustrations (6 files) | 1.48–2.65 MB each | — | Theme-selected CSS backgrounds; future optimization opportunity via responsive `srcset` / lower-bitrate WebP re-encoding |
