"""Fresh-process cold-reload parity verifier for persisted Ridge & XGBoost bundles.

Executed as an isolated subprocess (zero `.fit()` calls) to verify:
1. Bundle integrity and exact `metadata.json` parity.
2. Strict rejection of missing required input columns (no silent imputation).
3. Exact 24-hour prediction parity vs. stored `mlP` (`atol <= 1e-6` Ridge, `<= 1e-5` XGBoost).
4. Exact local XAI parity vs. stored `mlL` (`linear_centered` for Ridge, native `pred_contribs=True`
   with saved `iteration_range` for XGBoost).
"""
from __future__ import annotations

import argparse
import io
import json
from pathlib import Path
import sys
import tempfile
import zipfile
from typing import Any

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from ml_contracts import validate_ml_bundle_metadata


def _assert_required_columns(frame: pd.DataFrame, ordered_features: list[str]) -> None:
    missing = [c for c in ordered_features if c not in frame.columns]
    if missing:
        raise KeyError(f"Missing required model feature columns: {missing}")
    x_arr = frame.loc[:, ordered_features].to_numpy(dtype=float)
    if not np.isfinite(x_arr).all():
        raise ValueError("Non-finite values found in required model features; missing_policy='reject'")


def _predict_and_explain_ridge(
    pipeline,
    x_df: pd.DataFrame,
    meta: dict[str, Any],
) -> tuple[np.ndarray, np.ndarray, np.ndarray, list[str]]:
    ordered = list(meta["ordered_features"])
    transformed_order = list(meta["transformed_order"])
    _assert_required_columns(x_df, ordered)

    x_in = x_df.loc[:, ordered].copy()
    preds = np.asarray(pipeline.predict(x_in), dtype=float)

    pre = pipeline.named_steps["preprocess"]
    reg = pipeline.named_steps["ridge"]
    z = np.asarray(pre.transform(x_in), dtype=float)
    betas = np.asarray(reg.coef_, dtype=float)
    ref_means = np.array([float(meta["reference_values"][c]) for c in transformed_order], dtype=float)
    base_scalar = float(reg.intercept_) + float(np.dot(betas, ref_means))
    contribs = (z - ref_means[None, :]) * betas[None, :]
    bases = np.full(len(x_in), base_scalar, dtype=float)
    return preds, bases, contribs, transformed_order


def _predict_and_explain_xgboost(
    booster: xgb.Booster,
    x_df: pd.DataFrame,
    meta: dict[str, Any],
) -> tuple[np.ndarray, np.ndarray, np.ndarray, list[str]]:
    ordered = list(meta["ordered_features"])
    _assert_required_columns(x_df, ordered)

    it_start, it_end = int(meta["iteration_range"][0]), int(meta["iteration_range"][1])
    x_in = x_df.loc[:, ordered].astype(float)
    dmat = xgb.DMatrix(x_in, feature_names=ordered)
    preds = np.asarray(booster.predict(dmat, iteration_range=(it_start, it_end)), dtype=float)
    raw_margin = np.asarray(booster.predict(dmat, output_margin=True, iteration_range=(it_start, it_end)), dtype=float)
    if float(np.max(np.abs(preds - raw_margin))) > float(meta["atol"]):
        raise RuntimeError("XGBoost served prediction diverges from raw margin")
    shap_mat = np.asarray(booster.predict(dmat, pred_contribs=True, iteration_range=(it_start, it_end)), dtype=float)
    contribs = shap_mat[:, :-1]
    bases = shap_mat[:, -1]
    return preds, bases, contribs, ordered


def verify_ml_reload(
    *,
    bundle_path: Path,
    metadata_path: Path,
    features_path: Path,
    predictions_path: Path,
    origins: list[str],
    local_xai_path: Path | None = None,
    check_missing_column_rejection: bool = True,
) -> dict[str, Any]:
    meta = validate_ml_bundle_metadata(bundle_path, metadata_path)
    method = str(meta["method_id"])
    atol = float(meta["atol"])
    ordered = list(meta["ordered_features"])

    with zipfile.ZipFile(bundle_path, "r") as zf:
        if method == "ridge":
            model_obj = joblib.load(io.BytesIO(zf.read("pipeline.joblib")))
        elif method == "xgboost":
            with tempfile.TemporaryDirectory() as tmpdir:
                ubj_path = Path(tmpdir) / "booster.ubj"
                ubj_path.write_bytes(zf.read("booster.ubj"))
                booster = xgb.Booster()
                booster.load_model(str(ubj_path))
                model_obj = booster
        else:
            raise ValueError(f"Unsupported method_id: {method}")

    feat_df = pd.read_parquet(features_path).copy()
    feat_df["origin"] = pd.to_datetime(feat_df["origin"])
    feat_df["target_ts"] = pd.to_datetime(feat_df["target_ts"])

    preds = pd.read_parquet(predictions_path).copy()
    preds["origin"] = pd.to_datetime(preds["origin"])

    local = pd.read_parquet(local_xai_path).copy() if (local_xai_path and local_xai_path.exists()) else None
    if local is not None:
        local["origin"] = pd.to_datetime(local["origin"])

    missing_col_rejected = False
    if check_missing_column_rejection:
        sample_origin = pd.Timestamp(origins[0])
        sample_rows = feat_df[feat_df["origin"] == sample_origin].sort_values("h").drop(columns=[ordered[0]])
        try:
            if method == "ridge":
                _predict_and_explain_ridge(model_obj, sample_rows, meta)
            else:
                _predict_and_explain_xgboost(model_obj, sample_rows, meta)
        except KeyError:
            missing_col_rejected = True
        if not missing_col_rejected:
            raise RuntimeError("Missing-column rejection check FAILED: predictor accepted incomplete columns")

    checks = []
    for raw_o in origins:
        origin = pd.Timestamp(raw_o)
        o_rows = feat_df[feat_df["origin"] == origin].sort_values("h")
        if len(o_rows) != 24:
            raise RuntimeError(f"Expected 24 feature rows at origin {origin}, found {len(o_rows)}")

        if method == "ridge":
            reloaded_pred, reloaded_base, reloaded_contribs, comp_names = _predict_and_explain_ridge(model_obj, o_rows, meta)
        else:
            reloaded_pred, reloaded_base, reloaded_contribs, comp_names = _predict_and_explain_xgboost(model_obj, o_rows, meta)

        recon_err = float(np.max(np.abs((reloaded_base + reloaded_contribs.sum(axis=1)) - reloaded_pred)))
        if recon_err > atol:
            raise RuntimeError(f"Reloaded local XAI reconciliation failed at {origin}: {recon_err:.3e} > {atol}")

        pub = preds[
            (preds["method_id"] == method)
            & (preds["fit_id"] == meta["fit_id"])
            & (preds["origin"] == origin)
        ].sort_values("h")
        if len(pub) != 24:
            raise RuntimeError(f"Expected 24 stored predictions for {method} ({meta['fit_id']}) at {origin}, found {len(pub)}")
        max_pred_err = float(np.max(np.abs(reloaded_pred - pub["y_pred"].to_numpy(dtype=float))))

        max_xai_err: float | None = None
        if local is not None:
            loc_sub = local[
                (local["method_id"] == method)
                & (local["fit_id"] == meta["fit_id"])
                & (local["origin"] == origin)
            ]
            if not loc_sub.empty:
                errs = []
                for h_i in range(24):
                    h_rows = loc_sub[loc_sub["h"] == (h_i + 1)]
                    errs.append(float(np.max(np.abs(h_rows["base"].to_numpy(float) - reloaded_base[h_i]))))
                    for c_i, cname in enumerate(comp_names):
                        stored_c = float(h_rows.loc[h_rows["component"] == cname, "contribution"].iloc[0])
                        errs.append(abs(float(reloaded_contribs[h_i, c_i]) - stored_c))
                max_xai_err = max(errs)

        passed = (max_pred_err <= atol) and (max_xai_err is None or max_xai_err <= atol) and (recon_err <= atol)
        checks.append({
            "method_id": method,
            "fit_id": meta["fit_id"],
            "origin": origin.strftime("%Y-%m-%dT%H:%M:%S"),
            "n_horizons": 24,
            "max_pred_abs_err": max_pred_err,
            "max_xai_abs_err": max_xai_err,
            "reloaded_recon_err": recon_err,
            "atol": atol,
            "fit_called": False,
            "missing_col_rejected": missing_col_rejected,
            "passed": bool(passed),
        })

    return {
        "method_id": method,
        "fit_id": meta["fit_id"],
        "missing_col_rejected": missing_col_rejected,
        "passed": all(c["passed"] for c in checks),
        "checks": checks,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--features", required=True, type=Path)
    parser.add_argument("--predictions", required=True, type=Path)
    parser.add_argument("--origins", required=True, nargs="+")
    parser.add_argument("--local-xai", type=Path, default=None)
    args = parser.parse_args()
    report = verify_ml_reload(
        bundle_path=args.bundle,
        metadata_path=args.metadata,
        features_path=args.features,
        predictions_path=args.predictions,
        origins=args.origins,
        local_xai_path=args.local_xai,
    )
    print(json.dumps(report, indent=2))
    if not report["passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
