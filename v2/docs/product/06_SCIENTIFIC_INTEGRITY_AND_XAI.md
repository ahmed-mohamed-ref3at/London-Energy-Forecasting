# Scientific integrity and explainability

## Authority and population

Use the [locked V2 protocol](https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting/blob/1a667abe22404ffdff302c7452b201a290ab6aca/v2/config/protocol.json), [frozen selection](https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting/blob/1a667abe22404ffdff302c7452b201a290ab6aca/v2/comparison/selection.json), [published findings](https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting/blob/1a667abe22404ffdff302c7452b201a290ab6aca/v2/docs/findings.md), [operating guide §16](https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting/blob/1a667abe22404ffdff302c7452b201a290ab6aca/v2/docs/operation_guide.md) and the latest [acceptance entry](https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting/blob/1a667abe22404ffdff302c7452b201a290ab6aca/v2/docs/acceptance.md). A4.final is approved for operational consumption of published ledgers. A5.slice, A5.candidate and A6 remain pending in the inspected record. Approval and prior tests apply only to their actual scope.

Documented source scale is 167,932,474 readings, 167,811,461 valid readings and 5,561 valid households. These are different grains. A home contributes in an hour only if both half-hour readings are valid. Sum its qualifying pair; divide the sum across qualifying homes by the number of such homes. Zero denominator gives null. Target is avg_kwh_per_complete_home in kWh per complete home-hour. Preserve historical panel coverage, nulls and quarantine decisions. Never impute evaluation labels or claim citywide demand. Data construction illustration: 0.20 + 0.30 = 0.50 kWh for one eligible home; a second home with one reading stays out of numerator and denominator.

## Evaluation and time

Recorded meter-clock timestamps are timezone-naive. Retain the string and never convert it through the browser's local timezone. Physical UTC alignment is unverified. Origin is 00:00 recorded time, h=1 is 00:00, h=24 is 23:00. History is [origin−168h, origin). Issue all 24 predictions before adding observations from the forecast day. Weather from ERA5 is retrospective only (assumed_gmt); observed home counts and realized weather are unavailable as target-day forecast inputs. Pre-origin covariates obey interval-end availability; learned preprocessing fits only the training prefix. Preserve common support, availability and screening.

Training window begins 2012-07-01; five expanding-prefix scoring folds of 30 days start 2013-02-01 and end 2013-07-01 exclusive. Validation is [2013-07-01, 2013-09-01), final test [2013-09-01, 2014-02-28). Five-fold mean MAE selects eligible configurations under frozen tie rules; validation selects best trained and best benchmark separately. Frozen final recipes refit on train+validation before test scoring. V1 exposed the final period. Describe this limitation whenever reporting final performance.

| Frozen method | Configuration or rule | Final MAE over 4,320 hours |
|---|---|---:|
| XGBoost | xgb_cal_int_lag_hist_default | 0.016501 |
| SARIMAX | sarimax_lag168 | 0.018827 |
| Ridge | ridge_cal_int_lag_hist_a0p1 | 0.019305 |
| Weekly | y[t−168h] | 0.023580 |
| Yesterday | y[t−24h] | 0.024478 |
| Four-week | Mean of 4 valid same-hour weekly lags | 0.027476 |
| ARIMA | arima_101 | 0.116570 |

A4.final XGBoost MAE is 30.02% lower than Weekly on this window. The V1 comparator loss refers to earlier work. Avoid extrapolation to future performance, a single day or all subsets. MAE uses absolute error, bias uses prediction minus actual, skill uses 1−MAE/MAE_ref (null for zero denominator). Bootstrap compares paired daily MAE difference with 180 days, 2,000 replicates, 7-day primary blocks and 14-day sensitivity. Label the one supported interval with its metric and comparison. It is not an hourly forecast uncertainty band.

## Scientific input contracts

Use ORIG for eligibility; BASE and ENRICH for historical measurements/retrospective context. Stat/ML prediction ledgers and BEN contain 174,240 total rows including experiments. Seven primary configurations span 392 origins (150 CV + 62 validation + 180 test), yielding 65,856 points. Four trained families have 37,632 primary point explanations across phases and 385,728 component rows. The historical verification of 17,280 final explanations is a subset. Reconcile row counts AND exact keys. Signed components within a group sum per forecast before absolute values are averaged. Numeric attribution scales depend on each model's reference.

| Family | This hour / reference | Overall behavior / presentation |
|---|---|---|
| ARIMA | last_innovation; contribution of the observed 23:00 innovation relative to the conditional one-step expectation; neutral innovation supplies base | One state revision, fitted parameters and unit impulse response by horizon. |
| SARIMAX | reference_exog; cloned model state with exogenous inputs at transformed training means; deviations give exogenous contributions | Group lag, calendar and interaction contributions. Show state response on a separately labeled scale. |
| Ridge | linear_centered; signed coefficient times deviation from training transformed-feature mean, plus centered base | Signed additive bars or waterfall; group magnitudes with reference and units. |
| XGBoost | tree_contrib; native pred_contribs, tree-path background; stored bias/base plus signed components | TreeSHAP waterfall; group magnitudes for the selected fit/scope. Published final max additive error about 4.168e−7. |
| Three benchmark rules | Rule and required historical timestamp(s); Four-week requires all four | Explain deterministic recipe. No fitted attribution artifact. |

Plain-language readout: “This input moved the model's prediction up/down relative to its reference.” Feature attribution does not establish a cause of household behavior. Show grouped remainder or all components. Advanced details expose the fit, reference, release, artifact identity, reconstruction, current absolute reconciliation differences, and max across an explicitly stated scope. Maximum reconstruction error measures arithmetic agreement with a prediction; forecast error requires revealed actual consumption.

## Seven mandatory import/serving safeguards

1. Verify identity, restore path and full release SHA-256 before import. Registered CRLF protocol bytes and Git LF bytes have distinct documented hashes. Restore or explicitly verify the registered representation; never waive integrity for a mismatch.
2. Declare prediction scope first. Equality of full key sets in both directions is mandatory: method_id, config_id, fit_id, phase, fold_id, origin, target_ts, h. A declared full day has all 24 horizons. For cross-method comparisons join on phase, fold, origin, target_ts, h and verify actual agreement.
3. Require midnight recorded origin, integer h in 1–24, and target_ts = origin + (h−1) hours.
4. Base, every contribution, point and linked y_pred are finite. All component rows for a key share one consistent base and point.
5. Unique component per key. Enforce explanation method and exact per-fit names. Primary counts: ARIMA state only, SARIMAX 10 ordered features, Ridge 15 transformed features, XGBoost 15 ordered features. Use the actual fitted contract for any other explicit configuration.
6. Check both |base + sum(contribution) − point| and |point − y_pred|. Absolute tolerances in target units are 1e−6 for ARIMA/SARIMAX/Ridge and 1e−5 for XGBoost. Also apply protocol tolerances of 1e−10 to target ratio, actual agreement and metric recomputation in their respective scopes.
7. Reject affected scope on missing, extra, malformed, duplicate, mismatched or nonfinite evidence. Preserve valid independently declared slices; refuse whole-release readiness if required coverage fails. Never fill or rescale rows.

## Protected boundaries and sign-off

Freeze predictions, metrics, bundles, notebooks, modeling pipelines, selection, protocol, A4.final results and contributor history. Do not change governance status by shipping this package or passing a web test. Surface scientific discrepancies to Ahmed. The website must independently enforce P3-03 at serving boundaries. Mode A consumes verified ledgers; clean-input-only CV regeneration is incomplete. SARIMAX refits can vary with numerical threading while persisted replay was verified. No modeled UK bank-holiday indicator. Keep technical notes on these limits beside relevant findings. Acceptance requires key/tolerance evidence, pre/post disclosure checks and honest unavailable states.
