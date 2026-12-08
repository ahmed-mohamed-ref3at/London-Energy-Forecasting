# Hindcast London
## Product and delivery specification · 8 December 2026

Start with the external presentation walkthrough (`Human_Review.pdf`, retained in the owner's offline documentation package and intentionally excluded from Git to avoid 3.57 MB binary bloat) for a walkthrough with the teaching assistant. For development, read [current state](08_PROJECT_STATE.md) and the specification for the area you are changing. This package is integrated into `v2/docs/product/` for Phase 5 execution.

| Document | Owns |
|---|---|
| [01 PRODUCT AND USER JOURNEY](01_PRODUCT_AND_USER_JOURNEY.md) | Product scope, paths and launch narrative |
| [02 UI UX AND DESIGN SYSTEM](02_UI_UX_AND_DESIGN_SYSTEM.md) | Composition, wireframes and visual decisions |
| [03 FUNCTIONAL REQUIREMENTS](03_FUNCTIONAL_REQUIREMENTS.md) | Observable behavior and acceptance by area |
| [04 BACKEND SPECIFICATION](04_BACKEND_SPECIFICATION.md) | Serving architecture and contract boundaries |
| [05 FRONTEND AND INTEGRATION](05_FRONTEND_AND_INTEGRATION.md) | Client state, real integration and visual handover |
| [06 SCIENTIFIC INTEGRITY AND XAI](06_SCIENTIFIC_INTEGRITY_AND_XAI.md) | Scientific truth, time and explanation contracts |
| [07 EXECUTION TESTING AND RELEASE](07_EXECUTION_TESTING_AND_RELEASE.md) | Execution order, tests and release evidence |
| [08 PROJECT STATE](08_PROJECT_STATE.md) | Baseline, unresolved work and next action |

**Authority.** Frozen A4.final artifacts and the locked protocol govern science. The inspected commit governs claims about existing code. The owner's latest decisions govern scope, ownership and delivery sequence. Text marked **proposed** is an implementable, reversible default. Reference screens depict intended behavior. A code path, design or target count is not a passing runtime test.

**Portable assets.** [API proposal](Technical_Assets/openapi.proposed.yaml), [design tokens](Technical_Assets/design-tokens.json), [artifact digest reference](Technical_Assets/release-reference.json). [Visual index](02_UI_UX_AND_DESIGN_SYSTEM.md) links all screens. Diagrams are standalone SVGs. Open the extracted folder to follow relative links. Numeric examples inside design assets are illustrative unless explicitly identified as documented counts. Do not import mockup data into the app.

**Continuation.** Scope/behavior changes go in their owning document. Update only the changed evidence, blocker and next action in 08 at a material checkpoint. Runtime launch instructions, finalized OpenAPI and verified consumer manifest belong to the eventual repository implementation. No coding tool or account is required to interpret this handover.
