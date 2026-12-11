# Product and user journey

Hindcast London is a public historical Energy Intelligence Platform for exploring how household readings become forecasts and how those forecasts were evaluated. The unit throughout is kWh per complete home-hour. The people represented are participating households. The skyline locates the story geographically. It is not an asset map or a measure of total London demand.

## Entry and return

The landing page offers a ready historical replay, a parallel Data Engineering entry, and Explore platform linking directly to all seven workspaces. No registration or compulsory tour. A visitor arriving from a shared URL may start anywhere. The optional Overview offers orientation, results with scope, scale and data quality, milestones and source provenance. Preserve a direct route to Methods and GitHub for reviewers.

| Visitor | First meaningful act | Where the same question leads |
|---|---|---|
| LinkedIn visitor on mobile | Open London at Midnight on an eligible date | Seven days of history and the forecast for the next 24 hours. Reveal actuals by choice or tap an hour to understand the prediction. |
| Data engineer | Enter the pipeline from the landing story | Inspect deduplication, valid/quarantine paths and coverage; follow Gold to target and feature availability. Return to the same history point. |
| Analyst | Deep-link to an Energy Analytics tab | Change season or day type, inspect sample support, return with compatible filters. |
| Scientific reviewer | Open Model Performance or Methodology | Trace a score to its evaluation cohort; inspect an explicitly outcome-selected case; select a supported hour and inspect its decomposition. |
| Returning visitor | Open a shared date/model/hour link | Restore the selected scope. Start blind on a fresh load. Keep replay disclosure explicit. |

## One hour, two questions

A recorded history point links to “How was this value built?” Open the Gold target definition in pipeline context. Individual record lineage needs evidence for that exact record. A forecast point links to “Explain this forecast” with the full identity carried into XAI. For deterministic rules offer “How this method works.” Back navigation restores chart focus, origin and selected hour. The connected route never auto-opens a benchmark comparison.

## Landing narrative and launch

One opening scene and one scale metric. Merge scale into the opening, place the pipeline story next, then use an interactive platform preview, scoped scientific evidence and a final platform/GitHub action. Detailed requirements remain reachable in the workspaces. Eight conceptual storytelling subjects can share sections on short screens. Diagram: [visitor routes](Visual_Assets/Diagrams/journeys.svg).

At release, demonstrate a continuous interaction: midnight → reveal → explain one hour → show how a measured hour was constructed. Close with real validation and a public link after launch. Caption with the target population and historical scope. Use verified scale, source credit and observed results. A benchmark comparison belongs in an optional segment. Publish only after the owner and teaching assistant have accepted the actual experience.

**Proposed first replay.** Choose the earliest eligible origin in the approved origin catalog with full history, a primary XGBoost prediction and validated local XAI. Choose by data completeness alone, independent of forecast error. Persist that origin in the release metadata so the Hero and Lab agree. Treat failure of expected coverage as a validation issue. The example date in visual assets illustrates layout; no outcome-selected case belongs in the default introduction.
