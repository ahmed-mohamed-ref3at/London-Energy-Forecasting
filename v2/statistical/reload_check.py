"""Fresh-process cold-reload parity verifier for persisted ARIMA/SARIMAX bundles.

Executed as an isolated subprocess (no training, no `.fit()` calls) to verify
original-in-memory vs. fresh-reloaded 24-hour forecast and local XAI parity.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import pickle
import sys
import zipfile
from typing import Any

import numpy as np
import pandas as pd

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from stat_contracts import TARGET, validate_bundle_metadata


def _load_bundle(bundle_path: Path, metadata_path: Path):
    meta = validate_bundle_metadata(bundle_path, metadata_path)
    with zipfile.ZipFile(bundle_path, "r") as zf:
        fit = pickle.loads(zf.read("fit.pkl"))
    return fit, meta


def _transform_exog(frame: pd.DataFrame, columns: list[str], prep: dict[str, Any]) -> pd.DataFrame:
    missing = [c for c in columns if c not in frame.columns]
    if missing:
        raise KeyError(f"Missing required SARIMAX exogenous columns: {missing}")
    df = frame.loc[:, columns].astype(float).copy()
    if not np.isfinite(df.to_numpy(dtype=float)).all():
        raise ValueError("Non-finite values found in required SARIMAX exogenous columns; missing_policy='reject'")
    if "y_lag168" in df.columns and "y_lag168_mean" in prep and "y_lag168_std" in prep:
        df["y_lag168"] = (df["y_lag168"] - float(prep["y_lag168_mean"])) / float(prep["y_lag168_std"])
    return df


def _advance_state_numpy(state, method: str, frame: pd.DataFrame, start_exclusive: pd.Timestamp, origin: pd.Timestamp, transformed: pd.DataFrame | None):
    """Advance loaded state strictly via aligned NumPy arrays (no refit, avoids index-resolution errors)."""
    if origin <= start_exclusive:
        return state
    hist_idx = pd.date_range(start_exclusive, origin, freq="h", inclusive="left")
    if len(hist_idx) == 0:
        return state
    y_obs = frame.loc[hist_idx, TARGET].to_numpy(dtype=float)
    if method == "arima":
        return state.append(y_obs, refit=False)
    assert transformed is not None
    x_obs = transformed.loc[hist_idx].to_numpy(dtype=float)
    return state.append(y_obs, exog=x_obs, refit=False)


def verify_statistical_reload(
    *,
    bundle_path: Path,
    metadata_path: Path,
    history_path: Path,
    predictions_path: Path,
    origins: list[str],
    local_xai_path: Path | None = None,
) -> dict[str, Any]:
    state, meta = _load_bundle(bundle_path, metadata_path)
    method = str(meta["method_id"])
    atol = float(meta["atol"])
    train_start = pd.Timestamp(meta["train_start"])
    train_end_excl = pd.Timestamp(meta["train_end"])
    columns = list(meta["ordered_features"])
    prep = dict(meta.get("preprocessing", {}))
    ref_vals = dict(meta.get("reference_values", {}))

    hist = pd.read_parquet(history_path).copy()
    ts_col = "hour_start" if "hour_start" in hist.columns else "target_ts"
    hist[ts_col] = pd.to_datetime(hist[ts_col])
    hist = hist.sort_values(ts_col).drop_duplicates(subset=[ts_col]).set_index(ts_col)
    if TARGET not in hist.columns and "y_true" in hist.columns:
        hist[TARGET] = hist["y_true"]

    missing_col_rejected: bool | None = None
    if method == "sarimax" and columns:
        try:
            _transform_exog(hist.drop(columns=[columns[0]]), columns, prep)
            missing_col_rejected = False
        except KeyError:
            missing_col_rejected = True
        if not missing_col_rejected:
            raise RuntimeError("Missing-column rejection check FAILED for SARIMAX")

    transformed = _transform_exog(hist, columns, prep) if (method == "sarimax" and columns) else None

    preds = pd.read_parquet(predictions_path)
    preds["origin"] = pd.to_datetime(preds["origin"])
    local = pd.read_parquet(local_xai_path) if (local_xai_path and local_xai_path.exists()) else None
    if local is not None:
        local["origin"] = pd.to_datetime(local["origin"])

    checks = []
    for raw_o in origins:
        origin = pd.Timestamp(raw_o)
        replay = _advance_state_numpy(state, method, hist, train_end_excl, origin, transformed)
        future_idx = pd.date_range(origin, periods=24, freq="h")
        if method == "arima":
            reloaded_pred = np.asarray(replay.forecast(24), dtype=float)
        else:
            assert transformed is not None
            x_fut = transformed.loc[future_idx].to_numpy(dtype=float)
            reloaded_pred = np.asarray(replay.get_forecast(24, exog=x_fut).predicted_mean, dtype=float)

        pub = preds[
            (preds["method_id"] == method)
            & (preds["fit_id"] == meta["fit_id"])
            & (preds["origin"] == origin)
        ].sort_values("h")
        if len(pub) != 24:
            raise RuntimeError(f"Expected 24 stored predictions for {method} at {origin}, found {len(pub)}")
        max_pred_err = float(np.max(np.abs(reloaded_pred - pub["y_pred"].to_numpy(dtype=float))))

        max_xai_err: float | None = None
        if local is not None:
            loc_sub = local[
                (local["method_id"] == method)
                & (local["fit_id"] == meta["fit_id"])
                & (local["origin"] == origin)
            ]
            if not loc_sub.empty:
                if method == "arima":
                    obs_slice = hist.loc[(hist.index >= train_start) & (hist.index < origin), TARGET].astype(float)
                    prefix, last_val = obs_slice.iloc[:-1].to_numpy(dtype=float), float(obs_slice.iloc[-1])
                    pre = replay.apply(prefix, refit=False)
                    expected_last = float(np.asarray(pre.forecast(1), dtype=float)[0])
                    act_path = np.asarray(pre.append([last_val], refit=False).forecast(24), dtype=float)
                    neu_path = np.asarray(pre.append([expected_last], refit=False).forecast(24), dtype=float)
                    loc_s = loc_sub.sort_values("h")
                    max_xai_err = float(max(
                        np.max(np.abs(neu_path - loc_s["base"].to_numpy(float))),
                        np.max(np.abs((act_path - neu_path) - loc_s["contribution"].to_numpy(float))),
                    ))
                else:
                    assert transformed is not None
                    ref_vec = np.array([float(ref_vals[c]) for c in columns], dtype=float)
                    x_ref = np.tile(ref_vec, (24, 1))
                    base_path = np.asarray(replay.get_forecast(24, exog=x_ref).predicted_mean, dtype=float)
                    x_fut = transformed.loc[future_idx].to_numpy(dtype=float)
                    errs = []
                    for h_i in range(24):
                        h_rows = loc_sub[loc_sub["h"] == (h_i + 1)]
                        errs.append(float(np.max(np.abs(h_rows["base"].to_numpy(float) - base_path[h_i]))))
                        for c_idx, col in enumerate(columns):
                            c_val = float(replay.params[col]) * float(x_fut[h_i, c_idx] - ref_vec[c_idx])
                            stored_c = float(h_rows.loc[h_rows["component"] == col, "contribution"].iloc[0])
                            errs.append(abs(c_val - stored_c))
                    max_xai_err = max(errs)

        passed = (max_pred_err <= atol) and (max_xai_err is None or max_xai_err <= atol)
        checks.append({
            "method_id": method,
            "fit_id": meta["fit_id"],
            "origin": origin.strftime("%Y-%m-%dT%H:%M:%S"),
            "n_horizons": 24,
            "max_pred_abs_err": max_pred_err,
            "max_xai_abs_err": max_xai_err,
            "atol": atol,
            "fit_called": False,
            "passed": bool(passed),
        })
    return {
        "method_id": method,
        "fit_id": meta["fit_id"],
        "state_cutoff": meta["state_cutoff"],
        "missing_col_rejected": missing_col_rejected,
        "passed": all(c["passed"] for c in checks),
        "checks": checks,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--history", required=True, type=Path)
    parser.add_argument("--predictions", required=True, type=Path)
    parser.add_argument("--origins", required=True, nargs="+")
    parser.add_argument("--local-xai", type=Path, default=None)
    args = parser.parse_args()
    report = verify_statistical_reload(
        bundle_path=args.bundle,
        metadata_path=args.metadata,
        history_path=args.history,
        predictions_path=args.predictions,
        origins=args.origins,
        local_xai_path=args.local_xai,
    )
    print(json.dumps(report, indent=2))
    if not report["passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
