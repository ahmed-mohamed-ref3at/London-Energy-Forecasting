# Hindcast London V2 — Analytical Tables, Insights & Joyce Handover (`v2/analytics/README.md`)

## 1. Standalone Script, Input & Reproducible Command

- **Script:** `v2/analytics/build_analytics.py`
- **Sole Required Input (read-only):** `v2/data/derived/energy_weather_hourly.parquet` (`ENRICH`, `19,864 × 26`)
  - Runs **100% independently** of `v2/data/derived/model_rows.parquet` (`Y5`) and `v2/data/derived/origins.csv` (`Y6`).
- **Dependencies:** `v2/data_prep/requirements.txt` (`numpy`, `pandas`, `pyarrow`; 100% offline).
- **Run Command (from repository root):**
  ```powershell
  python v2/analytics/build_analytics.py
  ```
- **Outputs Produced:**
  - `v2/analytics/profiles.csv` (`10,720 × 11`)
  - `v2/analytics/days.parquet` (`829 × 7`)
  - `v2/analytics/coverage.csv` (`408 × 7`)
  - `v2/analytics/weather_bins.csv` (`43,332 × 14`)
  - `v2/analytics/weather_assoc.csv` (`3,180 × 13`)
  - `v2/analytics/recurrence.csv` (`456 × 10`)
  - `v2/data_prep/joyce_dev_slice_20130204.json` (authentic reveal-safe dev slice)
  - `v2/data_prep/joyce_synthetic_fixture.json` (synthetic contract fixture)

---

## 2. Table Grains, Unique Keys & Supported Filter Matrix (Joyce API/UI Reference)

| File | Rows | Unique Key | Supported Filter Dimensions & Combinations | Unsupported / Empty Combinations |
| --- | ---: | --- | --- | --- |
| `profiles.csv` | 10,720 | `(period, season, day_type, weekday, hour_bin, measure, stat)` | Named periods (`all`, `train`, `cv`, `validation`, `test`): `season × day_type × hour_bin` (`weekday="all"`) AND `weekday × hour_bin` (`season="all", day_type="all"`). Years (`2011`–`2014`): `day_type` (`hour_bin="all"`) AND `hour_bin` (`day_type="all"`). Months (`2011-11`–`2014-02`): `day_type` (`hour_bin="all"`). `evening_minus_overnight` uses `hour_bin="all"`. | No simultaneous `season × weekday`; no `hour_bin` inside monthly periods. Disable or return empty with reason. |
| `days.parquet` | 829 | `(date)` | One row per recorded calendar date (`2011-11-23` through `2014-02-28`). Complete 24h days (`n_hours == 24`, `n = 827`) carry `daily_panel_sum`, `peak_hour` (`int8`), `peak_level`; incomplete days (`2011-11-23` [15h], `2014-02-28` [0h]) carry null sum/peak. | N/A |
| `coverage.csv` | 408 | `(period, count_band, stat)` | All named periods, years (`2011`–`2014`), and months (`2011-11`–`2014-02`) × `count_band ∈ {all, Q1, Q2, Q3, Q4, missing}` (emitted when non-empty) × `stat ∈ {median_homes_reporting, median_homes_complete, pooled_coverage_pct, median_y}`. | Empty bands in a period are omitted. |
| `weather_bins.csv` | 43,332 | `(period, season, day_type, time_band, hour_bin, field, bin, adjustment, stat)` | Named periods (`all`, `train`, `cv`, `validation`, `test`): (1) `season × time_band` (`day_type="all", hour_bin="all"`); (2) `day_type ∈ {weekday, weekend} × time_band` (`season="all", hour_bin="all"`); (3) for `period ∈ {all, train}` only: `day_type × hour_bin` (`season="all", time_band="all"`). All 5 `wx_*` fields × `adjustment ∈ {raw, calendar_residual}` × `stat ∈ {median, q25, q75}`. | No simultaneous `season × day_type`; no `hour_bin` for `cv`/`validation`/`test`; no `missing` weather bin because `ENRICH` has 0 missing weather cells. |
| `weather_assoc.csv` | 3,180 | `(period, season, day_type, time_band, hour_bin, field, adjustment, stat)` | Exact same filter slices as `weather_bins.csv` (without `bin`). `stat = "spearman"`, `unit = "dimensionless"`. | Same filter scope as `weather_bins.csv`. |
| `recurrence.csv` | 456 | `(period, season, day_type, lag_hours, measure, stat)` | Named periods × `season ∈ {all, DJF, MAM, JJA, SON}` × `day_type ∈ {all, weekday, weekend}` × `lag_hours ∈ {24, 168}` × `measure ∈ {level_pair (pearson), lag_difference (median, q25, q75)}`. | No monthly/yearly breakdown. |

---

## 3. Target, Units, Weighting, Support & Missing-Value Conventions

- **Target (`y`):** `avg_kwh_per_complete_home` (`kWh per complete home-hour`) — total kWh across households with both half-hour readings divided by `homes_complete`.
- **Weighting:** Equal weight (`1` per eligible hour) in `profiles.csv`, `weather_bins.csv`, `weather_assoc.csv`, and `recurrence.csv`. `daily_panel_sum` sums the 24 hourly panel means on complete days (`n_hours == 24`); panel membership varies hour-to-hour and this sum is **not** London-wide total energy.
- **Periods (end exclusive, except `all`):**
  - `all`: `[2011-11-23 09:00:00, 2014-02-28 00:00:00]` (`19,864` total hours; `19,863` valid `y`)
  - `train`: `[2012-07-01 00:00:00, 2013-07-01 00:00:00)` (`8,760` hours)
  - `cv`: `[2013-02-01 00:00:00, 2013-07-01 00:00:00)` (`3,600` hours)
  - `validation`: `[2013-07-01 00:00:00, 2013-09-01 00:00:00)` (`1,488` hours)
  - `test`: `[2013-09-01 00:00:00, 2014-02-28 00:00:00)` (`4,320` hours)
- **Time Bands (exhaustive):** `overnight` (`00`–`05`), `morning` (`06`–`11`), `afternoon` (`12`–`16`), `evening` (`17`–`21`), `late` (`22`–`23`), and `all`.
- **Support Counting Rules (Corrected):**
  - `coverage.csv`: `median_homes_reporting`, `median_homes_complete`, and `pooled_coverage_pct` count all hours in the slice; `median_y` strictly counts **only hours/days with defined `y`** (e.g., `all/all`: `19,863h / 828d`; `all/missing`: `value = NaN`, `n_hours = 0`, `n_days = 0`).
  - `profiles.csv` (`evening_minus_overnight`): Computed across complete 24h days (`n_days = 827` for `all`), with `n_hours = 11 × n_days` (`9,097` hours = 5 evening hours `17`–`21` + 6 overnight hours `00`–`05` per contributing day).
  - `recurrence.csv`: Direct comparisons of `lag_hours = 24` and `lag_hours = 168` use **matched eligible timestamps** where `y`, `y[t - 24h]`, and `y[t - 168h]` are all defined (`n_hours = 19,695` for `period = "all"`, `8,760` for `train`, `3,600` for `cv`, `1,488` for `validation`, `4,320` for `test`). Note: the unmatched single-lag-24 sample across full history has `19,839` hours (`+144` early Nov 2011 hours; `r = 0.9657`), whereas the matched common-date comparison has `19,695` hours (`r = 0.9666` for lag-24 vs. `0.9600` for lag-168); Track A's published `0.9644 / 0.9531` corresponds to global-mean/variance ACF.
- **Missing Weather & Sparse Cells:** `ENRICH` has `0` missing values across all 5 realized weather fields; the single terminal null target (`2014-02-28 00:00:00`) produces `n_missing = 1` in `period = "all"` aggregate weather views (`19,863` valid hours). In `weather_bins.csv`, `11,736 / 43,332` rows have `n_hours < 30`; Joyce's UI must flag or suppress interpretive claims on cells with `n_hours < 30`.

---

## 4. Frozen F1-Train Cutpoints & Calendar-Residual Baseline

Fitted **exclusively** on the initial F1 training prefix `[2012-07-01 00:00:00, 2013-02-01 00:00:00)` (`n = 5,160` hours, `0` nulls). Bishoy and Joyce reuse these exact edges:

| Variable | Bands / Bins | Frozen F1-Train Edges (`q25`, `q50`, `q75`) | Closure & Tie Rule |
| --- | --- | --- | --- |
| `homes_complete` (`count_band`) | `Q1`–`Q4`, `missing` | `4758.0`, `5262.5`, `5512.0` homes | `Q1: (0, 4758.0]`, `Q2: (4758.0, 5262.5]`, `Q3: (5262.5, 5512.0]`, `Q4: (5512.0, +inf)`; `missing`: `homes_complete == 0` or null |
| `wx_rh_pct` | `Q1`–`Q4`, `missing` | `78.0`, `87.0`, `93.0` % | Right-closed quartile intervals; ties assigned to lower band |
| `wx_wind_ms` | `Q1`–`Q4`, `missing` | `2.66`, `3.89`, `5.13` m/s | Right-closed quartile intervals; ties assigned to lower band |
| `wx_temp_c`, `wx_apparent_c` | 5°C bins `[a, a+5)`, `missing` | `a = 5 * floor(x / 5)` | Left-closed, right-open `[a, a+5)` |
| `wx_precip_mm` | `dry`, `wet`, `missing` | `0.0` mm threshold | `dry: == 0.0`, `wet: > 0.0`, `missing: NaN` (never treated as dry) |

### Frozen F1-Train Calendar-Residual Reference Medians (`kWh per complete home-hour`)
`calendar_residual = y - ref_median(hour_bin, day_type)` (descriptive only; never a forecast):

| `hour_bin` | `weekday` | `weekend` | `hour_bin` | `weekday` | `weekend` |
| --- | ---: | ---: | --- | ---: | ---: |
| `00` | `0.277389` | `0.301868` | `12` | `0.398968` | `0.500304` |
| `01` | `0.252648` | `0.261269` | `13` | `0.394016` | `0.492153` |
| `02` | `0.218470` | `0.227656` | `14` | `0.386530` | `0.478342` |
| `03` | `0.210477` | `0.214346` | `15` | `0.407777` | `0.495634` |
| `04` | `0.220057` | `0.213687` | `16` | `0.472594` | `0.549024` |
| `05` | `0.247880` | `0.238526` | `17` | `0.607487` | `0.656696` |
| `06` | `0.317000` | `0.269854` | `18` | `0.694985` | `0.707257` |
| `07` | `0.418946` | `0.327360` | `19` | `0.669963` | `0.680681` |
| `08` | `0.414947` | `0.409573` | `20` | `0.625881` | `0.625439` |
| `09` | `0.405165` | `0.456069` | `21` | `0.557945` | `0.556545` |
| `10` | `0.399078` | `0.471912` | `22` | `0.445780` | `0.449899` |
| `11` | `0.400914` | `0.490393` | `23` | `0.331686` | `0.355471` |

---

## 5. Concise Chart Captions & Interpretation Limits (Joyce UI)

*All statements describe historical panel covariation (`kWh per complete home-hour`) and never imply causal weather sensitivity or London-wide total demand.*

- **Diurnal & Weekly Profile (`profiles.csv`):** "Across 827 complete days (`19,863` valid hours), panel consumption peaks at 19:00 (`0.672` kWh/complete home-hour) and troughs at 04:00 (`0.231`), with a median evening-minus-overnight spread of `+0.337` (`n_days = 827`, `9,097` contributing evening/overnight hours)."
- **Peak Stability (`days.parquet`):** "99.4% of complete days (`822 / 827`) peak between 18:00 and 21:00, led by 19:00 (`48.5%`). The highest recorded panel peak occurred on `2012-02-08` at 19:00 (`0.947` kWh/complete home-hour; daily panel sum `15.27`)."
- **Panel Growth & Coverage (`coverage.csv`):** "Complete homes scaled from median `41` (`2011-11`) to `5,526` (`2012-11`) while span coverage stayed above `99.7%`. On `2014-02-28 00:00:00` (`count_band = missing`), span coverage is `100.0%` (`4,987` reporting homes) yet `homes_complete = 0` (`median_y = NaN`, `n_hours = 0`)."
- **Temperature Association (`weather_bins.csv`, `weather_assoc.csv`):** "Raw hourly temperature shows moderate negative Spearman correlation (`-0.292`, `n = 19,863`), while removing the frozen hour × day-type cycle reveals a strong inverse association (`calendar_residual` Spearman `-0.786` for `wx_temp_c` and `-0.787` for `wx_apparent_c`), shifting from `+0.097` in `[0,5) °C` to `-0.085` in `[20,25) °C`."
- **Moisture, Wind & Rain (`weather_bins.csv`, `weather_assoc.csv`):** "Relative humidity flips sign after calendar adjustment (`raw` `-0.142` vs. `calendar_residual` `+0.356`), reflecting shared winter seasonality. Wind (`+0.129`) and precipitation (`+0.033`; wet median residual `+0.015` vs. dry `+0.007`) show much weaker residual associations."
- **Temporal Recurrence (`recurrence.csv`):** "On matched historical timestamps (`n = 19,695` hours), hourly demand is strongly persistent at both 24-hour (`Pearson r = 0.9666`) and 168-hour lags (`Pearson r = 0.9600`), supporting strong lag and weekly baselines."

---

## 6. Safe Fixture Consumption & Standalone Loader Example (Joyce)

```python
import json
import pandas as pd

# Load analytics independently of model_rows.parquet
profiles = pd.read_csv("v2/analytics/profiles.csv", dtype={"period": str, "hour_bin": str})
days = pd.read_parquet("v2/analytics/days.parquet")
coverage = pd.read_csv("v2/analytics/coverage.csv", dtype={"period": str})

# Load reveal-safe authentic dev slice
dev_slice = json.loads(open("v2/data_prep/joyce_dev_slice_20130204.json", encoding="utf-8").read())
assert dev_slice["synthetic"] is False

# Pre-reveal API response MUST return only pre_reveal_payload (no y_true, no weekly_signed_error, no post_reveal_context)
pre_response = dev_slice["pre_reveal_payload"]
assert pre_response["revealed"] is False and len(pre_response["points"]) == 24
assert "y_true" not in pre_response["points"][0] and "weekly_signed_error" not in pre_response["points"][0]
```

---

## 7. Track A Notebook Diagnostics Supplement (`build_eda_diagnostics.py`)

To support interactive reproduction of the complete Track A historical EDA notebook (`01_historical_time_series_eda.ipynb`, Analyses `A1`–`A8`) without modifying any of the six certified `Y4` artifacts above, run:

```powershell
python v2/analytics/build_eda_diagnostics.py
```

- **Sole Input (read-only):** `v2/data/derived/energy_weather_hourly.parquet` (`ENRICH`, `19,864 × 26`).
- **Additive Outputs:**
  - `v2/analytics/acf.csv` (`3,370 × 8`, unique key `(period, series, lag_hours)`): Global-mean/variance sample autocorrelation across lags `0..336` (`14` days) on verified contiguous 1-hour windows (`all`, `train`, `cv`, `validation`, `test`) for `series ∈ {raw, diff24}` ($\Delta_{24} E_t = E_t - E_{t-24}$), with Gaussian white-noise reference bound `ci95_bound = 1.96 / sqrt(n_hours)`. On `period="all"`, the single terminal null (`2014-02-28 00:00:00`) is excluded (`n_hours = 19,863` for `raw`, `19,839` for `diff24`).
  - `v2/analytics/weekday_heatmap.csv` (`3,192 × 13`, unique key `(period, season, weekday, hour_bin)`): Exact `7 × 24` (`Mon`–`Sun` × `00`–`23`) cell quantiles (`median`, `q25`, `q75`, `iqr`, `mean`, `n_hours`, `n_days`) across named periods and meteorological seasons (`all`, `DJF`, `MAM`, `JJA`, `SON`).
  - `v2/analytics/coverage_details.csv` (`37 × 18`, unique key `(period)`): Disambiguates `grid_hours`, `valid_y_hours`, `null_y_hours`, `median_homes_reporting`, `median_homes_complete`, `min_homes_complete`, `max_homes_complete`, `median_incomplete_homes`, `hours_with_incomplete_homes`, `sum_readings_observed`, `sum_readings_expected`, `missing_readings_in_span`, and recomputed `pooled_coverage_pct = 100 * sum_readings_observed / sum_readings_expected`.
