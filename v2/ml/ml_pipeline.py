"""Portable repository-relative ML & Unified Comparison pipeline for Hindcast London V2.

Covers:
- `B5.fit`: Final Ridge (`ridge_cal_int_lag_hist_a0p1` + controls `ridge_cal_a1`,
  `ridge_cal_int_lag_hist_a1`) and XGBoost (`xgb_cal_int_lag_hist_default` + controls
  `xgb_cal_default`, authenticated Task 3 `xgb_cal_reference`) refits on
  `[2012-07-01T00:00:00, 2013-09-01T00:00:00)` (`10,248`h), 180-day final evaluation (`4,320`h),
  and pretest bundle persistence at `v2/models/{ridge,xgboost}/{bundle.zip,metadata.json}`.
- `B4.final`: Final local & global XAI for `ridge_cal_int_lag_hist_a0p1_test` (`linear_centered`,
  tol `1e-6`) and `xgb_cal_int_lag_hist_default_test` (native `pred_contribs=True` `tree_contrib`,
  tol `1e-5`), computed directly from the persisted bundles and consolidated onto CV + validation XAI.
- `B6.final`: Final unified 7-method comparison (`v2/comparison/scores.csv` across CV + validation +
  test, all 9 slices, frozen dev P90 & Y4 coverage quartiles), predeclared moving-block paired
  bootstrap (`xgboost` minus `weekly`, 180 paired days, 2,000 replicates, seed 42: 7-day primary CI
  placed in `SCO` + 14-day sensitivity saved for `FIND`), deterministic `v2/comparison/cases.csv`,
  and frozen `selection.json` byte-immutability check.

Design rules:
- Zero hardcoded user paths or workspace-external dependencies; locates repo via `find_repo_root()`.
- Enforces `A2.lock`, `A3.weather`, `A3.features`, `A3.data`, `A4.cv`, `A4.freeze` governance gates.
"""
from __future__ import annotations

import argparse
from hashlib import sha256
import io
import json
import os
from pathlib import Path
import platform
import sys
import tempfile
import time
import uuid
import warnings
import zipfile
from typing import Any

import joblib
import numpy as np
import pandas as pd
import pyarrow
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
import xgboost as xgb

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

import ml_contracts as mc

CYCLICAL_6 = ["hour_sin", "hour_cos", "dow_sin", "dow_cos", "month_sin", "month_cos"]
CALENDAR_7 = CYCLICAL_6 + ["is_weekend"]
INTERACTION_2 = ["weekend_hour_sin", "weekend_hour_cos"]
LAG_3 = ["y_lag24", "y_lag48", "y_lag168"]
HISTORY_3 = ["y_samehour_4w", "y_prevday_mean", "y_prevday_max"]
ALL_15 = CALENDAR_7 + INTERACTION_2 + LAG_3 + HISTORY_3

FINAL_TRAIN_START = pd.Timestamp("2012-07-01T00:00:00")
FINAL_TRAIN_END = pd.Timestamp("2013-09-01T00:00:00")
FINAL_STATE_CUTOFF = pd.Timestamp("2013-08-31T23:00:00")
EXPECTED_FINAL_TRAIN_N = 10248
EXPECTED_FINAL_ORIGINS = 180
EXPECTED_FINAL_HOURS = 4320

RIDGE_FINAL_SPECS: dict[str, dict[str, Any]] = {
    "ridge_cal_a1": {"cols": CALENDAR_7, "alpha": 1.0, "role": "default", "persist": False},
    "ridge_cal_int_lag_hist_a1": {"cols": ALL_15, "alpha": 1.0, "role": "candidate", "persist": False},
    "ridge_cal_int_lag_hist_a0p1": {"cols": ALL_15, "alpha": 0.1, "role": "finalist", "persist": True},
}

XGB_FINAL_SPECS: dict[str, dict[str, Any]] = {
    "xgb_cal_default": {"cols": CALENDAR_7, "mode": "installed_default", "role": "default", "persist": False},
    "xgb_cal_reference": {"cols": CALENDAR_7, "mode": "task3_xgb09", "role": "reference", "persist": False},
    "xgb_cal_int_lag_hist_default": {"cols": ALL_15, "mode": "installed_default", "role": "finalist", "persist": True},
}


def fsha(p: Path) -> str:
    return sha256(p.read_bytes()).hexdigest()


def _atomic_write_bytes(dest: Path, data: bytes) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.{uuid.uuid4().hex}.tmp")
    tmp.write_bytes(data)
    os.replace(tmp, dest)
    return dest


def _atomic_write_parquet(df: pd.DataFrame, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.{uuid.uuid4().hex}.tmp")
    df.to_parquet(tmp, index=False)
    os.replace(tmp, dest)
    return dest


def compute_metrics_table(pred_df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for (m, c, ph, fl, rl), g in pred_df.groupby(
        ["method_id", "config_id", "phase", "fold_id", "role"], dropna=False, sort=True
    ):
        e = g["y_pred"].to_numpy(float) - g["y_true"].to_numpy(float)
        yt = g["y_true"].to_numpy(float)
        sst = float(np.sum((yt - yt.mean()) ** 2))
        rows.append({
            "method_id": str(m), "config_id": str(c), "phase": str(ph), "fold_id": str(fl), "role": str(rl),
            "n_origins": int(g["origin"].nunique()), "n_hours": int(len(g)),
            "mae": float(np.mean(np.abs(e))),
            "rmse": float(np.sqrt(np.mean(e ** 2))),
            "bias": float(np.mean(e)),
            "r2": (1.0 - float(np.sum(e ** 2)) / sst) if sst > 0 else np.nan,
        })
    return pd.DataFrame(rows, columns=mc.METRIC_COLUMNS)


def _ml_group(col: str) -> str:
    if col in CALENDAR_7:
        return "calendar"
    if col in INTERACTION_2:
        return "interaction"
    if col in LAG_3:
        return "lag"
    if col in HISTORY_3:
        return "history"
    return "weather" if col.startswith("wx_") else "other"


def _ml_source_ts(col: str, origin: pd.Timestamp, target_ts: pd.Timestamp):
    if col == "y_lag24":
        return target_ts - pd.Timedelta(hours=24)
    if col == "y_lag48":
        return target_ts - pd.Timedelta(hours=48)
    if col in {"y_lag168", "y_samehour_4w"}:
        return target_ts - pd.Timedelta(hours=168)
    if col in {"y_prevday_mean", "y_prevday_max"}:
        return origin - pd.Timedelta(hours=1)
    return pd.NaT


def _dependency_pins() -> dict[str, str]:
    return {
        "python": platform.python_version(),
        "scikit_learn": sklearn.__version__,
        "xgboost": xgb.__version__,
        "joblib": joblib.__version__,
        "pandas": pd.__version__,
        "numpy": np.__version__,
        "pyarrow": pyarrow.__version__,
    }


def _save_ridge_bundle(
    repo_root: Path,
    *,
    config_id: str,
    fit_id: str,
    pipe: Pipeline,
    ordered_features: list[str],
    transformed_order: list[str],
    reference_values: dict[str, float],
    protocol_sha256: str,
    frozen_selection_sha256: str,
    input_hashes: dict[str, str],
    extra_params: dict[str, Any],
) -> tuple[Path, Path, str]:
    buf = io.BytesIO()
    joblib.dump(pipe, buf)
    pipe_bytes = buf.getvalue()
    pipe_sha = sha256(pipe_bytes).hexdigest()

    out_dir = repo_root / "v2" / "models" / "ridge"
    bundle_path = out_dir / "bundle.zip"
    meta_path = out_dir / "metadata.json"

    pins = _dependency_pins()
    reload_cmd = (
        "python v2/ml/reload_check.py "
        "--bundle v2/models/ridge/bundle.zip "
        "--metadata v2/models/ridge/metadata.json "
        "--features v2/data/derived/model_rows.parquet "
        "--predictions v2/out/ml/predictions.parquet "
        "--local-xai v2/out/ml/local_xai.parquet "
        "--origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00"
    )
    meta: dict[str, Any] = {
        "method_id": "ridge",
        "config_id": config_id,
        "fit_id": fit_id,
        "phase": "test",
        "target": mc.TARGET,
        "unit": "kWh per complete home-hour",
        "clock": "timezone-naive recorded meter clock (assumed_gmt)",
        "train_start": FINAL_TRAIN_START.strftime("%Y-%m-%dT%H:%M:%S"),
        "train_end": FINAL_TRAIN_END.strftime("%Y-%m-%dT%H:%M:%S"),
        "n_train": EXPECTED_FINAL_TRAIN_N,
        "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
        "ordered_features": list(ordered_features),
        "transformed_order": list(transformed_order),
        "feature_dtypes": {c: "float64" for c in ordered_features},
        "preprocessing": (
            "ColumnTransformer([StandardScaler on 14 continuous features, passthrough on is_weekend]) "
            "fitted exclusively on [2012-07-01T00:00:00, 2013-09-01T00:00:00) (10,248h)."
        ),
        "reference_values": dict(reference_values),
        "missing_policy": "reject_missing_or_nonfinite_inputs",
        "history_and_state": (
            "Stateless pooled direct regression fitted once on 10,248 training hours ending inclusively at "
            "2013-08-31T23:00:00. Requires canonical issue-time lagged/history features from model_rows.parquet "
            "computed strictly from observations < origin."
        ),
        "history_assets": [
            {"output_id": "BASE", "release": "Y1_canonical_v2", "restore_path": "Task 2/eda_hourly_history.parquet", "sha256": input_hashes["BASE"]},
            {"output_id": "FEATURE", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/model_rows.parquet", "sha256": input_hashes["FEATURE"]},
            {"output_id": "ORIG", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/origins.csv", "sha256": input_hashes["ORIG"]},
        ],
        "fit_id_alias_resolution": {"canonical_fit_id": fit_id, "role": "finalist", "also_represents": []},
        "bundle_members": ["pipeline.joblib", "metadata.json"],
        "member_sha256": {"pipeline.joblib": pipe_sha},
        "protocol_version": "2.0",
        "protocol_sha256": protocol_sha256,
        "frozen_selection_sha256": frozen_selection_sha256,
        "model_parameters": extra_params,
        "environment": {
            "platform": platform.platform(),
            "python_implementation": platform.python_implementation(),
            **pins,
        },
        "dependency_pins": pins,
        "atol": float(mc.RIDGE_ATOL),
        "reload_command": reload_cmd,
        "restore_and_inference_instructions": (
            "1. Verify external metadata.json equals bundle.zip/metadata.json. "
            "2. Load pipeline.joblib via joblib.load (zero .fit() calls). "
            "3. Pass issue-time DataFrame with exact ordered_features; reject missing/non-finite inputs. "
            "4. Predict via pipeline.predict(X) and explain via linear_centered using transformed_order & reference_values."
        ),
    }

    meta_bytes = (json.dumps(meta, indent=2, sort_keys=True) + "\n").encode("utf-8")
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_zip = out_dir / f".bundle.{uuid.uuid4().hex}.zip.tmp"
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("pipeline.joblib", pipe_bytes)
        zf.writestr("metadata.json", meta_bytes)
    os.replace(tmp_zip, bundle_path)
    _atomic_write_bytes(meta_path, meta_bytes)
    mc.validate_ml_bundle_metadata(bundle_path, meta_path)
    return bundle_path, meta_path, fsha(bundle_path)


def _save_xgboost_bundle(
    repo_root: Path,
    *,
    config_id: str,
    fit_id: str,
    booster: xgb.Booster,
    ordered_features: list[str],
    iteration_range: list[int],
    protocol_sha256: str,
    frozen_selection_sha256: str,
    input_hashes: dict[str, str],
    extra_params: dict[str, Any],
) -> tuple[Path, Path, str]:
    with tempfile.TemporaryDirectory() as td:
        ubj_p = Path(td) / "booster.ubj"
        booster.save_model(str(ubj_p))
        ubj_bytes = ubj_p.read_bytes()
    ubj_sha = sha256(ubj_bytes).hexdigest()

    out_dir = repo_root / "v2" / "models" / "xgboost"
    bundle_path = out_dir / "bundle.zip"
    meta_path = out_dir / "metadata.json"

    pins = _dependency_pins()
    reload_cmd = (
        "python v2/ml/reload_check.py "
        "--bundle v2/models/xgboost/bundle.zip "
        "--metadata v2/models/xgboost/metadata.json "
        "--features v2/data/derived/model_rows.parquet "
        "--predictions v2/out/ml/predictions.parquet "
        "--local-xai v2/out/ml/local_xai.parquet "
        "--origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00"
    )
    meta: dict[str, Any] = {
        "method_id": "xgboost",
        "config_id": config_id,
        "fit_id": fit_id,
        "phase": "test",
        "target": mc.TARGET,
        "unit": "kWh per complete home-hour",
        "clock": "timezone-naive recorded meter clock (assumed_gmt)",
        "train_start": FINAL_TRAIN_START.strftime("%Y-%m-%dT%H:%M:%S"),
        "train_end": FINAL_TRAIN_END.strftime("%Y-%m-%dT%H:%M:%S"),
        "n_train": EXPECTED_FINAL_TRAIN_N,
        "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
        "ordered_features": list(ordered_features),
        "transformed_order": list(ordered_features),
        "feature_dtypes": {c: "float64" for c in ordered_features},
        "preprocessing": "none_raw_numeric_fixed_order",
        "reference_values": {"explanation_convention": f"XGBoost native pred_contribs=True (TreeSHAP tree-path background, rounds={iteration_range[0]}..{iteration_range[1]})"},
        "iteration_range": [int(iteration_range[0]), int(iteration_range[1])],
        "num_boosted_rounds": int(iteration_range[1] - iteration_range[0]),
        "missing_policy": "reject_missing_or_nonfinite_inputs",
        "history_and_state": (
            "Stateless pooled direct gradient-boosted trees fitted once on 10,248 training hours ending "
            "inclusively at 2013-08-31T23:00:00. Serialized in native XGBoost Universal Binary JSON (booster.ubj). "
            "Requires canonical issue-time lagged/history features from model_rows.parquet computed strictly < origin."
        ),
        "history_assets": [
            {"output_id": "BASE", "release": "Y1_canonical_v2", "restore_path": "Task 2/eda_hourly_history.parquet", "sha256": input_hashes["BASE"]},
            {"output_id": "FEATURE", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/model_rows.parquet", "sha256": input_hashes["FEATURE"]},
            {"output_id": "ORIG", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/origins.csv", "sha256": input_hashes["ORIG"]},
        ],
        "fit_id_alias_resolution": {
            "canonical_fit_id": fit_id,
            "role": "finalist",
            "also_represents": ["selected_block_untuned"],
        },
        "bundle_members": ["booster.ubj", "metadata.json"],
        "member_sha256": {"booster.ubj": ubj_sha},
        "protocol_version": "2.0",
        "protocol_sha256": protocol_sha256,
        "frozen_selection_sha256": frozen_selection_sha256,
        "model_parameters": extra_params,
        "environment": {
            "platform": platform.platform(),
            "python_implementation": platform.python_implementation(),
            **pins,
        },
        "dependency_pins": pins,
        "atol": float(mc.XGBOOST_ATOL),
        "reload_command": reload_cmd,
        "restore_and_inference_instructions": (
            "1. Verify external metadata.json equals bundle.zip/metadata.json. "
            "2. Load booster.ubj via xgb.Booster().load_model(...) (zero .fit() calls). "
            "3. Construct xgb.DMatrix(X[ordered_features], feature_names=ordered_features); reject missing/non-finite inputs. "
            "4. Predict with iteration_range=(0, 100) and explain with pred_contribs=True, iteration_range=(0, 100)."
        ),
    }

    meta_bytes = (json.dumps(meta, indent=2, sort_keys=True) + "\n").encode("utf-8")
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_zip = out_dir / f".bundle.{uuid.uuid4().hex}.zip.tmp"
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("booster.ubj", ubj_bytes)
        zf.writestr("metadata.json", meta_bytes)
    os.replace(tmp_zip, bundle_path)
    _atomic_write_bytes(meta_path, meta_bytes)
    mc.validate_ml_bundle_metadata(bundle_path, meta_path)
    return bundle_path, meta_path, fsha(bundle_path)


def run_final_ml_fits(repo_root: Path) -> dict[str, Any]:
    """Execute B5.fit: Ridge & XGBoost final refits (10,248h -> 4,320h) + pretest bundles."""
    gate = mc.check_approval_gates(
        repo_root,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze"],
        raise_on_block=True,
    )
    sel_path = repo_root / "v2" / "comparison" / "selection.json"
    frozen_sel_sha = fsha(sel_path)
    input_hashes = {
        "BASE": fsha(repo_root / "Task 2" / "eda_hourly_history.parquet"),
        "FEATURE": fsha(repo_root / "v2" / "data" / "derived" / "model_rows.parquet"),
        "ORIG": fsha(repo_root / "v2" / "data" / "derived" / "origins.csv"),
    }

    mrows = mc.load_canonical_model_rows(repo_root, verify_month_harmonics=True)
    tr = mrows[(mrows["target_ts"] >= FINAL_TRAIN_START) & (mrows["target_ts"] < FINAL_TRAIN_END)].sort_values("target_ts").reset_index(drop=True)
    ev = mrows[mrows["phase"] == "test"].sort_values(["origin", "h"]).reset_index(drop=True)
    assert len(tr) == EXPECTED_FINAL_TRAIN_N, f"Expected 10,248 train rows, got {len(tr)}"
    assert tr["target_ts"].max() == FINAL_STATE_CUTOFF
    assert len(ev) == EXPECTED_FINAL_HOURS and ev["origin"].nunique() == EXPECTED_FINAL_ORIGINS
    assert ev["target_ts"].min() == FINAL_TRAIN_END

    summary: dict[str, Any] = {
        "protocol_sha256": gate.protocol_sha256,
        "frozen_selection_sha256": frozen_sel_sha,
        "input_hashes": input_hashes,
        "ridge": {},
        "xgboost": {},
        "bundles": {},
    }

    ml_fits, ml_preds = [], []

    # --- 1. Ridge Final Fits ---
    print("=== B5.fit: Ridge Final Refits (10,248h -> 180d / 4,320h) ===", flush=True)
    for cfg, spec in RIDGE_FINAL_SPECS.items():
        fit_id = f"{cfg}_test"
        cols = list(spec["cols"])
        cont_cols = [c for c in cols if c != "is_weekend"]
        bin_cols = [c for c in cols if c == "is_weekend"]
        t_order = cont_cols + bin_cols

        pipe = Pipeline([
            ("preprocess", ColumnTransformer([
                ("scale_cont", StandardScaler(), cont_cols),
                ("pass_bin", "passthrough", bin_cols),
            ])),
            ("ridge", Ridge(alpha=float(spec["alpha"]), fit_intercept=True)),
        ])

        t0 = time.perf_counter()
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            pipe.fit(tr.loc[:, cols].astype(float), tr["y_true"].to_numpy(dtype=float))
            warns = [f"{w.category.__name__}: {w.message}" for w in caught]
        elapsed = time.perf_counter() - t0

        reg = pipe.named_steps["ridge"]
        assert np.isfinite(reg.coef_).all() and np.isfinite(float(reg.intercept_))
        z_tr = np.asarray(pipe.named_steps["preprocess"].transform(tr.loc[:, cols].astype(float)), dtype=float)
        ref_vals = {cname: float(z_tr[:, ci].mean()) for ci, cname in enumerate(t_order)}
        scaler = pipe.named_steps["preprocess"].named_transformers_["scale_cont"]

        yp = np.asarray(pipe.predict(ev.loc[:, cols].astype(float)), dtype=float)
        assert len(yp) == EXPECTED_FINAL_HOURS and np.isfinite(yp).all()

        pdict: dict[str, Any] = {
            "alpha": float(spec["alpha"]),
            "fit_intercept": True,
            "installed_sklearn_default": bool(cfg == "ridge_cal_a1"),
            "scikit_learn_version": sklearn.__version__,
            "ordered_features": cols,
            "transformed_order": t_order,
            "intercept": float(reg.intercept_),
            "coefficients": {c: float(v) for c, v in zip(t_order, reg.coef_)},
            "scaler_mean": {c: float(v) for c, v in zip(cont_cols, scaler.mean_)},
            "scaler_scale": {c: float(v) for c, v in zip(cont_cols, scaler.scale_)},
            "reference_values": ref_vals,
            "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        if cfg == "ridge_cal_int_lag_hist_a1":
            pdict["role_aliases"] = ["selected_block_untuned"]

        frec = mc.make_fit_record(
            method_id="ridge", config_id=cfg, fit_id=fit_id, phase="test", fold_id="none",
            train_start=FINAL_TRAIN_START, train_end_exclusive=FINAL_TRAIN_END, n_train=len(tr),
            params=pdict, warnings_list=warns, converged=None, eligible=True, elapsed_s=elapsed, reason="completed",
        )
        ml_fits.append(frec)

        pdf = pd.DataFrame({
            "method_id": "ridge", "config_id": cfg, "fit_id": fit_id,
            "phase": "test", "fold_id": "none",
            "origin": pd.to_datetime(ev["origin"].to_numpy()),
            "target_ts": pd.to_datetime(ev["target_ts"].to_numpy()),
            "h": ev["h"].astype("int8").to_numpy(),
            "y_true": ev["y_true"].astype(float).to_numpy(),
            "y_pred": yp,
            "role": spec["role"],
        }, columns=mc.PRED_COLUMNS)
        pdf["h"] = pdf["h"].astype("int8")
        mc.validate_pred_df(pdf)
        ml_preds.append(pdf)

        t_mae = float(np.mean(np.abs(pdf["y_pred"] - pdf["y_true"])))
        print(f"  Ridge   {cfg:<30} eligible=True  test MAE={t_mae:.6f}  elapsed={elapsed:.3f}s", flush=True)
        summary["ridge"][cfg] = {"fit_id": fit_id, "eligible": True, "test_mae": t_mae, "elapsed_s": elapsed}

        if spec["persist"]:
            bp, mp, bsha = _save_ridge_bundle(
                repo_root,
                config_id=cfg, fit_id=fit_id, pipe=pipe,
                ordered_features=cols, transformed_order=t_order, reference_values=ref_vals,
                protocol_sha256=gate.protocol_sha256, frozen_selection_sha256=frozen_sel_sha,
                input_hashes=input_hashes, extra_params=pdict,
            )
            summary["bundles"]["ridge"] = {
                "bundle_path": str(bp), "metadata_path": str(mp),
                "bundle_sha256": bsha, "metadata_sha256": fsha(mp),
            }

    # --- 2. XGBoost Final Fits ---
    print("\n=== B5.fit: XGBoost Final Refits (10,248h -> 180d / 4,320h) ===", flush=True)
    for cfg, spec in XGB_FINAL_SPECS.items():
        fit_id = f"{cfg}_test"
        cols = list(spec["cols"])
        t0 = time.perf_counter()
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            if spec["mode"] == "task3_xgb09":
                pipe = Pipeline([
                    ("preprocess", ColumnTransformer([
                        ("scale_cyclical", StandardScaler(), CYCLICAL_6),
                        ("weekend", "passthrough", ["is_weekend"]),
                    ])),
                    ("model", xgb.XGBRegressor(
                        objective="reg:squarederror",
                        max_depth=6, learning_rate=0.03, n_estimators=150,
                        random_state=42, n_jobs=1,
                    )),
                ])
                pipe.fit(tr.loc[:, cols].astype(float), tr["y_true"].to_numpy(dtype=float))
                model = pipe.named_steps["model"]
                booster = model.get_booster()
                yp = np.asarray(pipe.predict(ev.loc[:, cols].astype(float)), dtype=float)
                prep_desc = "train_prefix_only_StandardScaler_cyclical6_passthrough_is_weekend"
            else:
                model = xgb.XGBRegressor(objective="reg:squarederror", random_state=42, n_jobs=1)
                model.fit(tr.loc[:, cols].astype(float), tr["y_true"].to_numpy(dtype=float))
                booster = model.get_booster()
                dmat_ev = xgb.DMatrix(ev.loc[:, cols].astype(float), feature_names=cols)
                it_end = int(booster.num_boosted_rounds())
                yp = np.asarray(booster.predict(dmat_ev, iteration_range=(0, it_end)), dtype=float)
                yp_sk = np.asarray(model.predict(ev.loc[:, cols].astype(float)), dtype=float)
                assert float(np.max(np.abs(yp - yp_sk))) <= 1e-6
                prep_desc = "none_raw_numeric_fixed_order"
            warns = [f"{w.category.__name__}: {w.message}" for w in caught]
        elapsed = time.perf_counter() - t0

        n_rounds = int(booster.num_boosted_rounds())
        expected_rounds = 150 if spec["mode"] == "task3_xgb09" else 100
        assert n_rounds == expected_rounds, f"{fit_id}: expected {expected_rounds} rounds, got {n_rounds}"
        assert len(yp) == EXPECTED_FINAL_HOURS and np.isfinite(yp).all()

        bcfg = json.loads(booster.save_config())
        tp = bcfg["learner"]["gradient_booster"]["tree_train_param"]
        gp = bcfg["learner"]["gradient_booster"]["gbtree_train_param"]
        pdict = {
            "xgboost_version": xgb.__version__,
            "objective": "reg:squarederror",
            "preprocessing": prep_desc,
            "ordered_features": cols,
            "random_state": 42,
            "n_jobs": 1,
            "early_stopping": False,
            "enable_categorical": True,
            "num_boosted_rounds": n_rounds,
            "iteration_range": [0, n_rounds],
            "resolved_booster_params": {
                "tree_method": gp.get("tree_method"),
                "updater": gp.get("updater"),
                "grow_policy": tp.get("grow_policy"),
                "max_depth": int(tp.get("max_depth")),
                "learning_rate": float(tp.get("learning_rate")),
                "subsample": float(tp.get("subsample")),
                "colsample_bytree": float(tp.get("colsample_bytree")),
                "reg_alpha": float(tp.get("reg_alpha")),
                "reg_lambda": float(tp.get("reg_lambda")),
                "min_child_weight": float(tp.get("min_child_weight")),
                "gamma": float(tp.get("gamma")),
                "max_bin": int(tp.get("max_bin")),
            },
            "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        if spec["mode"] == "task3_xgb09":
            pdict["historical_task3_verified"] = True
            pdict["historical_task3_id"] = "XGBoost-09"
        if cfg == "xgb_cal_int_lag_hist_default":
            pdict["role_aliases"] = ["selected_block_untuned"]

        frec = mc.make_fit_record(
            method_id="xgboost", config_id=cfg, fit_id=fit_id, phase="test", fold_id="none",
            train_start=FINAL_TRAIN_START, train_end_exclusive=FINAL_TRAIN_END, n_train=len(tr),
            params=pdict, warnings_list=warns, converged=None, eligible=True, elapsed_s=elapsed, reason="completed",
        )
        ml_fits.append(frec)

        pdf = pd.DataFrame({
            "method_id": "xgboost", "config_id": cfg, "fit_id": fit_id,
            "phase": "test", "fold_id": "none",
            "origin": pd.to_datetime(ev["origin"].to_numpy()),
            "target_ts": pd.to_datetime(ev["target_ts"].to_numpy()),
            "h": ev["h"].astype("int8").to_numpy(),
            "y_true": ev["y_true"].astype(float).to_numpy(),
            "y_pred": yp,
            "role": spec["role"],
        }, columns=mc.PRED_COLUMNS)
        pdf["h"] = pdf["h"].astype("int8")
        mc.validate_pred_df(pdf)
        ml_preds.append(pdf)

        t_mae = float(np.mean(np.abs(pdf["y_pred"] - pdf["y_true"])))
        print(f"  XGBoost {cfg:<30} eligible=True  test MAE={t_mae:.6f}  elapsed={elapsed:.3f}s", flush=True)
        summary["xgboost"][cfg] = {"fit_id": fit_id, "eligible": True, "test_mae": t_mae, "elapsed_s": elapsed}

        if spec["persist"]:
            bp, mp, bsha = _save_xgboost_bundle(
                repo_root,
                config_id=cfg, fit_id=fit_id, booster=booster,
                ordered_features=cols, iteration_range=[0, n_rounds],
                protocol_sha256=gate.protocol_sha256, frozen_selection_sha256=frozen_sel_sha,
                input_hashes=input_hashes, extra_params=pdict,
            )
            summary["bundles"]["xgboost"] = {
                "bundle_path": str(bp), "metadata_path": str(mp),
                "bundle_sha256": bsha, "metadata_sha256": fsha(mp),
            }

    # --- 3. Deterministic Consolidation of mlP, mlF, mlM (Preserve CV + Val verbatim!) ---
    ml_out = repo_root / "v2" / "out" / "ml"
    ml_p_dev = pd.read_parquet(ml_out / "predictions.parquet")
    ml_p_dev = ml_p_dev[ml_p_dev["phase"].isin(["cv", "validation"])].copy()
    ml_f_dev = pd.read_csv(ml_out / "fits.csv")
    ml_f_dev = ml_f_dev[ml_f_dev["phase"].isin(["cv", "validation"])].copy()

    ml_p_all = pd.concat([ml_p_dev, *ml_preds], ignore_index=True)
    ml_p_all = ml_p_all.sort_values(mc.FORECAST_KEY).reset_index(drop=True)
    ml_p_all["h"] = ml_p_all["h"].astype("int8")
    mc.validate_pred_df(ml_p_all)

    ml_f_all = pd.concat([ml_f_dev, pd.DataFrame(ml_fits, columns=mc.FIT_COLUMNS)], ignore_index=True)
    ml_f_all = ml_f_all.sort_values(mc.FIT_KEY).reset_index(drop=True)
    assert not ml_f_all.duplicated(mc.FIT_KEY).any()

    ml_m_all = compute_metrics_table(ml_p_all)
    assert not ml_m_all.duplicated(mc.METRIC_KEY).any()

    _atomic_write_parquet(ml_p_all, ml_out / "predictions.parquet")
    mc.write_csv_strict(ml_f_all, ml_out / "fits.csv", bool_columns=("converged", "eligible"))
    mc.write_csv_strict(ml_m_all, ml_out / "metrics.csv")

    summary["ledgers"] = {
        "mlP_rows": int(len(ml_p_all)),
        "mlP_sha256": fsha(ml_out / "predictions.parquet"),
        "mlF_rows": int(len(ml_f_all)),
        "mlF_sha256": fsha(ml_out / "fits.csv"),
        "mlM_rows": int(len(ml_m_all)),
        "mlM_sha256": fsha(ml_out / "metrics.csv"),
    }
    print(f"\nConsolidated mlP={len(ml_p_all)} rows, mlF={len(ml_f_all)} rows, mlM={len(ml_m_all)} rows.", flush=True)
    return summary


def _build_ml_global_from_local(
    local_df: pd.DataFrame,
    *,
    method_id: str,
    config_id: str,
    fit_id: str,
    phase: str,
    fold_id: str,
    ridge_pipe: Pipeline | None = None,
    ridge_t_order: list[str] | None = None,
) -> pd.DataFrame:
    sub = local_df[
        (local_df["method_id"] == method_id)
        & (local_df["config_id"] == config_id)
        & (local_df["fit_id"] == fit_id)
        & (local_df["phase"] == phase)
        & (local_df["fold_id"] == fold_id)
    ].copy()
    sub["day_type"] = np.where(pd.to_datetime(sub["target_ts"]).dt.dayofweek < 5, "weekday", "weekend")
    ref_label = str(sub["reference"].iloc[0])
    n_total = int(sub[mc.FORECAST_KEY].drop_duplicates().shape[0])

    # Sum signed contributions per (K, group) BEFORE abs() or mean()
    g_fc = sub.groupby(mc.FORECAST_KEY + ["group", "day_type"], dropna=False)["contribution"].sum().reset_index()

    rows = []
    for h_mode in ("all", "by_h"):
        for dt_mode in ("all", "by_day_type"):
            w = g_fc.copy()
            w["h_or_all"] = "all" if h_mode == "all" else w["h"].astype(int).astype(str)
            w["dt_key"] = "all" if dt_mode == "all" else w["day_type"]
            for (grp, h_lbl, dt_lbl), g in w.groupby(["group", "h_or_all", "dt_key"], sort=True):
                n_fc = int(len(g))
                rows.append({
                    "method_id": method_id, "config_id": config_id, "fit_id": fit_id, "phase": phase, "fold_id": fold_id,
                    "group": str(grp), "stat": "mean_abs_contribution", "value": float(g["contribution"].abs().mean()),
                    "unit": "kWh per complete home-hour", "n_forecasts": n_fc,
                    "h_or_all": str(h_lbl), "day_type": str(dt_lbl), "reference": ref_label,
                    "interpretation": "Mean absolute grouped mean_abs_contribution (signed components summed per forecast before abs; non-causal model attribution).",
                })
                rows.append({
                    "method_id": method_id, "config_id": config_id, "fit_id": fit_id, "phase": phase, "fold_id": fold_id,
                    "group": str(grp), "stat": "mean_signed_contribution", "value": float(g["contribution"].mean()),
                    "unit": "kWh per complete home-hour", "n_forecasts": n_fc,
                    "h_or_all": str(h_lbl), "day_type": str(dt_lbl), "reference": ref_label,
                    "interpretation": f"Mean signed grouped contribution across {phase} forecasts (non-causal model attribution).",
                })

    if ridge_pipe is not None and ridge_t_order is not None:
        reg = ridge_pipe.named_steps["ridge"]
        for cname, coef in zip(ridge_t_order, reg.coef_):
            is_bin = (cname == "is_weekend")
            rows.append({
                "method_id": "ridge", "config_id": config_id, "fit_id": fit_id, "phase": phase, "fold_id": fold_id,
                "group": cname, "stat": "coefficient", "value": float(coef),
                "unit": "kWh per binary unit (weekend vs weekday)" if is_bin else "kWh per 1 training-std",
                "n_forecasts": n_total, "h_or_all": "all", "day_type": "all", "reference": ref_label,
                "interpretation": "Fitted Ridge coefficient; interpret correlated features jointly (non-causal).",
            })
    out = pd.DataFrame(rows, columns=mc.GLOBAL_XAI_COLUMNS)
    mc.validate_global_xai_df(out)
    return out


def run_final_ml_xai(repo_root: Path) -> dict[str, Any]:
    """Execute B4.final directly from persisted v2/models/{ridge,xgboost}/ bundles across 4,320h."""
    mc.check_approval_gates(
        repo_root,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze"],
        raise_on_block=True,
    )
    mrows = mc.load_canonical_model_rows(repo_root, verify_month_harmonics=True)
    ev = mrows[mrows["phase"] == "test"].sort_values(["origin", "h"]).reset_index(drop=True)
    assert len(ev) == EXPECTED_FINAL_HOURS

    ml_out = repo_root / "v2" / "out" / "ml"
    ml_preds = pd.read_parquet(ml_out / "predictions.parquet")

    # 1. Ridge final XAI (`linear_centered`) from persisted bundle
    t0 = time.perf_counter()
    r_bundle = repo_root / "v2" / "models" / "ridge" / "bundle.zip"
    r_meta_p = repo_root / "v2" / "models" / "ridge" / "metadata.json"
    r_meta = mc.validate_ml_bundle_metadata(r_bundle, r_meta_p)
    with zipfile.ZipFile(r_bundle, "r") as zf:
        r_pipe = joblib.load(io.BytesIO(zf.read("pipeline.joblib")))
    r_cfg, r_fid = str(r_meta["config_id"]), str(r_meta["fit_id"])
    r_cols = list(r_meta["ordered_features"])
    r_torder = list(r_meta["transformed_order"])
    r_ref = dict(r_meta["reference_values"])

    x_in_r = ev.loc[:, r_cols].astype(float)
    r_served = np.asarray(r_pipe.predict(x_in_r), dtype=float)
    z_r = np.asarray(r_pipe.named_steps["preprocess"].transform(x_in_r), dtype=float)
    reg = r_pipe.named_steps["ridge"]
    betas_r = np.asarray(reg.coef_, dtype=float)
    ref_vec_r = np.array([float(r_ref[c]) for c in r_torder], dtype=float)
    base_r = float(reg.intercept_) + float(np.dot(betas_r, ref_vec_r))
    contribs_r = (z_r - ref_vec_r[None, :]) * betas_r[None, :]

    r_rows = []
    origins_arr = pd.to_datetime(ev["origin"]).tolist()
    targets_arr = pd.to_datetime(ev["target_ts"]).tolist()
    h_arr = ev["h"].astype("int8").tolist()
    for i in range(len(ev)):
        o_ts, t_ts, h_v, pt = origins_arr[i], targets_arr[i], h_arr[i], float(r_served[i])
        for ci, cname in enumerate(r_torder):
            r_rows.append({
                "method_id": "ridge", "config_id": r_cfg, "fit_id": r_fid, "phase": "test", "fold_id": "none",
                "origin": o_ts, "target_ts": t_ts, "h": h_v,
                "explanation_method": "linear_centered", "component": cname, "group": _ml_group(cname),
                "base": base_r, "contribution": float(contribs_r[i, ci]), "point": pt,
                "source_ts": _ml_source_ts(cname, o_ts, t_ts), "source_utc": None,
                "reference": "training transformed feature mean (z_bar)",
            })
    r_loc = pd.DataFrame(r_rows, columns=mc.LOCAL_XAI_COLUMNS)
    r_loc["h"] = r_loc["h"].astype("int8")
    r_glob = _build_ml_global_from_local(r_loc, method_id="ridge", config_id=r_cfg, fit_id=r_fid, phase="test", fold_id="none", ridge_pipe=r_pipe, ridge_t_order=r_torder)
    r_err = mc.validate_local_xai_df(r_loc, ml_preds[ml_preds["fit_id"] == r_fid], atol=mc.RIDGE_ATOL)
    r_elapsed = time.perf_counter() - t0
    print(f"  B4.final Ridge:   {len(r_loc)} local rows, {len(r_glob)} global rows, max_err={r_err:.3e} ({r_elapsed:.1f}s)", flush=True)

    # 2. XGBoost final XAI (native `pred_contribs=True`) from persisted bundle
    t0 = time.perf_counter()
    x_bundle = repo_root / "v2" / "models" / "xgboost" / "bundle.zip"
    x_meta_p = repo_root / "v2" / "models" / "xgboost" / "metadata.json"
    x_meta = mc.validate_ml_bundle_metadata(x_bundle, x_meta_p)
    with zipfile.ZipFile(x_bundle, "r") as zf, tempfile.TemporaryDirectory() as td:
        ubj_p = Path(td) / "booster.ubj"
        ubj_p.write_bytes(zf.read("booster.ubj"))
        booster = xgb.Booster()
        booster.load_model(str(ubj_p))
    x_cfg, x_fid = str(x_meta["config_id"]), str(x_meta["fit_id"])
    x_cols = list(x_meta["ordered_features"])
    it_range = (int(x_meta["iteration_range"][0]), int(x_meta["iteration_range"][1]))

    dmat = xgb.DMatrix(ev.loc[:, x_cols].astype(float), feature_names=x_cols)
    x_served = np.asarray(booster.predict(dmat, iteration_range=it_range), dtype=float)
    x_margin = np.asarray(booster.predict(dmat, output_margin=True, iteration_range=it_range), dtype=float)
    assert float(np.max(np.abs(x_served - x_margin))) <= mc.XGBOOST_ATOL
    shap_m = np.asarray(booster.predict(dmat, pred_contribs=True, iteration_range=it_range), dtype=float)
    x_contribs, x_bases = shap_m[:, :-1], shap_m[:, -1]

    x_rows = []
    for i in range(len(ev)):
        o_ts, t_ts, h_v, pt, bv = origins_arr[i], targets_arr[i], h_arr[i], float(x_served[i]), float(x_bases[i])
        for ci, cname in enumerate(x_cols):
            x_rows.append({
                "method_id": "xgboost", "config_id": x_cfg, "fit_id": x_fid, "phase": "test", "fold_id": "none",
                "origin": o_ts, "target_ts": t_ts, "h": h_v,
                "explanation_method": "tree_contrib", "component": cname, "group": _ml_group(cname),
                "base": bv, "contribution": float(x_contribs[i, ci]), "point": pt,
                "source_ts": _ml_source_ts(cname, o_ts, t_ts), "source_utc": None,
                "reference": f"XGBoost native pred_contribs=True (rounds={it_range[0]}..{it_range[1]})",
            })
    x_loc = pd.DataFrame(x_rows, columns=mc.LOCAL_XAI_COLUMNS)
    x_loc["h"] = x_loc["h"].astype("int8")
    x_glob = _build_ml_global_from_local(x_loc, method_id="xgboost", config_id=x_cfg, fit_id=x_fid, phase="test", fold_id="none")
    x_err = mc.validate_local_xai_df(x_loc, ml_preds[ml_preds["fit_id"] == x_fid], atol=mc.XGBOOST_ATOL)
    x_elapsed = time.perf_counter() - t0
    print(f"  B4.final XGBoost: {len(x_loc)} local rows, {len(x_glob)} global rows, max_err={x_err:.3e} ({x_elapsed:.1f}s)", flush=True)

    # Consolidate with preserved CV + Validation XAI
    ml_l_dev = pd.read_parquet(ml_out / "local_xai.parquet")
    ml_l_dev = ml_l_dev[ml_l_dev["phase"].isin(["cv", "validation"])].copy()
    ml_g_dev = pd.read_csv(ml_out / "global_xai.csv")
    ml_g_dev = ml_g_dev[ml_g_dev["phase"].isin(["cv", "validation"])].copy()

    ml_l_all = pd.concat([ml_l_dev, r_loc, x_loc], ignore_index=True).sort_values(mc.LOCAL_XAI_KEY).reset_index(drop=True)
    ml_g_all = pd.concat([ml_g_dev, r_glob, x_glob], ignore_index=True).sort_values(mc.GLOBAL_XAI_KEY).reset_index(drop=True)
    assert set(ml_l_all["phase"].unique()) == {"cv", "validation", "test"}
    assert set(ml_g_all["phase"].unique()) == {"cv", "validation", "test"}
    mc.validate_global_xai_df(ml_g_all)

    _atomic_write_parquet(ml_l_all, ml_out / "local_xai.parquet")
    mc.write_csv_strict(ml_g_all, ml_out / "global_xai.csv")

    return {
        "ridge_test_local_rows": int(len(r_loc)),
        "ridge_test_max_recon_err": r_err,
        "xgboost_test_local_rows": int(len(x_loc)),
        "xgboost_test_max_recon_err": x_err,
        "mlL_total_rows": int(len(ml_l_all)),
        "mlL_sha256": fsha(ml_out / "local_xai.parquet"),
        "mlG_total_rows": int(len(ml_g_all)),
        "mlG_sha256": fsha(ml_out / "global_xai.csv"),
    }


def _season_from_month(m_ser: pd.Series) -> pd.Series:
    return m_ser.map({
        12: "DJF", 1: "DJF", 2: "DJF",
        3: "MAM", 4: "MAM", 5: "MAM",
        6: "JJA", 7: "JJA", 8: "JJA",
        9: "SON", 10: "SON", 11: "SON",
    })


def compute_peak_hour_abs_error(df: pd.DataFrame) -> tuple[float, int]:
    day_errs = []
    for _, grp in df.groupby("origin", sort=True):
        if len(grp) != 24:
            continue
        g = grp.sort_values("h")
        true_pk = int(np.argmax(g["y_true"].to_numpy(float)))
        pred_pk = int(np.argmax(g["y_pred"].to_numpy(float)))
        day_errs.append(abs(pred_pk - true_pk))
    if not day_errs:
        return np.nan, 0
    return float(np.mean(day_errs)), len(day_errs)


def compute_slice_metrics(df: pd.DataFrame, *, ref_id_prejoined: str | None, include_peak: bool) -> dict[str, Any]:
    e = df["y_pred"].to_numpy(float) - df["y_true"].to_numpy(float)
    yt = df["y_true"].to_numpy(float)
    mae = float(np.mean(np.abs(e)))
    rmse = float(np.sqrt(np.mean(e ** 2)))
    bias = float(np.mean(e))
    sst = float(np.sum((yt - yt.mean()) ** 2))
    r2 = (1.0 - float(np.sum(e ** 2)) / sst) if sst > 0.0 else np.nan
    out: dict[str, Any] = {
        "mae": (mae, "kWh per complete home-hour", "none"),
        "rmse": (rmse, "kWh per complete home-hour", "none"),
        "bias": (bias, "kWh per complete home-hour", "none"),
        "r2": (r2, "dimensionless", "none"),
    }
    if include_peak:
        pk_err, pk_days = compute_peak_hour_abs_error(df)
        if pk_days > 0:
            out["peak_hour_abs_error"] = (pk_err, "hours", "none")
    if ref_id_prejoined is not None and "y_ref" in df.columns and df["y_ref"].notna().all():
        ref_mae = float(np.mean(np.abs(df["y_ref"].to_numpy(float) - yt)))
        skill = (1.0 - mae / ref_mae) if ref_mae > 0.0 else np.nan
        out["skill"] = (skill, "dimensionless", ref_id_prejoined)
        out["paired_mae_delta"] = (mae - ref_mae, "kWh per complete home-hour", ref_id_prejoined)
    return out


def paired_moving_block_bootstrap(
    d_day: np.ndarray,
    *,
    block_length: int,
    n_replicates: int = 2000,
    seed: int = 42,
    percentiles: tuple[float, float] = (2.5, 97.5),
) -> dict[str, Any]:
    """Deterministic paired moving-block bootstrap on contiguous daily loss differences."""
    n = len(d_day)
    if n < block_length:
        raise ValueError(f"Series length {n} < block_length {block_length}")
    n_starts = n - block_length + 1
    n_blocks = int(np.ceil(n / block_length))
    rng = np.random.default_rng(seed)

    # Pre-build overlapping contiguous blocks (no wrap-around, never crossing gaps)
    blocks = np.array([d_day[i : i + block_length] for i in range(n_starts)], dtype=float)
    boot_means = np.empty(n_replicates, dtype=float)
    for r in range(n_replicates):
        idx = rng.integers(0, n_starts, size=n_blocks)
        sample = blocks[idx].reshape(-1)[:n]
        boot_means[r] = float(np.mean(sample))

    lo, hi = np.percentile(boot_means, list(percentiles))
    obs_mean = float(np.mean(d_day))
    return {
        "block_days": int(block_length),
        "n_paired_days": int(n),
        "n_replicates": int(n_replicates),
        "seed": int(seed),
        "percentiles": [float(percentiles[0]), float(percentiles[1])],
        "observed_mean_delta": obs_mean,
        "interval_low": float(lo),
        "interval_high": float(hi),
        "boot_mean": float(np.mean(boot_means)),
        "boot_sd": float(np.std(boot_means, ddof=1)),
        "prob_negative": float(np.mean(boot_means < 0.0)),
    }


def run_b6_final(repo_root: Path) -> dict[str, Any]:
    """Execute B6.final: complete CV+Val+Test SCO, 7d/14d paired bootstrap, and deterministic CAS."""
    mc.check_approval_gates(
        repo_root,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze"],
        raise_on_block=True,
    )
    sel_path = repo_root / "v2" / "comparison" / "selection.json"
    sel_sha_before = fsha(sel_path)
    sel = json.loads(sel_path.read_text(encoding="utf-8"))
    assert sel["status"] == "frozen"

    finalists = {m: sel["finalists"][m]["config_id"] for m in ("arima", "sarimax", "ridge", "xgboost")}
    best_trained = str(sel["best_trained"])
    best_benchmark = str(sel["best_benchmark"])
    dev_p90 = float(sel["dev_p90_threshold"]["value"])

    base_df = mc.load_canonical_base(repo_root)
    homes_by_ts = base_df.set_index("hour_start")["homes_complete"]

    stat_p = pd.read_parquet(repo_root / "v2" / "out" / "stat" / "predictions.parquet")
    ml_p = pd.read_parquet(repo_root / "v2" / "out" / "ml" / "predictions.parquet")
    ben_p = pd.read_parquet(repo_root / "v2" / "out" / "benchmarks" / "predictions.parquet")

    # Select ONLY the 7 representative methods across CV + validation + test
    rep_frames = []
    for m, cfg in finalists.items():
        src = stat_p if m in ("arima", "sarimax") else ml_p
        sub = src[(src["method_id"] == m) & (src["config_id"] == cfg)].copy()
        assert len(sub) == (3600 + 1488 + 4320), f"Unexpected representative support for {m}/{cfg}: {len(sub)}"
        rep_frames.append(sub)
    assert len(ben_p) == 28224
    rep_frames.append(ben_p.copy())

    aligned = pd.concat(rep_frames, ignore_index=True)
    assert len(aligned) == 65856, f"Expected 65,856 combined 7-method rows, got {len(aligned)}"

    # Verify exact cross-method key equality and actual agreement across all 7 methods
    ref_keys = aligned[aligned["method_id"] == best_benchmark][mc.CROSS_METHOD_KEY + ["y_true"]].sort_values(mc.CROSS_METHOD_KEY).reset_index(drop=True)
    for mid in ("arima", "sarimax", "ridge", "xgboost", "yesterday", "weekly", "four_week"):
        mk = aligned[aligned["method_id"] == mid][mc.CROSS_METHOD_KEY + ["y_true"]].sort_values(mc.CROSS_METHOD_KEY).reset_index(drop=True)
        assert len(mk) == len(ref_keys)
        for kc in mc.CROSS_METHOD_KEY:
            assert (mk[kc].to_numpy() == ref_keys[kc].to_numpy()).all(), f"Key mismatch for {mid} on {kc}"
        assert float(np.max(np.abs(mk["y_true"].to_numpy(float) - ref_keys["y_true"].to_numpy(float)))) == 0.0

    # Build SCO across CV (F1..F5 + pooled all), validation (none), and test (none)
    ref_lookup = aligned.loc[aligned["method_id"] == best_benchmark, mc.CROSS_METHOD_KEY + ["y_pred"]].rename(columns={"y_pred": "y_ref"})
    work = aligned.merge(ref_lookup, on=mc.CROSS_METHOD_KEY, how="left", validate="many_to_one")
    t = pd.to_datetime(work["target_ts"])
    work["horizon_lbl"] = work["h"].astype(int).astype(str)
    work["weekday_lbl"] = t.dt.day_name().str.slice(0, 3)
    work["month_lbl"] = t.dt.strftime("%Y-%m")
    work["season_lbl"] = _season_from_month(t.dt.month)
    work["evening_lbl"] = np.where((t.dt.hour >= 17) & (t.dt.hour <= 21), "in", "out")
    work["demand_band_lbl"] = np.where(work["y_true"] >= dev_p90, "high", "other")
    work["coverage_band_lbl"] = mc.assign_coverage_band(homes_by_ts.reindex(t).set_axis(work.index))
    work["weekday_horizon_lbl"] = work["weekday_lbl"] + "/" + work["horizon_lbl"]

    slice_map = [
        ("all", None, True),
        ("horizon", "horizon_lbl", False),
        ("weekday", "weekday_lbl", True),
        ("month", "month_lbl", True),
        ("season", "season_lbl", True),
        ("evening", "evening_lbl", False),
        ("demand_band", "demand_band_lbl", False),
        ("coverage_band", "coverage_band_lbl", False),
        ("weekday_horizon", "weekday_horizon_lbl", False),
    ]

    scopes = [(str(ph), str(fl), grp) for (ph, fl), grp in work.groupby(["phase", "fold_id"], sort=True)]
    cv_all = work[work["phase"] == "cv"]
    scopes.append(("cv", "all", cv_all))

    rows = []
    for ph, fl, scope_df in scopes:
        for (mid, cfg, rl), mdf in scope_df.groupby(["method_id", "config_id", "role"], sort=True):
            ref_arg = None if (mid == best_benchmark) else best_benchmark
            for s_name, s_col, can_peak in slice_map:
                groups = [("all", mdf)] if s_col is None else [(str(v), g) for v, g in mdf.groupby(s_col, sort=True)]
                for s_val, g in groups:
                    n_days = int(g["origin"].nunique())
                    n_hours = int(len(g))
                    mets = compute_slice_metrics(g, ref_id_prejoined=ref_arg, include_peak=can_peak)
                    for metric_name, (val, unit, ref_id) in mets.items():
                        rows.append({
                            "phase": ph, "fold_id": fl, "method_id": str(mid), "config_id": str(cfg),
                            "role": str(rl), "ref_id": ref_id, "slice": s_name, "slice_value": s_val,
                            "metric": metric_name, "value": val, "n_days": n_days, "n_hours": n_hours,
                            "interval_low": np.nan, "interval_high": np.nan, "unit": unit,
                        })
    sco = pd.DataFrame(rows, columns=mc.SCO_COLUMNS)

    # Predeclared paired moving-block bootstrap: best_trained (xgboost) minus best_benchmark (weekly) on 180 final days
    test_best = work[(work["phase"] == "test") & (work["method_id"] == best_trained)].sort_values(["origin", "h"]).copy()
    test_best["abs_err_model"] = np.abs(test_best["y_pred"] - test_best["y_true"])
    test_best["abs_err_ref"] = np.abs(test_best["y_ref"] - test_best["y_true"])
    daily = test_best.groupby("origin", sort=True).agg(
        day_mae=("abs_err_model", "mean"),
        ref_mae=("abs_err_ref", "mean"),
        n_hours=("h", "count"),
    ).reset_index()
    assert len(daily) == 180 and (daily["n_hours"] == 24).all()
    assert (daily["origin"].diff().dropna() == pd.Timedelta(days=1)).all(), "Final 180 days must be strictly contiguous!"
    daily["delta"] = daily["day_mae"] - daily["ref_mae"]
    d_day = daily["delta"].to_numpy(dtype=float)

    boot_7d = paired_moving_block_bootstrap(d_day, block_length=7, n_replicates=2000, seed=42)
    boot_14d = paired_moving_block_bootstrap(d_day, block_length=14, n_replicates=2000, seed=42)

    # Place 7-day primary CI ONLY on the exact contracted SCO row!
    ci_mask = (
        (sco["phase"] == "test")
        & (sco["fold_id"] == "none")
        & (sco["method_id"] == best_trained)
        & (sco["ref_id"] == best_benchmark)
        & (sco["slice"] == "all")
        & (sco["slice_value"] == "all")
        & (sco["metric"] == "paired_mae_delta")
    )
    assert int(ci_mask.sum()) == 1, f"Expected exactly 1 contracted bootstrap SCO row, found {int(ci_mask.sum())}"
    assert abs(float(sco.loc[ci_mask, "value"].iloc[0]) - boot_7d["observed_mean_delta"]) <= 1e-12
    sco.loc[ci_mask, "interval_low"] = boot_7d["interval_low"]
    sco.loc[ci_mask, "interval_high"] = boot_7d["interval_high"]

    mc.validate_sco_df(sco)
    sco_path = repo_root / "v2" / "comparison" / "scores.csv"
    mc.write_csv_strict(sco, sco_path)

    # Deterministic Representative Case Selection (`v2/comparison/cases.csv`, CAS)
    daily["date_str"] = pd.to_datetime(daily["origin"]).dt.strftime("%Y-%m-%d")
    q50 = float(np.quantile(daily["day_mae"].to_numpy(float), 0.50, method="linear"))
    q90 = float(np.quantile(daily["day_mae"].to_numpy(float), 0.90, method="linear"))
    q10 = float(np.quantile(daily["day_mae"].to_numpy(float), 0.10, method="linear"))

    def _pick_closest(target_val: float) -> pd.Series:
        tmp = daily.copy()
        tmp["dist"] = np.abs(tmp["day_mae"] - target_val)
        return tmp.sort_values(["dist", "date_str"], ascending=[True, True]).iloc[0]

    cas_rows = []
    for reason, target_q in [("typical", q50), ("high_error", q90), ("low_error", q10)]:
        row = _pick_closest(target_q)
        cas_rows.append({
            "date": str(row["date_str"]), "method_id": best_trained, "ref_id": best_benchmark,
            "phase": "test", "reason": reason,
            "day_mae": float(row["day_mae"]), "ref_mae": float(row["ref_mae"]), "n_hours": int(row["n_hours"]),
        })

    # trained_win: largest negative delta (day_mae < ref_mae); benchmark_win: largest positive delta (day_mae > ref_mae)
    wins = daily[daily["delta"] < 0.0].sort_values(["delta", "date_str"], ascending=[True, True])
    if not wins.empty:
        row = wins.iloc[0]
        cas_rows.append({
            "date": str(row["date_str"]), "method_id": best_trained, "ref_id": best_benchmark,
            "phase": "test", "reason": "trained_win",
            "day_mae": float(row["day_mae"]), "ref_mae": float(row["ref_mae"]), "n_hours": int(row["n_hours"]),
        })
    losses = daily[daily["delta"] > 0.0].sort_values(["delta", "date_str"], ascending=[False, True])
    if not losses.empty:
        row = losses.iloc[0]
        cas_rows.append({
            "date": str(row["date_str"]), "method_id": best_trained, "ref_id": best_benchmark,
            "phase": "test", "reason": "benchmark_win",
            "day_mae": float(row["day_mae"]), "ref_mae": float(row["ref_mae"]), "n_hours": int(row["n_hours"]),
        })

    cas = pd.DataFrame(cas_rows, columns=mc.CAS_COLUMNS)
    mc.validate_cas_df(cas)
    cas_path = repo_root / "v2" / "comparison" / "cases.csv"
    mc.write_csv_strict(cas, cas_path)

    # Verify frozen selection.json bytes remained 100% immutable!
    assert fsha(sel_path) == sel_sha_before

    # Test leaderboard summary
    test_lb = (
        sco[(sco["phase"] == "test") & (sco["fold_id"] == "none") & (sco["slice"] == "all") & (sco["metric"].isin(["mae", "rmse", "bias", "r2", "skill", "peak_hour_abs_error", "paired_mae_delta"]))]
        .pivot(index=["method_id", "config_id", "role"], columns="metric", values="value")
        .reset_index()
        .sort_values("mae")
    )

    return {
        "frozen_selection_sha256_immutable": sel_sha_before,
        "sco_rows": int(len(sco)),
        "sco_sha256": fsha(sco_path),
        "cas_rows": int(len(cas)),
        "cas_sha256": fsha(cas_path),
        "daily_quantiles": {"q10": q10, "q50": q50, "q90": q90},
        "n_trained_win_days": int(len(wins)),
        "n_benchmark_win_days": int(len(losses)),
        "bootstrap_7d_primary": boot_7d,
        "bootstrap_14d_sensitivity": boot_14d,
        "cases": cas.to_dict(orient="records"),
        "final_test_leaderboard": test_lb.to_dict(orient="records"),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", required=True, choices=["final-fit", "final-xai", "b6-final", "all-final"])
    parser.add_argument("--repo-root", type=Path, default=None)
    args = parser.parse_args()

    repo_root = args.repo_root.resolve() if args.repo_root else mc.find_repo_root(THIS_DIR)

    out: dict[str, Any] = {}
    if args.stage in ("final-fit", "all-final"):
        out["final_fit"] = run_final_ml_fits(repo_root)
    if args.stage in ("final-xai", "all-final"):
        out["final_xai"] = run_final_ml_xai(repo_root)
    if args.stage in ("b6-final", "all-final"):
        out["b6_final"] = run_b6_final(repo_root)
    print(json.dumps(out, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
