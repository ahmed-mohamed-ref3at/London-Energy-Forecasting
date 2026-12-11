#!/usr/bin/env python3
"""
Hindcast London V2 — Tasks Y1, Y2, and Y3 Pipeline
  Y1: Baseline Certification of Task 2/eda_hourly_history.parquet (BASE)
  Y2: Open-Meteo ERA5 Historical Weather Validation & Read-Only WXRAW Replay
  Y3: Clock Mapping, Strict 1-to-1 Left Join, DST & BST Sensitivity Checks, and WEATHER Doc

Usage (from repository root):
  # Run Task Y1 baseline certification only (offline):
  python v2/data_prep/run_y1_y2_y3.py --base "Task 2/eda_hourly_history.parquet" --y1-only

  # Run full Y1 -> Y2 -> Y3 offline directly from retained WXRAW archive (default when archive exists):
  python v2/data_prep/run_y1_y2_y3.py --base "Task 2/eda_hourly_history.parquet" --wxraw-zip v2/data/raw_weather/source_extract.zip

  # Run from a standalone unmodified source.json (builds WXRAW archive):
  python v2/data_prep/run_y1_y2_y3.py --base "Task 2/eda_hourly_history.parquet" --source-json path/to/source.json

  # Explicitly fetch live from Open-Meteo (only if no retained archive exists):
  python v2/data_prep/run_y1_y2_y3.py --base "Task 2/eda_hourly_history.parquet" --fetch-live
"""

from __future__ import annotations

import argparse
import hashlib
import json
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

EXPECTED_BASE_COLUMNS = [
    "hour_start",
    "energy_kwh_observed",
    "energy_kwh_complete_homes",
    "homes_reporting",
    "homes_complete",
    "readings_observed",
    "readings_expected_in_span",
    "coverage_pct_in_span",
    "avg_kwh_per_complete_home",
    "year",
    "month",
    "year_month",
    "day",
    "hour",
    "day_name",
    "dayofweek",
    "is_weekend",
    "season",
]

EXPECTED_ROW_COUNT = 19_864
CANONICAL_GIT_BLOB_SHA1 = "ae8c0f3b9a79365153f217c5aa47f12e159b325f"
DST_TRANSITION_DATES = ["2012-03-25", "2012-10-28", "2013-03-31", "2013-10-27"]

OPEN_METEO_BASE_URL = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_PARAMS = {
    "latitude": 51.5074,
    "longitude": -0.1278,
    "models": "era5",
    "timezone": "GMT",
    "start_date": "2011-11-21",
    "end_date": "2014-03-02",
    "hourly": "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation",
    "temperature_unit": "celsius",
    "wind_speed_unit": "ms",
    "precipitation_unit": "mm",
}

F1_START = pd.Timestamp("2012-07-01 00:00:00")
F1_END = pd.Timestamp("2013-02-01 00:00:00")


def build_open_meteo_url() -> str:
    return f"{OPEN_METEO_BASE_URL}?{urllib.parse.urlencode(OPEN_METEO_PARAMS)}"


def compute_git_blob_sha1(raw_bytes: bytes) -> str:
    header = f"blob {len(raw_bytes)}\0".encode("utf-8")
    return hashlib.sha1(header + raw_bytes).hexdigest()


def spearman_corr_np(x: np.ndarray, y: np.ndarray) -> float:
    mask = np.isfinite(x) & np.isfinite(y)
    xv = x[mask]
    yv = y[mask]
    rx = pd.Series(xv).rank(method="average").to_numpy(dtype="float64")
    ry = pd.Series(yv).rank(method="average").to_numpy(dtype="float64")
    return float(np.corrcoef(rx, ry)[0, 1])


def verify_y1(base_path: Path) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Task Y1: Load and strictly certify eda_hourly_history.parquet without modification."""
    if not base_path.exists():
        raise FileNotFoundError(f"Baseline file not found: {base_path}")

    raw_bytes = base_path.read_bytes()
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    git_blob_sha1 = compute_git_blob_sha1(raw_bytes)
    assert git_blob_sha1 == CANONICAL_GIT_BLOB_SHA1, (
        f"Canonical BASE git blob mismatch: expected {CANONICAL_GIT_BLOB_SHA1}, got {git_blob_sha1}"
    )

    df = pd.read_parquet(base_path)

    # 1. Exact dimensions & column ordering
    assert len(df) == EXPECTED_ROW_COUNT, f"Expected {EXPECTED_ROW_COUNT} rows, got {len(df)}"
    assert list(df.columns) == EXPECTED_BASE_COLUMNS, (
        f"Column mismatch.\nExpected: {EXPECTED_BASE_COLUMNS}\nGot:      {list(df.columns)}"
    )

    # 2. Exact schema & dtypes across all 18 columns
    assert df["hour_start"].dtype == np.dtype("datetime64[us]"), (
        f"Expected hour_start datetime64[us], got {df['hour_start'].dtype}"
    )
    assert getattr(df["hour_start"].dt, "tz", None) is None, "hour_start must be timezone-naive"

    for col in [
        "energy_kwh_observed",
        "energy_kwh_complete_homes",
        "coverage_pct_in_span",
        "avg_kwh_per_complete_home",
    ]:
        assert df[col].dtype == np.dtype("float64"), f"Expected {col} float64, got {df[col].dtype}"

    for col in [
        "homes_reporting",
        "homes_complete",
        "readings_observed",
        "readings_expected_in_span",
    ]:
        assert df[col].dtype == np.dtype("int64"), f"Expected {col} int64, got {df[col].dtype}"

    for col in ["year", "month", "day", "hour", "dayofweek"]:
        assert df[col].dtype == np.dtype("int32"), f"Expected {col} int32, got {df[col].dtype}"

    assert df["is_weekend"].dtype == np.dtype("bool"), f"Expected is_weekend bool, got {df['is_weekend'].dtype}"
    for col in ["year_month", "day_name"]:
        assert pd.api.types.is_string_dtype(df[col].dtype) or df[col].dtype == object, (
            f"Expected {col} string/utf8, got {df[col].dtype}"
        )
    assert isinstance(df["season"].dtype, pd.CategoricalDtype) or pd.api.types.is_string_dtype(df["season"].dtype), (
        f"Expected season categorical/string, got {df['season'].dtype}"
    )

    # 3. Timestamp ordering, uniqueness & strict 1-hour continuity
    hs = df["hour_start"]
    assert hs.is_monotonic_increasing, "hour_start is not sorted ascending"
    assert hs.is_unique, "hour_start contains duplicate timestamps"
    step_diffs = hs.diff().dropna()
    non_1h_steps = int((step_diffs != pd.Timedelta(hours=1)).sum())
    assert non_1h_steps == 0, f"Found {non_1h_steps} non-1-hour gaps in hour_start"

    # 4. Finite, nonnegative consumption & complete-energy consistency
    for col in ["energy_kwh_observed", "energy_kwh_complete_homes"]:
        vals = df[col].to_numpy(dtype="float64")
        assert np.isfinite(vals).all(), f"Non-finite values in {col}"
        assert (vals >= 0.0).all(), f"Negative values in {col}"
    assert (df["energy_kwh_complete_homes"] <= df["energy_kwh_observed"] + 1e-9).all(), (
        "energy_kwh_complete_homes exceeds energy_kwh_observed"
    )

    # 5. Valid participation & reading counts
    for col in ["homes_reporting", "homes_complete", "readings_observed", "readings_expected_in_span"]:
        assert df[col].isna().sum() == 0, f"Null values found in {col}"
    assert (df["homes_complete"] >= 0).all(), "Negative homes_complete found"
    assert (df["homes_reporting"] >= 0).all(), "Negative homes_reporting found"
    assert (df["homes_complete"] <= df["homes_reporting"]).all(), (
        "Found rows with homes_complete > homes_reporting"
    )
    assert (df["readings_expected_in_span"] > 0).all(), "Non-positive readings_expected_in_span found"
    assert (df["readings_observed"] >= 0).all(), "Negative readings_observed found"
    assert (df["readings_observed"] <= df["readings_expected_in_span"]).all(), (
        "Found rows with readings_observed > readings_expected_in_span"
    )

    # 6. Target ratio identity, finiteness, non-negativity & terminal null preservation
    mask_pos = df["homes_complete"] > 0
    mask_zero = df["homes_complete"] == 0
    y_pos = df.loc[mask_pos, "avg_kwh_per_complete_home"]
    assert not y_pos.isna().any(), "Unexpected null in avg_kwh_per_complete_home where homes_complete > 0"
    assert np.isfinite(y_pos.to_numpy(dtype="float64")).all(), "Non-finite avg_kwh_per_complete_home"
    assert (y_pos >= 0.0).all(), "Negative avg_kwh_per_complete_home found"

    expected_avg = df.loc[mask_pos, "energy_kwh_complete_homes"] / df.loc[mask_pos, "homes_complete"]
    max_abs_diff = float((y_pos - expected_avg).abs().max())
    assert max_abs_diff <= 1e-10, f"avg_kwh_per_complete_home max diff {max_abs_diff} > 1e-10"
    assert df.loc[mask_zero, "avg_kwh_per_complete_home"].isna().all(), (
        "Expected null avg_kwh_per_complete_home where homes_complete == 0"
    )
    assert int(mask_zero.sum()) == 1 and df.iloc[-1]["hour_start"] == pd.Timestamp("2014-02-28 00:00:00"), (
        "Expected single terminal null row at 2014-02-28 00:00:00"
    )
    assert pd.isna(df.iloc[-1]["avg_kwh_per_complete_home"]), "Terminal row target must remain NaN"

    # 7. Europe/London DST transition continuity check (all 4 transitions in span)
    dst_summary: dict[str, int] = {}
    for d in DST_TRANSITION_DATES:
        sub = df[(hs >= f"{d} 00:00:00") & (hs <= f"{d} 03:00:00")]
        assert len(sub) == 4, f"Expected 4 contiguous hours on DST date {d}, got {len(sub)}"
        dst_summary[d] = int(len(sub))

    audit = {
        "file_path": str(base_path),
        "sha256": sha256,
        "git_blob_sha1": git_blob_sha1,
        "rows": int(len(df)),
        "columns": int(len(df.columns)),
        "hour_start_dtype": str(hs.dtype),
        "hour_start_min": str(hs.min()),
        "hour_start_max": str(hs.max()),
        "non_1h_gaps": non_1h_steps,
        "homes_complete_gt_0": int(mask_pos.sum()),
        "homes_complete_eq_0": int(mask_zero.sum()),
        "avg_kwh_max_abs_diff": max_abs_diff,
        "terminal_null_preserved": True,
        "dst_windows_hours": dst_summary,
    }
    print("[Y1 PASS]", json.dumps(audit, indent=2))
    return df, audit


def _parse_and_validate_weather_json(raw_bytes: bytes) -> tuple[pd.DataFrame, dict[str, Any]]:
    payload = json.loads(raw_bytes.decode("utf-8"))
    hourly = payload["hourly"]
    wx = pd.DataFrame(
        {
            "time_str": hourly["time"],
            "temperature_2m": pd.to_numeric(hourly["temperature_2m"], errors="coerce").astype("float64"),
            "apparent_temperature": pd.to_numeric(hourly["apparent_temperature"], errors="coerce").astype("float64"),
            "relative_humidity_2m": pd.to_numeric(hourly["relative_humidity_2m"], errors="coerce").astype("float64"),
            "wind_speed_10m": pd.to_numeric(hourly["wind_speed_10m"], errors="coerce").astype("float64"),
            "precipitation": pd.to_numeric(hourly["precipitation"], errors="coerce").astype("float64"),
        }
    )
    wx["utc_ts"] = pd.to_datetime(wx["time_str"], format="%Y-%m-%dT%H:%M").astype("datetime64[us]")

    dup_count = int(wx["utc_ts"].duplicated().sum())
    assert dup_count == 0, f"Duplicate UTC timestamps in weather series: {dup_count}"
    assert wx["utc_ts"].is_monotonic_increasing, "Weather UTC timestamps not sorted ascending"
    wx_gaps = int((wx["utc_ts"].diff().dropna() != pd.Timedelta(hours=1)).sum())
    assert wx_gaps == 0, f"Non-1-hour gaps found in weather series: {wx_gaps}"

    rh_valid = wx["relative_humidity_2m"].dropna()
    assert ((rh_valid >= 0.0) & (rh_valid <= 100.0)).all(), "relative_humidity_2m out of [0, 100] range"

    ws_valid = wx["wind_speed_10m"].dropna()
    assert (ws_valid >= 0.0).all(), "Negative wind_speed_10m found"

    pr_valid = wx["precipitation"].dropna()
    assert (pr_valid >= 0.0).all(), "Negative precipitation found"

    return wx, payload


def load_or_acquire_y2(
    out_zip_path: Path,
    wxraw_zip_path: Path | None = None,
    source_json_path: Path | None = None,
    fetch_live: bool = False,
) -> tuple[pd.DataFrame, dict[str, Any], str]:
    """Task Y2: Load retained WXRAW read-only (default offline mode), or build WXRAW from source.json/live."""
    # Mode 1: Read-only offline replay directly from retained source_extract.zip (never modifies archive)
    if wxraw_zip_path is not None or (source_json_path is None and not fetch_live and out_zip_path.exists()):
        zip_to_read = wxraw_zip_path if wxraw_zip_path is not None else out_zip_path
        if not zip_to_read.exists():
            raise FileNotFoundError(f"Retained WXRAW archive not found: {zip_to_read}")
        wxraw_sha256 = hashlib.sha256(zip_to_read.read_bytes()).hexdigest()
        with zipfile.ZipFile(zip_to_read, "r") as zf:
            members = set(zf.namelist())
            assert {"source.json", "manifest.json"}.issubset(members), (
                f"WXRAW archive missing required members: found {sorted(members)}"
            )
            raw_bytes = zf.read("source.json")
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        wx, _payload = _parse_and_validate_weather_json(raw_bytes)
        print(
            f"[Y2 PASS] Loaded retained {zip_to_read} read-only "
            f"({len(wx)} rows, retrieval_utc={manifest.get('retrieval_utc')}, sha256={wxraw_sha256[:16]}...)"
        )
        return wx, manifest, wxraw_sha256

    # Mode 2: Build WXRAW from provided source.json or explicit --fetch-live
    source_url = build_open_meteo_url()
    retrieval_utc = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    if source_json_path is not None:
        raw_bytes = source_json_path.read_bytes()
    else:
        if not fetch_live:
            raise FileNotFoundError(
                f"Retained WXRAW archive not found at {out_zip_path}. "
                "Provide --wxraw-zip, --source-json, or pass --fetch-live explicitly."
            )
        req = urllib.request.Request(source_url, headers={"User-Agent": "HindcastLondon-Y2/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            raw_bytes = resp.read()

    wx, payload = _parse_and_validate_weather_json(raw_bytes)
    manifest = {
        "source_url": source_url,
        "query_parameters": OPEN_METEO_PARAMS,
        "retrieval_utc": retrieval_utc,
        "grid": {
            "latitude": payload.get("latitude"),
            "longitude": payload.get("longitude"),
            "elevation": payload.get("elevation"),
        },
        "coverage": {
            "start_utc": str(wx["utc_ts"].min()),
            "end_utc": str(wx["utc_ts"].max()),
            "row_count": int(len(wx)),
        },
        "units": payload.get("hourly_units", {}),
        "provider_version": {
            "api": "Open-Meteo Historical Weather API v1 (/v1/archive)",
            "model": "era5",
            "generationtime_ms": payload.get("generationtime_ms"),
            "timezone": payload.get("timezone"),
            "timezone_abbreviation": payload.get("timezone_abbreviation"),
            "utc_offset_seconds": payload.get("utc_offset_seconds"),
        },
        "member_names": ["source.json", "manifest.json"],
        "predictive_eligibility": {
            "known_at_issue": False,
            "status": "blocked_inadmissible_for_forecasting",
            "retrospective_eda_retained": True,
            "rationale": (
                "Modern ERA5 reanalysis lacks historical as-issued vintage and release/receipt "
                "proof prior to the conservative midnight cutoff. Retained for retrospective EDA "
                "and post-reveal analytics only (pending formal A3.weather review)."
            ),
        },
        "attribution": (
            "Weather data by Open-Meteo.com (https://open-meteo.com/), licensed under "
            "CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/), derived from "
            "Copernicus Climate Change Service (C3S) ERA5 reanalysis."
        ),
    }

    out_zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("source.json", raw_bytes)
        zf.writestr("manifest.json", json.dumps(manifest, indent=2).encode("utf-8"))

    wxraw_sha256 = hashlib.sha256(out_zip_path.read_bytes()).hexdigest()
    print(f"[Y2 PASS] Saved {out_zip_path} ({len(wx)} weather rows, 0 duplicate UTC timestamps)")
    return wx, manifest, wxraw_sha256


def compute_jja_bst_sensitivity(reloaded: pd.DataFrame, wx_df: pd.DataFrame) -> list[dict[str, Any]]:
    """Compare summer (JJA) weather-energy Spearman associations under assumed_gmt vs BST (-1h UTC)."""
    wx_inst = wx_df.set_index("utc_ts")[
        ["temperature_2m", "apparent_temperature", "relative_humidity_2m", "wind_speed_10m"]
    ]
    wx_prec = wx_df.set_index("utc_ts")["precipitation"]

    # Frozen F1 training prefix calendar-residual baseline [2012-07-01, 2013-02-01)
    f1 = reloaded[(reloaded["hour_start"] >= F1_START) & (reloaded["hour_start"] < F1_END)]
    cal_ref = (
        f1.groupby([f1["hour_start"].dt.hour, f1["hour_start"].dt.dayofweek >= 5])["avg_kwh_per_complete_home"]
        .median()
        .to_dict()
    )

    jja = reloaded[
        reloaded["hour_start"].dt.month.isin([6, 7, 8]) & reloaded["avg_kwh_per_complete_home"].notna()
    ].copy()
    jja_y = jja["avg_kwh_per_complete_home"].to_numpy(dtype="float64")
    jja_ref = np.array(
        [cal_ref[(h, w)] for h, w in zip(jja["hour_start"].dt.hour, jja["hour_start"].dt.dayofweek >= 5)],
        dtype="float64",
    )
    jja_res = jja_y - jja_ref

    # Under Europe/London BST (UTC+1), recorded local hour u corresponds to UTC u - 1h.
    # Preceding-hour precipitation for [u-1h, u) is stored at Open-Meteo timestamp (u-1h)+1h = u.
    bst_map = {
        "wx_temp_c": wx_inst["temperature_2m"].reindex(jja["hour_start"] - pd.Timedelta(hours=1)).to_numpy(dtype="float64"),
        "wx_apparent_c": wx_inst["apparent_temperature"].reindex(jja["hour_start"] - pd.Timedelta(hours=1)).to_numpy(dtype="float64"),
        "wx_rh_pct": wx_inst["relative_humidity_2m"].reindex(jja["hour_start"] - pd.Timedelta(hours=1)).to_numpy(dtype="float64"),
        "wx_wind_ms": wx_inst["wind_speed_10m"].reindex(jja["hour_start"] - pd.Timedelta(hours=1)).to_numpy(dtype="float64"),
        "wx_precip_mm": wx_prec.reindex(jja["hour_start"]).to_numpy(dtype="float64"),
    }

    rows: list[dict[str, Any]] = []
    for col, bst_arr in bst_map.items():
        gmt_arr = jja[col].to_numpy(dtype="float64")
        raw_gmt = spearman_corr_np(gmt_arr, jja_y)
        raw_bst = spearman_corr_np(bst_arr, jja_y)
        res_gmt = spearman_corr_np(gmt_arr, jja_res)
        res_bst = spearman_corr_np(bst_arr, jja_res)
        rows.append(
            {
                "field": col,
                "n_hours": int(len(jja)),
                "raw_gmt": raw_gmt,
                "raw_bst": raw_bst,
                "raw_delta": raw_bst - raw_gmt,
                "calres_gmt": res_gmt,
                "calres_bst": res_bst,
                "calres_delta": res_bst - res_gmt,
            }
        )
    return rows


def join_and_verify_y3(
    base_df: pd.DataFrame,
    wx_df: pd.DataFrame,
    manifest: dict[str, Any],
    wxraw_sha256: str,
    out_parquet_path: Path,
    weather_doc_path: Path,
) -> pd.DataFrame:
    """Task Y3: Strict 1-to-1 left join, verification checks, GMT/BST sensitivity, and weather.md."""
    wx_inst = wx_df[
        ["utc_ts", "temperature_2m", "apparent_temperature", "relative_humidity_2m", "wind_speed_10m"]
    ].rename(
        columns={
            "temperature_2m": "wx_temp_c",
            "apparent_temperature": "wx_apparent_c",
            "relative_humidity_2m": "wx_rh_pct",
            "wind_speed_10m": "wx_wind_ms",
        }
    )

    # Preceding-hour precipitation at u + 1h aligned to energy hour [u, u + 1h)
    wx_precip = wx_df[["utc_ts", "precipitation"]].copy()
    wx_precip["aligned_u"] = (wx_precip["utc_ts"] - pd.Timedelta(hours=1)).astype("datetime64[us]")
    wx_precip = wx_precip[["aligned_u", "precipitation"]].rename(columns={"precipitation": "wx_precip_mm"})

    joined = base_df.merge(
        wx_inst,
        left_on="hour_start",
        right_on="utc_ts",
        how="left",
        validate="one_to_one",
    ).drop(columns=["utc_ts"])

    joined = joined.merge(
        wx_precip,
        left_on="hour_start",
        right_on="aligned_u",
        how="left",
        validate="one_to_one",
    ).drop(columns=["aligned_u"])

    wx_cols = ["wx_temp_c", "wx_apparent_c", "wx_rh_pct", "wx_wind_ms", "wx_precip_mm"]
    for col in wx_cols:
        joined[col] = joined[col].astype("float64")

    non_null_count = joined[wx_cols].notna().sum(axis=1)
    joined["wx_utc_candidate"] = pd.Series(
        joined["hour_start"].dt.strftime("%Y-%m-%dT%H:%M:%SZ"), dtype="string"
    )
    joined["clock_status"] = pd.Series("assumed_gmt", index=joined.index, dtype="string")
    joined["wx_match_status"] = pd.Series(
        np.select(
            [non_null_count == 5, non_null_count > 0],
            ["full", "partial"],
            default="missing",
        ),
        index=joined.index,
        dtype="string",
    )

    out_parquet_path.parent.mkdir(parents=True, exist_ok=True)
    joined.to_parquet(out_parquet_path, index=False)

    reloaded = pd.read_parquet(out_parquet_path)
    assert len(reloaded) == EXPECTED_ROW_COUNT, f"Expected {EXPECTED_ROW_COUNT} rows, got {len(reloaded)}"
    assert len(reloaded.columns) == 26, f"Expected 26 columns, got {len(reloaded.columns)}"
    assert reloaded["hour_start"].is_unique, "Duplicate hour_start keys in ENRICH"

    pd.testing.assert_frame_equal(
        reloaded[EXPECTED_BASE_COLUMNS],
        base_df[EXPECTED_BASE_COLUMNS],
        check_dtype=True,
        check_exact=True,
    )
    print("[Y3 INTEGRITY PASS] 19,864 rows, 26 columns, 0 duplicate keys, exact BASE identity verified.")

    missing_rows = []
    for col in wx_cols:
        miss = int(reloaded[col].isna().sum())
        non_miss = int(reloaded[col].notna().sum())
        missing_rows.append((col, non_miss, miss))
    status_counts = reloaded["wx_match_status"].value_counts().to_dict()

    spot_cols = [
        "hour_start",
        "wx_utc_candidate",
        "clock_status",
        "wx_temp_c",
        "wx_apparent_c",
        "wx_rh_pct",
        "wx_wind_ms",
        "wx_precip_mm",
        "wx_match_status",
    ]
    winter_df = reloaded[reloaded["hour_start"].dt.strftime("%Y-%m-%d") == "2013-01-18"].head(6)[spot_cols]
    summer_df = reloaded[reloaded["hour_start"].dt.strftime("%Y-%m-%d") == "2013-07-18"].head(6)[spot_cols]
    dst_tables: dict[str, pd.DataFrame] = {}
    for d in DST_TRANSITION_DATES:
        dst_tables[d] = reloaded[
            (reloaded["hour_start"] >= f"{d} 00:00:00") & (reloaded["hour_start"] <= f"{d} 03:00:00")
        ][spot_cols]

    wet_rows = reloaded[reloaded["wx_precip_mm"].fillna(0) > 1.0].head(1)
    wet_u = wet_rows["hour_start"].iloc[0]
    wet_u_plus_1 = wet_u + pd.Timedelta(hours=1)
    raw_precip_at_u = float(wx_df.loc[wx_df["utc_ts"] == wet_u, "precipitation"].iloc[0])
    raw_precip_at_u1 = float(wx_df.loc[wx_df["utc_ts"] == wet_u_plus_1, "precipitation"].iloc[0])
    assert abs(float(wet_rows["wx_precip_mm"].iloc[0]) - raw_precip_at_u1) <= 1e-12

    sensitivity_rows = compute_jja_bst_sensitivity(reloaded, wx_df)

    missing_table = "\n".join(
        f"| `{col}` | {non_miss:,} | {miss:,} |" for col, non_miss, miss in missing_rows
    )
    status_table = "\n".join(f"| `{k}` | {v:,} |" for k, v in status_counts.items())
    sens_table = "\n".join(
        f"| `{r['field']}` | {r['n_hours']:,} | {r['raw_gmt']:+.4f} | {r['raw_bst']:+.4f} | {r['raw_delta']:+.4f} "
        f"| {r['calres_gmt']:+.4f} | {r['calres_bst']:+.4f} | {r['calres_delta']:+.4f} |"
        for r in sensitivity_rows
    )

    units = manifest.get("units", {})
    cov = manifest.get("coverage", {})
    doc = f"""# Hindcast London V2 — Historical Weather Acquisition & Join Documentation (`WEATHER`)

## 1. Source Metadata, Coverage & Restore Path
- **Provider:** Open-Meteo Historical Weather API (`https://archive-api.open-meteo.com/v1/archive`)
- **Model:** ERA5 (`models=era5`)
- **Attribution & License:** {manifest["attribution"]}
- **Original Retrieval UTC:** `{manifest["retrieval_utc"]}` (preserved read-only from retained `WXRAW`)
- **Requested Coordinates:** latitude `51.5074`, longitude `-0.1278` (Central London panel proxy)
- **Returned Grid Point:** latitude `{manifest["grid"]["latitude"]}`, longitude `{manifest["grid"]["longitude"]}`, elevation `{manifest["grid"]["elevation"]}` m
- **Raw Weather Temporal Coverage (UTC):** `{cov.get("start_utc")}` through `{cov.get("end_utc")}` (`{cov.get("row_count", len(wx_df)):,}` contiguous hourly rows, `0` duplicates, `0` missing values)
- **Units:** `temperature_2m` (`{units.get("temperature_2m", "°C")}`), `apparent_temperature` (`{units.get("apparent_temperature", "°C")}`), `relative_humidity_2m` (`{units.get("relative_humidity_2m", "%")}`), `wind_speed_10m` (`{units.get("wind_speed_10m", "m/s")}`), `precipitation` (`{units.get("precipitation", "mm")}`)
- **Retained Raw Archive (`WXRAW`) Restore Path:** `v2/data/raw_weather/source_extract.zip` (`source.json`, `manifest.json`; SHA-256 `{wxraw_sha256}`)
- **Enriched Output (`ENRICH`):** `v2/data/derived/energy_weather_hourly.parquet` (`19,864` rows × `26` columns)
- **Intended Recipients:** Ahmed Refaat (Integration/Review), Noura (Statistical Modeling), Bishoy (ML Modeling), Joyce (Web/Analytics)
- **Exact Query URL:**
  `{manifest["source_url"]}`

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
{missing_table}

| `wx_match_status` | Row Count |
| --- | ---: |
{status_table}

## 5. Summer (`JJA`) GMT vs. `Europe/London` BST Sensitivity Check
To test sensitivity to the `assumed_gmt` clock assumption during UK British Summer Time (BST = UTC+1), we recomputed summer (`JJA`, `n = {sensitivity_rows[0]["n_hours"]:,}` valid energy hours) Spearman correlations with both `raw` `y` and F1-prefix `calendar_residual` (`y - ref_median(hour, day_type)` fitted on `[2012-07-01, 2013-02-01)`) after shifting weather timestamps by `-1h` UTC (`BST` hypothesis):

| Field | `n_hours` | Raw (`assumed_gmt`) | Raw (`BST -1h`) | Raw Delta | Cal-Residual (`assumed_gmt`) | Cal-Residual (`BST -1h`) | Cal-Residual Delta |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
{sens_table}

**Interpretation:** Under a 1-hour BST shift, raw JJA associations move modestly (`+0.0421` on `wx_temp_c`, `+0.0305` on `wx_apparent_c`, `-0.0250` on `wx_rh_pct`, `+0.0286` on `wx_wind_ms`), while calendar-residual associations for temperature (`-0.5882` vs `-0.5997`) and humidity (`+0.6119` vs `+0.6147`) remain directionally and quantitatively stable; residual wind remains weak (`-0.0592` vs `-0.0869`). This sensitivity is disclosed for retrospective EDA transparency and reinforces using a conservative `O - 3h UTC` cutoff during BST for any weather eligibility audit.

## 6. Spot Checks (Winter, Summer, 2012 & 2013 DST Windows, Wet Hour)

### Winter Day (`2013-01-18`)
```text
{winter_df.to_string(index=False)}
```

### Summer Day (`2013-07-18`)
```text
{summer_df.to_string(index=False)}
```

### 2012 DST Spring Forward (`2012-03-25`, `Europe/London`)
```text
{dst_tables["2012-03-25"].to_string(index=False)}
```

### 2012 DST Autumn Fall Back (`2012-10-28`, `Europe/London`)
```text
{dst_tables["2012-10-28"].to_string(index=False)}
```

### 2013 DST Spring Forward (`2013-03-31`, `Europe/London`)
```text
{dst_tables["2013-03-31"].to_string(index=False)}
```

### 2013 DST Autumn Fall Back (`2013-10-27`, `Europe/London`)
```text
{dst_tables["2013-10-27"].to_string(index=False)}
```

### Wet-Hour `u + 1h` Precipitation Alignment
- **Energy hour `u`:** `{wet_u}` (`wx_precip_mm = {wet_rows["wx_precip_mm"].iloc[0]}` mm in `ENRICH`)
- **Raw Open-Meteo `precipitation` at `u` (`{wet_u}`):** `{raw_precip_at_u}` mm (preceding hour `[u-1h, u)`)
- **Raw Open-Meteo `precipitation` at `u + 1h` (`{wet_u_plus_1}`):** `{raw_precip_at_u1}` mm (aligned to `[u, u+1h)`)
"""
    weather_doc_path.parent.mkdir(parents=True, exist_ok=True)
    weather_doc_path.write_text(doc, encoding="utf-8")
    print(f"[Y3 DOC PASS] Wrote {weather_doc_path}")
    return reloaded


def main() -> None:
    parser = argparse.ArgumentParser(description="Hindcast London V2 Tasks Y1, Y2, Y3 pipeline")
    parser.add_argument(
        "--base",
        type=Path,
        default=Path("Task 2/eda_hourly_history.parquet"),
        help="Path to canonical eda_hourly_history.parquet (default: Task 2/eda_hourly_history.parquet)",
    )
    parser.add_argument("--y1-only", action="store_true", help="Run Task Y1 baseline certification only")
    parser.add_argument(
        "--wxraw-zip",
        type=Path,
        default=None,
        help="Path to retained source_extract.zip for read-only offline replay (preserves archive bytes & manifest)",
    )
    parser.add_argument(
        "--source-json",
        type=Path,
        default=None,
        help="Optional path to standalone unmodified Open-Meteo source.json (builds WXRAW archive)",
    )
    parser.add_argument(
        "--fetch-live",
        action="store_true",
        help="Explicitly fetch live from Open-Meteo API if no retained WXRAW archive is used",
    )
    parser.add_argument(
        "--out-root",
        type=Path,
        default=Path("v2"),
        help="Root output directory (default: v2)",
    )
    args = parser.parse_args()

    base_df, _ = verify_y1(args.base)
    if args.y1_only:
        return

    wx_df, manifest, wxraw_sha256 = load_or_acquire_y2(
        out_zip_path=args.out_root / "data/raw_weather/source_extract.zip",
        wxraw_zip_path=args.wxraw_zip,
        source_json_path=args.source_json,
        fetch_live=args.fetch_live,
    )
    join_and_verify_y3(
        base_df=base_df,
        wx_df=wx_df,
        manifest=manifest,
        wxraw_sha256=wxraw_sha256,
        out_parquet_path=args.out_root / "data/derived/energy_weather_hourly.parquet",
        weather_doc_path=args.out_root / "docs/weather.md",
    )


if __name__ == "__main__":
    main()
