# Execution, testing and release

Ahmed personally owns and supervises backend architecture, data serving, APIs, scientific correctness, material changes, validation and acceptance. Implementation may be assisted or delegated under his direction. Tools can change at any time. The durable handover is a commit, release identifier, contracts, relevant test output and the next action in 08. No repeated full audits between stages.

| Order | Work and dependencies | Exit evidence |
|---|---|---|
| 1 | Owner reviews this package with any material amendments. | Agreed documentation version and remaining decisions recorded. |
| 2 | Implement complete validated backend on a dedicated branch. Keep frontend changes separate during this stage. | All seven areas supported; owner accepts contracts, launch, release validation and targeted regressions from 04/06. Controlled Git publication requires approval. |
| 3 | Build simple functional frontend using the approved API; preserve Analytics. | Every page and interaction has a working UI, typed scope and error handling ready to exercise. |
| 4 | Connect running frontend and real backend. | Full data paths, navigation, exports and disclosure exercised against validated release. |
| 5 | Demonstrate functional product checkpoint. | C01–C08 pass with real data; mobile and desktop paths work. Record commit, artifact/release and material gaps. Missing functionality blocks this checkpoint. |
| 6 | Evaluate remaining time, visual quality and resources. | Ahmed chooses self, teammate or shared polish; record evidence baseline. |
| 7 | Complete premium UI/UX. | Cinematic Hero and transformation, accessible motion, visual hierarchy and all flagship interactions survive polish. |
| 8 | One comprehensive independent product audit. | Someone independent of the relevant implementation actually runs the integrated candidate, fixes or coordinates material fixes, reruns affected tests and verifies the final commit. Scope below. |
| 9 | Human acceptance and production release. | Ahmed and TA review candidate. Owner authorizes public rollout. Smoke-check deployed origin; retain previous known-good release. |

## Risk-based testing

| Risk | During development | Final independent evidence |
|---|---|---|
| Incorrect scientific keys or values | Cheap full-spine/key reconciliation, negative fixtures, two XAI equations and all 7 safeguards. Fail closed on required scope. | Reconcile seven primary methods, four explainers, scores, exports and paired alignments against frozen artifacts; reproduce selected visible points. |
| Reveal leakage | Assert absence of target data in blind HTTP payloads, local XAI, history bounds and errors. Test change-date and stale responses. | Inspect actual requests, DOM, accessible table, navigation, cache and Back across pre/post states. Validate hour 1, hour 24 and CV/validation/test boundaries. |
| Regression in established EDA | Preserve meaningful baseline tests; compare representative per-tab results and deep links. | Exercise filters, sparse/no-data, reset, exports where supported and observational weather labels. |
| Poor reliability or integration | Test contract shapes, invalid inputs, corrupt/missing release, deterministic paging, concurrency and recovery. | Launch clean native and container environments when available; measure cold start/RSS/P50/P95/bytes under realistic concurrent load. Report untested paths. |
| Product unusable | Key journeys, keyboard, reduced motion, small screens and error/retry. | Test mainstream desktop and mobile browsers at identified versions; keyboard-only and touch, zoom, focus, contrast, table alternatives, 320px reflow and real host performance. |
| Unsafe release | Check input limits, origin policy, log redaction, path allowlists, fixture isolation and dependency configuration. | Verify HTTPS, health/readiness, access to public assets, direct-link refresh, error safety, rollback and production smoke. |

Escalate focused review for changes to replay boundary, scientific identity, reconciliation, export parity or release loaders. Stop dependent work on failed correctness checks. Fix the defect at its source; rerun affected scenarios and the broader suite when shared logic changed. Critical data disclosure, incorrect values, unavailable core workflows or irreproducible launch block release. Minor cosmetic observations can be recorded with disposition. Retain existing meaningful tests; a historical count of 65 is context, not an invariant.

## Managed deployment and human review

Choose a host after node runtime, artifact delivery, memory headroom, cold start, egress, monthly cost and rollback have been measured. Package exact release+manifest, lockfile, build instructions, public frontend origin, API base and environment configuration. Native Node and Docker should launch equivalent releases. Record image/commit/digest and any Docker verification gap. CI builds, tests and validates assets; deploy candidate, probe readiness, smoke-test blind/reveal/EDA/XAI/CSV/direct links, then promote after approval. Keep structured request and startup logs, health checks and built-in monitoring. If readiness or smoke fails, restore previous app plus its manifest/artifacts as a pair, rerun smoke, and record the cause. No extra local software installation without approval.

For human acceptance, ask the TA to enter blind, explain the population, reveal a day, inspect an hour and find the data-quality rule without coaching. Ahmed verifies corresponding evidence and governance boundaries. Both review desktop/mobile, visual impact, clarity and navigation. Resolve material failures before public launch. Update 08 with actual environment, results and verdict.
