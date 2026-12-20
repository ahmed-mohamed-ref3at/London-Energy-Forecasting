[Hindcast London](../../README.md) / [Documentation](README.md)

# Which two hours?

[Open 10 February 2014](https://london-energy-forecasting.duckdns.org/?day=2014-02-10) and try the decision from the film. You have the day's forecast and a two-hour campaign. Would you start at 18:00 or wait another hour?

## Choose a window

A campaign targets the hours **to shift usage away from**. Message delivery time and the replacement time for running an appliance are outside the simulation.

![Forecast and suggested campaign controls before demand is revealed](assets/planner.webp)

The model supplies 24 hourly estimates. For a two-hour campaign, the planner compares 23 possible consecutive pairs within the day. It suggests the pair with the largest sum, breaking ties in favour of the earliest start. The busiest pair can even exclude the highest individual hour.

- **Check the context.** The recent peak comparison counts complete days in the preceding 30 days with a lower peak than today's forecast maximum. It describes relative size. The previous seven days show how much timing varies.
- **Choose the campaign.** Awareness asks households to shift use. Incentive represents a reward offer. Both use the same timing calculation. No Campaign skips timing and lets you inspect the day without receiving a score.
- **Set the hours.** Pick one to four consecutive hours. Accept the suggestion, adjust the start on the chart or use the time selector. A window ending at 21:00 excludes the hour starting at 21:00.

## Why these hours?

![The expanded explanation highlights yesterday, last week and recent consumption trends for 19:00–21:00](assets/drivers.webp)

On this date, yesterday's electricity use raised the forecast most. The other two displayed factors raised it too. These are contributions to the forecast level for the suggested hours. They cannot establish why households used electricity or why one pair beat every alternative. [How local explanations are built →](forecasting.md#explaining-a-forecast)

## Reveal and review

Select **Reveal actual demand** to compare your timing with what happened. In the example, a person chose Incentive and kept 19:00–21:00.

![After reveal the chart overlays actual and forecast consumption. The selected hours caught the peak and achieved 100% coverage.](assets/reveal.webp)

At 19:00 the forecast was **0.779** and the observed value was **0.782 kWh per complete home-hour**. This was the actual peak. The same two hours also had the largest observed sum, giving 100% demand coverage. That percentage compares two windows of equal length. It does not mean all daily demand fell within two hours.

**Performance → My Decisions** keeps the latest completed decision per date in this browser. Review notes, filter results, export CSV or replay a day. Skipped days count towards days reviewed but do not enter timing averages. The personal fixed-schedule comparison uses matching logged dates and durations. Its denominator can differ from the study below.

## Compare Strategies

[Open Performance](https://london-energy-forecasting.duckdns.org/performance?day=2014-02-10&tab=strategies), choose **1 hr** and set the fixed start to **18:00**. Each strategy selects a window before reveal on the same 180 days, 1 September 2013 through 27 February 2014. V1 already examined this period.

![One-hour comparison with all five strategies and their peak counts](assets/strategies.webp)

| Timing rule | Peaks captured | Peak capture rate | Mean demand coverage |
| --- | ---: | ---: | ---: |
| Fixed at 18:00 | 57/180 | 31.7% | 97.2% |
| Fixed at 20:00 from summer validation | 4/180 | 2.2% | 94.0% |
| Same day last week | 144/180 | 80.0% | 99.4% |
| Ridge forecast | 148/180 | 82.2% | 99.7% |
| XGBoost forecast | 145/180 | 80.6% | 99.6% |

**Why can 31.7% and 97.2% both be right?** A window can miss the exact peak and still include an hour almost as busy.

- **Peak capture rate** divides days whose selected window included the highest observed hour by all eligible days.
- **Demand coverage** divides the observed sum in the chosen window by the highest observed sum for the same duration that day. Average the valid daily percentages for mean coverage. The best actual window is available only after reveal.

The summer rule chose 20:00 on the 62 validation days in July and August 2013, maximising peak capture, then mean coverage, then preferring the earliest start. It caught 30/62 validation peaks before being frozen. Its 4/180 result shows how poorly that hour transferred to the later months.

**Duration changes the comparison.** At two hours, an 18:00 start captured 175/180 peaks and both forecasts captured 179/180. At four hours, the fixed 18:00 start and XGBoost each captured 179/180. These are timing comparisons only. The trial replay contains no response to a simulated campaign.

## Advanced Mode

[Open Advanced Mode](https://london-energy-forecasting.duckdns.org/advanced) for a separate view of the underlying data. The overview below starts on 1 February 2013. It puts a week of history beside a 24-hour prediction. Forecast Lab lets you choose another origin and method. Model Performance and XAI expose the [scores and explanation evidence](forecasting.md).

![Advanced Mode overview showing the boundary between observed history and the next 24 forecast hours](assets/advanced.webp)

## Visual credits

The interface captures come from the deployed Hindcast London application. The banner pairs the project logo with an AI-generated illustration of London from the product film *Which Two Hours?* The houses are illustrative. No participant locations are shown.
