[Hindcast London](../../README.md) / [Documentation](README.md)

# Forecasting and explainability

At midnight, estimate the next 24 hourly averages for participating homes. All 24 predictions must be possible at that instant. The [approved protocol](../config/protocol.json) defines the clock, candidate families, comparison rules and scoring periods.

![Midnight-safe inputs feed expanding-window comparison. Validation freezes the trained and benchmark leaders before the seven methods enter historical replay.](assets/forecast-pipeline.svg)

## What can the model know?

Lead `h` runs from 1 to 24. Its target timestamp is `origin + (h − 1) hours`. At midnight on 10 February 2014, lead 20 predicts 19:00. The 24-hour lag looks up 19:00 on 9 February. It cannot use that morning's observed consumption on 10 February.

| Feature family | Available information |
| --- | --- |
| Calendar and interactions | Sine and cosine terms for hour, weekday and month, a weekend indicator and weekend–hour interactions |
| Exact lags | Demand at the target hour 24, 48 and 168 hours earlier |
| History | Same-hour average across four previous weeks, previous-day mean and maximum |

The [dictionary](../features/dictionary.csv) defines 15 eligible predictors and three blocked weather fields. [Availability checks](../features/availability.csv) cover each origin. [Feature screening](../features/screening.csv) uses only the training prefix of each fold. Model families use different subsets. The target, observed coverage and realised weather cannot enter the predictors.

## Selection before replay

| Stage | Dates, both ends included | Days | Hours |
| --- | --- | ---: | ---: |
| Initial fitting history | 1 Jul 2012 – 31 Jan 2013 | 215 | 5,160 |
| Five expanding-window folds | 1 Feb – 30 Jun 2013 | 150 | 3,600 |
| Validation | 1 Jul – 31 Aug 2013 | 62 | 1,488 |
| Final historical replay | 1 Sep 2013 – 27 Feb 2014 | 180 | 4,320 |

Each 30-day fold extends the prior fitting history. A date cutoff selects all earlier eligible rows, including earlier folds. Cross-validation selects configurations within families. Validation then selects a trained leader and a separate benchmark leader.

**Why XGBoost?** SARIMAX had the lowest validation MAE at 0.009783. XGBoost scored 0.009837, within the protocol's 1% tolerance. Its lower mean fold MAE (0.021154 versus 0.022093) won the tie-break. Weekly Naive led the benchmarks. The [frozen selection](../comparison/selection.json) records both choices.

The four trained families were refitted once on 10,248 hours from July 2012 through August 2013. Fitted parameters stayed fixed during final replay. Completed-day observations entered history only after issuing the day's 24 estimates. **V1 had already examined these dates.** This limits conclusions about performance on unseen future data.

## Historical results

All seven methods use the same 4,320 targets. MAE and root mean squared error (RMSE) are in kWh per complete home-hour. Lower is better. Skill is `1 − MAE(method) / MAE(Weekly Naive)`.

| Method | MAE | RMSE | MAE skill vs. Weekly |
| --- | ---: | ---: | ---: |
| XGBoost | 0.016501 | 0.024626 | +30.02% |
| SARIMAX | 0.018827 | 0.028612 | +20.16% |
| Ridge regression | 0.019305 | 0.027804 | +18.13% |
| Weekly Naive · same hour seven days earlier | 0.023580 | 0.035091 | 0.00% |
| Yesterday Naive · same hour one day earlier | 0.024478 | 0.039530 | −3.81% |
| Four-week mean · same hour on four prior weeks | 0.027476 | 0.039463 | −16.52% |
| ARIMA | 0.116570 | 0.149529 | −394.35% |

XGBoost beat Weekly on daily MAE on **125 of 180 days**. SARIMAX led at the first two horizons. For a different objective, Ridge led [one-hour peak capture](planner.md#compare-strategies). The 30.02% figure measures relative forecast error reduction only.

![Model Performance with all seven MAE bars on a shared scale, including ARIMA](assets/models.webp)

**Check the calculation.** In [scores.csv](../comparison/scores.csv), filter to `phase=test`, `slice=all`, `slice_value=all` and `metric=mae` for the primary configurations. Compare XGBoost and Weekly on rows with 180 days and 4,320 hours. The displayed values give `1 − 0.016501 / 0.023580 ≈ 30.02%`. The [scientific findings](findings.md) cover paired uncertainty, bias, peak timing and subgroup exceptions. [Explore Model Performance →](https://london-energy-forecasting.duckdns.org/models)

## Explaining a forecast

**Global summaries** describe patterns across predictions. For the final XGBoost forecasts, lag features had the largest mean absolute grouped contribution. See [ML summaries](../out/ml/global_xai.csv) and [statistical summaries](../out/stat/global_xai.csv). A global ranking cannot explain a particular hour.

**Local contributions** reconstruct a specific estimate from a baseline and signed terms. XGBoost uses native TreeSHAP contributions. Ridge uses a linear decomposition relative to its training reference. Their baselines differ, so comparing raw contribution sizes across the two can mislead. Deterministic benchmarks can be explained directly by their lookup rules.

**From an hour to a suggestion.** For the suggested window, the planner sums each hour's baseline once and groups signed effects across the hours. It checks that these reconstruct the combined forecast, then ranks groups by absolute net contribution. The sign supplies the direction for up to three plain-language drivers. A failed reconciliation leaves the arithmetic reason for selecting the window available without inventing drivers.

[Local ML evidence](../out/ml/local_xai.parquet) · [Statistical explanations](../out/stat/local_xai.parquet) · [Example in the planner](planner.md#why-these-hours)

## Revisit an experiment

- [Statistical notebooks](../statistical/) cover ARIMA, SARIMAX, benchmark rules and explanation checks. [ML notebooks](../ml/) cover Ridge, XGBoost, explanations and unified comparison. Inspect [statistical](../out/stat/fits.csv) and [ML](../out/ml/fits.csv) fit records beside [representative cases](../comparison/cases.csv).
- [Four persisted model bundles](../models/) support cold reload. The web app instead reads stored results. [Trace a value to the screen →](application.md#trace-one-prediction)
- The [operations guide](operation_guide.md) distinguishes reading results from regenerating them. Final-stage runners require existing CV and validation ledgers. SARIMAX refits can vary with numerical threading. See the [release decisions](scientific_release_decisions.md) and [acceptance record](acceptance.md) for the scope of verification.
