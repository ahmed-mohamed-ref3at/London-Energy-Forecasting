# Security & Reliability Review — Hindcast London

**Review Date:** 2026-12-22
**Reviewer:** Automated Security & Architecture Review
**Overall Posture:** **STRONG (Production-Ready, Fail-Closed Design)**

---

## 1. Secret & Credential Scan

Scanned all `.ts`, `.tsx`, `.js`, `.mjs`, and `.py` source files across `v2/web/backend/src`, `v2/web/frontend/src`, `v2/ml`, `v2/statistical`, `v2/data_prep`, and `scripts/` for:
- Cloud & API key patterns (`AKIA...`, `AIza...`, `sk-...`, `ghp_...`)
- Hardcoded credential assignments (`password=`, `secret=`, `api_key=`)
- Dangerous client/server execution sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `exec(`)

**Result:** **0 secrets, 0 exposed credentials, 0 unsafe DOM/eval sinks found.** (The only pattern match was standard `RegExp.exec()` in `v2/web/frontend/src/components/eda/WeatherTab.tsx:31-32`.)

---

## 2. Backend API Security Controls (`v2/web/backend/src/app.ts`)

| Control | Implementation | Status |
| :--- | :--- | :--- |
| **Read-Only Surface** | All 16 API endpoints are strictly `GET` (plus `OPTIONS` preflight); no state-mutating endpoints or database writes. | Verified |
| **Fail-Closed Integrity** | `releaseLoader.ts` validates SHA-256 digests of all 43 artifacts against `consumer_artifact_manifest.json` before readiness; tampered, synthetic, or path-traversing artifacts force HTTP `503`. | Verified (79/79 tests) |
| **CORS Allowlist** | Strict exact-origin matching against `CORS_ORIGINS` (defaulting to localhost dev/preview ports); denied `OPTIONS` preflights return HTTP `403`. | Verified |
| **Security Headers** | `X-Powered-By` disabled; sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and (added in this review) `Permissions-Policy: geolocation=(), microphone=(), camera=()`. | Verified |
| **Input & Resource Bounds** | Strict enum/timestamp/horizon validation (`validators.ts`), repeated scalar query parameter rejection, `MAX_QUERY_STRING_LENGTH` (HTTP `414`), `express.json({ limit: "16kb" })` (HTTP `413`). | Verified |
| **Error Redaction** | Centralized error handler redacts internal file paths and stack traces via `sanitizeClientErrorMessage()`. | Verified |
| **Container Hardening** | `Dockerfile` uses `node:22-alpine`, installs production-only deps (`--omit=dev`), runs as non-root `USER node`; `docker-compose.yml` enforces `read_only: true` and `no-new-privileges:true`. | Verified |

---

## 3. Configuration & Environment Hygiene

- `.gitignore` explicitly excludes `.env`, `.env.*`, `*.pem`, `*.pfx`, `*.key`, and `*.sqlite*`, while whitelisting `!.env.example`.
- Added clean, non-secret templates:
  - [`v2/web/backend/.env.example`](../v2/web/backend/.env.example)
  - [`v2/web/frontend/.env.example`](../v2/web/frontend/.env.example)

---

## 4. Residual Observations

1. **Unused Package (`cors` / `@types/cors`):** Declared in `v2/web/backend/package.json` but unused because `app.ts` handles CORS directly. Removing it in a future lockfile refresh will slightly trim the dependency tree.
2. **No Rate Limiting in Express:** For public internet deployments, rate limiting and TLS termination should be enforced at the reverse proxy / CDN edge (e.g., Nginx, Caddy, or Cloudflare), as is standard for containerized Node.js APIs.
3. **Browser `localStorage`:** Standard Mode stores a user's personal replay log locally in browser storage only—no PII or credentials are transmitted to or stored on the server.
