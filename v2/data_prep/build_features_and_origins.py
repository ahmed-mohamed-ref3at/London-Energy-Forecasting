#!/usr/bin/env python3
"""Hindcast London V2 — Tasks Y6.keys (origins), Y5 (features/dict/availability), Y6 (screening).

100% offline pipeline operating on v2/data/derived/energy_weather_hourly.parquet (ENRICH).
Applies the proposed Y2 predictive weather fallback ruling (known_at_issue=false for wx_hist_*;
formal A3.weather and A2.lock governance gates remain separate project sign-offs).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
PHASE_WINDOWS: List[Tuple[str, str, pd.Timestamp, pd.Timestamp]] = [
    ("train", "none", pd.Timestamp("2012-07-01 00:00:00"), pd.Timestamp("2013-02-01 00:00:00")),
    ("cv", "F1", pd.Timestamp("2013-02-01 00:00:00"), pd.Timestamp("2013-03-03 00:00:00")),
    ("cv", "F2", pd.Timestamp("2013-03-03 00:00:00"), pd.Timestamp("2013-04-02 00:00:00")),
    ("cv", "F3", pd.Timestamp("2013-04-02 00:00:00"), pd.Timestamp("2013-05-02 00:00:00")),
    ("cv", "F4", pd.Timestamp("2013-05-02 00:00:00"), pd.Timestamp("2013-06-01 00:00:00")),
    ("cv", "F5", pd.Timestamp("2013-06-01 00:00:00"), pd.Timestamp("2013-07-01 00:00:00")),
    ("validation", "none", pd.Timestamp("2013-07-01 00:00:00"), pd.Timestamp("2013-09-01 00:00:00")),
    ("test", "none", pd.Timestamp("2013-09-01 00:00:00"), pd.Timestamp("2014-02-28 00:00:00")),
]

CV_FOLDS: List[Tuple[str, pd.Timestamp, pd.Timestamp]] = [
    (fold_id, start, end)
    for phase, fold_id, start, end in PHASE_WINDOWS
    if phase == "cv"
]

TRAIN_START = pd.Timestamp("2012-07-01 00:00:00")

FEATURE_COLS: List[str] = [
    # Calendar (7)
    "hour_sin",
    "hour_cos",
    "dow_sin",
    "dow_cos",
    "month_sin",
    "month_cos",
    "is_weekend",
    # Interaction (2)
    "weekend_hour_sin",
    "weekend_hour_cos",
    # Lag (3)
    "y_lag24",
    "y_lag48",
    "y_lag168",
    # History (3)
    "y_samehour_4w",
    "y_prevday_mean",
    "y_prevday_max",
    # Weather (3 - blocked per Y2 fallback)
    "wx_hist_temp_mean_c",
    "wx_hist_cold_c",
    "wx_hist_temp_evening",
]

BLOCKED_WEATHER_FEATURES = {
    "wx_hist_temp_mean_c",
    "wx_hist_cold_c",
    "wx_hist_temp_evening",
}

AVAIL_COLUMNS: List[str] = [
    "origin",
    "feature_group",
    "latest_source_time",
    "latest_source_utc",
    "available_utc",
    "known_at_issue",
    "n_valid_bins",
    "evidence",
    "cutoff_utc",
]


# ---------------------------------------------------------------------------
# UK BST Conservative Cutoff Helper (zero external tzdata dependency)
# ---------------------------------------------------------------------------
def _last_sunday_of_month(year: int, month: int) -> dt.date:
    if month == 12:
        last_day = dt.date(year, 12, 31)
    else:
        last_day = dt.date(year, month + 1, 1) - dt.timedelta(days=1)
    # Monday=0 .. Sunday=6 -> offset back to Sunday
    offset = (last_day.weekday() + 1) % 7
    return last_day - dt.timedelta(days=offset)


def is_uk_bst_at_recorded_midnight(origin: pd.Timestamp) -> bool:
    """Return True if naive recorded midnight O falls inside UK BST (UTC+1).

    In Europe/London, BST starts at 01:00 UTC on the last Sunday of March
    (so 00:00 on that Sunday is still GMT) and ends at 01:00 UTC / 02:00 BST
    on the last Sunday of October (so 00:00 on that Sunday is still BST = prev day 23:00 UTC).
    """
    d = origin.date()
    bst_start_sunday = _last_sunday_of_month(d.year, 3)
    bst_end_sunday = _last_sunday_of_month(d.year, 10)
    return bst_start_sunday < d <= bst_end_sunday


def conservative_weather_cutoff_utc(origin: pd.Timestamp) -> Tuple[str, str]:
    """Return (cutoff_utc_iso, offset_label) for two hours before earliest plausible UTC issue instant.

    Under clock_status='assumed_gmt':
      - GMT dates: earliest plausible UTC issue instant is O UTC -> cutoff = O - 2h UTC.
      - BST dates: earliest plausible UTC issue instant is O - 1h UTC (if civil time) -> cutoff = O - 3h UTC.
    """
    if is_uk_bst_at_recorded_midnight(origin):
        cutoff = origin - pd.Timedelta(hours=3)
        return cutoff.strftime("%Y-%m-%dT%H:%M:%SZ"), "O-3h UTC (BST conservative)"
    cutoff = origin - pd.Timedelta(hours=2)
    return cutoff.strftime("%Y-%m-%dT%H:%M:%SZ"), "O-2h UTC (GMT)"


# ---------------------------------------------------------------------------
# Step 1: Load & Validate ENRICH
# ---------------------------------------------------------------------------
def load_and_validate_enrich(path: Path) -> pd.DataFrame:
    df = pd.read_parquet(path)
    assert df.shape == (19864, 26), f"Expected (19864, 26), got {df.shape}"
    assert df["hour_start"].dtype == "datetime64[us]", f"Unexpected dtype: {df['hour_start'].dtype}"
    assert df["hour_start"].is_monotonic_increasing, "hour_start not sorted"
    assert df["hour_start"].is_unique, "hour_start not unique"
    assert "avg_kwh_per_complete_home" in df.columns
    last_row = df.iloc[-1]
    assert last_row["hour_start"] == pd.Timestamp("2014-02-28 00:00:00")
    assert last_row["homes_complete"] == 0
    assert pd.isna(last_row["avg_kwh_per_complete_home"])
    return df


def build_y_lookup(enrich_df: pd.DataFrame) -> pd.Series:
    """Exact timestamp-indexed series for avg_kwh_per_complete_home."""
    return pd.Series(
        enrich_df["avg_kwh_per_complete_home"].to_numpy(dtype="float64"),
        index=pd.DatetimeIndex(enrich_df["hour_start"]),
        name="y",
    )


# ---------------------------------------------------------------------------
# Step 2: Origin Spine & Task Y6.keys (origins.csv)
# ---------------------------------------------------------------------------
def build_all_origins() -> pd.DataFrame:
    rows = []
    for phase, fold_id, start, end in PHASE_WINDOWS:
        dates = pd.date_range(start=start, end=end - pd.Timedelta(days=1), freq="D")
        for o in dates:
            rows.append((o, phase, fold_id))
    out = pd.DataFrame(rows, columns=["origin", "phase", "fold_id"])
    out["origin"] = out["origin"].astype("datetime64[us]")
    assert len(out) == 607, f"Expected 607 total origins, got {len(out)}"
    return out


def build_origins_csv(all_origins: pd.DataFrame, y_series: pd.Series) -> pd.DataFrame:
    scoring_origins = all_origins[all_origins["phase"].isin(["cv", "validation", "test"])].copy()
    assert len(scoring_origins) == 392, f"Expected 392 scoring origins, got {len(scoring_origins)}"

    records = []
    for row in scoring_origins.itertuples(index=False):
        o: pd.Timestamp = row.origin
        target_hours = pd.date_range(start=o, periods=24, freq="h")

        y_vals = y_series.reindex(target_hours)
        missing_target = int((~np.isfinite(y_vals.to_numpy(dtype="float64"))).sum())

        bench_checks = {
            "yesterday_t-24h": target_hours - pd.Timedelta(hours=24),
            "weekly_t-168h": target_hours - pd.Timedelta(hours=168),
            "four_week_t-336h": target_hours - pd.Timedelta(hours=336),
            "four_week_t-504h": target_hours - pd.Timedelta(hours=504),
            "four_week_t-672h": target_hours - pd.Timedelta(hours=672),
        }
        gap_reasons = []
        if missing_target > 0:
            gap_reasons.append(f"missing_target_hours:{missing_target}")
        for label, ts_idx in bench_checks.items():
            vals = y_series.reindex(ts_idx)
            n_bad = int((~np.isfinite(vals.to_numpy(dtype="float64"))).sum())
            if n_bad > 0:
                gap_reasons.append(f"missing_{label}:{n_bad}")

        eligible = len(gap_reasons) == 0
        reason = "complete_day" if eligible else ";".join(gap_reasons)
        records.append(
            {
                "origin": o.strftime("%Y-%m-%dT%H:%M:%S"),
                "phase": row.phase,
                "fold_id": row.fold_id,
                "eligible": "true" if eligible else "false",
                "reason": reason,
            }
        )

    return pd.DataFrame(records, columns=["origin", "phase", "fold_id", "eligible", "reason"])


# ---------------------------------------------------------------------------
# Step 3: Issue-Time Feature Engineering (Task Y5 -> model_rows.parquet)
# ---------------------------------------------------------------------------
def compute_model_rows(
    enrich_df: pd.DataFrame,
    all_origins: pd.DataFrame | None = None,
) -> pd.DataFrame:
    if all_origins is None:
        all_origins = build_all_origins()

    y_series = build_y_lookup(enrich_df)

    n_origins = len(all_origins)
    horizons = np.arange(1, 25, dtype=np.int8)

    origins_rep = np.repeat(all_origins["origin"].to_numpy(), 24)
    phases_rep = np.repeat(all_origins["phase"].to_numpy(), 24)
    folds_rep = np.repeat(all_origins["fold_id"].to_numpy(), 24)
    h_rep = np.tile(horizons, n_origins)

    origin_idx = pd.DatetimeIndex(origins_rep)
    target_idx = origin_idx + pd.to_timedelta(h_rep.astype(np.int64) - 1, unit="h")

    # Exact timestamp lookups (never row-shift)
    y_true = y_series.reindex(target_idx).to_numpy(dtype="float64")
    y_lag24 = y_series.reindex(target_idx - pd.Timedelta(hours=24)).to_numpy(dtype="float64")
    y_lag48 = y_series.reindex(target_idx - pd.Timedelta(hours=48)).to_numpy(dtype="float64")
    y_lag168 = y_series.reindex(target_idx - pd.Timedelta(hours=168)).to_numpy(dtype="float64")

    # 4-week same-hour mean: require all 4 non-null
    w1 = y_series.reindex(target_idx - pd.Timedelta(hours=168)).to_numpy(dtype="float64")
    w2 = y_series.reindex(target_idx - pd.Timedelta(hours=336)).to_numpy(dtype="float64")
    w3 = y_series.reindex(target_idx - pd.Timedelta(hours=504)).to_numpy(dtype="float64")
    w4 = y_series.reindex(target_idx - pd.Timedelta(hours=672)).to_numpy(dtype="float64")
    w_stack = np.vstack([w1, w2, w3, w4])
    all_4_valid = np.all(np.isfinite(w_stack), axis=0)
    y_samehour_4w = np.where(all_4_valid, np.mean(w_stack, axis=0), np.nan).astype("float64")

    # Previous-day [O - 24h, O) mean & max: require all 24 hours non-null
    prevday_mean_per_origin = np.full(n_origins, np.nan, dtype="float64")
    prevday_max_per_origin = np.full(n_origins, np.nan, dtype="float64")
    for idx_o, o in enumerate(all_origins["origin"]):
        prev_hours = pd.date_range(start=o - pd.Timedelta(hours=24), periods=24, freq="h")
        vals = y_series.reindex(prev_hours).to_numpy(dtype="float64")
        if np.all(np.isfinite(vals)):
            prevday_mean_per_origin[idx_o] = float(np.mean(vals))
            prevday_max_per_origin[idx_o] = float(np.max(vals))

    y_prevday_mean = np.repeat(prevday_mean_per_origin, 24)
    y_prevday_max = np.repeat(prevday_max_per_origin, 24)

    # Calendar features from target_ts
    hour = target_idx.hour.to_numpy(dtype="float64")
    dow = target_idx.dayofweek.to_numpy(dtype="float64")
    month = target_idx.month.to_numpy(dtype="float64")

    hour_sin = np.sin(2.0 * np.pi * hour / 24.0)
    hour_cos = np.cos(2.0 * np.pi * hour / 24.0)
    dow_sin = np.sin(2.0 * np.pi * dow / 7.0)
    dow_cos = np.cos(2.0 * np.pi * dow / 7.0)
    month_sin = np.sin(2.0 * np.pi * (month - 1.0) / 12.0)
    month_cos = np.cos(2.0 * np.pi * (month - 1.0) / 12.0)
    is_weekend = np.isin(target_idx.dayofweek.to_numpy(), [5, 6]).astype(np.int8)

    # Interaction features
    weekend_hour_sin = (is_weekend.astype("float64") * hour_sin).astype("float64")
    weekend_hour_cos = (is_weekend.astype("float64") * hour_cos).astype("float64")

    # Blocked weather features (Y2 mandatory fallback)
    n_rows = len(origin_idx)
    nan_col = np.full(n_rows, np.nan, dtype="float64")

    df = pd.DataFrame(
        {
            "origin": origin_idx.astype("datetime64[us]"),
            "target_ts": target_idx.astype("datetime64[us]"),
            "h": h_rep.astype(np.int8),
            "phase": pd.Series(phases_rep, dtype="string"),
            "fold_id": pd.Series(folds_rep, dtype="string"),
            "y_true": y_true.astype("float64"),
            "weather_available": np.zeros(n_rows, dtype=bool),
            "hour_sin": hour_sin.astype("float64"),
            "hour_cos": hour_cos.astype("float64"),
            "dow_sin": dow_sin.astype("float64"),
            "dow_cos": dow_cos.astype("float64"),
            "month_sin": month_sin.astype("float64"),
            "month_cos": month_cos.astype("float64"),
            "is_weekend": is_weekend.astype(np.int8),
            "weekend_hour_sin": weekend_hour_sin,
            "weekend_hour_cos": weekend_hour_cos,
            "y_lag24": y_lag24.astype("float64"),
            "y_lag48": y_lag48.astype("float64"),
            "y_lag168": y_lag168.astype("float64"),
            "y_samehour_4w": y_samehour_4w.astype("float64"),
            "y_prevday_mean": y_prevday_mean.astype("float64"),
            "y_prevday_max": y_prevday_max.astype("float64"),
            "wx_hist_temp_mean_c": nan_col.copy(),
            "wx_hist_cold_c": nan_col.copy(),
            "wx_hist_temp_evening": nan_col.copy(),
        }
    )

    return df.sort_values(["origin", "h"], kind="mergesort").reset_index(drop=True)


def save_model_rows_parquet(df: pd.DataFrame, path: Path) -> None:
    schema = pa.schema(
        [
            pa.field("origin", pa.timestamp("us"), nullable=False),
            pa.field("target_ts", pa.timestamp("us"), nullable=False),
            pa.field("h", pa.int8(), nullable=False),
            pa.field("phase", pa.string(), nullable=False),
            pa.field("fold_id", pa.string(), nullable=False),
            pa.field("y_true", pa.float64(), nullable=True),
            pa.field("weather_available", pa.bool_(), nullable=False),
            pa.field("hour_sin", pa.float64(), nullable=True),
            pa.field("hour_cos", pa.float64(), nullable=True),
            pa.field("dow_sin", pa.float64(), nullable=True),
            pa.field("dow_cos", pa.float64(), nullable=True),
            pa.field("month_sin", pa.float64(), nullable=True),
            pa.field("month_cos", pa.float64(), nullable=True),
            pa.field("is_weekend", pa.int8(), nullable=False),
            pa.field("weekend_hour_sin", pa.float64(), nullable=True),
            pa.field("weekend_hour_cos", pa.float64(), nullable=True),
            pa.field("y_lag24", pa.float64(), nullable=True),
            pa.field("y_lag48", pa.float64(), nullable=True),
            pa.field("y_lag168", pa.float64(), nullable=True),
            pa.field("y_samehour_4w", pa.float64(), nullable=True),
            pa.field("y_prevday_mean", pa.float64(), nullable=True),
            pa.field("y_prevday_max", pa.float64(), nullable=True),
            pa.field("wx_hist_temp_mean_c", pa.float64(), nullable=True),
            pa.field("wx_hist_cold_c", pa.float64(), nullable=True),
            pa.field("wx_hist_temp_evening", pa.float64(), nullable=True),
        ]
    )
    table = pa.Table.from_pandas(df, schema=schema, preserve_index=False)
    path.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(table, path)


# ---------------------------------------------------------------------------
# Step 4: Feature Dictionary (v2/features/dictionary.csv)
# ---------------------------------------------------------------------------
def build_dictionary_csv() -> pd.DataFrame:
    cal_models = json.dumps(["sarimax", "ridge", "xgboost"])
    lag_models = json.dumps(["ridge", "xgboost"])
    wx_models = json.dumps(["sarimax", "ridge", "xgboost"])

    rows = [
        # Calendar (7)
        ("hour_sin", "calendar", "sin(2 * pi * hour(target_ts) / 24)", "dimensionless", "float64", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        ("hour_cos", "calendar", "cos(2 * pi * hour(target_ts) / 24)", "dimensionless", "float64", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        ("dow_sin", "calendar", "sin(2 * pi * dayofweek(target_ts) / 7) with Monday=0..Sunday=6", "dimensionless", "float64", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        ("dow_cos", "calendar", "cos(2 * pi * dayofweek(target_ts) / 7) with Monday=0..Sunday=6", "dimensionless", "float64", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        ("month_sin", "calendar", "sin(2 * pi * (month(target_ts) - 1) / 12) with month=1..12", "dimensionless", "float64", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        ("month_cos", "calendar", "cos(2 * pi * (month(target_ts) - 1) / 12) with month=1..12", "dimensionless", "float64", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        ("is_weekend", "calendar", "1 if dayofweek(target_ts) in {5, 6} else 0", "binary", "int8", "deterministic_at_issue", "Never null; deterministic from target_ts", cal_models),
        # Interaction (2)
        ("weekend_hour_sin", "interaction", "is_weekend * hour_sin", "dimensionless", "float64", "deterministic_at_issue", "Never null; equals 0.0 on weekdays", cal_models),
        ("weekend_hour_cos", "interaction", "is_weekend * hour_cos", "dimensionless", "float64", "deterministic_at_issue", "Never null; equals 0.0 on weekdays", cal_models),
        # Lag (3)
        ("y_lag24", "lag", "y[target_ts - 24h] via exact timestamp lookup", "kWh per complete home-hour", "float64", "O - 1h (interval [O-1h, O) at h=24)", "NaN if timestamp target_ts - 24h is missing or y is null; never row-shifted", lag_models),
        ("y_lag48", "lag", "y[target_ts - 48h] via exact timestamp lookup", "kWh per complete home-hour", "float64", "O - 25h (interval [O-25h, O-24h) at h=24)", "NaN if timestamp target_ts - 48h is missing or y is null; never row-shifted", lag_models),
        ("y_lag168", "lag", "y[target_ts - 168h] via exact timestamp lookup", "kWh per complete home-hour", "float64", "O - 145h (interval [O-145h, O-144h) at h=24)", "NaN if timestamp target_ts - 168h is missing or y is null; never row-shifted", lag_models),
        # History (3)
        ("y_samehour_4w", "history", "mean(y[target_ts - 168h * j] for j in {1, 2, 3, 4})", "kWh per complete home-hour", "float64", "O - 145h (latest of 4 weekly terms [O-672h..O-145h] at h=24)", "NaN if any of the 4 constituent timestamps is missing or null", lag_models),
        ("y_prevday_mean", "history", "mean(y[t] for all 24 hourly t in [O - 24h, O))", "kWh per complete home-hour", "float64", "O - 1h (all 24 hourly intervals in [O-24h, O))", "NaN if any of the 24 hours in [O - 24h, O) is missing or null; identical across h=1..24", lag_models),
        ("y_prevday_max", "history", "max(y[t] for all 24 hourly t in [O - 24h, O))", "kWh per complete home-hour", "float64", "O - 1h (all 24 hourly intervals in [O-24h, O))", "NaN if any of the 24 hours in [O - 24h, O) is missing or null; identical across h=1..24", lag_models),
        # Weather (3 - blocked per Y2 mandatory fallback)
        ("wx_hist_temp_mean_c", "weather", "mean(wx_temp_c over 24 elapsed UTC bins ending at cutoff_utc, requiring >=20 verified as-issued bins); blocked -> NaN", "degC", "float64", "cutoff_utc (O-2h UTC in GMT, O-3h UTC in BST); blocked pending verified historical receipt", "Always NaN (100% missing); blocked per Y2 proposed predictive weather fallback ruling (known_at_issue=false)", wx_models),
        ("wx_hist_cold_c", "weather", "max(0.0, 15.0 - wx_hist_temp_mean_c); blocked -> NaN", "degC", "float64", "cutoff_utc (O-2h UTC in GMT, O-3h UTC in BST); blocked pending verified historical receipt", "Always NaN (100% missing); blocked per Y2 proposed predictive weather fallback ruling (known_at_issue=false)", wx_models),
        ("wx_hist_temp_evening", "weather", "wx_hist_temp_mean_c * I(hour(target_ts) in {17, 18, 19, 20, 21}); blocked -> NaN", "degC", "float64", "cutoff_utc (O-2h UTC in GMT, O-3h UTC in BST); blocked pending verified historical receipt", "Always NaN (100% missing); blocked per Y2 proposed predictive weather fallback ruling (known_at_issue=false)", wx_models),
    ]

    cols = [
        "feature",
        "source",
        "formula",
        "unit",
        "dtype",
        "latest_allowed",
        "missing_rule",
        "model_candidates",
    ]
    df = pd.DataFrame(rows, columns=cols)
    assert len(df) == 18
    for mc in df["model_candidates"]:
        parsed = json.loads(mc)
        assert isinstance(parsed, list)
    return df


# ---------------------------------------------------------------------------
# Step 5: Feature Availability Audit (v2/features/availability.csv)
# ---------------------------------------------------------------------------
def _check_ts_group(y_series: pd.Series, ts_index: pd.DatetimeIndex, origin: pd.Timestamp) -> Tuple[int, pd.Timestamp | None]:
    vals = y_series.reindex(ts_index).to_numpy(dtype="float64")
    valid_mask = np.isfinite(vals)
    n_valid = int(valid_mask.sum())
    if n_valid == 0:
        return 0, None
    valid_ts = ts_index[valid_mask]
    latest_ts = valid_ts.max()
    # Every energy interval [latest_ts, latest_ts + 1h) must end at or before origin O
    assert latest_ts + pd.Timedelta(hours=1) <= origin, (
        f"Source interval starting {latest_ts} ends after origin {origin}"
    )
    return n_valid, latest_ts


def build_availability_csv(all_origins: pd.DataFrame, y_series: pd.Series) -> pd.DataFrame:
    """Build origin x feature_group availability evidence without crashing on historical gaps.

    Validates every required input timestamp for lag (lag24/48/168 = 72 lookups) and
    history (prev24 + 4-week same-hour = 120 lookups). Leaves physical UTC/receipt fields
    empty for energy groups because BASE meter clock is assumed_gmt (unverified UTC).
    Uses conservative UK DST-aware cutoff_utc for weather (O-2h UTC in GMT, O-3h UTC in BST).
    """
    records = []
    for o in all_origins["origin"]:
        o_str = o.strftime("%Y-%m-%dT%H:%M:%S")
        target_hours = pd.date_range(start=o, periods=24, freq="h")

        # --- 1. Calendar & 2. Interaction (deterministic) ---
        for grp in ("calendar", "interaction"):
            records.append(
                {
                    "origin": o_str,
                    "feature_group": grp,
                    "latest_source_time": "",
                    "latest_source_utc": "",
                    "available_utc": "",
                    "known_at_issue": "true",
                    "n_valid_bins": "",
                    "evidence": "Deterministic from target_ts recorded calendar clock at issuance",
                    "cutoff_utc": "",
                }
            )

        # --- 3. Lag group: y_lag24, y_lag48, y_lag168 across h=1..24 (72 required lookups) ---
        v24, l24 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=24), o)
        v48, l48 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=48), o)
        v168, l168 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=168), o)
        lag_valid = v24 + v48 + v168
        lag_known = (lag_valid == 72)
        lag_latest_candidates = [t for t in (l24, l48, l168) if t is not None]
        lag_latest_str = max(lag_latest_candidates).strftime("%Y-%m-%dT%H:%M:%S") if lag_latest_candidates else ""
        if lag_known:
            lag_ev = (
                "Complete lag group (72/72 valid: lag24=24/24, lag48=24/24, lag168=24/24); "
                "all energy intervals end <= O; clock_status=assumed_gmt (physical UTC unverified)"
            )
        else:
            lag_ev = (
                f"Incomplete lag group ({lag_valid}/72 valid: lag24={v24}/24, lag48={v48}/24, "
                f"lag168={v168}/24); missing predecessors left NaN in model_rows; clock_status=assumed_gmt"
            )
        records.append(
            {
                "origin": o_str,
                "feature_group": "lag",
                "latest_source_time": lag_latest_str,
                "latest_source_utc": "",
                "available_utc": "",
                "known_at_issue": "true" if lag_known else "false",
                "n_valid_bins": str(lag_valid),
                "evidence": lag_ev,
                "cutoff_utc": "",
            }
        )

        # --- 4. History group: prevday [O-24h, O) (24h) + 4-week same-hour (96h) = 120 lookups ---
        vp24, lp24 = _check_ts_group(y_series, pd.date_range(start=o - pd.Timedelta(hours=24), periods=24, freq="h"), o)
        vw1, lw1 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=168), o)
        vw2, lw2 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=336), o)
        vw3, lw3 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=504), o)
        vw4, lw4 = _check_ts_group(y_series, target_hours - pd.Timedelta(hours=672), o)
        hist_valid = vp24 + vw1 + vw2 + vw3 + vw4
        hist_known = (hist_valid == 120)
        hist_latest_candidates = [t for t in (lp24, lw1, lw2, lw3, lw4) if t is not None]
        hist_latest_str = max(hist_latest_candidates).strftime("%Y-%m-%dT%H:%M:%S") if hist_latest_candidates else ""
        if hist_known:
            hist_ev = (
                "Complete history group (120/120 valid: prev24=24/24, 4w=96/96 across -168/-336/-504/-672h); "
                "all energy intervals end <= O; clock_status=assumed_gmt (physical UTC unverified)"
            )
        else:
            hist_ev = (
                f"Incomplete history group ({hist_valid}/120 valid: prev24={vp24}/24, "
                f"w1={vw1}/24, w2={vw2}/24, w3={vw3}/24, w4={vw4}/24); missing predecessors left NaN in model_rows; "
                "clock_status=assumed_gmt"
            )
        records.append(
            {
                "origin": o_str,
                "feature_group": "history",
                "latest_source_time": hist_latest_str,
                "latest_source_utc": "",
                "available_utc": "",
                "known_at_issue": "true" if hist_known else "false",
                "n_valid_bins": str(hist_valid),
                "evidence": hist_ev,
                "cutoff_utc": "",
            }
        )

        # --- 5. Weather group (blocked per Y2 mandatory fallback, conservative BST/GMT cutoff) ---
        cutoff_iso, cutoff_desc = conservative_weather_cutoff_utc(o)
        records.append(
            {
                "origin": o_str,
                "feature_group": "weather",
                "latest_source_time": "",
                "latest_source_utc": "",
                "available_utc": "",
                "known_at_issue": "false",
                "n_valid_bins": "0",
                "evidence": (
                    "Blocked (Y2 proposed mandatory fallback, pending A3.weather): ERA5 reanalysis lacks "
                    f"historical as-issued release/receipt proof prior to {cutoff_desc} cutoff under assumed_gmt"
                ),
                "cutoff_utc": cutoff_iso,
            }
        )

    return pd.DataFrame(records, columns=AVAIL_COLUMNS)


# ---------------------------------------------------------------------------
# Step 6: Preliminary Fold Screening (Task Y6 -> v2/features/screening.csv)
# ---------------------------------------------------------------------------
def build_screening_csv(model_rows: pd.DataFrame) -> pd.DataFrame:
    records = []
    for fold_id, fold_start, _fold_end in CV_FOLDS:
        # Strictly expanding training prefix: train_start <= target_ts < fold_start
        fit_mask = (model_rows["target_ts"] >= TRAIN_START) & (model_rows["target_ts"] < fold_start)
        fit_df = model_rows.loc[fit_mask]
        assert fit_df["target_ts"].max() < fold_start
        assert not fit_df["phase"].isin(["validation", "test"]).any()
        assert (fit_df["fold_id"] != fold_id).all()

        n_fit = len(fit_df)

        avail_nonconst = []
        const_map: Dict[str, bool] = {}
        missing_map: Dict[str, int] = {}
        for feat in FEATURE_COLS:
            s = fit_df[feat]
            miss_n = int(s.isna().sum())
            missing_map[feat] = miss_n
            if feat in BLOCKED_WEATHER_FEATURES:
                const_map[feat] = False
            else:
                non_null = s.dropna()
                is_const = bool(non_null.nunique() <= 1)
                const_map[feat] = is_const
                if not is_const:
                    avail_nonconst.append(feat)

        corr_mat = fit_df[avail_nonconst].corr(method="spearman")

        for feat in FEATURE_COLS:
            miss_n = missing_map[feat]
            if feat in BLOCKED_WEATHER_FEATURES:
                assert miss_n == n_fit
                records.append(
                    {
                        "fold_id": fold_id,
                        "feature": feat,
                        "n_fit": n_fit,
                        "missing_n": miss_n,
                        "constant": "false",
                        "redundant_with": "",
                        "proposed_action": "exclude",
                        "reason": "100% missing (predictive weather blocked in Y2 due to unverified historical publication time)",
                    }
                )
                continue

            if const_map[feat]:
                records.append(
                    {
                        "fold_id": fold_id,
                        "feature": feat,
                        "n_fit": n_fit,
                        "missing_n": miss_n,
                        "constant": "true",
                        "redundant_with": "",
                        "proposed_action": "exclude",
                        "reason": "Zero variance inside expanding fit window",
                    }
                )
                continue

            peers = []
            peer_details = []
            for other in avail_nonconst:
                if other == feat:
                    continue
                rho = float(corr_mat.loc[feat, other])
                if abs(rho) > 0.90:
                    peers.append(other)
                    peer_details.append(f"{other} (rho={rho:.4f})")

            if peers:
                records.append(
                    {
                        "fold_id": fold_id,
                        "feature": feat,
                        "n_fit": n_fit,
                        "missing_n": miss_n,
                        "constant": "false",
                        "redundant_with": ";".join(peers),
                        "proposed_action": "flag",
                        "reason": f"Pairwise Spearman |rho| > 0.90 in fit window: {', '.join(peer_details)}",
                    }
                )
            else:
                records.append(
                    {
                        "fold_id": fold_id,
                        "feature": feat,
                        "n_fit": n_fit,
                        "missing_n": miss_n,
                        "constant": "false",
                        "redundant_with": "",
                        "proposed_action": "retain",
                        "reason": "Non-constant, 0% missing, and max |Spearman rho| <= 0.90 in fit window"
                        if miss_n == 0
                        else f"Non-constant, {miss_n} missing, and max |Spearman rho| <= 0.90 in fit window",
                    }
                )

    cols = [
        "fold_id",
        "feature",
        "n_fit",
        "missing_n",
        "constant",
        "redundant_with",
        "proposed_action",
        "reason",
    ]
    df = pd.DataFrame(records, columns=cols)
    assert len(df) == 90, f"Expected 90 rows, got {len(df)}"
    return df


# ---------------------------------------------------------------------------
# Step 7: Built-in Verification Suite
# ---------------------------------------------------------------------------
def run_verification_tests(
    enrich_df: pd.DataFrame,
    all_origins: pd.DataFrame,
    model_rows: pd.DataFrame,
    origins_df: pd.DataFrame,
    dict_df: pd.DataFrame,
    avail_df: pd.DataFrame,
    screen_df: pd.DataFrame,
) -> None:
    print("=" * 72)
    print("VERIFICATION SUITE — TASKS Y6.keys, Y5, Y6")
    print("=" * 72)

    assert len(origins_df) == 392
    assert list(origins_df.columns) == ["origin", "phase", "fold_id", "eligible", "reason"]
    assert (origins_df["eligible"] == "true").all()
    assert len(model_rows) == 14568
    assert model_rows.shape[1] == 25
    assert not model_rows.duplicated(subset=["origin", "h"]).any()
    assert (model_rows["weather_available"] == False).all()
    assert len(dict_df) == 18
    assert len(avail_df) == 3035
    assert list(avail_df.columns) == AVAIL_COLUMNS
    assert len(screen_df) == 90
    print(
        "[PASS] 0. Structural counts & schemas verified: "
        f"origins={len(origins_df)}, model_rows={model_rows.shape}, "
        f"dictionary={len(dict_df)}, availability={len(avail_df)}, screening={len(screen_df)}"
    )

    # 1. Reference & Calendar Check (2013-02-04, F1)
    y_series = build_y_lookup(enrich_df)
    ref_o = pd.Timestamp("2013-02-04 00:00:00")
    day_slice = model_rows[model_rows["origin"] == ref_o].copy()
    assert len(day_slice) == 24
    r20 = day_slice[day_slice["h"] == 20].iloc[0]
    assert r20["target_ts"] == pd.Timestamp("2013-02-04 19:00:00")
    assert abs(r20["y_true"] - 0.802572132099) <= 1e-10
    assert abs(r20["y_lag168"] - 0.830417486193) <= 1e-10

    for h_check in (1, 20, 24):
        rh = day_slice[day_slice["h"] == h_check].iloc[0]
        ts = rh["target_ts"]
        assert abs(rh["y_lag24"] - y_series.loc[ts - pd.Timedelta(hours=24)]) <= 1e-12
        assert abs(rh["y_lag48"] - y_series.loc[ts - pd.Timedelta(hours=48)]) <= 1e-12
        assert abs(rh["y_lag168"] - y_series.loc[ts - pd.Timedelta(hours=168)]) <= 1e-12
        exp_4w = np.mean([y_series.loc[ts - pd.Timedelta(hours=168 * j)] for j in (1, 2, 3, 4)])
        assert abs(rh["y_samehour_4w"] - exp_4w) <= 1e-12

    print(
        f"[PASS] 1. Reference Check (2013-02-04, F1): h=20 y_true={r20['y_true']:.12f}, "
        f"y_lag168={r20['y_lag168']:.12f}"
    )

    # 2. Future-Perturbation Anti-Leakage Test
    perturbed = enrich_df.copy(deep=True)
    future_mask = perturbed["hour_start"] >= ref_o
    perturbed.loc[future_mask, "avg_kwh_per_complete_home"] = 99999.0
    for c in ["wx_temp_c", "wx_apparent_c", "wx_rh_pct", "wx_wind_ms", "wx_precip_mm"]:
        perturbed.loc[future_mask, c] = -999.0

    origins_up_to_ref = all_origins[all_origins["origin"] <= ref_o].copy()
    recomputed = compute_model_rows(perturbed, all_origins=origins_up_to_ref)
    orig_sub = model_rows[model_rows["origin"] <= ref_o].reset_index(drop=True)
    for feat in FEATURE_COLS:
        np.testing.assert_allclose(
            orig_sub[feat].to_numpy(dtype="float64"),
            recomputed[feat].to_numpy(dtype="float64"),
            rtol=0.0,
            atol=0.0,
            equal_nan=True,
        )
    print(f"[PASS] 2. Future-Perturbation Anti-Leakage Test ({len(orig_sub)} rows <= 2013-02-04)")

    # 3. Missing-Predecessor & Availability Gap Test (no crash; detects lag48/168/4w & prev24)
    gapped = enrich_df.copy(deep=True)
    gapped.loc[gapped["hour_start"] == pd.Timestamp("2013-02-03 19:00:00"), "avg_kwh_per_complete_home"] = np.nan
    gap_y = build_y_lookup(gapped)
    gap_avail = build_availability_csv(all_origins[all_origins["origin"] == ref_o].copy(), gap_y)
    lag_row = gap_avail[gap_avail["feature_group"] == "lag"].iloc[0]
    hist_row = gap_avail[gap_avail["feature_group"] == "history"].iloc[0]
    assert lag_row["known_at_issue"] == "false" and lag_row["n_valid_bins"] == "71"
    assert hist_row["known_at_issue"] == "false" and hist_row["n_valid_bins"] == "119"

    # Conservative BST vs GMT cutoff verification
    wx_av = avail_df[avail_df["feature_group"] == "weather"].set_index("origin")
    assert wx_av.loc["2013-02-01T00:00:00", "cutoff_utc"] == "2013-01-31T22:00:00Z"  # GMT: O - 2h
    assert wx_av.loc["2013-07-01T00:00:00", "cutoff_utc"] == "2013-06-30T21:00:00Z"  # BST: O - 3h
    print("[PASS] 3. Missing-Predecessor Availability & Conservative BST/GMT Cutoff Test")


def main() -> None:
    parser = argparse.ArgumentParser(description="Hindcast London V2 Tasks Y5 & Y6 pipeline")
    parser.add_argument("--root", type=Path, default=Path("v2"), help="V2 root directory (default: v2)")
    args = parser.parse_args()

    root = args.root
    enrich_path = root / "data" / "derived" / "energy_weather_hourly.parquet"
    origins_path = root / "data" / "derived" / "origins.csv"
    model_rows_path = root / "data" / "derived" / "model_rows.parquet"
    dict_path = root / "features" / "dictionary.csv"
    avail_path = root / "features" / "availability.csv"
    screen_path = root / "features" / "screening.csv"

    enrich_df = load_and_validate_enrich(enrich_path)
    y_series = build_y_lookup(enrich_df)
    all_origins = build_all_origins()

    origins_df = build_origins_csv(all_origins, y_series)
    origins_path.parent.mkdir(parents=True, exist_ok=True)
    origins_df.to_csv(origins_path, index=False)

    model_rows = compute_model_rows(enrich_df, all_origins=all_origins)
    save_model_rows_parquet(model_rows, model_rows_path)

    dict_df = build_dictionary_csv()
    dict_path.parent.mkdir(parents=True, exist_ok=True)
    dict_df.to_csv(dict_path, index=False)

    avail_df = build_availability_csv(all_origins, y_series)
    avail_df.to_csv(avail_path, index=False)

    screen_df = build_screening_csv(model_rows)
    screen_df.to_csv(screen_path, index=False)

    reloaded = pd.read_parquet(model_rows_path)
    pd.testing.assert_frame_equal(model_rows, reloaded, check_dtype=True, check_exact=True)

    run_verification_tests(
        enrich_df=enrich_df,
        all_origins=all_origins,
        model_rows=reloaded,
        origins_df=origins_df,
        dict_df=dict_df,
        avail_df=avail_df,
        screen_df=screen_df,
    )


if __name__ == "__main__":
    main()
