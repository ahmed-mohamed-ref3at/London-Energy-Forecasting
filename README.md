# Hindcast London · Smarter Energy Campaigns

**[Open Campaign Planner](https://london-energy-forecasting.duckdns.org/)** &nbsp; · &nbsp; [Product tour](v2/docs/planner.md) &nbsp; · &nbsp; [Engineering guides](v2/docs/README.md) &nbsp; · &nbsp; [Run locally](#run-locally)

**Which two hours should households shift electricity use away from?** Hindcast London helps energy providers plan campaigns in a historical simulation. It uses machine learning to forecast hourly demand, suggests a window and lets you check your choice against London smart-meter readings.

<!-- PRODUCT_FILM: After publication, wrap the image below in the YouTube link and update the caption. -->
![Which two hours? Hindcast London product film, 2 minutes 24 seconds](v2/docs/assets/which-two-hours.jpg)

*Product film coming to YouTube.* [Try the day featured in the film](https://london-energy-forecasting.duckdns.org/?day=2014-02-10)

## One day in Campaign Planner

When many households run appliances at once, demand rises. Moving flexible tasks like laundry to quieter hours could ease that pressure. The challenge for a campaign planner is that the busiest hours change from day to day.

On **10 February 2014**, the midnight XGBoost forecast pointed to **19:00–21:00**. The planner suggested those hours because they had the highest combined forecast. Yesterday’s usage had the largest influence on the prediction.

![Campaign Planner with the two-hour suggestion, forecast curve and a user-selected Incentive campaign before reveal](v2/docs/assets/planner.webp)

Choose **Awareness**, **Incentive** or **No Campaign**. Keep the suggestion or change the timing, then reveal actual demand. On this day, the suggested window caught the 19:00 peak and matched the busiest two hours. [See the explanation, reveal and decision history](v2/docs/planner.md).

This historical simulation covers participating trial homes. It does not forecast the live grid, contact households, issue rewards or measure how people respond.

## How well did it work?

The same **180 days** answer two different questions. The period runs from 1 September 2013 through 27 February 2014 and was previously examined in V1. Treat it as a historical replay.

| Question | Historical result |
| --- | --- |
| How close were the hourly forecasts? | Across 4,320 hours and seven methods, XGBoost had the lowest mean absolute error (MAE). Its MAE was **0.016501** kWh per complete home-hour, **30.02% lower** than the Weekly Naive benchmark (**0.023580**). Weekly Naive repeats the same hour from seven days earlier. |
| Which one-hour window caught the daily peak? | Ridge caught **148/180** peaks, XGBoost **145/180** and a fixed 18:00 start **57/180**. With two hours, Ridge and XGBoost each caught **179/180**. |

Ridge picked the peak hour most often even though XGBoost tracked the full daily curve more closely on average. Neither measure estimates electricity or financial savings.

[Compare all seven forecasts](v2/docs/forecasting.md#historical-results) &nbsp; · &nbsp; [Check all five timing strategies](v2/docs/planner.md#compare-strategies)

## From smart meters to a decision

![Offline processing turns London meter readings into an hourly panel and forecast artifacts. Express serves the release to a React planner where a person chooses hours and reveals demand.](v2/docs/assets/system.svg)

| Engineering stage | What to explore |
| --- | --- |
| [Data engineering](v2/docs/data-pipeline.md) | PySpark ingestion, duplicate and clock audits, and household coverage turn **167,932,474 half-hour readings** from **5,561 households** into **19,864 hourly panel rows**. One has no usable target. |
| [Forecasting and explainability](v2/docs/forecasting.md) | Midnight availability checks, expanding-window validation, four fitted models and three benchmarks. Trace a prediction to its signed feature contributions. |
| [Application and deployment](v2/docs/application.md) | A Node.js and Express API validates 43 release artifacts and serves saved forecasts to React and TypeScript. Follow the reveal boundary, regression tests and production build. |
| [Advanced Mode](https://london-energy-forecasting.duckdns.org/advanced) | Explore historical patterns, replay Forecast Lab, compare model errors and inspect explanations for individual hours. |

[Explore the root guides](v2/docs/README.md#root-navigation) &nbsp; · &nbsp; [Working directories and scientific records](v2/docs/README.md#technology-and-repository-map)

## Run locally

Use Node.js 20+ and npm with a complete checkout. Keep the [release files](v2/docs/consumer_artifact_manifest.json) at their repository paths. The app uses saved results, so no Python training step is needed.

**Terminal 1** · Start the release API from the repository root.

```powershell
cd v2/web/backend
npm ci
npm run build
npm run start:release
```

**Terminal 2** · Start the frontend from the repository root.

```powershell
cd v2/web/frontend
npm ci
npm run dev
```

Check [API health](http://localhost:4000/api/health), then open [the local app](http://localhost:5173). For another API port, set `VITE_API_PROXY` to the API base URL before starting Vite. See [startup modes and verification](v2/docs/application.md#running-the-release).

## Contributors

- Ahmed Mohamed Refaat
- Noura Maher Elamin
- Joyce George
- Bishoy Ashraf
- Youssef Wael Mahmoud

## Acknowledgments and data sources

- [Low Carbon London smart-meter trial](https://data.london.gov.uk/dataset/smartmeter-energy-consumption-data-in-london-households-vqm0d) via London Datastore, with thanks to the participating households.
- [Open-Meteo ERA5](v2/docs/weather.md), derived from Copernicus Climate Change Service reanalysis under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), supports retrospective analytics only.
- [Visual credits](v2/docs/planner.md#visual-credits) · [Methodology and governance](https://london-energy-forecasting.duckdns.org/methods)
