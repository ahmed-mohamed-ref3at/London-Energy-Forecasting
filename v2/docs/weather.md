# Hindcast London V2 — Historical Weather Acquisition & Join Documentation (`WEATHER`)

## 1. Source Metadata, Coverage & Restore Path
- **Provider:** Open-Meteo Historical Weather API (`https://archive-api.open-meteo.com/v1/archive`)
- **Model:** ERA5 (`models=era5`)
- **Attribution & License:** Weather data by Open-Meteo.com (https://open-meteo.com/), licensed under CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/), derived from Copernicus Climate Change Service (C3S) ERA5 reanalysis.
- **Original Retrieval UTC:** `2026-11-30T12:20:12Z` (preserved read-only from retained `WXRAW`)
- **Requested Coordinates:** latitude `51.5074`, longitude `-0.1278` (Central London panel proxy)
- **Returned Grid Point:** latitude `51.5`, longitude `-0.25`, elevation `16.0` m
- **Raw Weather Temporal Coverage (UTC):** `2011-11-21 00:00:00` through `2014-03-02 23:00:00` (`19,992` contiguous hourly rows, `0` duplicates, `0` missing values)
- **Units:** `temperature_2m` (`°C`), `apparent_temperature` (`°C`), `relative_humidity_2m` (`%`), `wind_speed_10m` (`m/s`), `precipitation` (`mm`)
- **Retained Raw Archive (`WXRAW`) Restore Path:** `v2/data/raw_weather/source_extract.zip` (`source.json`, `manifest.json`; SHA-256 `a2f6c2c72050f6dba925514c849daee464bc07feaa456bc340d2a340ae41e279`)
- **Enriched Output (`ENRICH`):** `v2/data/derived/energy_weather_hourly.parquet` (`19,864` rows × `26` columns)
- **Intended Recipients:** Ahmed Refaat (Integration/Review), Noura (Statistical Modeling), Bishoy (ML Modeling), Joyce (Web/Analytics)
- **Exact Query URL:**
  `https://archive-api.open-meteo.com/v1/archive?latitude=51.5074&longitude=-0.1278&models=era5&timezone=GMT&start_date=2011-11-21&end_date=2014-03-02&hourly=temperature_2m%2Capparent_temperature%2Crelative_humidity_2m%2Cwind_speed_10m%2Cprecipitation&temperature_unit=celsius&wind_speed_unit=ms&precipitation_unit=mm`

## 2. Predictive Eligibility Ruling (Proposed Mandatory Fallback)
- **Verdict:** `known_at_issue = false` — **Blocked / inadmissible for forecasting models** (`weather_available = False`; `wx_hist_temp_mean_c`, `wx_hist_cold_c`, `wx_hist_temp_evening` all `NaN`).
- **Governance Status:** Implemented as the mandatory fallback under draft scientific protocol `2.0-draft.2`; formal `A3.weather` review and `A2.lock` approval remain separate project gates.
- **Scientific Rationale:** Modern ERA5 reanalysis lacks historical as-issued vintage, publication timestamps, and receipt proof prior to the conservative midnight forecast cutoff (`O - 2h UTC` in GMT; `O - 3h UTC` in UK BST to account for the earliest plausible UTC issue instant under `assumed_gmt`). All 5 realized weather fields are retained strictly for retrospective EDA (`Y4`) and post-reveal context.

## 3. Meter-Clock Uncertainty & Interval Alignment
- **Clock Status:** `assumed_gmt` (**not** physically verified UTC). No separate authoritative meter-clock metadata accompanies `BASE`. Every `Europe/London` DST transition window (`2012-03-25`, `2012-10-28`, `2013-03-31`, `2013-10-27`) contains 4 contiguous hourly timestamps (`00:00`–`03:00`) with zero skipped Spring-forward hours and zero duplicated Autumn fall-back hours. Because physical UTC alignment is unverified, `wx_utc_candidate` is explicitly labeled `clock_status = "assumed_gmt"` and must not be treated as physically verified UTC.
- **Instantaneous variables (`u = hour_start`):** `wx_temp_c`, `wx_apparent_c`, `wx_rh_pct`, `wx_wind_ms` matched at UTC timestamp `u`.
- **Precipitation (`[u, u+1h)`):** Open-Meteo `precipitation` represents the preceding hour; therefore `wx_precip_mm` for energy hour `[u, u+1h)` is matched to Open-Meteo timestamp `u + 1h`.
- **Join Cardinality & Preservation:** Strict 1-to-1 left join from `Task 2/eda_hourly_history.parquet` (`BASE`) preserving all `19,864` rows, exact order, dtypes, non-null values, and the terminal null target at `2014-02-28 00:00:00`.

## 4. Missingness & Join Coverage Summary
| Field | Non-Null Count | Missing Count |
| --- | ---: | ---: |
| `wx_temp_c` | 19,864 | 0 |
| `wx_apparent_c` | 19,864 | 0 |
| `wx_rh_pct` | 19,864 | 0 |
| `wx_wind_ms` | 19,864 | 0 |
| `wx_precip_mm` | 19,864 | 0 |

| `wx_match_status` | Row Count |
| --- | ---: |
| `full` | 19,864 |

## 5. Summer (`JJA`) GMT vs. `Europe/London` BST Sensitivity Check
To test sensitivity to the `assumed_gmt` clock assumption during UK British Summer Time (BST = UTC+1), we recomputed summer (`JJA`, `n = 4,416` valid energy hours) Spearman correlations with both `raw` `y` and F1-prefix `calendar_residual` (`y - ref_median(hour, day_type)` fitted on `[2012-07-01, 2013-02-01)`) after shifting weather timestamps by `-1h` UTC (`BST` hypothesis):

| Field | `n_hours` | Raw (`assumed_gmt`) | Raw (`BST -1h`) | Raw Delta | Cal-Residual (`assumed_gmt`) | Cal-Residual (`BST -1h`) | Cal-Residual Delta |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `wx_temp_c` | 4,416 | +0.3445 | +0.3866 | +0.0421 | -0.5882 | -0.5997 | -0.0115 |
| `wx_apparent_c` | 4,416 | +0.2404 | +0.2708 | +0.0305 | -0.4869 | -0.4920 | -0.0051 |
| `wx_rh_pct` | 4,416 | -0.4322 | -0.4572 | -0.0250 | +0.6119 | +0.6147 | +0.0028 |
| `wx_wind_ms` | 4,416 | +0.1501 | +0.1787 | +0.0286 | -0.0592 | -0.0869 | -0.0277 |
| `wx_precip_mm` | 4,416 | +0.0697 | +0.0687 | -0.0009 | +0.0671 | +0.0646 | -0.0024 |

**Interpretation:** Under a 1-hour BST shift, raw JJA associations move modestly (`+0.0421` on `wx_temp_c`, `+0.0305` on `wx_apparent_c`, `-0.0250` on `wx_rh_pct`, `+0.0286` on `wx_wind_ms`), while calendar-residual associations for temperature (`-0.5882` vs `-0.5997`) and humidity (`+0.6119` vs `+0.6147`) remain directionally and quantitatively stable; residual wind remains weak (`-0.0592` vs `-0.0869`). This sensitivity is disclosed for retrospective EDA transparency and reinforces using a conservative `O - 3h UTC` cutoff during BST for any weather eligibility audit.

## 6. Spot Checks (Winter, Summer, 2012 & 2013 DST Windows, Wet Hour)

### Winter Day (`2013-01-18`)
```text
         hour_start     wx_utc_candidate clock_status  wx_temp_c  wx_apparent_c  wx_rh_pct  wx_wind_ms  wx_precip_mm wx_match_status
2013-01-18 00:00:00 2013-01-18T00:00:00Z  assumed_gmt        0.3           -4.0       83.0        3.47           0.0            full
2013-01-18 01:00:00 2013-01-18T01:00:00Z  assumed_gmt        0.4           -4.0       81.0        3.54           0.0            full
2013-01-18 02:00:00 2013-01-18T02:00:00Z  assumed_gmt        0.5           -4.1       80.0        3.89           0.0            full
2013-01-18 03:00:00 2013-01-18T03:00:00Z  assumed_gmt        0.2           -4.5       82.0        4.03           0.0            full
2013-01-18 04:00:00 2013-01-18T04:00:00Z  assumed_gmt       -0.1           -4.9       84.0        4.42           0.0            full
2013-01-18 05:00:00 2013-01-18T05:00:00Z  assumed_gmt       -0.4           -5.3       88.0        4.64           0.0            full
```

### Summer Day (`2013-07-18`)
```text
         hour_start     wx_utc_candidate clock_status  wx_temp_c  wx_apparent_c  wx_rh_pct  wx_wind_ms  wx_precip_mm wx_match_status
2013-07-18 00:00:00 2013-07-18T00:00:00Z  assumed_gmt       17.8           17.8       75.0        1.81           0.0            full
2013-07-18 01:00:00 2013-07-18T01:00:00Z  assumed_gmt       17.0           16.8       78.0        2.15           0.0            full
2013-07-18 02:00:00 2013-07-18T02:00:00Z  assumed_gmt       16.5           16.2       81.0        2.39           0.0            full
2013-07-18 03:00:00 2013-07-18T03:00:00Z  assumed_gmt       16.0           15.8       85.0        2.42           0.0            full
2013-07-18 04:00:00 2013-07-18T04:00:00Z  assumed_gmt       15.8           15.8       88.0        2.19           0.0            full
2013-07-18 05:00:00 2013-07-18T05:00:00Z  assumed_gmt       15.9           15.9       89.0        2.33           0.0            full
```

### 2012 DST Spring Forward (`2012-03-25`, `Europe/London`)
```text
         hour_start     wx_utc_candidate clock_status  wx_temp_c  wx_apparent_c  wx_rh_pct  wx_wind_ms  wx_precip_mm wx_match_status
2012-03-25 00:00:00 2012-03-25T00:00:00Z  assumed_gmt        6.8            4.5       89.0        2.10           0.0            full
2012-03-25 01:00:00 2012-03-25T01:00:00Z  assumed_gmt        6.3            3.9       91.0        2.15           0.0            full
2012-03-25 02:00:00 2012-03-25T02:00:00Z  assumed_gmt        5.8            3.2       92.0        2.33           0.0            full
2012-03-25 03:00:00 2012-03-25T03:00:00Z  assumed_gmt        5.1            2.3       93.0        2.52           0.0            full
```

### 2012 DST Autumn Fall Back (`2012-10-28`, `Europe/London`)
```text
         hour_start     wx_utc_candidate clock_status  wx_temp_c  wx_apparent_c  wx_rh_pct  wx_wind_ms  wx_precip_mm wx_match_status
2012-10-28 00:00:00 2012-10-28T00:00:00Z  assumed_gmt        2.7           -1.2       87.0        3.58           0.0            full
2012-10-28 01:00:00 2012-10-28T01:00:00Z  assumed_gmt        2.0           -1.8       89.0        3.18           0.0            full
2012-10-28 02:00:00 2012-10-28T02:00:00Z  assumed_gmt        1.7           -2.0       91.0        3.05           0.0            full
2012-10-28 03:00:00 2012-10-28T03:00:00Z  assumed_gmt        1.1           -2.6       92.0        2.97           0.0            full
```

### 2013 DST Spring Forward (`2013-03-31`, `Europe/London`)
```text
         hour_start     wx_utc_candidate clock_status  wx_temp_c  wx_apparent_c  wx_rh_pct  wx_wind_ms  wx_precip_mm wx_match_status
2013-03-31 00:00:00 2013-03-31T00:00:00Z  assumed_gmt       -0.3           -4.2       81.0        2.59           0.0            full
2013-03-31 01:00:00 2013-03-31T01:00:00Z  assumed_gmt       -0.8           -4.7       83.0        2.42           0.0            full
2013-03-31 02:00:00 2013-03-31T02:00:00Z  assumed_gmt       -1.3           -5.1       84.0        2.19           0.0            full
2013-03-31 03:00:00 2013-03-31T03:00:00Z  assumed_gmt       -2.2           -6.0       87.0        2.19           0.0            full
```

### 2013 DST Autumn Fall Back (`2013-10-27`, `Europe/London`)
```text
         hour_start     wx_utc_candidate clock_status  wx_temp_c  wx_apparent_c  wx_rh_pct  wx_wind_ms  wx_precip_mm wx_match_status
2013-10-27 00:00:00 2013-10-27T00:00:00Z  assumed_gmt       13.9           10.0       90.0        8.89           0.5            full
2013-10-27 01:00:00 2013-10-27T01:00:00Z  assumed_gmt       13.4           10.5       93.0        6.93           0.5            full
2013-10-27 02:00:00 2013-10-27T02:00:00Z  assumed_gmt       13.0           10.6       93.0        5.81           0.2            full
2013-10-27 03:00:00 2013-10-27T03:00:00Z  assumed_gmt       12.9           10.6       92.0        5.20           0.0            full
```

### Wet-Hour `u + 1h` Precipitation Alignment
- **Energy hour `u`:** `2011-11-29 16:00:00` (`wx_precip_mm = 1.6` mm in `ENRICH`)
- **Raw Open-Meteo `precipitation` at `u` (`2011-11-29 16:00:00`):** `0.5` mm (preceding hour `[u-1h, u)`)
- **Raw Open-Meteo `precipitation` at `u + 1h` (`2011-11-29 17:00:00`):** `1.6` mm (aligned to `[u, u+1h)`)
