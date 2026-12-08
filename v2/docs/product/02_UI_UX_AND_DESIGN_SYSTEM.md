# UI, UX and design system

## Art direction

Use a night photograph of the Thames, negative space, off-white typography and one brass action on ink. London at Midnight is the scene title; Hindcast London is the platform. Workspace content uses warm paper, ink text, fine rules and short chart labels. Proposed typography is Instrument Serif for large editorial titles, Inter for navigation, text and numerals. Use local system fallbacks; approve image/font rights before public release. Colors, spacing, breakpoints and motion defaults are in [tokens](Technical_Assets/design-tokens.json).

## Screen atlas

| Area | Desktop wireframe | Presentation reference |
|---|---|---|
| Landing | [Screen](Visual_Assets/Wireframes/Landing.svg) | High-fidelity photographic concept (`Landing.png`, retained offline to avoid 2.03 MB binary bloat; see [Landing wireframe](Visual_Assets/Wireframes/Landing.svg)) |
| Overview | [Screen](Visual_Assets/Wireframes/Overview.svg) | Seven-area index, scope, support and milestones |
| Analytics | [Screen](Visual_Assets/Wireframes/Analytics.svg) | Five existing analytics workspaces |
| Forecast | [Screen](Visual_Assets/Wireframes/Forecast.svg) | [High fidelity](Visual_Assets/Mockups/Forecast.svg) |
| Performance | [Screen](Visual_Assets/Wireframes/Performance.svg) | Evidence explorer with optional cases |
| XAI | [Screen](Visual_Assets/Wireframes/XAI.svg) | [High fidelity](Visual_Assets/Mockups/XAI.svg) |
| Engineering | [Screen](Visual_Assets/Wireframes/Engineering.svg) | [High fidelity](Visual_Assets/Mockups/Engineering.svg) |
| Methodology | [Screen](Visual_Assets/Wireframes/Methodology.svg) | Time windows, selection and provenance |

[Mobile flagship layouts](Visual_Assets/Mockups/Mobile.svg) · [Analytics tab layouts](Visual_Assets/Wireframes/Analytics-tabs.svg) · [Replay and XAI details](Visual_Assets/Wireframes/Detail-states.svg). The generated landing concept establishes photographic composition. Its sparkline is illustrative. Add a date, recorded clock, unit and a visible empty future interval in the production version. All workspace shapes and values in the mockups illustrate layout. Use API data in the functional checkpoint.

## Composition and controls

Desktop hero: header brand and Explore platform, single title, one scale figure, primary Open Forecast Lab and secondary Explore the data journey. Keep controls for date, models, filters and comparison inside the Lab. Use the same selected origin and history across the transition. First scroll: two half-hour readings become an eligible home-hour, then join the panel average; distinguish a teaching example from real records. Next: one preview with text selectors for analytics, forecast and explainability. End with evaluation scope and engineering evidence.

Forecast uses a wide central plot with a compact point inspector. Highlight the 24-hour interval and separate it from the compressed 168-hour history; label changes in scale. Engineering uses a selectable pipeline map plus one detail surface for decisions, quality and inputs/outputs. XAI opens local or global depending on entry context, uses a model-specific figure, and keeps scientific details in an expander. Remaining layouts use the visual grammar of the atlas. Keep direct sidebar navigation on desktop and a labeled menu on mobile.

## Interaction and accessibility

Use near-black ink for history, blue for forecast, dashed dark green with explicit label for revealed actuals. Pair positive/negative contributions with direction, sign and text. Use one shared tooltip/readout that also works with keyboard and touch. Provide equivalent table access, axis units and sample counts, visible focus, descriptive control names and status announcements. Suggested touch target 44 px. On mobile stack the plot, hour control and one action before optional inspectors. Permit chart/table scrolling locally; avoid horizontal page scrolling at 320 px or loss of actions at 200% zoom.

Reserve cinematic motion for the hero transition and pipeline transformation. Other transitions can use short opacity or position changes. No mandatory playback, scroll hijacking or autoplay sound. Reduced motion uses the same settled frames, action and focus order. Avoid binding the only route to hover. Hero background is decorative and must not delay navigation or hide readable text. Test contrast on the photograph and in charts during visual acceptance.

Review the earlier design reference for participatory reveal, [ONS interactive charts](https://www.ons.gov.uk/peoplepopulationandcommunity/healthandsocialcare/healthandlifeexpectancies/articles/youdrawthecharts60yearsofchange/2017-10-24). Here the visitor reveals a published historical outcome instead of drawing an invented prediction. Visual implementation may refine spacing and composition within this direction.

[Pipeline, performance and model-specific detail layouts](Visual_Assets/Wireframes/Investigation.svg). In the engineering view make quarantine reasons and input/output grain explicit. In comparison views keep model-specific attribution units separate. On mobile provide a previous/next hour control or a labeled hour list as an alternative to selecting small plot marks.
