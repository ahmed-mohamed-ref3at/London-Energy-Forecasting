"""Portable repository-relative statistical execution pipeline for Hindcast London V2.

Covers:
- `N4.final`: Final deterministic benchmarks (`yesterday`, `weekly`, `four_week`, 180 x 24 x 3 = 12,960 rows).
- `N6.fit`: Final ARIMA (`arima_101` + `arima_default`) and SARIMAX (`sarimax_lag168` + predeclared
  controls `sarimax_installed_default`, `sarimax_order000_c`, `sarimax_reference`) refits on
  `[2012-07-01T00:00:00, 2013-09-01T00:00:00)` (`10,248`h), 180-day reveal-safe final evaluation
  (`4,320`h), and initial pretest bundle persistence at `v2/models/{arima,sarimax}/{bundle.zip,metadata.json}`.
- `N5.final`: Final local & global XAI for `arima_101_test` (`last_innovation`, tol `1e-6`) and
  `sarimax_lag168_test` (cloned-state `reference_exog`, tol `1e-6`), computed directly from the
  persisted pretest bundles and consolidated onto preserved CV + validation XAI ledgers.

Design rules:
- Zero hardcoded user paths or workspace-external dependencies; locates repo via `find_repo_root()`.
- Enforces `A2.lock`, `A3.weather`, `A3.features`, `A3.data`, `A4.cv`, `A4.freeze` governance gates.
- Persists statistical models strictly in their initial pretest state (`state_cutoff = 2013-08-31T23:00:00`),
  NEVER after advancing through final test observations.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
from hashlib import sha256
import json
import os
from pathlib import Path
import pickle
import platform
import sys
import time
import uuid
import warnings
import zipfile
from typing import Any

import numpy as np
import pandas as pd
import pyarrow
import statsmodels
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tsa.statespace.sarimax import SARIMAX

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

import stat_contracts as sc

CALENDAR_7 = ["hour_sin", "hour_cos", "dow_sin", "dow_cos", "month_sin", "month_cos", "is_weekend"]
INTERACTION_2 = ["weekend_hour_sin", "weekend_hour_cos"]
SARIMAX_10 = CALENDAR_7 + INTERACTION_2 + ["y_lag168"]

FINAL_TRAIN_START = pd.Timestamp("2012-07-01T00:00:00")
FINAL_TRAIN_END = pd.Timestamp("2013-09-01T00:00:00")
FINAL_STATE_CUTOFF = pd.Timestamp("2013-08-31T23:00:00")
EXPECTED_FINAL_TRAIN_N = 10248
EXPECTED_FINAL_ORIGINS = 180
EXPECTED_FINAL_HOURS = 4320

ARIMA_FINAL_SPECS: dict[str, dict[str, Any]] = {
    "arima_default": {"order": (0, 0, 0), "trend": "c", "role": "default", "persist": False},
    "arima_101": {"order": (1, 0, 1), "trend": "c", "role": "finalist", "persist": True},
}

SARIMAX_FINAL_SPECS: dict[str, dict[str, Any]] = {
    "sarimax_installed_default": {
        "cols": CALENDAR_7,
        "installed_default": True,
        "order": (1, 0, 0),
        "seasonal_order": (0, 0, 0, 0),
        "trend": None,
        "role": "default",
        "persist": False,
    },
    "sarimax_order000_c": {
        "cols": CALENDAR_7,
        "installed_default": False,
        "order": (0, 0, 0),
        "seasonal_order": (0, 0, 0, 0),
        "trend": "c",
        "role": "candidate",
        "persist": False,
    },
    "sarimax_reference": {
        "cols": CALENDAR_7,
        "installed_default": False,
        "order": (1, 0, 0),
        "seasonal_order": (1, 0, 0, 24),
        "trend": "c",
        "role": "reference",
        "persist": False,
    },
    "sarimax_lag168": {
        "cols": SARIMAX_10,
        "installed_default": False,
        "order": (1, 0, 0),
        "seasonal_order": (1, 0, 0, 24),
        "trend": "c",
        "role": "finalist",
        "persist": True,
    },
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
    return pd.DataFrame(rows, columns=sc.METRIC_COLUMNS)


def _sarimax_group(col: str) -> str:
    if col == "y_lag168":
        return "lag"
    if col.startswith("weekend_"):
        return "interaction"
    if col.startswith("wx_"):
        return "weather"
    return "calendar"


def _dependency_pins() -> dict[str, str]:
    return {
        "python": platform.python_version(),
        "statsmodels": statsmodels.__version__,
        "pandas": pd.__version__,
        "numpy": np.__version__,
        "pyarrow": pyarrow.__version__,
    }


def _save_statistical_bundle(
    repo_root: Path,
    *,
    method_id: str,
    config_id: str,
    fit_id: str,
    fit_obj: Any,
    ordered_features: list[str],
    preprocessing: dict[str, Any],
    reference_values: dict[str, float],
    protocol_sha256: str,
    frozen_selection_sha256: str,
    input_hashes: dict[str, str],
    extra_params: dict[str, Any],
) -> tuple[Path, Path, str]:
    """Persist initial pretest ARIMA/SARIMAX bundle (`state_cutoff = 2013-08-31T23:00:00`)."""
    fit_bytes = pickle.dumps(fit_obj, protocol=5)
    fit_sha = sha256(fit_bytes).hexdigest()

    out_dir = repo_root / "v2" / "models" / method_id
    bundle_path = out_dir / "bundle.zip"
    meta_path = out_dir / "metadata.json"

    is_sarimax = method_id == "sarimax"
    history_arg = "v2/data/derived/model_rows.parquet" if is_sarimax else "Task 2/eda_hourly_history.parquet"
    history_assets = (
        [
            {"output_id": "BASE", "release": "Y1_canonical_v2", "restore_path": "Task 2/eda_hourly_history.parquet", "sha256": input_hashes["BASE"]},
            {"output_id": "FEATURE", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/model_rows.parquet", "sha256": input_hashes["FEATURE"]},
            {"output_id": "ORIG", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/origins.csv", "sha256": input_hashes["ORIG"]},
        ]
        if is_sarimax
        else [
            {"output_id": "BASE", "release": "Y1_canonical_v2", "restore_path": "Task 2/eda_hourly_history.parquet", "sha256": input_hashes["BASE"]},
            {"output_id": "ORIG", "release": "Y6_canonical_v2", "restore_path": "v2/data/derived/origins.csv", "sha256": input_hashes["ORIG"]},
        ]
    )
    reload_cmd = (
        f"python v2/statistical/reload_check.py "
        f"--bundle v2/models/{method_id}/bundle.zip "
        f"--metadata v2/models/{method_id}/metadata.json "
        f"--history {history_arg} "
        f"--predictions v2/out/stat/predictions.parquet "
        f"--local-xai v2/out/stat/local_xai.parquet "
        f"--origins 2013-09-01T00:00:00 2013-11-30T00:00:00 2014-02-27T00:00:00"
    )
    pins = _dependency_pins()
    meta: dict[str, Any] = {
        "method_id": method_id,
        "config_id": config_id,
        "fit_id": fit_id,
        "phase": "test",
        "target": sc.TARGET,
        "unit": "kWh per complete home-hour",
        "clock": "timezone-naive recorded meter clock (assumed_gmt)",
        "train_start": FINAL_TRAIN_START.strftime("%Y-%m-%dT%H:%M:%S"),
        "train_end": FINAL_TRAIN_END.strftime("%Y-%m-%dT%H:%M:%S"),
        "n_train": EXPECTED_FINAL_TRAIN_N,
        "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
        "ordered_features": list(ordered_features),
        "transformed_order": list(ordered_features),
        "feature_dtypes": {c: "float64" for c in ordered_features},
        "preprocessing": (
            {"method": "train_prefix_only_zscore_y_lag168", **preprocessing}
            if is_sarimax
            else {"method": "none_univariate_target_only"}
        ),
        "reference_values": dict(reference_values),
        "missing_policy": "reject_missing_or_nonfinite_inputs",
        "history_and_state": (
            "Persisted in initial pretest filtered state ending inclusively at 2013-08-31T23:00:00 "
            "(10,248 training hours; ZERO test observations serialized). To forecast an origin O >= 2013-09-01T00:00:00, "
            "replay intervening revealed hours [2013-09-01T00:00:00, O) in chronological order using "
            "state.append(..., refit=False) with fixed parameters and original issue-time transformed exog."
        ),
        "history_assets": history_assets,
        "fit_id_alias_resolution": {
            "canonical_fit_id": fit_id,
            "role": "finalist",
            "also_represents": ["selected_block_untuned"] if is_sarimax else [],
        },
        "bundle_members": ["fit.pkl", "metadata.json"],
        "member_sha256": {"fit.pkl": fit_sha},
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
        "atol": float(sc.SARIMAX_ATOL if is_sarimax else sc.ARIMA_ATOL),
        "reload_command": reload_cmd,
        "restore_and_inference_instructions": (
            "1. Verify external metadata.json matches embedded bundle.zip/metadata.json. "
            "2. Unpickle fit.pkl in the pinned Python/statsmodels environment (no .fit() call). "
            "3. Advance state from 2013-09-01T00:00:00 up to <origin> using state.append(..., refit=False). "
            "4. Issue 24-hour forecast via forecast(24) (ARIMA) or get_forecast(24, exog=X_transformed) (SARIMAX)."
        ),
    }

    meta_bytes = (json.dumps(meta, indent=2, sort_keys=True) + "\n").encode("utf-8")
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_zip = out_dir / f".bundle.{uuid.uuid4().hex}.zip.tmp"
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("fit.pkl", fit_bytes)
        zf.writestr("metadata.json", meta_bytes)
    os.replace(tmp_zip, bundle_path)
    _atomic_write_bytes(meta_path, meta_bytes)

    # Immediate contract validation
    sc.validate_bundle_metadata(bundle_path, meta_path)
    return bundle_path, meta_path, fsha(bundle_path)


def run_final_benchmarks(repo_root: Path) -> dict[str, Any]:
    """Execute N4.final: append 180 x 24 x 3 = 12,960 final test benchmark rows to BEN."""
    sc.check_approval_gates(
        repo_root,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze"],
        raise_on_block=True,
    )
    base_df = sc.load_canonical_base(repo_root)
    y_base = base_df.set_index("hour_start")[sc.TARGET].astype(float)
    test_origins = pd.to_datetime(sc.load_canonical_origins(repo_root, phase="test", eligible_only=True)["origin"]).tolist()
    assert len(test_origins) == EXPECTED_FINAL_ORIGINS, f"Expected 180 test origins, got {len(test_origins)}"
    assert min(test_origins) == pd.Timestamp("2013-09-01T00:00:00")
    assert max(test_origins) == pd.Timestamp("2014-02-27T00:00:00")

    rows = []
    for o in test_origins:
        for h_step in range(1, 25):
            t_ts = o + pd.Timedelta(hours=h_step - 1)
            yt = float(y_base.loc[t_ts])
            y24 = float(y_base.loc[t_ts - pd.Timedelta(hours=24)])
            y168 = float(y_base.loc[t_ts - pd.Timedelta(hours=168)])
            w4_vals = [float(y_base.loc[t_ts - pd.Timedelta(hours=168 * k)]) for k in (1, 2, 3, 4)]
            assert all(np.isfinite([yt, y24, y168, *w4_vals]))
            y4w = float(np.mean(w4_vals))
            for mid, yp in [("yesterday", y24), ("weekly", y168), ("four_week", y4w)]:
                rows.append({
                    "method_id": mid, "config_id": "rule_v1", "fit_id": "no_fit",
                    "phase": "test", "fold_id": "none", "origin": o, "target_ts": t_ts,
                    "h": np.int8(h_step), "y_true": yt, "y_pred": yp, "role": "benchmark",
                })
    ben_test = pd.DataFrame(rows, columns=sc.PRED_COLUMNS)
    ben_test["h"] = ben_test["h"].astype("int8")
    assert len(ben_test) == 12960
    sc.validate_pred_df(ben_test)

    ben_path = repo_root / "v2" / "out" / "benchmarks" / "predictions.parquet"
    ben_existing = pd.read_parquet(ben_path)
    ben_dev = ben_existing[ben_existing["phase"].isin(["cv", "validation"])].copy()
    assert len(ben_dev) == 15264
    ben_all = pd.concat([ben_dev, ben_test], ignore_index=True).sort_values(sc.FORECAST_KEY).reset_index(drop=True)
    assert len(ben_all) == 28224
    assert set(ben_all["phase"].unique()) == {"cv", "validation", "test"}
    sc.validate_pred_df(ben_all)
    _atomic_write_parquet(ben_all, ben_path)

    maes = {}
    for bm in ("yesterday", "weekly", "four_week"):
        sub = ben_test[ben_test["method_id"] == bm]
        maes[bm] = float(np.mean(np.abs(sub["y_pred"] - sub["y_true"])))
    return {
        "status": "completed",
        "n_rows_test": 12960,
        "n_rows_total": 28224,
        "test_maes": maes,
        "output_path": str(ben_path),
        "output_sha256": fsha(ben_path),
    }


def _run_one_sarimax_final_worker(task: dict[str, Any]) -> dict[str, Any]:
    """Process-pool worker: fit one SARIMAX final config on 10,248h and evaluate 180 x 24 = 4,320h."""
    repo_root = Path(task["repo_root"])
    staging_dir = Path(task["staging_dir"])
    cfg = str(task["config_id"])
    spec = SARIMAX_FINAL_SPECS[cfg]
    cols = list(spec["cols"])
    fit_id = f"{cfg}_test"
    origins = [pd.Timestamp(o) for o in task["origins"]]

    s_dir = staging_dir / "sarimax"
    s_dir.mkdir(parents=True, exist_ok=True)
    rec_path = s_dir / f"{fit_id}.fit.json"
    pred_path = s_dir / f"{fit_id}.preds.parquet"
    state_path = s_dir / f"{fit_id}.initial_state.pkl"

    if rec_path.exists():
        cached = json.loads(rec_path.read_text(encoding="utf-8"))
        if (
            cached.get("protocol_sha256") == task["protocol_sha256"]
            and cached.get("frozen_selection_sha256") == task["frozen_selection_sha256"]
            and cached.get("input_hashes") == task["input_hashes"]
        ):
            if (not cached["fit_record"]["eligible"]) or (pred_path.exists() and (not spec["persist"] or state_path.exists())):
                cached["resumed"] = True
                return cached

    mrows = sc.load_canonical_model_rows(repo_root, verify_month_harmonics=True)
    hourly = mrows.sort_values("target_ts").drop_duplicates(subset=["target_ts"]).set_index("target_ts")
    assert (hourly.index.to_series().diff().dropna() == pd.Timedelta(hours=1)).all()

    train_mask = (hourly.index >= FINAL_TRAIN_START) & (hourly.index < FINAL_TRAIN_END)
    y_tr = hourly.loc[train_mask, "y_true"].astype(float).copy()
    assert len(y_tr) == EXPECTED_FINAL_TRAIN_N, f"{fit_id}: n_train={len(y_tr)} != {EXPECTED_FINAL_TRAIN_N}"
    assert y_tr.index.max() == FINAL_STATE_CUTOFF
    y_tr.index = pd.DatetimeIndex(y_tr.index, freq="h")

    x_tr = hourly.loc[train_mask, cols].astype(float).copy()
    prep: dict[str, float] = {}
    if "y_lag168" in cols:
        m_val = float(x_tr["y_lag168"].mean())
        s_val = float(x_tr["y_lag168"].std(ddof=0))
        assert np.isfinite(s_val) and s_val > 0.0
        x_tr["y_lag168"] = (x_tr["y_lag168"] - m_val) / s_val
        prep = {"y_lag168_mean": m_val, "y_lag168_std": s_val}

    assert np.isfinite(x_tr.to_numpy()).all()
    assert all(x_tr[c].nunique(dropna=False) > 1 for c in cols)
    rank = int(np.linalg.matrix_rank(np.column_stack([np.ones(len(x_tr)), x_tr.to_numpy()])))
    assert rank == len(cols) + 1
    ref_means = {c: float(x_tr[c].mean()) for c in cols}
    x_tr.index = pd.DatetimeIndex(x_tr.index, freq="h")

    x_all = hourly.loc[hourly.index < sc.TEST_END_EXCLUSIVE, cols].astype(float).copy()
    if "y_lag168" in cols:
        x_all["y_lag168"] = (x_all["y_lag168"] - prep["y_lag168_mean"]) / prep["y_lag168_std"]

    t0 = time.perf_counter()
    warns: list[str] = []
    fit = None
    try:
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            if spec["installed_default"]:
                mdl = SARIMAX(y_tr, exog=x_tr)
                fit = mdl.fit(disp=False)
            else:
                mdl = SARIMAX(
                    y_tr, exog=x_tr, order=spec["order"], seasonal_order=spec["seasonal_order"],
                    trend=spec["trend"], enforce_stationarity=False, enforce_invertibility=False,
                    concentrate_scale=True,
                )
                fit = mdl.fit(method="lbfgs", maxiter=200, disp=False, low_memory=True)
            warns = [f"{w.category.__name__}: {w.message}" for w in caught]
        converged = bool(getattr(fit, "mle_retvals", {}).get("converged", False))
        params_ok = bool(np.isfinite(np.asarray(fit.params, dtype=float)).all())
        pos_var = bool(np.isfinite(float(fit.scale)) and float(fit.scale) > 0.0)
        conv_warn = any("failed to converge" in m.lower() or "convergencewarning" in m.lower() for m in warns)
        elig = converged and params_ok and pos_var and (not conv_warn)
        reason = "completed" if elig else "non-convergent, unresolved convergence warning, or non-positive innovation variance"
    except Exception as exc:
        converged, elig = False, False
        reason = f"fit_error:{type(exc).__name__}:{exc}"
    elapsed = time.perf_counter() - t0

    params_dict: dict[str, Any] = {
        "installed_statsmodels_default": bool(spec["installed_default"]),
        "statsmodels_version": statsmodels.__version__,
        "order": list(spec["order"]),
        "seasonal_order": list(spec["seasonal_order"]),
        "trend": spec["trend"],
        "enforce_stationarity": bool(spec["installed_default"]),
        "enforce_invertibility": bool(spec["installed_default"]),
        "concentrate_scale": bool(not spec["installed_default"]),
        "method": "lbfgs_default" if spec["installed_default"] else "lbfgs",
        "maxiter": 50 if spec["installed_default"] else 200,
        "low_memory": bool(not spec["installed_default"]),
        "ordered_features": cols,
        "preprocessing": prep,
        "reference_values": ref_means,
        "scale": (float(fit.scale) if fit is not None else None),
        "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
    }
    if fit is not None and elig:
        params_dict["fitted_params"] = {str(k): float(v) for k, v in fit.params.items()}
    if cfg == "sarimax_lag168":
        params_dict["role_aliases"] = ["selected_block_untuned"]

    fit_rec = sc.make_fit_record(
        method_id="sarimax", config_id=cfg, fit_id=fit_id, phase="test", fold_id="none",
        train_start=FINAL_TRAIN_START, train_end_exclusive=FINAL_TRAIN_END, n_train=len(y_tr),
        params=params_dict, warnings_list=warns, converged=converged, eligible=elig, elapsed_s=elapsed, reason=reason,
    )

    test_mae = None
    pred_sha = None
    if elig and fit is not None:
        # Save INITIAL pretest fitted state BEFORE advancing through any test observation!
        if spec["persist"]:
            _atomic_write_bytes(state_path, pickle.dumps(fit, protocol=5))
        state = fit
        rows = []
        for o in origins:
            ts24 = pd.date_range(o, periods=24, freq="h")
            x_fut = x_all.loc[ts24, cols].to_numpy(dtype=float)
            y_pred = np.asarray(state.get_forecast(24, exog=x_fut).predicted_mean, dtype=float)
            y_true = hourly.loc[ts24, "y_true"].to_numpy(dtype=float)
            assert len(y_pred) == 24 and np.isfinite(y_pred).all() and np.isfinite(y_true).all()
            for h_step, (t_ts, yt, yp) in enumerate(zip(ts24, y_true, y_pred), start=1):
                rows.append({
                    "method_id": "sarimax", "config_id": cfg, "fit_id": fit_id,
                    "phase": "test", "fold_id": "none", "origin": o, "target_ts": t_ts,
                    "h": np.int8(h_step), "y_true": float(yt), "y_pred": float(yp), "role": spec["role"],
                })
            # Reveal completed day and advance state strictly AFTER issuing all 24 predictions
            state = state.append(y_true, exog=x_fut, refit=False)
        p_df = pd.DataFrame(rows, columns=sc.PRED_COLUMNS)
        p_df["h"] = p_df["h"].astype("int8")
        assert len(p_df) == EXPECTED_FINAL_HOURS
        sc.validate_pred_df(p_df)
        _atomic_write_parquet(p_df, pred_path)
        pred_sha = fsha(pred_path)
        test_mae = float(np.mean(np.abs(p_df["y_pred"] - p_df["y_true"])))

    out = {
        "fit_id": fit_id,
        "config_id": cfg,
        "protocol_sha256": task["protocol_sha256"],
        "frozen_selection_sha256": task["frozen_selection_sha256"],
        "input_hashes": task["input_hashes"],
        "fit_record": fit_rec,
        "test_mae": test_mae,
        "pred_path": (str(pred_path) if pred_sha else None),
        "pred_sha256": pred_sha,
        "initial_state_path": (str(state_path) if (spec["persist"] and elig) else None),
        "preprocessing": prep,
        "reference_values": ref_means,
        "params_dict": params_dict,
        "resumed": False,
    }
    rec_path.write_text(json.dumps(out, indent=2, sort_keys=True), encoding="utf-8")
    return out


def run_final_statistical_fits(repo_root: Path, staging_dir: Path, max_workers: int = 4) -> dict[str, Any]:
    """Execute N6.fit: ARIMA + SARIMAX final refits, 4,320h evaluation, consolidation, and pretest bundles."""
    gate = sc.check_approval_gates(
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

    base_df = sc.load_canonical_base(repo_root)
    y_base = base_df.set_index("hour_start")[sc.TARGET].astype(float)
    test_origins = pd.to_datetime(sc.load_canonical_origins(repo_root, phase="test", eligible_only=True)["origin"]).tolist()
    assert len(test_origins) == EXPECTED_FINAL_ORIGINS

    staging_dir.mkdir(parents=True, exist_ok=True)
    summary: dict[str, Any] = {
        "protocol_sha256": gate.protocol_sha256,
        "frozen_selection_sha256": frozen_sel_sha,
        "input_hashes": input_hashes,
        "arima": {},
        "sarimax": {},
        "bundles": {},
    }

    # --- 1. ARIMA Final Fits (10,248h -> 4,320h) ---
    print("=== N6.fit: ARIMA Final Refits (10,248h -> 180d / 4,320h) ===", flush=True)
    y_tr_arima = y_base.loc[(y_base.index >= FINAL_TRAIN_START) & (y_base.index < FINAL_TRAIN_END)].astype(float).copy()
    assert len(y_tr_arima) == EXPECTED_FINAL_TRAIN_N and y_tr_arima.index.max() == FINAL_STATE_CUTOFF
    y_tr_arima.index = pd.DatetimeIndex(y_tr_arima.index, freq="h")

    arima_fits, arima_preds = [], []
    for cfg, spec in ARIMA_FINAL_SPECS.items():
        fit_id = f"{cfg}_test"
        t0 = time.perf_counter()
        warns = []
        fit = None
        try:
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                fit = ARIMA(y_tr_arima, order=spec["order"], trend=spec["trend"]).fit()
                warns = [f"{w.category.__name__}: {w.message}" for w in caught]
            converged = bool(getattr(fit, "mle_retvals", {}).get("converged", True))
            params_ok = bool(np.isfinite(np.asarray(fit.params, dtype=float)).all())
            pos_var = bool(np.isfinite(float(fit.scale)) and float(fit.scale) > 0.0)
            conv_warn = any("failed to converge" in m.lower() or "convergencewarning" in m.lower() for m in warns)
            elig = converged and params_ok and pos_var and (not conv_warn)
            reason = "completed" if elig else "non-convergent, unresolved convergence warning, or non-positive innovation variance"
        except Exception as exc:
            converged, elig, reason = False, False, f"fit_error:{type(exc).__name__}:{exc}"
        elapsed = time.perf_counter() - t0

        resid = np.asarray(fit.resid, dtype=float) if (fit is not None and elig) else np.array([])
        def _acf(arr: np.ndarray, lag: int) -> float | None:
            if len(arr) <= lag:
                return None
            a, b = arr[:-lag], arr[lag:]
            c = np.corrcoef(a, b)[0, 1]
            return float(c) if np.isfinite(c) else None

        pdict = {
            "order": list(spec["order"]),
            "trend": spec["trend"],
            "statsmodels_version": statsmodels.__version__,
            "scale": float(fit.scale) if fit is not None else None,
            "fitted_params": ({str(k): float(v) for k, v in fit.params.items()} if (fit is not None and elig) else None),
            "resid_acf_1": _acf(resid, 1),
            "resid_acf_24": _acf(resid, 24),
            "resid_acf_168": _acf(resid, 168),
            "state_cutoff": FINAL_STATE_CUTOFF.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        frec = sc.make_fit_record(
            method_id="arima", config_id=cfg, fit_id=fit_id, phase="test", fold_id="none",
            train_start=FINAL_TRAIN_START, train_end_exclusive=FINAL_TRAIN_END, n_train=len(y_tr_arima),
            params=pdict, warnings_list=warns, converged=converged, eligible=elig, elapsed_s=elapsed, reason=reason,
        )
        arima_fits.append(frec)

        if elig and fit is not None:
            # Persist INITIAL pretest ARIMA bundle BEFORE daily state replay!
            if spec["persist"]:
                bp, mp, bsha = _save_statistical_bundle(
                    repo_root,
                    method_id="arima", config_id=cfg, fit_id=fit_id, fit_obj=fit,
                    ordered_features=[], preprocessing={}, reference_values={"zero_final_innovation": 0.0},
                    protocol_sha256=gate.protocol_sha256, frozen_selection_sha256=frozen_sel_sha,
                    input_hashes=input_hashes, extra_params=pdict,
                )
                summary["bundles"]["arima"] = {
                    "bundle_path": str(bp), "metadata_path": str(mp),
                    "bundle_sha256": bsha, "metadata_sha256": fsha(mp),
                }

            state = fit
            rows = []
            for o in test_origins:
                ts24 = pd.date_range(o, periods=24, freq="h")
                yp = np.asarray(state.forecast(24), dtype=float)
                yt = y_base.loc[ts24].to_numpy(dtype=float)
                assert len(yp) == 24 and np.isfinite(yp).all() and np.isfinite(yt).all()
                for h_step, (t_ts, ytv, ypv) in enumerate(zip(ts24, yt, yp), start=1):
                    rows.append({
                        "method_id": "arima", "config_id": cfg, "fit_id": fit_id,
                        "phase": "test", "fold_id": "none", "origin": o, "target_ts": t_ts,
                        "h": np.int8(h_step), "y_true": float(ytv), "y_pred": float(ypv), "role": spec["role"],
                    })
                state = state.append(yt, refit=False)
            pdf = pd.DataFrame(rows, columns=sc.PRED_COLUMNS)
            pdf["h"] = pdf["h"].astype("int8")
            sc.validate_pred_df(pdf)
            arima_preds.append(pdf)
            t_mae = float(np.mean(np.abs(pdf["y_pred"] - pdf["y_true"])))
            print(f"  ARIMA {cfg:<16} eligible=True  test MAE={t_mae:.6f}  elapsed={elapsed:.2f}s", flush=True)
            summary["arima"][cfg] = {"fit_id": fit_id, "eligible": True, "test_mae": t_mae, "elapsed_s": elapsed}
        else:
            print(f"  ARIMA {cfg:<16} eligible=False reason={reason}", flush=True)
            summary["arima"][cfg] = {"fit_id": fit_id, "eligible": False, "test_mae": None, "reason": reason}

    # --- 2. SARIMAX Final Fits (Parallel Process Pool) ---
    print("\n=== N6.fit: SARIMAX Final Refits (4 configs in parallel, 10,248h -> 4,320h) ===", flush=True)
    origin_strs = [o.strftime("%Y-%m-%dT%H:%M:%S") for o in test_origins]
    tasks = [
        {
            "repo_root": str(repo_root),
            "staging_dir": str(staging_dir),
            "config_id": cfg,
            "origins": origin_strs,
            "protocol_sha256": gate.protocol_sha256,
            "frozen_selection_sha256": frozen_sel_sha,
            "input_hashes": input_hashes,
        }
        for cfg in SARIMAX_FINAL_SPECS
    ]

    sarimax_results: dict[str, dict[str, Any]] = {}
    with ProcessPoolExecutor(max_workers=min(max_workers, len(tasks))) as pool:
        futs = {pool.submit(_run_one_sarimax_final_worker, t): t["config_id"] for t in tasks}
        for fut in as_completed(futs):
            res = fut.result()
            cid = res["config_id"]
            sarimax_results[cid] = res
            mae_s = f"{res['test_mae']:.6f}" if res["test_mae"] is not None else "FAIL"
            print(
                f"  SARIMAX {cid:<26} eligible={res['fit_record']['eligible']}  test MAE={mae_s}  "
                f"elapsed={res['fit_record']['elapsed_s']:.1f}s  resumed={res['resumed']}",
                flush=True,
            )

    sarimax_fits = [sarimax_results[c]["fit_record"] for c in SARIMAX_FINAL_SPECS]
    sarimax_preds = []
    for cfg in SARIMAX_FINAL_SPECS:
        res = sarimax_results[cfg]
        summary["sarimax"][cfg] = {
            "fit_id": res["fit_id"],
            "eligible": res["fit_record"]["eligible"],
            "test_mae": res["test_mae"],
            "elapsed_s": res["fit_record"]["elapsed_s"],
            "reason": res["fit_record"]["reason"],
        }
        if res["pred_path"]:
            sarimax_preds.append(pd.read_parquet(res["pred_path"]))
        if SARIMAX_FINAL_SPECS[cfg]["persist"] and res["fit_record"]["eligible"]:
            init_fit = pickle.loads(Path(res["initial_state_path"]).read_bytes())
            bp, mp, bsha = _save_statistical_bundle(
                repo_root,
                method_id="sarimax", config_id=cfg, fit_id=res["fit_id"], fit_obj=init_fit,
                ordered_features=list(SARIMAX_FINAL_SPECS[cfg]["cols"]),
                preprocessing=res["preprocessing"], reference_values=res["reference_values"],
                protocol_sha256=gate.protocol_sha256, frozen_selection_sha256=frozen_sel_sha,
                input_hashes=input_hashes, extra_params=res["params_dict"],
            )
            summary["bundles"]["sarimax"] = {
                "bundle_path": str(bp), "metadata_path": str(mp),
                "bundle_sha256": bsha, "metadata_sha256": fsha(mp),
            }

    # --- 3. Deterministic Consolidation of statP, statF, statM (Preserve CV + Val verbatim!) ---
    stat_out = repo_root / "v2" / "out" / "stat"
    stat_p_dev = pd.read_parquet(stat_out / "predictions.parquet")
    stat_p_dev = stat_p_dev[stat_p_dev["phase"].isin(["cv", "validation"])].copy()
    stat_f_dev = pd.read_csv(stat_out / "fits.csv")
    stat_f_dev = stat_f_dev[stat_f_dev["phase"].isin(["cv", "validation"])].copy()

    stat_p_all = pd.concat([stat_p_dev, *arima_preds, *sarimax_preds], ignore_index=True)
    stat_p_all = stat_p_all.sort_values(sc.FORECAST_KEY).reset_index(drop=True)
    stat_p_all["h"] = stat_p_all["h"].astype("int8")
    sc.validate_pred_df(stat_p_all)

    stat_f_all = pd.concat(
        [stat_f_dev, pd.DataFrame(arima_fits + sarimax_fits, columns=sc.FIT_COLUMNS)],
        ignore_index=True,
    ).sort_values(sc.FIT_KEY).reset_index(drop=True)
    assert not stat_f_all.duplicated(sc.FIT_KEY).any()

    stat_m_all = compute_metrics_table(stat_p_all)
    assert not stat_m_all.duplicated(sc.METRIC_KEY).any()

    _atomic_write_parquet(stat_p_all, stat_out / "predictions.parquet")
    sc.write_csv_strict(stat_f_all, stat_out / "fits.csv", bool_columns=("converged", "eligible"))
    sc.write_csv_strict(stat_m_all, stat_out / "metrics.csv")

    summary["ledgers"] = {
        "statP_rows": int(len(stat_p_all)),
        "statP_sha256": fsha(stat_out / "predictions.parquet"),
        "statF_rows": int(len(stat_f_all)),
        "statF_sha256": fsha(stat_out / "fits.csv"),
        "statM_rows": int(len(stat_m_all)),
        "statM_sha256": fsha(stat_out / "metrics.csv"),
    }
    print(f"\nConsolidated statP={len(stat_p_all)} rows, statF={len(stat_f_all)} rows, statM={len(stat_m_all)} rows.", flush=True)
    return summary


def _build_global_from_local(
    local_df: pd.DataFrame,
    *,
    method_id: str,
    config_id: str,
    fit_id: str,
    phase: str,
    fold_id: str,
    stat_fit: Any,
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
    n_total = int(sub[sc.FORECAST_KEY].drop_duplicates().shape[0])

    # Sum signed contributions per (K, group) BEFORE abs() or mean()
    g_fc = sub.groupby(sc.FORECAST_KEY + ["group", "day_type"], dropna=False)["contribution"].sum().reset_index()
    abs_stat = "mean_abs_revision" if method_id == "arima" else "mean_abs_contribution"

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
                    "group": str(grp), "stat": abs_stat, "value": float(g["contribution"].abs().mean()),
                    "unit": "kWh per complete home-hour", "n_forecasts": n_fc,
                    "h_or_all": str(h_lbl), "day_type": str(dt_lbl), "reference": ref_label,
                    "interpretation": f"Mean absolute grouped {abs_stat} (signed components summed per forecast before abs; non-causal model attribution).",
                })
                rows.append({
                    "method_id": method_id, "config_id": config_id, "fit_id": fit_id, "phase": phase, "fold_id": fold_id,
                    "group": str(grp), "stat": "mean_signed_contribution", "value": float(g["contribution"].mean()),
                    "unit": "kWh per complete home-hour", "n_forecasts": n_fc,
                    "h_or_all": str(h_lbl), "day_type": str(dt_lbl), "reference": ref_label,
                    "interpretation": f"Mean signed grouped contribution across {phase} forecasts (non-causal model attribution).",
                })

    irf = np.asarray(stat_fit.impulse_responses(steps=24, orthogonalized=False), dtype=float)
    irf_24 = irf[1:25] if len(irf) > 24 else irf[:24]
    for h_s, v in enumerate(irf_24, start=1):
        rows.append({
            "method_id": method_id, "config_id": config_id, "fit_id": fit_id, "phase": phase, "fold_id": fold_id,
            "group": "state", "stat": "impulse_response", "value": float(v),
            "unit": "kWh per unit innovation", "n_forecasts": n_total, "h_or_all": str(h_s), "day_type": "all",
            "reference": "unit innovation (+1.0)",
            "interpretation": "Horizon-h forecast revision caused by a +1 unit final-hour innovation.",
        })
    exog_names = set(getattr(getattr(stat_fit, "model", None), "exog_names", []) or [])
    for pname, pval in stat_fit.params.items():
        ps = str(pname)
        is_exog = (method_id == "sarimax") and (ps in exog_names) and (ps != "intercept")
        rows.append({
            "method_id": method_id, "config_id": config_id, "fit_id": fit_id, "phase": phase, "fold_id": fold_id,
            "group": ps, "stat": "coefficient" if is_exog else "parameter", "value": float(pval),
            "unit": "kWh per transformed exog unit" if is_exog else "model parameter unit",
            "n_forecasts": n_total, "h_or_all": "all", "day_type": "all", "reference": ref_label,
            "interpretation": "Fixed exogenous regression coefficient; interpret correlated terms jointly (non-causal)." if is_exog else "Fitted state-space parameter.",
        })
    out = pd.DataFrame(rows, columns=sc.GLOBAL_XAI_COLUMNS)
    sc.validate_global_xai_df(out)
    return out


def run_final_statistical_xai(repo_root: Path) -> dict[str, Any]:
    """Execute N5.final from persisted v2/models/{arima,sarimax}/ bundles across all 4,320 final hours."""
    sc.check_approval_gates(
        repo_root,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze"],
        raise_on_block=True,
    )
    base_df = sc.load_canonical_base(repo_root)
    y_base = base_df.set_index("hour_start")[sc.TARGET].astype(float)
    mrows = sc.load_canonical_model_rows(repo_root, verify_month_harmonics=True)
    hourly = mrows.sort_values("target_ts").drop_duplicates(subset=["target_ts"]).set_index("target_ts")
    test_origins = pd.to_datetime(sc.load_canonical_origins(repo_root, phase="test", eligible_only=True)["origin"]).tolist()
    assert len(test_origins) == EXPECTED_FINAL_ORIGINS

    stat_out = repo_root / "v2" / "out" / "stat"
    stat_preds = pd.read_parquet(stat_out / "predictions.parquet")

    # 1. ARIMA final XAI (`last_innovation`) from persisted pretest bundle
    t0 = time.perf_counter()
    a_bundle = repo_root / "v2" / "models" / "arima" / "bundle.zip"
    a_meta_p = repo_root / "v2" / "models" / "arima" / "metadata.json"
    a_meta = sc.validate_bundle_metadata(a_bundle, a_meta_p)
    with zipfile.ZipFile(a_bundle, "r") as zf:
        a_fit = pickle.loads(zf.read("fit.pkl"))
    a_cfg, a_fid = str(a_meta["config_id"]), str(a_meta["fit_id"])

    state = a_fit
    a_rows = []
    for o in test_origins:
        obs = y_base.loc[(y_base.index >= FINAL_TRAIN_START) & (y_base.index < o)].astype(float)
        prefix, last_val, last_ts = obs.iloc[:-1].to_numpy(float), float(obs.iloc[-1]), pd.Timestamp(obs.index[-1])
        pre = state.apply(prefix, refit=False)
        exp_last = float(np.asarray(pre.forecast(1), float)[0])
        act_b = np.asarray(pre.append([last_val], refit=False).forecast(24), float)
        neu_b = np.asarray(pre.append([exp_last], refit=False).forecast(24), float)
        issued = np.asarray(state.forecast(24), float)
        assert float(np.max(np.abs(act_b - issued))) <= sc.ARIMA_ATOL
        ts24 = pd.date_range(o, periods=24, freq="h")
        for h_i in range(24):
            a_rows.append({
                "method_id": "arima", "config_id": a_cfg, "fit_id": a_fid, "phase": "test", "fold_id": "none",
                "origin": o, "target_ts": ts24[h_i], "h": np.int8(h_i + 1),
                "explanation_method": "last_innovation", "component": "state", "group": "state",
                "base": float(neu_b[h_i]), "contribution": float(act_b[h_i] - neu_b[h_i]),
                "point": float(issued[h_i]), "source_ts": last_ts, "source_utc": None,
                "reference": "zero final innovation",
            })
        state = state.append(y_base.loc[ts24].to_numpy(float), refit=False)
    a_loc = pd.DataFrame(a_rows, columns=sc.LOCAL_XAI_COLUMNS)
    a_loc["h"] = a_loc["h"].astype("int8")
    a_glob = _build_global_from_local(a_loc, method_id="arima", config_id=a_cfg, fit_id=a_fid, phase="test", fold_id="none", stat_fit=a_fit)
    a_err = sc.validate_local_xai_df(a_loc, stat_preds[stat_preds["fit_id"] == a_fid], atol=sc.ARIMA_ATOL)
    a_elapsed = time.perf_counter() - t0
    print(f"  N5.final ARIMA: {len(a_loc)} local rows, {len(a_glob)} global rows, max_err={a_err:.3e} ({a_elapsed:.1f}s)", flush=True)

    # 2. SARIMAX final XAI (`reference_exog` explicit cloned-state counterfactual) from persisted pretest bundle
    t0 = time.perf_counter()
    s_bundle = repo_root / "v2" / "models" / "sarimax" / "bundle.zip"
    s_meta_p = repo_root / "v2" / "models" / "sarimax" / "metadata.json"
    s_meta = sc.validate_bundle_metadata(s_bundle, s_meta_p)
    with zipfile.ZipFile(s_bundle, "r") as zf:
        s_fit = pickle.loads(zf.read("fit.pkl"))
    s_cfg, s_fid = str(s_meta["config_id"]), str(s_meta["fit_id"])
    s_cols = list(s_meta["ordered_features"])
    s_prep = dict(s_meta["preprocessing"])
    s_ref = dict(s_meta["reference_values"])
    ref_vec = np.array([float(s_ref[c]) for c in s_cols], dtype=float)
    x_ref = np.tile(ref_vec, (24, 1))
    betas = np.array([float(s_fit.params[c]) for c in s_cols], dtype=float)

    x_all = hourly.loc[hourly.index < sc.TEST_END_EXCLUSIVE, s_cols].astype(float).copy()
    x_all["y_lag168"] = (x_all["y_lag168"] - float(s_prep["y_lag168_mean"])) / float(s_prep["y_lag168_std"])

    state = s_fit
    s_rows = []
    max_cf = 0.0
    for o in test_origins:
        ts24 = pd.date_range(o, periods=24, freq="h")
        x_fut = x_all.loc[ts24, s_cols].to_numpy(dtype=float)
        issued = np.asarray(state.get_forecast(24, exog=x_fut).predicted_mean, dtype=float)
        base_ref = np.asarray(state.get_forecast(24, exog=x_ref).predicted_mean, dtype=float)
        contribs = (x_fut - x_ref) * betas[None, :]
        cf_err = float(np.max(np.abs((base_ref + contribs.sum(axis=1)) - issued)))
        max_cf = max(max_cf, cf_err)
        assert cf_err <= sc.SARIMAX_ATOL, f"SARIMAX final counterfactual error {cf_err} at {o}"
        for h_i in range(24):
            ts = ts24[h_i]
            for c_i, col in enumerate(s_cols):
                s_rows.append({
                    "method_id": "sarimax", "config_id": s_cfg, "fit_id": s_fid, "phase": "test", "fold_id": "none",
                    "origin": o, "target_ts": ts, "h": np.int8(h_i + 1),
                    "explanation_method": "reference_exog", "component": col, "group": _sarimax_group(col),
                    "base": float(base_ref[h_i]), "contribution": float(contribs[h_i, c_i]),
                    "point": float(issued[h_i]),
                    "source_ts": (ts - pd.Timedelta(hours=168)) if col == "y_lag168" else pd.NaT,
                    "source_utc": None, "reference": "training transformed-exog mean",
                })
        state = state.append(hourly.loc[ts24, "y_true"].to_numpy(float), exog=x_fut, refit=False)
    s_loc = pd.DataFrame(s_rows, columns=sc.LOCAL_XAI_COLUMNS)
    s_loc["h"] = s_loc["h"].astype("int8")
    s_glob = _build_global_from_local(s_loc, method_id="sarimax", config_id=s_cfg, fit_id=s_fid, phase="test", fold_id="none", stat_fit=s_fit)
    s_err = sc.validate_local_xai_df(s_loc, stat_preds[stat_preds["fit_id"] == s_fid], atol=sc.SARIMAX_ATOL)
    s_elapsed = time.perf_counter() - t0
    print(f"  N5.final SARIMAX: {len(s_loc)} local rows, {len(s_glob)} global rows, max_err={s_err:.3e}, cf_err={max_cf:.3e} ({s_elapsed:.1f}s)", flush=True)

    # Consolidate with preserved CV + Validation XAI
    stat_l_dev = pd.read_parquet(stat_out / "local_xai.parquet")
    stat_l_dev = stat_l_dev[stat_l_dev["phase"].isin(["cv", "validation"])].copy()
    stat_g_dev = pd.read_csv(stat_out / "global_xai.csv")
    stat_g_dev = stat_g_dev[stat_g_dev["phase"].isin(["cv", "validation"])].copy()

    stat_l_all = pd.concat([stat_l_dev, a_loc, s_loc], ignore_index=True).sort_values(sc.LOCAL_XAI_KEY).reset_index(drop=True)
    stat_g_all = pd.concat([stat_g_dev, a_glob, s_glob], ignore_index=True).sort_values(sc.GLOBAL_XAI_KEY).reset_index(drop=True)
    assert set(stat_l_all["phase"].unique()) == {"cv", "validation", "test"}
    assert set(stat_g_all["phase"].unique()) == {"cv", "validation", "test"}
    sc.validate_global_xai_df(stat_g_all)

    _atomic_write_parquet(stat_l_all, stat_out / "local_xai.parquet")
    sc.write_csv_strict(stat_g_all, stat_out / "global_xai.csv")

    return {
        "arima_test_local_rows": int(len(a_loc)),
        "arima_test_max_recon_err": a_err,
        "sarimax_test_local_rows": int(len(s_loc)),
        "sarimax_test_max_recon_err": s_err,
        "sarimax_test_max_cf_err": max_cf,
        "statL_total_rows": int(len(stat_l_all)),
        "statL_sha256": fsha(stat_out / "local_xai.parquet"),
        "statG_total_rows": int(len(stat_g_all)),
        "statG_sha256": fsha(stat_out / "global_xai.csv"),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", required=True, choices=["benchmarks-final", "final-fit", "final-xai", "all-final"])
    parser.add_argument("--repo-root", type=Path, default=None)
    parser.add_argument("--staging-dir", type=Path, default=None)
    parser.add_argument("--max-workers", type=int, default=4)
    args = parser.parse_args()

    repo_root = args.repo_root.resolve() if args.repo_root else sc.find_repo_root(THIS_DIR)
    staging_dir = args.staging_dir.resolve() if args.staging_dir else (repo_root / ".local_cache" / "stat_fit_cache")

    out: dict[str, Any] = {}
    if args.stage in ("benchmarks-final", "all-final"):
        out["benchmarks_final"] = run_final_benchmarks(repo_root)
    if args.stage in ("final-fit", "all-final"):
        out["final_fit"] = run_final_statistical_fits(repo_root, staging_dir=staging_dir, max_workers=args.max_workers)
    if args.stage in ("final-xai", "all-final"):
        out["final_xai"] = run_final_statistical_xai(repo_root)
    print(json.dumps(out, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
