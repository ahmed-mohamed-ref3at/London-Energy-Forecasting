#!/usr/bin/env python3
"""Hindcast London V2 — Reproducible Notebook EDA Diagnostics Supplement.

100% offline, standalone script reading strictly from the canonical enriched hourly table:
  - v2/data/derived/energy_weather_hourly.parquet (ENRICH, read-only)

Preserves all six existing Y4 analytical artifacts untouched and generates three additive,
reproducible tables required to support the full Track A EDA notebook (A1–A8) interactively:
  - v2/analytics/acf.csv               (A8 raw & 24h-differenced ACF across lags 0..336 on contiguous windows)
  - v2/analytics/weekday_heatmap.csv   (A5 7x24 weekday x recorded-hour quantiles by period and season)
  - v2/analytics/coverage_details.csv  (A7 participation, completeness & recomputed span-coverage audit)
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

UNIT_Y = "kWh per complete home-hour"
MAX_ACF_LAG = 336

NAMED_PERIODS: Dict[str, Tuple[Optional[pd.Timestamp], Optional[pd.Timestamp]]] = {
    "all": (None, None),
    "train": (pd.Timestamp("2012-07-01 00:00:00"), pd.Timestamp("2013-07-01 00:00:00")),
    "cv": (pd.Timestamp("2013-02-01 00:00:00"), pd.Timestamp("2013-07-01 00:00:00")),
    "validation": (pd.Timestamp("2013-07-01 00:00:00"), pd.Timestamp("2013-09-01 00:00:00")),
    "test": (pd.Timestamp("2013-09-01 00:00:00"), pd.Timestamp("2014-02-28 00:00:00")),
}

SEASONS = ["DJF", "MAM", "JJA", "SON"]
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def month_to_season(m: int) -> str:
    if m in (12, 1, 2):
        return "DJF"
    if m in (3, 4, 5):
        return "MAM"
    if m in (6, 7, 8):
        return "JJA"
    return "SON"


def slice_period(work: pd.DataFrame, period: str) -> pd.DataFrame:
    if period in NAMED_PERIODS:
        start, end = NAMED_PERIODS[period]
        if start is None and end is None:
            return work
        return work[(work["hour_start"] >= start) & (work["hour_start"] < end)]
    if len(period) == 4:
        return work[work["yyyy"] == period]
    return work[work["ym"] == period]


def compute_global_acf(series: np.ndarray, nlags: int) -> np.ndarray:
    """Exact global-mean/variance sample autocorrelation matching statsmodels.tsa.stattools.acf."""
    n = len(series)
    if n <= nlags:
        raise ValueError(f"Series length {n} must exceed nlags={nlags}.")
    centered = series - float(np.mean(series))
    denom = float(np.dot(centered, centered))
    if denom <= 0.0:
        raise ValueError("Zero-variance series encountered in ACF calculation.")
    out = np.empty(nlags + 1, dtype="float64")
    out[0] = 1.0
    for k in range(1, nlags + 1):
        out[k] = float(np.dot(centered[k:], centered[:-k]) / denom)
    return out


def build_acf_table(work: pd.DataFrame, out_path: Path) -> pd.DataFrame:
    records: List[Dict] = []
    for period in NAMED_PERIODS:
        sub = slice_period(work, period).sort_values("hour_start").reset_index(drop=True)
        if period == "all":
            # Exclude single documented terminal boundary null at 2014-02-28 00:00:00
            assert pd.isna(sub["y"].iloc[-1]) and sub["y"].iloc[:-1].notna().all()
            clean_df = sub.iloc[:-1].reset_index(drop=True)
        else:
            assert sub["y"].notna().all(), f"Unexpected internal null in period={period}"
            clean_df = sub

        # Verify strict 1-hour grid continuity before computing correlograms
        diffs = clean_df["hour_start"].diff().iloc[1:]
        assert (diffs == pd.Timedelta(hours=1)).all(), f"Non-contiguous hourly grid in period={period}"

        raw_arr = clean_df["y"].to_numpy(dtype="float64")
        n_raw = int(len(raw_arr))
        days_raw = int(clean_df["date"].nunique())
        ci_raw = 1.96 / math.sqrt(n_raw)
        acf_raw = compute_global_acf(raw_arr, MAX_ACF_LAG)

        for lag in range(MAX_ACF_LAG + 1):
            records.append(
                {
                    "period": period,
                    "series": "raw",
                    "lag_hours": lag,
                    "acf": float(acf_raw[lag]),
                    "ci95_bound": ci_raw,
                    "n_hours": n_raw,
                    "n_days": days_raw,
                    "unit": "dimensionless",
                }
            )

        diff24_arr = raw_arr[24:] - raw_arr[:-24]
        n_diff = int(len(diff24_arr))
        days_diff = int(clean_df.iloc[24:]["date"].nunique())
        ci_diff = 1.96 / math.sqrt(n_diff)
        acf_diff = compute_global_acf(diff24_arr, MAX_ACF_LAG)

        for lag in range(MAX_ACF_LAG + 1):
            records.append(
                {
                    "period": period,
                    "series": "diff24",
                    "lag_hours": lag,
                    "acf": float(acf_diff[lag]),
                    "ci95_bound": ci_diff,
                    "n_hours": n_diff,
                    "n_days": days_diff,
                    "unit": "dimensionless",
                }
            )

    cols = ["period", "series", "lag_hours", "acf", "ci95_bound", "n_hours", "n_days", "unit"]
    df_out = pd.DataFrame(records, columns=cols)
    assert not df_out.duplicated(subset=["period", "series", "lag_hours"]).any()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df_out.to_csv(out_path, index=False)
    return df_out


def build_weekday_heatmap(work: pd.DataFrame, out_path: Path) -> pd.DataFrame:
    records: List[Dict] = []
    for period in NAMED_PERIODS:
        p_df = slice_period(work, period)
        for season in ["all"] + SEASONS:
            s_df = p_df if season == "all" else p_df[p_df["season_std"] == season]
            if len(s_df) == 0:
                continue
            for day_idx, wd in enumerate(WEEKDAYS):
                wd_df = s_df[s_df["weekday_std"] == wd]
                for hr in range(24):
                    hb = f"{hr:02d}"
                    cell = wd_df[wd_df["hour_bin"] == hb]
                    valid = cell["y"].dropna()
                    n_h = int(len(valid))
                    n_d = int(cell.loc[cell["y"].notna(), "date"].nunique()) if n_h > 0 else 0
                    if n_h > 0:
                        arr = valid.to_numpy(dtype="float64")
                        med = float(np.median(arr))
                        q25 = float(np.quantile(arr, 0.25))
                        q75 = float(np.quantile(arr, 0.75))
                        iqr = float(q75 - q25)
                        mean = float(np.mean(arr))
                    else:
                        med = np.nan
                        q25 = np.nan
                        q75 = np.nan
                        iqr = np.nan
                        mean = np.nan
                    records.append(
                        {
                            "period": period,
                            "season": season,
                            "weekday": wd,
                            "day_index": day_idx,
                            "hour_bin": hb,
                            "median": med,
                            "q25": q25,
                            "q75": q75,
                            "iqr": iqr,
                            "mean": mean,
                            "n_hours": n_h,
                            "n_days": n_d,
                            "unit": UNIT_Y,
                        }
                    )

    cols = [
        "period",
        "season",
        "weekday",
        "day_index",
        "hour_bin",
        "median",
        "q25",
        "q75",
        "iqr",
        "mean",
        "n_hours",
        "n_days",
        "unit",
    ]
    df_out = pd.DataFrame(records, columns=cols)
    assert not df_out.duplicated(subset=["period", "season", "weekday", "hour_bin"]).any()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df_out.to_csv(out_path, index=False)
    return df_out


def build_coverage_details(work: pd.DataFrame, out_path: Path) -> pd.DataFrame:
    years = sorted(work["yyyy"].unique().tolist())
    months = sorted(work["ym"].unique().tolist())
    all_periods = list(NAMED_PERIODS.keys()) + years + months

    records: List[Dict] = []
    for period in all_periods:
        sub = slice_period(work, period)
        if len(sub) == 0:
            continue
        grid_hours = int(len(sub))
        valid_mask = sub["y"].notna()
        valid_y = sub.loc[valid_mask, "y"].to_numpy(dtype="float64")
        valid_y_hours = int(len(valid_y))
        null_y_hours = grid_hours - valid_y_hours
        n_days = int(sub["date"].nunique())

        incomplete_diff = sub["homes_reporting"] - sub["homes_complete"]
        obs_sum = int(sub["readings_observed"].sum())
        exp_sum = int(sub["readings_expected_in_span"].sum())
        miss_sum = int(exp_sum - obs_sum)
        pooled_cov = (100.0 * float(obs_sum) / float(exp_sum)) if exp_sum > 0 else np.nan

        records.append(
            {
                "period": period,
                "grid_hours": grid_hours,
                "valid_y_hours": valid_y_hours,
                "null_y_hours": null_y_hours,
                "n_days": n_days,
                "median_homes_reporting": float(sub["homes_reporting"].median()),
                "median_homes_complete": float(sub["homes_complete"].median()),
                "min_homes_complete": int(sub["homes_complete"].min()),
                "max_homes_complete": int(sub["homes_complete"].max()),
                "median_incomplete_homes": float(incomplete_diff.median()),
                "hours_with_incomplete_homes": int((incomplete_diff > 0).sum()),
                "sum_readings_observed": obs_sum,
                "sum_readings_expected": exp_sum,
                "missing_readings_in_span": miss_sum,
                "pooled_coverage_pct": pooled_cov,
                "median_y": float(np.median(valid_y)) if valid_y_hours > 0 else np.nan,
                "q25_y": float(np.quantile(valid_y, 0.25)) if valid_y_hours > 0 else np.nan,
                "q75_y": float(np.quantile(valid_y, 0.75)) if valid_y_hours > 0 else np.nan,
            }
        )

    cols = [
        "period",
        "grid_hours",
        "valid_y_hours",
        "null_y_hours",
        "n_days",
        "median_homes_reporting",
        "median_homes_complete",
        "min_homes_complete",
        "max_homes_complete",
        "median_incomplete_homes",
        "hours_with_incomplete_homes",
        "sum_readings_observed",
        "sum_readings_expected",
        "missing_readings_in_span",
        "pooled_coverage_pct",
        "median_y",
        "q25_y",
        "q75_y",
    ]
    df_out = pd.DataFrame(records, columns=cols)
    assert not df_out.duplicated(subset=["period"]).any()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df_out.to_csv(out_path, index=False)
    return df_out


def main() -> None:
    parser = argparse.ArgumentParser(description="Build reproducible Track A EDA diagnostic tables.")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="Path to v2/ directory (defaults to parent of analytics/).",
    )
    args = parser.parse_args()
    v2_root: Path = args.root.resolve()

    enrich_path = v2_root / "data" / "derived" / "energy_weather_hourly.parquet"
    analytics_dir = v2_root / "analytics"

    df = pd.read_parquet(enrich_path)
    assert df.shape == (19864, 26), f"Unexpected ENRICH shape: {df.shape}"
    assert df["hour_start"].is_monotonic_increasing and df["hour_start"].is_unique

    work = df.copy()
    work["y"] = work["avg_kwh_per_complete_home"].astype("float64")
    work["date"] = work["hour_start"].dt.date
    work["ym"] = work["hour_start"].dt.strftime("%Y-%m")
    work["yyyy"] = work["hour_start"].dt.strftime("%Y")
    work["season_std"] = work["hour_start"].dt.month.map(month_to_season)
    work["weekday_std"] = work["hour_start"].dt.dayofweek.map(lambda d: WEEKDAYS[int(d)])
    work["hour_bin"] = work["hour_start"].dt.hour.map(lambda h: f"{int(h):02d}")

    acf_df = build_acf_table(work, analytics_dir / "acf.csv")
    hm_df = build_weekday_heatmap(work, analytics_dir / "weekday_heatmap.csv")
    cov_det_df = build_coverage_details(work, analytics_dir / "coverage_details.csv")

    print(
        f"[EDA DIAGNOSTICS OK] acf.csv={len(acf_df)} rows | "
        f"weekday_heatmap.csv={len(hm_df)} rows | "
        f"coverage_details.csv={len(cov_det_df)} rows"
    )


if __name__ == "__main__":
    main()
