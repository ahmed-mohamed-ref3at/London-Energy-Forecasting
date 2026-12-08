# Frontend and integration

Build on the existing React, TypeScript, Vite, router and typed API client. See [baseline and paths](08_PROJECT_STATE.md). Keep route orchestration, data queries and presentation distinguishable by responsibility. Start with existing components and local state. Introduce shared state only where navigation requires it. A CSS/layout change must not alter scientific units, query filters or data lifecycle.

## State ownership

| State | Owner / lifetime | Restoration and invalidation |
|---|---|---|
| Release, capabilities, supported dates/methods | API; client caches by release | On release change refetch catalog, clear old data and reset reveal. |
| Selected origin, primary method, hour, analysis tab and compatible filters | Route/search parameters | Deep links and Back restore. Validate on load. Preserve legacy analytics links and tab keyboard semantics. |
| Fit/config, phase/fold, point identity | Server-resolved scientific identity | Carry verified full key into XAI. A URL containing an unavailable scope produces a clear scoped error. |
| Reveal | Explicit session interaction for this release and origin | Fresh deep links start blind. Date change clears it. Never hydrate prior actuals into blind charts, tooltips, tables or accessible descriptions. |
| Focus, expanded inspector, hover and drawer | Presentation | Restore point focus on returning. A mobile tap and a keyboard selector expose the same information. |

Flow: request capability and scope → cancel/ignore stale request → validate envelope/release and synthetic flag → render typed state → expose next action. Cache key includes release, scope, method, filters and disclosure. Avoid prefetch of target-day actuals before explicit reveal. Perform the same-origin navigation from Hero to Lab with a shared history-series representation. If a supported selection cannot be restored, expose the reason and choices instead of silently switching models.

## Preserve existing routes

The existing root is Overview. Proposed mapping puts the narrative landing at root, Overview at a named workspace route, and retains /analytics, /forecast, /models and /methods entry points. Extend routing with Engineering and XAI. Keep old query meaning including analytics view/profile links. The workspace menu reaches all seven destinations. Mobile moves filters into a disclosure and places the hour inspector below the plot.

## Real integration checkpoint

Drive C01–C08 on real release data using a running client and API. Select eligible days and all supported methods; verify one CV, validation and test case from API to chart to XAI. Change dates rapidly, navigate Back, use direct links, retry an unavailable response and export active rows. Compare history, timestamps, units, release and sample counts to the backend. Screens may use simple styling. Every approved route, export, explanation, source link and empty state must work at this point. Fixture/test-only modes are isolated from the product startup path.

## Visual handover

Hand over the commit, run instructions, functional acceptance evidence, current OpenAPI, [visual atlas](02_UI_UX_AND_DESIGN_SYSTEM.md) and tokens. Choose who polishes the UI at this checkpoint. The polish may change layout, chart components, labels, animation, focus and touch behavior while retaining typed inputs, query semantics and state transitions. Route any required API/semantic change to Ahmed. Recheck the affected journeys after changes. Share one reproducible case and an image of the actual issue for a visual defect; avoid duplicating entire project context. Never copy model or artifact-loading code into the browser.
