#!/usr/bin/env python3
"""Hindcast London V2 — Task Y4 Analytical Tables, Supported Insights & Joyce Fixtures.

100% offline, standalone reproducible script operating strictly on:
  - v2/data/derived/energy_weather_hourly.parquet (ENRICH)

Does NOT require v2/data/derived/model_rows.parquet (Y5) or origins.csv (Y6).

Produces:
  - v2/analytics/profiles.csv (PROFILE)
  - v2/analytics/days.parquet (DAYS)
  - v2/analytics/coverage.csv (COVER)
  - v2/analytics/weather_bins.csv (BINS)
  - v2/analytics/weather_assoc.csv (ASSOC)
  - v2/analytics/recurrence.csv (RECUR)
  - v2/data_prep/joyce_dev_slice_20130204.json (reveal-safe pre/post payloads)
  - v2/data_prep/joyce_synthetic_fixture.json (synthetic contract fixture)
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

UNIT_Y = "kWh per complete home-hour"

# Frozen F1 training prefix for descriptive reference medians & cutpoints
F1_START = pd.Timestamp("2012-07-01 00:00:00")
F1_END = pd.Timestamp("2013-02-01 00:00:00")

# Named period windows (end exclusive, except 'all' = full history)
NAMED_PERIODS: Dict[str, Tuple[Optional[pd.Timestamp], Optional[pd.Timestamp]]] = {
    "all": (None, None),
    "train": (pd.Timestamp("2012-07-01 00:00:00"), pd.Timestamp("2013-07-01 00:00:00")),
    "cv": (pd.Timestamp("2013-02-01 00:00:00"), pd.Timestamp("2013-07-01 00:00:00")),
    "validation": (pd.Timestamp("2013-07-01 00:00:00"), pd.Timestamp("2013-09-01 00:00:00")),
    "test": (pd.Timestamp("2013-09-01 00:00:00"), pd.Timestamp("2014-02-28 00:00:00")),
}

SEASONS = ["DJF", "MAM", "JJA", "SON"]
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
TIME_BANDS = ["overnight", "morning", "afternoon", "evening", "late"]
WEATHER_FIELDS = [
    "wx_temp_c",
    "wx_apparent_c",
    "wx_rh_pct",
    "wx_wind_ms",
    "wx_precip_mm",
]


def hour_to_time_band(h: int) -> str:
    if 0 <= h <= 5:
        return "overnight"
    if 6 <= h <= 11:
        return "morning"
    if 12 <= h <= 16:
        return "afternoon"
    if 17 <= h <= 21:
        return "evening"
    return "late"


def month_to_season(m: int) -> str:
    if m in (12, 1, 2):
        return "DJF"
    if m in (3, 4, 5):
        return "MAM"
    if m in (6, 7, 8):
        return "JJA"
    return "SON"


def spearman_corr(x: np.ndarray, y: np.ndarray) -> Optional[float]:
    mask = np.isfinite(x) & np.isfinite(y)
    n = int(mask.sum())
    if n < 3:
        return None
    xv = x[mask]
    yv = y[mask]
    if np.nanstd(xv) == 0.0 or np.nanstd(yv) == 0.0:
        return None
    rx = pd.Series(xv).rank(method="average").to_numpy(dtype="float64")
    ry = pd.Series(yv).rank(method="average").to_numpy(dtype="float64")
    if np.std(rx) == 0.0 or np.std(ry) == 0.0:
        return None
    return float(np.corrcoef(rx, ry)[0, 1])


def pearson_corr(x: np.ndarray, y: np.ndarray) -> Optional[float]:
    mask = np.isfinite(x) & np.isfinite(y)
    n = int(mask.sum())
    if n < 3:
        return None
    xv = x[mask]
    yv = y[mask]
    if np.std(xv) == 0.0 or np.std(yv) == 0.0:
        return None
    return float(np.corrcoef(xv, yv)[0, 1])


def assign_quartile_band(
    values: pd.Series,
    edges: Tuple[float, float, float],
    zero_is_missing: bool = False,
) -> pd.Series:
    q25, q50, q75 = edges
    arr = values.to_numpy(dtype="float64")
    out = np.full(len(arr), "missing", dtype=object)
    valid = np.isfinite(arr)
    if zero_is_missing:
        valid = valid & (arr > 0)
    v = arr[valid]
    labels = np.where(
        v <= q25,
        "Q1",
        np.where(v <= q50, "Q2", np.where(v <= q75, "Q3", "Q4")),
    )
    out[valid] = labels
    return pd.Series(out, index=values.index, dtype="string")


def assign_temp_5c_bin(values: pd.Series) -> pd.Series:
    arr = values.to_numpy(dtype="float64")
    out = np.full(len(arr), "missing", dtype=object)
    valid = np.isfinite(arr)
    lows = np.floor(arr[valid] / 5.0).astype(int) * 5
    out[valid] = [f"[{lo},{lo + 5})" for lo in lows]
    return pd.Series(out, index=values.index, dtype="string")


def assign_precip_bin(values: pd.Series) -> pd.Series:
    arr = values.to_numpy(dtype="float64")
    out = np.full(len(arr), "missing", dtype=object)
    valid = np.isfinite(arr)
    out[valid] = np.where(arr[valid] == 0.0, "dry", "wet")
    return pd.Series(out, index=values.index, dtype="string")


# ---------------------------------------------------------------------------
# Load & Prepare Working Frame (read-only on ENRICH)
# ---------------------------------------------------------------------------
def load_and_prepare(enrich_path: Path) -> Tuple[pd.DataFrame, Dict]:
    df = pd.read_parquet(enrich_path)
    assert df.shape == (19864, 26), f"Unexpected ENRICH shape: {df.shape}"
    assert df["hour_start"].is_monotonic_increasing and df["hour_start"].is_unique

    work = df.copy()
    work["y"] = work["avg_kwh_per_complete_home"].astype("float64")
    work["date"] = work["hour_start"].dt.date
    work["ym"] = work["hour_start"].dt.strftime("%Y-%m")
    work["yyyy"] = work["hour_start"].dt.strftime("%Y")
    work["season_std"] = work["hour_start"].dt.month.map(month_to_season)
    work["day_type"] = np.where(work["hour_start"].dt.dayofweek >= 5, "weekend", "weekday")
    work["weekday_std"] = work["hour_start"].dt.dayofweek.map(lambda d: WEEKDAYS[int(d)])
    work["hour_bin"] = work["hour_start"].dt.hour.map(lambda h: f"{int(h):02d}")
    work["time_band"] = work["hour_start"].dt.hour.map(lambda h: hour_to_time_band(int(h)))

    # Frozen F1 training prefix: [2012-07-01 00:00, 2013-02-01 00:00)
    f1 = work[(work["hour_start"] >= F1_START) & (work["hour_start"] < F1_END)].copy()
    assert len(f1) == 5160, f"Expected 5160 F1 train rows, got {len(f1)}"

    cal_ref = f1.groupby(["hour_bin", "day_type"], observed=True)["y"].median().to_dict()
    assert len(cal_ref) == 48
    work["cal_ref_median"] = [
        cal_ref.get((hb, dt), np.nan)
        for hb, dt in zip(work["hour_bin"], work["day_type"])
    ]
    work["y_calendar_residual"] = work["y"] - work["cal_ref_median"]

    hc_edges = tuple(float(x) for x in np.quantile(f1["homes_complete"].to_numpy(dtype="float64"), [0.25, 0.50, 0.75]))
    rh_edges = tuple(float(x) for x in np.quantile(f1["wx_rh_pct"].dropna().to_numpy(dtype="float64"), [0.25, 0.50, 0.75]))
    wind_edges = tuple(float(x) for x in np.quantile(f1["wx_wind_ms"].dropna().to_numpy(dtype="float64"), [0.25, 0.50, 0.75]))

    work["count_band"] = assign_quartile_band(work["homes_complete"], hc_edges, zero_is_missing=True)
    work["bin_wx_temp_c"] = assign_temp_5c_bin(work["wx_temp_c"])
    work["bin_wx_apparent_c"] = assign_temp_5c_bin(work["wx_apparent_c"])
    work["bin_wx_rh_pct"] = assign_quartile_band(work["wx_rh_pct"], rh_edges, zero_is_missing=False)
    work["bin_wx_wind_ms"] = assign_quartile_band(work["wx_wind_ms"], wind_edges, zero_is_missing=False)
    work["bin_wx_precip_mm"] = assign_precip_bin(work["wx_precip_mm"])

    frozen = {
        "f1_window": [F1_START.strftime("%Y-%m-%dT%H:%M:%S"), F1_END.strftime("%Y-%m-%dT%H:%M:%S")],
        "f1_n_hours": len(f1),
        "homes_complete_quartiles": hc_edges,
        "wx_rh_pct_quartiles": rh_edges,
        "wx_wind_ms_quartiles": wind_edges,
        "cal_ref": cal_ref,
    }
    return work, frozen


def slice_period(work: pd.DataFrame, period: str) -> pd.DataFrame:
    if period in NAMED_PERIODS:
        start, end = NAMED_PERIODS[period]
        if start is None and end is None:
            return work
        return work[(work["hour_start"] >= start) & (work["hour_start"] < end)]
    if len(period) == 4:
        return work[work["yyyy"] == period]
    return work[work["ym"] == period]


# ---------------------------------------------------------------------------
# Deliverable 2: v2/analytics/days.parquet (DAYS)
# ---------------------------------------------------------------------------
def build_days(work: pd.DataFrame, days_path: Path) -> pd.DataFrame:
    rows = []
    for dt, grp in work.groupby("date", sort=True):
        valid = grp[grp["y"].notna()]
        n_hours = int(len(valid))
        if n_hours == 24:
            daily_sum = float(valid["y"].sum())
            max_val = float(valid["y"].max())
            peak_hr = int(valid.loc[valid["y"] == max_val, "hour"].min())
            peak_lvl = max_val
        else:
            daily_sum = np.nan
            peak_hr = pd.NA
            peak_lvl = np.nan

        eve = valid[(valid["hour"] >= 17) & (valid["hour"] <= 21)]
        evening_mean = float(eve["y"].mean()) if len(eve) == 5 else np.nan

        off = valid[(valid["hour"] >= 0) & (valid["hour"] <= 5)]
        offpeak_mean = float(off["y"].mean()) if len(off) == 6 else np.nan

        rows.append(
            {
                "date": dt,
                "daily_panel_sum": daily_sum,
                "peak_hour": peak_hr,
                "peak_level": peak_lvl,
                "evening_mean": evening_mean,
                "offpeak_mean": offpeak_mean,
                "n_hours": np.int16(n_hours),
            }
        )

    days_df = pd.DataFrame(rows)
    days_df["peak_hour"] = days_df["peak_hour"].astype("Int8")
    days_df["n_hours"] = days_df["n_hours"].astype("int16")

    schema = pa.schema(
        [
            pa.field("date", pa.date32(), nullable=False),
            pa.field("daily_panel_sum", pa.float64(), nullable=True),
            pa.field("peak_hour", pa.int8(), nullable=True),
            pa.field("peak_level", pa.float64(), nullable=True),
            pa.field("evening_mean", pa.float64(), nullable=True),
            pa.field("offpeak_mean", pa.float64(), nullable=True),
            pa.field("n_hours", pa.int16(), nullable=False),
        ]
    )
    days_path.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(days_df, schema=schema, preserve_index=False), days_path)
    return days_df


# ---------------------------------------------------------------------------
# Deliverable 1: v2/analytics/profiles.csv (PROFILE)
# ---------------------------------------------------------------------------
def build_profiles(work: pd.DataFrame, days_df: pd.DataFrame, profile_path: Path) -> pd.DataFrame:
    day_meta = (
        work.groupby("date", sort=True)
        .first()[["ym", "yyyy", "season_std", "day_type", "weekday_std", "hour_start"]]
        .reset_index()
    )
    days_full = days_df.merge(day_meta, on="date", how="left")
    days_full["eve_minus_off"] = days_full["evening_mean"] - days_full["offpeak_mean"]
    days_complete = days_full[days_full["n_hours"] == 24].copy()

    records: List[Dict] = []

    def emit_hourly(sub: pd.DataFrame, period: str, season: str, day_type: str, weekday: str, hour_bin: str) -> None:
        v = sub["y"].dropna()
        n_h = int(len(v))
        if n_h == 0:
            return
        n_d = int(sub.loc[sub["y"].notna(), "date"].nunique())
        arr = v.to_numpy(dtype="float64")
        stats = {
            "median": float(np.median(arr)),
            "q25": float(np.quantile(arr, 0.25)),
            "q75": float(np.quantile(arr, 0.75)),
            "mean": float(np.mean(arr)),
        }
        for st, val in stats.items():
            records.append(
                {
                    "period": period,
                    "season": season,
                    "day_type": day_type,
                    "weekday": weekday,
                    "hour_bin": hour_bin,
                    "measure": "hourly_panel_energy",
                    "stat": st,
                    "value": val,
                    "n_hours": n_h,
                    "n_days": n_d,
                    "unit": UNIT_Y,
                }
            )

    def emit_contrast(sub_days: pd.DataFrame, period: str, season: str, day_type: str, weekday: str) -> None:
        v = sub_days["eve_minus_off"].dropna()
        n_d = int(len(v))
        if n_d == 0:
            return
        # Each complete day contributes exactly 11 hours to evening (17-21, 5h) minus overnight (00-05, 6h)
        n_h = n_d * 11
        arr = v.to_numpy(dtype="float64")
        stats = {
            "median": float(np.median(arr)),
            "q25": float(np.quantile(arr, 0.25)),
            "q75": float(np.quantile(arr, 0.75)),
            "mean": float(np.mean(arr)),
        }
        for st, val in stats.items():
            records.append(
                {
                    "period": period,
                    "season": season,
                    "day_type": day_type,
                    "weekday": weekday,
                    "hour_bin": "all",
                    "measure": "evening_minus_overnight",
                    "stat": st,
                    "value": val,
                    "n_hours": n_h,
                    "n_days": n_d,
                    "unit": UNIT_Y,
                }
            )

    def slice_days_period(period: str) -> pd.DataFrame:
        if period in NAMED_PERIODS:
            start, end = NAMED_PERIODS[period]
            if start is None and end is None:
                return days_complete
            return days_complete[(days_complete["hour_start"] >= start) & (days_complete["hour_start"] < end)]
        if len(period) == 4:
            return days_complete[days_complete["yyyy"] == period]
        return days_complete[days_complete["ym"] == period]

    for period in NAMED_PERIODS:
        p_df = slice_period(work, period)
        p_days = slice_days_period(period)

        for season in ["all"] + SEASONS:
            s_df = p_df if season == "all" else p_df[p_df["season_std"] == season]
            s_days = p_days if season == "all" else p_days[p_days["season_std"] == season]
            if len(s_df) == 0:
                continue
            for dt in ["all", "weekday", "weekend"]:
                dt_df = s_df if dt == "all" else s_df[s_df["day_type"] == dt]
                dt_days = s_days if dt == "all" else s_days[s_days["day_type"] == dt]
                if len(dt_df) == 0:
                    continue
                emit_hourly(dt_df, period, season, dt, "all", "all")
                emit_contrast(dt_days, period, season, dt, "all")
                for hb, h_df in dt_df.groupby("hour_bin", sort=True):
                    emit_hourly(h_df, period, season, dt, "all", str(hb))

        for wd in WEEKDAYS:
            wd_df = p_df[p_df["weekday_std"] == wd]
            wd_days = p_days[p_days["weekday_std"] == wd]
            if len(wd_df) == 0:
                continue
            emit_hourly(wd_df, period, "all", "all", wd, "all")
            emit_contrast(wd_days, period, "all", "all", wd)
            for hb, h_df in wd_df.groupby("hour_bin", sort=True):
                emit_hourly(h_df, period, "all", "all", wd, str(hb))

    years = sorted(work["yyyy"].unique().tolist())
    months = sorted(work["ym"].unique().tolist())
    for period in years + months:
        p_df = slice_period(work, period)
        p_days = slice_days_period(period)
        for dt in ["all", "weekday", "weekend"]:
            dt_df = p_df if dt == "all" else p_df[p_df["day_type"] == dt]
            dt_days = p_days if dt == "all" else p_days[p_days["day_type"] == dt]
            if len(dt_df) == 0:
                continue
            emit_hourly(dt_df, period, "all", dt, "all", "all")
            emit_contrast(dt_days, period, "all", dt, "all")
        if len(period) == 4:
            for hb, h_df in p_df.groupby("hour_bin", sort=True):
                emit_hourly(h_df, period, "all", "all", "all", str(hb))

    cols = [
        "period", "season", "day_type", "weekday", "hour_bin",
        "measure", "stat", "value", "n_hours", "n_days", "unit",
    ]
    out = pd.DataFrame(records, columns=cols)
    assert not out.duplicated(subset=["period", "season", "day_type", "weekday", "hour_bin", "measure", "stat"]).any()
    profile_path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(profile_path, index=False)
    return out


# ---------------------------------------------------------------------------
# Deliverable 3: v2/analytics/coverage.csv (COVER)
# ---------------------------------------------------------------------------
def build_coverage(work: pd.DataFrame, cover_path: Path) -> pd.DataFrame:
    years = sorted(work["yyyy"].unique().tolist())
    months = sorted(work["ym"].unique().tolist())
    all_periods = list(NAMED_PERIODS.keys()) + years + months

    records: List[Dict] = []
    for period in all_periods:
        p_df = slice_period(work, period)
        if len(p_df) == 0:
            continue
        for band in ["all", "Q1", "Q2", "Q3", "Q4", "missing"]:
            sub = p_df if band == "all" else p_df[p_df["count_band"] == band]
            n_h_all = int(len(sub))
            if n_h_all == 0:
                continue
            n_d_all = int(sub["date"].nunique())

            med_rep = float(sub["homes_reporting"].median())
            med_comp = float(sub["homes_complete"].median())
            exp_sum = float(sub["readings_expected_in_span"].sum())
            obs_sum = float(sub["readings_observed"].sum())
            pooled_cov = (100.0 * obs_sum / exp_sum) if exp_sum > 0 else np.nan

            # Strictly count only rows with defined y for stat='median_y'
            y_valid_mask = sub["y"].notna()
            y_valid = sub.loc[y_valid_mask, "y"]
            n_h_y = int(len(y_valid))
            n_d_y = int(sub.loc[y_valid_mask, "date"].nunique()) if n_h_y > 0 else 0
            med_y = float(y_valid.median()) if n_h_y > 0 else np.nan

            for st, val, nh, nd, unit in [
                ("median_homes_reporting", med_rep, n_h_all, n_d_all, "homes"),
                ("median_homes_complete", med_comp, n_h_all, n_d_all, "homes"),
                ("pooled_coverage_pct", pooled_cov, n_h_all, n_d_all, "percent"),
                ("median_y", med_y, n_h_y, n_d_y, UNIT_Y),
            ]:
                records.append(
                    {
                        "period": period,
                        "count_band": band,
                        "stat": st,
                        "value": val,
                        "n_hours": nh,
                        "n_days": nd,
                        "unit": unit,
                    }
                )

    cols = ["period", "count_band", "stat", "value", "n_hours", "n_days", "unit"]
    out = pd.DataFrame(records, columns=cols)
    assert not out.duplicated(subset=["period", "count_band", "stat"]).any()
    cover_path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(cover_path, index=False)
    return out


# ---------------------------------------------------------------------------
# Deliverables 4 & 5: weather_bins.csv (BINS) & weather_assoc.csv (ASSOC)
# ---------------------------------------------------------------------------
def build_weather_tables(
    work: pd.DataFrame, bins_path: Path, assoc_path: Path
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    bins_records: List[Dict] = []
    assoc_records: List[Dict] = []

    def process_slice(
        sub: pd.DataFrame,
        period: str,
        season: str,
        day_type: str,
        time_band: str,
        hour_bin: str,
    ) -> None:
        if len(sub) == 0:
            return
        total_base_rows = len(sub)
        for field in WEATHER_FIELDS:
            bin_col = f"bin_{field}"
            f_vals = sub[field].to_numpy(dtype="float64")
            for adj, y_col in [("raw", "y"), ("calendar_residual", "y_calendar_residual")]:
                y_vals = sub[y_col].to_numpy(dtype="float64")

                valid_mask = np.isfinite(y_vals) & np.isfinite(f_vals)
                n_h = int(valid_mask.sum())
                n_missing = total_base_rows - n_h
                n_d = int(sub.loc[valid_mask, "date"].nunique()) if n_h > 0 else 0
                rho = spearman_corr(f_vals, y_vals)
                assoc_records.append(
                    {
                        "period": period,
                        "season": season,
                        "day_type": day_type,
                        "time_band": time_band,
                        "hour_bin": hour_bin,
                        "field": field,
                        "adjustment": adj,
                        "stat": "spearman",
                        "value": np.nan if rho is None else rho,
                        "n_hours": n_h,
                        "n_days": n_d,
                        "n_missing": n_missing,
                        "unit": "dimensionless",
                    }
                )

                for b_label, b_df in sub.groupby(bin_col, sort=True):
                    b_label_str = str(b_label)
                    by_valid = b_df[y_col].dropna()
                    bn_h = int(len(by_valid))
                    bn_miss = int(len(b_df) - bn_h)
                    bn_d = int(b_df.loc[b_df[y_col].notna(), "date"].nunique()) if bn_h > 0 else 0
                    if bn_h > 0:
                        arr = by_valid.to_numpy(dtype="float64")
                        b_stats = {
                            "median": float(np.median(arr)),
                            "q25": float(np.quantile(arr, 0.25)),
                            "q75": float(np.quantile(arr, 0.75)),
                        }
                    else:
                        b_stats = {"median": np.nan, "q25": np.nan, "q75": np.nan}

                    for st, val in b_stats.items():
                        bins_records.append(
                            {
                                "period": period,
                                "season": season,
                                "day_type": day_type,
                                "time_band": time_band,
                                "hour_bin": hour_bin,
                                "field": field,
                                "bin": b_label_str,
                                "adjustment": adj,
                                "stat": st,
                                "value": val,
                                "n_hours": bn_h,
                                "n_days": bn_d,
                                "n_missing": bn_miss,
                                "unit": UNIT_Y,
                            }
                        )

    for period in NAMED_PERIODS:
        p_df = slice_period(work, period)

        for season in ["all"] + SEASONS:
            s_df = p_df if season == "all" else p_df[p_df["season_std"] == season]
            if len(s_df) == 0:
                continue
            for tb in ["all"] + TIME_BANDS:
                tb_df = s_df if tb == "all" else s_df[s_df["time_band"] == tb]
                process_slice(tb_df, period, season, "all", tb, "all")

        for dt in ["weekday", "weekend"]:
            dt_df = p_df[p_df["day_type"] == dt]
            if len(dt_df) == 0:
                continue
            for tb in ["all"] + TIME_BANDS:
                tb_df = dt_df if tb == "all" else dt_df[dt_df["time_band"] == tb]
                process_slice(tb_df, period, "all", dt, tb, "all")

        if period in ("all", "train"):
            for dt in ["all", "weekday", "weekend"]:
                dt_df = p_df if dt == "all" else p_df[p_df["day_type"] == dt]
                for hb, h_df in dt_df.groupby("hour_bin", sort=True):
                    process_slice(h_df, period, "all", dt, "all", str(hb))

    bins_cols = [
        "period", "season", "day_type", "time_band", "hour_bin",
        "field", "bin", "adjustment", "stat", "value", "n_hours", "n_days", "n_missing", "unit",
    ]
    assoc_cols = [
        "period", "season", "day_type", "time_band", "hour_bin",
        "field", "adjustment", "stat", "value", "n_hours", "n_days", "n_missing", "unit",
    ]
    bins_df = pd.DataFrame(bins_records, columns=bins_cols)
    assoc_df = pd.DataFrame(assoc_records, columns=assoc_cols)

    assert not bins_df.duplicated(
        subset=["period", "season", "day_type", "time_band", "hour_bin", "field", "bin", "adjustment", "stat"]
    ).any()
    assert not assoc_df.duplicated(
        subset=["period", "season", "day_type", "time_band", "hour_bin", "field", "adjustment", "stat"]
    ).any()

    bins_path.parent.mkdir(parents=True, exist_ok=True)
    bins_df.to_csv(bins_path, index=False)
    assoc_df.to_csv(assoc_path, index=False)
    return bins_df, assoc_df


# ---------------------------------------------------------------------------
# Deliverable 6: v2/analytics/recurrence.csv (RECUR)
# ---------------------------------------------------------------------------
def build_recurrence(work: pd.DataFrame, recur_path: Path) -> pd.DataFrame:
    """Compare y against exact 24h and 168h timestamp lags on matched eligible timestamps."""
    y_lookup = pd.Series(
        work["y"].to_numpy(dtype="float64"),
        index=pd.DatetimeIndex(work["hour_start"]),
    )
    ts_idx = pd.DatetimeIndex(work["hour_start"])
    w = work.copy()
    w["y_lag24"] = y_lookup.reindex(ts_idx - pd.Timedelta(hours=24)).to_numpy(dtype="float64")
    w["y_lag168"] = y_lookup.reindex(ts_idx - pd.Timedelta(hours=168)).to_numpy(dtype="float64")

    records: List[Dict] = []
    for period in NAMED_PERIODS:
        p_df = slice_period(w, period)
        for season in ["all"] + SEASONS:
            s_df = p_df if season == "all" else p_df[p_df["season_std"] == season]
            if len(s_df) == 0:
                continue
            for dt in ["all", "weekday", "weekend"]:
                dt_df = s_df if dt == "all" else s_df[s_df["day_type"] == dt]
                if len(dt_df) == 0:
                    continue
                # Require matched eligible timestamps where y, y_lag24, and y_lag168 are all defined
                # so lag-24 vs lag-168 dispersion comparisons use identical dates/hours.
                matched = dt_df[
                    dt_df["y"].notna() & dt_df["y_lag24"].notna() & dt_df["y_lag168"].notna()
                ]
                n_h = int(len(matched))
                if n_h == 0:
                    continue
                n_d = int(matched["date"].nunique())
                y_arr = matched["y"].to_numpy(dtype="float64")

                for lag in (24, 168):
                    l_arr = matched[f"y_lag{lag}"].to_numpy(dtype="float64")
                    r = pearson_corr(y_arr, l_arr)
                    records.append(
                        {
                            "period": period,
                            "season": season,
                            "day_type": dt,
                            "lag_hours": lag,
                            "measure": "level_pair",
                            "stat": "pearson",
                            "value": np.nan if r is None else r,
                            "n_hours": n_h,
                            "n_days": n_d,
                            "unit": "dimensionless",
                        }
                    )

                    diff = y_arr - l_arr
                    for st, val in [
                        ("median", float(np.median(diff))),
                        ("q25", float(np.quantile(diff, 0.25))),
                        ("q75", float(np.quantile(diff, 0.75))),
                    ]:
                        records.append(
                            {
                                "period": period,
                                "season": season,
                                "day_type": dt,
                                "lag_hours": lag,
                                "measure": "lag_difference",
                                "stat": st,
                                "value": val,
                                "n_hours": n_h,
                                "n_days": n_d,
                                "unit": UNIT_Y,
                            }
                        )

    cols = ["period", "season", "day_type", "lag_hours", "measure", "stat", "value", "n_hours", "n_days", "unit"]
    out = pd.DataFrame(records, columns=cols)
    assert not out.duplicated(subset=["period", "season", "day_type", "lag_hours", "measure", "stat"]).any()
    recur_path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(recur_path, index=False)
    return out


# ---------------------------------------------------------------------------
# Deliverable 8: Reveal-Safe Joyce Fixtures (Standalone from ENRICH Only)
# ---------------------------------------------------------------------------
def build_joyce_fixtures(
    work: pd.DataFrame, real_path: Path, synth_path: Path
) -> Tuple[Dict, Dict]:
    """Build authentic 2013-02-04 dev-day slice and synthetic contract fixture strictly from ENRICH.

    Pre-reveal and post-reveal payloads are cleanly separated via an explicit allowlist so that
    unrevealed responses omit y_true, weekly_signed_error, realized weather, participation counts,
    post_reveal_context, and any reference-check metadata that could reconstruct outcomes.
    """
    ref_o = pd.Timestamp("2013-02-04 00:00:00")
    y_lookup = pd.Series(
        work["y"].to_numpy(dtype="float64"),
        index=pd.DatetimeIndex(work["hour_start"]),
    )

    day_enr = work[
        (work["hour_start"] >= ref_o) & (work["hour_start"] < ref_o + pd.Timedelta(days=1))
    ].sort_values("hour_start")
    assert len(day_enr) == 24

    prev_vals = y_lookup.reindex(
        pd.date_range(start=ref_o - pd.Timedelta(hours=24), periods=24, freq="h")
    ).to_numpy(dtype="float64")
    assert np.all(np.isfinite(prev_vals))
    prevday_mean = float(np.mean(prev_vals))
    prevday_max = float(np.max(prev_vals))

    pre_reveal_points = []
    post_reveal_points = []

    for idx_h, r_enr in enumerate(day_enr.itertuples(index=False), start=1):
        t: pd.Timestamp = r_enr.hour_start
        hr = float(t.hour)
        dow = float(t.dayofweek)
        mon = float(t.month)
        is_wknd = 1 if t.dayofweek in (5, 6) else 0
        h_sin = math.sin(2.0 * math.pi * hr / 24.0)
        h_cos = math.cos(2.0 * math.pi * hr / 24.0)
        d_sin = math.sin(2.0 * math.pi * dow / 7.0)
        d_cos = math.cos(2.0 * math.pi * dow / 7.0)
        m_sin = math.sin(2.0 * math.pi * (mon - 1.0) / 12.0)
        m_cos = math.cos(2.0 * math.pi * (mon - 1.0) / 12.0)

        y_true = float(r_enr.y)
        y_lag24 = float(y_lookup.loc[t - pd.Timedelta(hours=24)])
        y_lag48 = float(y_lookup.loc[t - pd.Timedelta(hours=48)])
        y_lag168 = float(y_lookup.loc[t - pd.Timedelta(hours=168)])
        y_4w = float(np.mean([y_lookup.loc[t - pd.Timedelta(hours=168 * j)] for j in (1, 2, 3, 4)]))

        pre_point = {
            "origin": ref_o.strftime("%Y-%m-%dT%H:%M:%S"),
            "target_ts": t.strftime("%Y-%m-%dT%H:%M:%S"),
            "h": idx_h,
            "phase": "cv",
            "fold_id": "F1",
            "weekly_benchmark_pred": y_lag168,
            "weather_available": False,
            "features": {
                "hour_sin": h_sin,
                "hour_cos": h_cos,
                "dow_sin": d_sin,
                "dow_cos": d_cos,
                "month_sin": m_sin,
                "month_cos": m_cos,
                "is_weekend": is_wknd,
                "weekend_hour_sin": float(is_wknd * h_sin) if is_wknd else 0.0,
                "weekend_hour_cos": float(is_wknd * h_cos) if is_wknd else 0.0,
                "y_lag24": y_lag24,
                "y_lag48": y_lag48,
                "y_lag168": y_lag168,
                "y_samehour_4w": y_4w,
                "y_prevday_mean": prevday_mean,
                "y_prevday_max": prevday_max,
                "wx_hist_temp_mean_c": None,
                "wx_hist_cold_c": None,
                "wx_hist_temp_evening": None,
            },
        }
        pre_reveal_points.append(pre_point)

        post_point = {
            **pre_point,
            "y_true": y_true,
            "weekly_signed_error": float(y_lag168 - y_true),
            "post_reveal_context": {
                "homes_reporting": int(r_enr.homes_reporting),
                "homes_complete": int(r_enr.homes_complete),
                "coverage_pct_in_span": float(r_enr.coverage_pct_in_span),
                "wx_temp_c": float(r_enr.wx_temp_c),
                "wx_apparent_c": float(r_enr.wx_apparent_c),
                "wx_rh_pct": float(r_enr.wx_rh_pct),
                "wx_wind_ms": float(r_enr.wx_wind_ms),
                "wx_precip_mm": float(r_enr.wx_precip_mm),
                "clock_status": str(r_enr.clock_status),
                "wx_match_status": str(r_enr.wx_match_status),
            },
        }
        post_reveal_points.append(post_point)

    h20 = post_reveal_points[19]
    assert h20["h"] == 20 and h20["target_ts"] == "2013-02-04T19:00:00"
    assert abs(h20["y_true"] - 0.802572132099) <= 1e-10
    assert abs(h20["weekly_benchmark_pred"] - 0.830417486193) <= 1e-10
    assert abs(h20["weekly_signed_error"] - 0.027845354094) <= 1e-10

    real_slice = {
        "synthetic": False,
        "meta": {
            "description": "Authentic development preview day from pinned ENRICH (Fold F1) with separated pre-reveal and post-reveal payloads",
            "source_files": ["v2/data/derived/energy_weather_hourly.parquet"],
            "origin": "2013-02-04T00:00:00",
            "phase": "cv",
            "fold_id": "F1",
            "unit": UNIT_Y,
            "pre_reveal_allowlist": [
                "origin",
                "target_ts",
                "h",
                "phase",
                "fold_id",
                "weekly_benchmark_pred",
                "weather_available",
                "features",
            ],
            "post_reveal_only_fields": [
                "y_true",
                "weekly_signed_error",
                "post_reveal_context",
                "reference_h20_check",
            ],
            "reveal_policy": (
                "Unrevealed API responses MUST serve only pre_reveal_payload (strictly omitting y_true, "
                "weekly_signed_error, post_reveal_context, realized target-day weather, target-day "
                "participation counts, and reference_h20_check). Serve post_reveal_payload only after reveal=true."
            ),
        },
        "pre_reveal_payload": {
            "origin": "2013-02-04T00:00:00",
            "phase": "cv",
            "fold_id": "F1",
            "unit": UNIT_Y,
            "revealed": False,
            "points": pre_reveal_points,
        },
        "post_reveal_payload": {
            "origin": "2013-02-04T00:00:00",
            "phase": "cv",
            "fold_id": "F1",
            "unit": UNIT_Y,
            "revealed": True,
            "reference_h20_check": {
                "target_ts": "2013-02-04T19:00:00",
                "y_true": h20["y_true"],
                "weekly_benchmark_pred": h20["weekly_benchmark_pred"],
                "weekly_signed_error": h20["weekly_signed_error"],
            },
            "points": post_reveal_points,
        },
    }

    synth_fixture = {
        "synthetic": True,
        "meta": {
            "description": "Contract-shaped SYNTHETIC fixture for Joyce UI/API schema and reveal-state testing only. Never publish as real results.",
            "unit": UNIT_Y,
            "clock_status": "assumed_gmt",
            "predictive_weather_status": "blocked_unverified_release",
            "reveal_policy": "Pre-reveal payloads strictly omit protected outcome keys (no null placeholders for y_true, signed_error, or post_reveal_context).",
        },
        "origins_sample": [
            {
                "origin": "2013-02-01T00:00:00",
                "phase": "cv",
                "fold_id": "F1",
                "eligible": True,
                "reason": "complete_day",
            }
        ],
        "energy_weather_sample": [
            {
                "hour_start": "2013-02-01T19:00:00",
                "homes_complete": 500,
                "energy_kwh_complete_homes": 245.0,
                "avg_kwh_per_complete_home": 0.49,
                "wx_temp_c": 6.2,
                "wx_apparent_c": 3.7,
                "wx_rh_pct": 83.0,
                "wx_wind_ms": 3.1,
                "wx_precip_mm": 0.4,
                "clock_status": "assumed_gmt",
                "wx_match_status": "full",
            },
            {
                "hour_start": "2014-02-28T00:00:00",
                "homes_complete": 0,
                "energy_kwh_complete_homes": 0.0,
                "avg_kwh_per_complete_home": None,
                "coverage_pct_in_span": 100.0,
                "wx_temp_c": 5.0,
                "wx_apparent_c": 2.5,
                "wx_rh_pct": 85.0,
                "wx_wind_ms": 2.8,
                "wx_precip_mm": None,
                "clock_status": "assumed_gmt",
                "wx_match_status": "partial",
                "note": "Synthetic terminal-null & missing-rain edge case",
            },
        ],
        "coverage_sample": [
            {
                "period": "2013-02",
                "count_band": "all",
                "stat": "pooled_coverage_pct",
                "value": 98.1,
                "n_hours": 672,
                "n_days": 28,
                "unit": "percent",
            }
        ],
        "availability_sample": [
            {
                "origin": "2013-02-01T00:00:00",
                "feature_group": "weather",
                "latest_source_time": None,
                "latest_source_utc": None,
                "available_utc": None,
                "known_at_issue": False,
                "n_valid_bins": 0,
                "evidence": "Blocked (Y2 proposed fallback): historical publication time unverified",
                "cutoff_utc": "2013-01-31T22:00:00Z",
            }
        ],
        "reveal_states": {
            "pre_reveal": {
                "origin": "2013-09-01T00:00:00",
                "target_ts": "2013-09-01T19:00:00",
                "h": 20,
                "y_pred": 0.62,
                "revealed": False,
            },
            "post_reveal": {
                "origin": "2013-09-01T00:00:00",
                "target_ts": "2013-09-01T19:00:00",
                "h": 20,
                "y_pred": 0.62,
                "revealed": True,
                "y_true": 0.65,
                "signed_error": -0.03,
                "post_reveal_context": {
                    "homes_reporting": 500,
                    "homes_complete": 500,
                    "wx_temp_c": 16.5,
                    "wx_precip_mm": 0.0,
                },
            },
        },
        "missing_case": {
            "status": "unavailable",
            "reason": "Synthetic missing-case test payload (no qualifying slice)",
        },
    }

    real_path.parent.mkdir(parents=True, exist_ok=True)
    real_path.write_text(json.dumps(real_slice, indent=2), encoding="utf-8")
    synth_path.write_text(json.dumps(synth_fixture, indent=2), encoding="utf-8")
    return real_slice, synth_fixture


# ---------------------------------------------------------------------------
# Verification Summary Printout
# ---------------------------------------------------------------------------
def run_verification_and_report(
    frozen: Dict,
    prof_df: pd.DataFrame,
    days_df: pd.DataFrame,
    cov_df: pd.DataFrame,
    bins_df: pd.DataFrame,
    assoc_df: pd.DataFrame,
    recur_df: pd.DataFrame,
) -> None:
    print("=" * 78)
    print("TASK Y4 VERIFICATION & ANALYTICAL SUMMARY (STANDALONE FROM ENRICH)")
    print("=" * 78)
    print(f"[PASS] profiles.csv      : {prof_df.shape}")
    print(f"[PASS] days.parquet      : {days_df.shape}")
    print(f"[PASS] coverage.csv      : {cov_df.shape}")
    print(f"[PASS] weather_bins.csv  : {bins_df.shape}")
    print(f"[PASS] weather_assoc.csv : {assoc_df.shape}")
    print(f"[PASS] recurrence.csv    : {recur_df.shape}")

    # Verify corrected coverage median_y support counts
    c_all = cov_df[(cov_df["period"] == "all") & (cov_df["count_band"] == "all") & (cov_df["stat"] == "median_y")].iloc[0]
    c_miss = cov_df[(cov_df["period"] == "all") & (cov_df["count_band"] == "missing") & (cov_df["stat"] == "median_y")].iloc[0]
    assert int(c_all["n_hours"]) == 19863 and int(c_all["n_days"]) == 828
    assert int(c_miss["n_hours"]) == 0 and int(c_miss["n_days"]) == 0 and pd.isna(c_miss["value"])

    # Verify corrected evening_minus_overnight n_hours (11h/day)
    p_con = prof_df[
        (prof_df["period"] == "all")
        & (prof_df["season"] == "all")
        & (prof_df["day_type"] == "all")
        & (prof_df["weekday"] == "all")
        & (prof_df["measure"] == "evening_minus_overnight")
        & (prof_df["stat"] == "median")
    ].iloc[0]
    assert int(p_con["n_days"]) == 827 and int(p_con["n_hours"]) == 827 * 11

    # Verify matched recurrence support for lag=24 and lag=168 on period=all
    r_all = recur_df[
        (recur_df["period"] == "all")
        & (recur_df["season"] == "all")
        & (recur_df["day_type"] == "all")
        & (recur_df["measure"] == "level_pair")
    ].set_index("lag_hours")
    assert int(r_all.loc[24, "n_hours"]) == int(r_all.loc[168, "n_hours"]) == 19695

    print(
        f"[PASS] coverage median_y support: all=({int(c_all['n_hours'])}h/{int(c_all['n_days'])}d), "
        f"missing=({int(c_miss['n_hours'])}h/{int(c_miss['n_days'])}d)"
    )
    print(f"[PASS] profiles evening_minus_overnight support: {int(p_con['n_hours'])}h / {int(p_con['n_days'])}d (11h/day)")
    print(
        f"[PASS] recurrence matched support (period=all): lag24 r={r_all.loc[24, 'value']:.6f}, "
        f"lag168 r={r_all.loc[168, 'value']:.6f}, n_hours={int(r_all.loc[24, 'n_hours'])}"
    )
    print("Frozen F1 cutpoints:", frozen["homes_complete_quartiles"], frozen["wx_rh_pct_quartiles"], frozen["wx_wind_ms_quartiles"])


def main() -> None:
    parser = argparse.ArgumentParser(description="Hindcast London V2 Task Y4 Analytics & Joyce Fixtures")
    parser.add_argument("--root", type=Path, default=Path("v2"), help="V2 root directory (default: v2)")
    args = parser.parse_args()

    root = args.root
    enrich_path = root / "data" / "derived" / "energy_weather_hourly.parquet"
    analytics_dir = root / "analytics"
    joyce_real_path = root / "data_prep" / "joyce_dev_slice_20130204.json"
    joyce_synth_path = root / "data_prep" / "joyce_synthetic_fixture.json"

    work, frozen = load_and_prepare(enrich_path)
    days_df = build_days(work, analytics_dir / "days.parquet")
    prof_df = build_profiles(work, days_df, analytics_dir / "profiles.csv")
    cov_df = build_coverage(work, analytics_dir / "coverage.csv")
    bins_df, assoc_df = build_weather_tables(
        work, analytics_dir / "weather_bins.csv", analytics_dir / "weather_assoc.csv"
    )
    recur_df = build_recurrence(work, analytics_dir / "recurrence.csv")
    build_joyce_fixtures(work, joyce_real_path, joyce_synth_path)

    run_verification_and_report(
        frozen=frozen,
        prof_df=prof_df,
        days_df=days_df,
        cov_df=cov_df,
        bins_df=bins_df,
        assoc_df=assoc_df,
        recur_df=recur_df,
    )


if __name__ == "__main__":
    main()
