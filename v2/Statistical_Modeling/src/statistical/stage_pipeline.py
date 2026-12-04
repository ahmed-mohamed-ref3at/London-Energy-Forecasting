"""Execution-ready, stage-only Noura statistical workflows.

Every public runner requires a hashed prerequisite manifest and writes only
under ``v2/statistical/staging/<run-id>``.  The runners never promote files,
never create external approvals, and never use final outputs as fallback data.
"""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path
import platform
import sys
import time
import warnings
from typing import Iterable, Mapping, Sequence

import numpy as np
import pandas as pd
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tsa.statespace.sarimax import SARIMAX

from contracts import (
    FIT_COLUMNS, FORECAST_KEY, append_fit_attempt, initialise_stage, stage_paths,
    validate_complete_forecast_vectors, write_stage_manifest,
)
from prerequisites import validate_prerequisite_manifest
from statistical import (
    TARGET, arima_last_innovation_from_state, load_bundle, load_hourly, metrics,
    save_bundle, select_fit_rows,
)


ROOT = Path(__file__).resolve().parents[1]
BASE_START = pd.Timestamp("2012-07-01T00:00:00")
VALIDATION_START = pd.Timestamp("2013-07-01T00:00:00")
TEST_START = pd.Timestamp("2013-09-01T00:00:00")
TEST_END = pd.Timestamp("2014-02-28T00:00:00")
EXOG7 = ["hour_sin", "hour_cos", "dow_sin", "dow_cos", "month_sin", "month_cos", "is_weekend"]
ARIMA_SPECS: dict[str, tuple[tuple[int, int, int], str]] = {
    "arima_default": ((0, 0, 0), "c"),
    "arima_100": ((1, 0, 0), "c"),
    "arima_101": ((1, 0, 1), "c"),
    "arima_110": ((1, 1, 0), "n"),
}
SARIMAX_SPECS: dict[str, tuple[list[str], tuple[int, int, int], tuple[int, int, int, int]]] = {
    "sarimax_default": (EXOG7, (0, 0, 0), (0, 0, 0, 0)),
    "sarimax_reference": (EXOG7, (1, 0, 0), (1, 0, 0, 24)),
    "sarimax_interaction": (EXOG7 + ["weekend_hour_sin", "weekend_hour_cos"], (1, 0, 0), (1, 0, 0, 24)),
    "sarimax_lag168": (EXOG7 + ["weekend_hour_sin", "weekend_hour_cos", "y_lag168"], (1, 0, 0), (1, 0, 0, 24)),
    "sarimax_seasonal_ma": (EXOG7 + ["weekend_hour_sin", "weekend_hour_cos", "y_lag168"], (1, 0, 0), (0, 0, 1, 24)),
}
COMPLEXITY = {
    "arima_default": 0, "arima_100": 1, "arima_101": 2, "arima_110": 1,
    "sarimax_default": 7, "sarimax_reference": 9, "sarimax_interaction": 11,
    "sarimax_lag168": 12, "sarimax_seasonal_ma": 12,
}


def enrich(frame: pd.DataFrame) -> pd.DataFrame:
    """Create issue-known deterministic features and a target-derived 168-hour lag."""
    data = frame.copy()
    data["hour_sin"] = np.sin(2 * np.pi * data.hour / 24)
    data["hour_cos"] = np.cos(2 * np.pi * data.hour / 24)
    data["dow_sin"] = np.sin(2 * np.pi * data.dayofweek / 7)
    data["dow_cos"] = np.cos(2 * np.pi * data.dayofweek / 7)
    data["month_sin"] = np.sin(2 * np.pi * data.month / 12)
    data["month_cos"] = np.cos(2 * np.pi * data.month / 12)
    data["is_weekend"] = data.is_weekend.astype(float)
    data["weekend_hour_sin"] = data.hour_sin * data.is_weekend.astype(float)
    data["weekend_hour_cos"] = data.hour_cos * data.is_weekend.astype(float)
    data["y_lag168"] = data[TARGET].shift(168)
    return data


def _load_origins(path: str | Path, *, phase: str, folds: Sequence[str] | None = None) -> pd.DataFrame:
    origins = pd.read_csv(path)
    required = {"origin", "phase", "fold_id", "eligible", "reason"}
    if missing := required.difference(origins.columns):
        raise ValueError(f"ORIG is missing columns: {sorted(missing)}")
    origins["origin"] = pd.to_datetime(origins.origin)
    mask = origins.phase.eq(phase) & origins.eligible.astype(str).str.lower().eq("true")
    if folds is not None:
        mask &= origins.fold_id.astype(str).isin(folds)
    result = origins.loc[mask].sort_values(["fold_id", "origin"]).reset_index(drop=True)
    if result.empty:
        raise ValueError(f"no eligible ORIG rows for phase={phase}")
    return result


def _stage_context(stage_root: str | Path):
    paths = stage_paths(ROOT, stage_root)
    initialise_stage(paths)
    return paths


def _stage_id(paths) -> str:
    return paths.root.name.replace("-", "_")


def _record(
    *, method: str, config: str, fit_id: str, phase: str, fold_id: str,
    start: pd.Timestamp, cutoff: pd.Timestamp, n_train: int, params: Mapping[str, object],
    warning_text: str, converged: bool, eligible: bool, elapsed: float, reason: str,
) -> dict[str, object]:
    return {
        "method_id": method, "config_id": config, "fit_id": fit_id, "phase": phase,
        "fold_id": fold_id, "train_start": pd.Timestamp(start).isoformat(),
        "train_end": (pd.Timestamp(cutoff) - pd.Timedelta(hours=1)).isoformat(),
        "n_train": int(n_train), "params": json.dumps(params, sort_keys=True, default=str),
        "warnings": warning_text, "converged": bool(converged), "eligible": bool(eligible),
        "elapsed_s": float(elapsed), "reason": reason,
    }


def _persist_attempt(paths, record: Mapping[str, object], rows: list[dict[str, object]]) -> None:
    """Append one immutable fit record and its complete staged PRED partition."""
    append_fit_attempt(paths.out_stat / "fits.csv", record)
    predictions_path = paths.out_stat / "predictions.parquet"
    existing = pd.read_parquet(predictions_path) if predictions_path.exists() else pd.DataFrame(columns=FORECAST_KEY + ["y_true", "y_pred", "role"])
    addition = pd.DataFrame(rows, columns=FORECAST_KEY + ["y_true", "y_pred", "role"])
    if existing.empty:
        merged = addition
    else:
        with warnings.catch_warnings():
            warnings.filterwarnings("ignore", category=FutureWarning, message="The behavior of DataFrame concatenation")
            merged = pd.concat([existing, addition], ignore_index=True)
    if not merged.empty:
        merged["origin"] = pd.to_datetime(merged.origin)
        merged["target_ts"] = pd.to_datetime(merged.target_ts)
        merged["h"] = merged.h.astype("int8")
        if merged.duplicated(FORECAST_KEY).any():
            raise RuntimeError("staged PRED duplicate forecast key")
        validate_complete_forecast_vectors(merged)
        merged = merged.sort_values(FORECAST_KEY).reset_index(drop=True)
        merged.to_parquet(predictions_path, index=False)
        metrics(merged).to_csv(paths.out_stat / "metrics.csv", index=False)


def _issue(fit, *, method: str, frame: pd.DataFrame, origins: Iterable[pd.Timestamp], exog: pd.DataFrame | None, config: str, fit_id: str, phase: str, fold_id: str, role: str) -> list[dict[str, object]]:
    """Issue 24-hour forecasts and append only revealed daily outcomes to state."""
    rows: list[dict[str, object]] = []
    for origin in pd.to_datetime(list(origins)):
        timestamps = pd.date_range(origin, periods=24, freq="h")
        future = None if exog is None else exog.loc[timestamps].copy()
        if future is not None:
            future.index = pd.DatetimeIndex(future.index, freq="h")
        values = np.asarray(
            fit.forecast(24) if method == "arima" else fit.get_forecast(24, exog=future).predicted_mean,
            dtype=float,
        )
        actual = frame.loc[timestamps, TARGET].to_numpy(float)
        if len(values) != 24 or not np.isfinite(values).all() or not np.isfinite(actual).all():
            raise RuntimeError("forecast issuance lacks complete finite 24-hour support")
        for h, (timestamp, truth, prediction) in enumerate(zip(timestamps, actual, values), 1):
            rows.append({
                "method_id": method, "config_id": config, "fit_id": fit_id, "phase": phase,
                "fold_id": fold_id, "origin": origin, "target_ts": timestamp, "h": h,
                "y_true": float(truth), "y_pred": float(prediction), "role": role,
            })
        # Retain the selected exogenous index resolution. Parquet-loaded meter
        # timestamps can be microseconds while ``date_range`` is nanoseconds;
        # SARIMAX requires the appended exog index to exactly extend its state.
        # This changes representation only: the same revealed 24 labels are
        # appended after issuance, with no refit or future information.
        observed_index = (
            pd.DatetimeIndex(future.index, freq="h")
            if future is not None else pd.DatetimeIndex(timestamps, freq="h")
        )
        observed = pd.Series(actual, index=observed_index, name=TARGET)
        if method == "arima":
            fit = fit.append(observed, refit=False)
        else:
            # Statsmodels preserves the model's existing datetime state when
            # the revealed endog/exog values are appended as aligned arrays.
            # Passing pandas indexes of mixed parquet/date_range resolutions
            # instead trips its strict index-equality guards despite identical
            # clock values. Arrays retain exactly these issued exog values and
            # the observed day, without refitting or altering parameters.
            fit = fit.append(observed.to_numpy(float), exog=future.to_numpy(float), refit=False)
    return rows


def _lag_design(frame: pd.DataFrame, train_index: pd.DatetimeIndex, columns: Sequence[str]) -> tuple[pd.DataFrame, dict[str, float]]:
    raw = frame.loc[train_index, list(columns)].astype(float).copy()
    preprocessing: dict[str, float] = {}
    if "y_lag168" in raw:
        mean = float(raw.y_lag168.mean())
        std = float(raw.y_lag168.std(ddof=0))
        if not np.isfinite(std) or std == 0:
            raise ValueError("non-finite or zero training-prefix y_lag168 standard deviation")
        raw["y_lag168"] = (raw.y_lag168 - mean) / std
        preprocessing = {"y_lag168_mean": mean, "y_lag168_std": std}
    if not np.isfinite(raw.to_numpy()).all():
        raise ValueError("non-finite selected SARIMAX exogenous row")
    if any(raw[column].nunique(dropna=False) <= 1 for column in raw):
        raise ValueError("constant selected SARIMAX exogenous column")
    rank = np.linalg.matrix_rank(np.column_stack([np.ones(len(raw)), raw.to_numpy()]))
    if rank != raw.shape[1] + 1:
        raise ValueError(f"collinear SARIMAX exogenous design: rank={rank}/{raw.shape[1] + 1}")
    raw.index = pd.DatetimeIndex(raw.index, freq="h")
    return raw, preprocessing


def _transformed_future(frame: pd.DataFrame, columns: Sequence[str], preprocessing: Mapping[str, float]) -> pd.DataFrame:
    """Prepare all candidate exog values; issuance validates only requested rows.

    The canonical history intentionally retains pre-training warm-up rows.  A
    target-derived lag is undefined at the very beginning of that history, but
    those rows are never issued as forecasts.  Rejecting the *entire* history
    here incorrectly blocks valid CV horizons. ``_issue`` slices each exact
    24-hour issued vector and the model rejects non-finite issued exog there.
    """
    result = frame.loc[:, list(columns)].astype(float).copy()
    if "y_lag168" in result:
        result["y_lag168"] = (result.y_lag168 - float(preprocessing["y_lag168_mean"])) / float(preprocessing["y_lag168_std"])
    result.index = pd.DatetimeIndex(result.index, freq="h")
    return result


def _gate(manifest: str | Path, required: Sequence[str], *, config_gates: Sequence[str] = (), allow_synthetic: bool = False):
    return validate_prerequisite_manifest(
        manifest, project_v2_root=ROOT, required_gates=required,
        require_locked_protocol=True, require_config_gates=config_gates,
        allow_synthetic=allow_synthetic,
    )


def run_arima_cv_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, origins_path: str | Path, folds: Sequence[str] = ("F1", "F2", "F3", "F4", "F5"), specs: Mapping[str, tuple[tuple[int, int, int], str]] = ARIMA_SPECS, allow_synthetic: bool = False) -> Path:
    """Run N2.cv ARIMA attempts only in a stage after authentic prerequisites."""
    gates = _gate(prerequisite_manifest, ("N1", "Y1", "Y6.keys", "A2.lock"), allow_synthetic=allow_synthetic)
    paths = _stage_context(stage_root)
    frame = enrich(load_hourly(data_path)).set_index("hour_start")
    origins = _load_origins(origins_path, phase="cv", folds=folds)
    run_id = _stage_id(paths)
    for fold_id, group in origins.groupby("fold_id", sort=True):
        cutoff = pd.Timestamp(group.origin.min())
        training = select_fit_rows(frame, cutoff, train_start=BASE_START)
        y = training[TARGET].astype(float).dropna()
        y.index = pd.DatetimeIndex(y.index, freq="h")
        for config, (order, trend) in specs.items():
            fit_id = f"{config}__cv_{fold_id}__{run_id}"
            started = time.perf_counter(); fit = None; warning_messages: list[str] = []; rows: list[dict[str, object]] = []
            try:
                with warnings.catch_warnings(record=True) as captured:
                    warnings.simplefilter("always")
                    fit = ARIMA(y, order=order, trend=trend).fit()
                    warning_messages = [str(item.message) for item in captured]
                converged = bool(getattr(fit, "mle_retvals", {}).get("converged", True))
                eligible = converged and np.isfinite(np.asarray(fit.params, dtype=float)).all() and float(fit.scale) > 0
                if not eligible:
                    reason = "non-convergent or non-finite/zero innovation variance"
                else:
                    rows = _issue(fit, method="arima", frame=frame, origins=group.origin, exog=None, config=config, fit_id=fit_id, phase="cv", fold_id=str(fold_id), role="default" if config == "arima_default" else "candidate")
                    reason = "completed"
            except Exception as exc:
                converged = False; eligible = False; reason = f"fit_error:{type(exc).__name__}:{exc}"
            record = _record(method="arima", config=config, fit_id=fit_id, phase="cv", fold_id=str(fold_id), start=BASE_START, cutoff=cutoff, n_train=len(y), params={"order": order, "trend": trend, "fitted_params": {} if fit is None else {str(k): float(v) for k, v in fit.params.items()}}, warning_text=json.dumps(warning_messages), converged=converged, eligible=eligible, elapsed=time.perf_counter() - started, reason=reason)
            _persist_attempt(paths, record, rows)
    write_stage_manifest(paths, "n2_cv.json", {"task": "N2.cv", "status": "staged_not_accepted", "gates": {key: value.evidence_reference for key, value in gates.items()}, "run_id": run_id})
    return paths.out_stat


def run_sarimax_cv_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, origins_path: str | Path, folds: Sequence[str] = ("F1", "F2", "F3", "F4", "F5"), specs: Mapping[str, tuple[list[str], tuple[int, int, int], tuple[int, int, int, int]]] = SARIMAX_SPECS, allow_synthetic: bool = False) -> Path:
    """Run N3.cv SARIMAX attempts in staging; weather is never a predictor."""
    gates = _gate(prerequisite_manifest, ("N1", "Y5", "Y6", "A3.features", "A2.lock"), config_gates=("A3.features",), allow_synthetic=allow_synthetic)
    approved = set(gates["A3.features"].approved_config_ids)
    disallowed = set(specs).difference(approved)
    if disallowed:
        raise ValueError(f"A3.features does not approve requested SARIMAX configs: {sorted(disallowed)}")
    paths = _stage_context(stage_root)
    frame = enrich(load_hourly(data_path)).set_index("hour_start")
    origins = _load_origins(origins_path, phase="cv", folds=folds)
    run_id = _stage_id(paths)
    for fold_id, group in origins.groupby("fold_id", sort=True):
        cutoff = pd.Timestamp(group.origin.min())
        training = select_fit_rows(frame, cutoff, train_start=BASE_START)
        y = training[TARGET].astype(float).dropna(); y.index = pd.DatetimeIndex(y.index, freq="h")
        for config, (columns, order, seasonal_order) in specs.items():
            fit_id = f"{config}__cv_{fold_id}__{run_id}"
            started = time.perf_counter(); fit = None; warning_messages: list[str] = []; rows: list[dict[str, object]] = []; preprocessing: dict[str, float] = {}
            try:
                design, preprocessing = _lag_design(training, y.index, columns)
                future = _transformed_future(frame, columns, preprocessing)
                with warnings.catch_warnings(record=True) as captured:
                    warnings.simplefilter("always")
                    fit = SARIMAX(y, exog=design, order=order, seasonal_order=seasonal_order, trend="c", enforce_stationarity=False, enforce_invertibility=False, concentrate_scale=True).fit(method="lbfgs", maxiter=200, disp=False, low_memory=True)
                    warning_messages = [str(item.message) for item in captured]
                converged = bool(fit.mle_retvals.get("converged", False))
                eligible = converged and np.isfinite(np.asarray(fit.params, dtype=float)).all() and float(fit.scale) > 0
                reason = "completed" if eligible else "non-convergent or non-finite/zero innovation variance"
                if eligible:
                    rows = _issue(fit, method="sarimax", frame=frame, origins=group.origin, exog=future, config=config, fit_id=fit_id, phase="cv", fold_id=str(fold_id), role="default" if config == "sarimax_default" else ("reference" if config == "sarimax_reference" else "candidate"))
            except Exception as exc:
                converged = False; eligible = False; reason = f"fit_error:{type(exc).__name__}:{exc}"
            diagnostics = {} if fit is None else {"residual_variance": float(np.var(np.asarray(fit.resid, dtype=float))), "residual_acf_lag_1": float(pd.Series(np.asarray(fit.resid, dtype=float)).autocorr(1))}
            record = _record(method="sarimax", config=config, fit_id=fit_id, phase="cv", fold_id=str(fold_id), start=BASE_START, cutoff=cutoff, n_train=len(y), params={"ordered_features": columns, "order": order, "seasonal_order": seasonal_order, "preprocessing": preprocessing, "diagnostics": diagnostics, "weather": "blocked: no historical as-issued provenance"}, warning_text=json.dumps(warning_messages), converged=converged, eligible=eligible, elapsed=time.perf_counter() - started, reason=reason)
            _persist_attempt(paths, record, rows)
        weather_id = f"sarimax_weather_blocked__cv_{fold_id}__{run_id}"
        _persist_attempt(paths, _record(method="sarimax", config="sarimax_weather_blocked", fit_id=weather_id, phase="cv", fold_id=str(fold_id), start=BASE_START, cutoff=cutoff, n_train=len(y), params={"weather": "blocked"}, warning_text="[]", converged=False, eligible=False, elapsed=0.0, reason="blocked: predictive weather provenance/vintage admission unavailable"), [])
    write_stage_manifest(paths, "n3_cv.json", {"task": "N3.cv", "status": "staged_not_accepted", "weather": "blocked", "gates": {key: value.evidence_reference for key, value in gates.items()}, "run_id": run_id})
    return paths.out_stat


def _metadata(method: str, config: str, fit_id: str, ordered_features: Sequence[str], preprocessing: Mapping[str, object]) -> dict[str, object]:
    import statsmodels
    pins = {"python": sys.version.split()[0], "platform": platform.platform(), "numpy": np.__version__, "pandas": pd.__version__, "statsmodels": statsmodels.__version__}
    return {
        "status": "staged_not_accepted", "method_id": method, "config_id": config, "fit_id": fit_id,
        "train_start": BASE_START.isoformat(), "train_end": "2013-08-31T23:00:00",
        "state_cutoff": "2013-08-31T23:00:00",
        "clock": "timezone-naive recorded meter clock; physical UTC mapping subject to weather review",
        "unit": "kWh per complete home-hour", "ordered_features": list(ordered_features),
        "bundle_members": ["fit.pkl", "metadata.json"], "environment": pins,
        "history_and_state": "serialized fixed-parameter filtered state before the staged test period",
        "preprocessing": dict(preprocessing), "missing_policy": "reject non-finite selected model inputs",
        "reload_command": "python v2/statistical/stage_pipeline.py cold-reload --stage-root <run>",
        "atol": 1e-6, "history_assets": [{"path": "v2/data/derived/energy_weather_hourly.parquet", "role": "canonical history"}],
        "fit_id_alias_resolution": "exact", "feature_dtypes": {column: "float64" for column in ordered_features},
        "transformed_order": list(ordered_features), "reference_values": {}, "dependency_pins": pins,
    }


def run_validation_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, origins_path: str | Path, allow_synthetic: bool = False) -> Path:
    """Run N6.val only for A4.cv-locked configs; it never performs selection."""
    gates = _gate(prerequisite_manifest, ("A4.cv", "N2.cv", "N3.cv", "Y6", "Y1"), config_gates=("A4.cv",), allow_synthetic=allow_synthetic)
    locked = gates["A4.cv"].approved_config_ids + gates["A4.cv"].controls
    if not locked:
        raise ValueError("A4.cv must lock at least one configuration/control")
    paths = _stage_context(stage_root)
    frame = enrich(load_hourly(data_path)).set_index("hour_start")
    origins = _load_origins(origins_path, phase="validation")
    cutoff = pd.Timestamp(origins.origin.min())
    training = select_fit_rows(frame, cutoff, train_start=BASE_START); y = training[TARGET].astype(float).dropna(); y.index = pd.DatetimeIndex(y.index, freq="h")
    run_id = _stage_id(paths)
    for config in locked:
        if config in ARIMA_SPECS:
            order, trend = ARIMA_SPECS[config]; method = "arima"; columns: list[str] = []; seasonal = None
        elif config in SARIMAX_SPECS:
            columns, order, seasonal = SARIMAX_SPECS[config]; method = "sarimax"; trend = "c"
        else:
            raise ValueError(f"A4.cv names unsupported configuration: {config}")
        fit_id = f"{config}__validation_none__{run_id}"; started = time.perf_counter(); fit = None; rows: list[dict[str, object]] = []; warning_messages: list[str] = []; preprocessing: dict[str, float] = {}
        try:
            with warnings.catch_warnings(record=True) as captured:
                warnings.simplefilter("always")
                if method == "arima":
                    fit = ARIMA(y, order=order, trend=trend).fit(); future = None
                else:
                    design, preprocessing = _lag_design(training, y.index, columns); future = _transformed_future(frame, columns, preprocessing)
                    fit = SARIMAX(y, exog=design, order=order, seasonal_order=seasonal, trend="c", enforce_stationarity=False, enforce_invertibility=False, concentrate_scale=True).fit(method="lbfgs", maxiter=200, disp=False, low_memory=True)
                warning_messages = [str(item.message) for item in captured]
            converged = bool(getattr(fit, "mle_retvals", {}).get("converged", True)); eligible = converged and np.isfinite(np.asarray(fit.params, dtype=float)).all() and float(fit.scale) > 0
            reason = "completed" if eligible else "non-convergent or non-finite/zero innovation variance"
            if eligible:
                rows = _issue(fit, method=method, frame=frame, origins=origins.origin, exog=future, config=config, fit_id=fit_id, phase="validation", fold_id="none", role="finalist" if config in gates["A4.cv"].approved_config_ids else "reference")
        except Exception as exc:
            converged = False; eligible = False; reason = f"fit_error:{type(exc).__name__}:{exc}"
        _persist_attempt(paths, _record(method=method, config=config, fit_id=fit_id, phase="validation", fold_id="none", start=BASE_START, cutoff=cutoff, n_train=len(y), params={"locked_by": "A4.cv", "ordered_features": columns, "preprocessing": preprocessing}, warning_text=json.dumps(warning_messages), converged=converged, eligible=eligible, elapsed=time.perf_counter() - started, reason=reason), rows)
    write_stage_manifest(paths, "n6_val.json", {"task": "N6.val", "status": "staged_not_accepted", "locked_configs": list(locked), "gates": {key: value.evidence_reference for key, value in gates.items()}})
    return paths.out_stat


def run_final_refit_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, origins_path: str | Path, allow_synthetic: bool = False) -> Path:
    """Run gated N6.fit refits and staged test issuance; never promote results."""
    gates = _gate(prerequisite_manifest, ("A4.freeze", "B6.select", "N6.val", "Y6", "Y1", "A2.lock"), config_gates=("B6.select",), allow_synthetic=allow_synthetic)
    chosen = list(gates["B6.select"].approved_config_ids)
    arima = [config for config in chosen if config in ARIMA_SPECS]
    sarimax = [config for config in chosen if config in SARIMAX_SPECS]
    if len(arima) != 1 or len(sarimax) != 1:
        raise ValueError("B6.select must name exactly one implemented ARIMA and one implemented SARIMAX finalist")
    paths = _stage_context(stage_root); frame = enrich(load_hourly(data_path)).set_index("hour_start")
    origins = _load_origins(origins_path, phase="test")
    if pd.Timestamp(origins.origin.min()) != TEST_START:
        raise ValueError("test ORIG does not begin at approved cutoff")
    training = select_fit_rows(frame, TEST_START, train_start=BASE_START); y = training[TARGET].astype(float).dropna(); y.index = pd.DatetimeIndex(y.index, freq="h")
    run_id = _stage_id(paths)
    for method, config in (("arima", arima[0]), ("sarimax", sarimax[0])):
        fit_id = f"final_{method}__{run_id}"; started = time.perf_counter(); fit = None; rows: list[dict[str, object]] = []; preprocessing: dict[str, float] = {}
        try:
            if method == "arima":
                order, trend = ARIMA_SPECS[config]; fit = ARIMA(y, order=order, trend=trend).fit(); columns: list[str] = []; future = None
            else:
                columns, order, seasonal = SARIMAX_SPECS[config]; design, preprocessing = _lag_design(training, y.index, columns); future = _transformed_future(frame, columns, preprocessing)
                fit = SARIMAX(y, exog=design, order=order, seasonal_order=seasonal, trend="c", enforce_stationarity=False, enforce_invertibility=False, concentrate_scale=True).fit(method="lbfgs", maxiter=200, disp=False, low_memory=True)
            converged = bool(getattr(fit, "mle_retvals", {}).get("converged", True)); eligible = converged and np.isfinite(np.asarray(fit.params, dtype=float)).all() and float(fit.scale) > 0
            reason = "completed" if eligible else "non-convergent or non-finite/zero innovation variance"
            if eligible:
                rows = _issue(fit, method=method, frame=frame, origins=origins.origin, exog=future, config=config, fit_id=fit_id, phase="test", fold_id="none", role="finalist")
                metadata = _metadata(method, config, fit_id, columns, preprocessing)
                model_dir = paths.models_arima if method == "arima" else paths.models_sarimax
                save_bundle(model_dir / "bundle.zip", fit, metadata)
                (model_dir / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        except Exception as exc:
            converged = False; eligible = False; reason = f"fit_error:{type(exc).__name__}:{exc}"; columns = []
        _persist_attempt(paths, _record(method=method, config=config, fit_id=fit_id, phase="test", fold_id="none", start=BASE_START, cutoff=TEST_START, n_train=len(y), params={"final_refit": True, "ordered_features": columns, "preprocessing": preprocessing}, warning_text="[]", converged=converged, eligible=eligible, elapsed=time.perf_counter() - started, reason=reason), rows)
    write_stage_manifest(paths, "n6_fit.json", {"task": "N6.fit", "status": "staged_not_accepted", "selected_configs": chosen, "gates": {key: value.evidence_reference for key, value in gates.items()}})
    return paths.out_stat


def _global_xai(local: pd.DataFrame) -> pd.DataFrame:
    """Aggregate valid staged local explanations into the 14-column statG shape."""
    data = local.copy(); data["day_type"] = np.where(pd.to_datetime(data.target_ts).dt.dayofweek < 5, "weekday", "weekend")
    rows: list[list[object]] = []
    keys = ["method_id", "config_id", "fit_id", "phase", "fold_id", "group"]
    for hourly, grouped in ((True, data.assign(h_or_all=data.h.astype(str))), (False, data.assign(h_or_all="all"))):
        columns = keys + (["day_type", "h_or_all"] if hourly else ["day_type"])
        for values, group in grouped.groupby(columns):
            if not isinstance(values, tuple): values = (values,)
            fixed = dict(zip(columns, values))
            reference = "zero final innovation" if fixed["method_id"] == "arima" else "training transformed-exog mean"
            rows.append([fixed["method_id"], fixed["config_id"], fixed["fit_id"], fixed["phase"], fixed["fold_id"], fixed["group"], "mean_abs_contribution", float(group.contribution.abs().mean()), "kWh per complete home-hour", int(group[["origin", "target_ts", "h"]].drop_duplicates().shape[0]), fixed.get("h_or_all", "all"), fixed["day_type"], reference, "mean absolute local contribution"])
    for values, group in data.groupby(keys):
        fixed = dict(zip(keys, values)); reference = "zero final innovation" if fixed["method_id"] == "arima" else "training transformed-exog mean"
        rows.append([fixed["method_id"], fixed["config_id"], fixed["fit_id"], fixed["phase"], fixed["fold_id"], fixed["group"], "mean_abs_contribution", float(group.contribution.abs().mean()), "kWh per complete home-hour", int(group[["origin", "target_ts", "h"]].drop_duplicates().shape[0]), "all", "all", reference, "mean absolute local contribution"])
    return pd.DataFrame(rows, columns=["method_id", "config_id", "fit_id", "phase", "fold_id", "group", "stat", "value", "unit", "n_forecasts", "h_or_all", "day_type", "reference", "interpretation"])


def run_development_xai_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, origin: str | pd.Timestamp, arima_config: str, sarimax_config: str, allow_synthetic: bool = False) -> Path:
    """Build N5.dev F1 XAI from compliant staged CV fits, never final bundles."""
    _gate(prerequisite_manifest, ("N2.cv", "N3.cv", "Y6"), allow_synthetic=allow_synthetic)
    if arima_config not in ARIMA_SPECS or sarimax_config not in SARIMAX_SPECS:
        raise ValueError("development XAI configuration is not an approved implemented candidate")
    paths = _stage_context(stage_root); predictions = pd.read_parquet(paths.out_stat / "predictions.parquet")
    origin = pd.Timestamp(origin); frame = enrich(load_hourly(data_path)).set_index("hour_start")
    f1 = predictions[(predictions.phase == "cv") & (predictions.fold_id.astype(str) == "F1")]
    f1_origins = sorted(pd.to_datetime(f1.origin.unique()))
    if origin not in f1_origins:
        raise ValueError("requested N5.dev origin is not a staged F1 issuance")
    cutoff = f1_origins[0]; training = select_fit_rows(frame, cutoff, train_start=BASE_START); y = training[TARGET].astype(float).dropna(); y.index = pd.DatetimeIndex(y.index, freq="h")
    ar_order, ar_trend = ARIMA_SPECS[arima_config]; a_state = ARIMA(y, order=ar_order, trend=ar_trend).fit()
    columns, sar_order, seasonal = SARIMAX_SPECS[sarimax_config]; design, preprocessing = _lag_design(training, y.index, columns); transformed = _transformed_future(frame, columns, preprocessing); s_state = SARIMAX(y, exog=design, order=sar_order, seasonal_order=seasonal, trend="c", enforce_stationarity=False, enforce_invertibility=False, concentrate_scale=True).fit(method="lbfgs", maxiter=200, disp=False, low_memory=True)
    for issued_origin in f1_origins:
        if issued_origin >= origin: break
        timestamps = pd.date_range(issued_origin, periods=24, freq="h"); actual = frame.loc[timestamps, TARGET].to_numpy(float); observed = pd.Series(actual, index=pd.DatetimeIndex(timestamps, freq="h"), name=TARGET); future = transformed.loc[timestamps]
        a_state = a_state.append(observed, refit=False); s_state = s_state.append(observed, exog=future, refit=False)
    timestamps = pd.date_range(origin, periods=24, freq="h"); future = transformed.loc[timestamps]; issued_a = np.asarray(a_state.forecast(24), float); issued_s = np.asarray(s_state.get_forecast(24, exog=future).predicted_mean, float)
    a_published = f1[(f1.method_id == "arima") & (f1.config_id == arima_config) & (f1.origin == origin)].sort_values("h")
    s_published = f1[(f1.method_id == "sarimax") & (f1.config_id == sarimax_config) & (f1.origin == origin)].sort_values("h")
    if len(a_published) != 24 or len(s_published) != 24 or not np.allclose(a_published.y_pred, issued_a, atol=1e-6, rtol=0) or not np.allclose(s_published.y_pred, issued_s, atol=1e-6, rtol=0):
        raise RuntimeError("development issuing state does not reproduce staged F1 PRED")
    local_rows: list[dict[str, object]] = []
    explained = arima_last_innovation_from_state(a_state, frame.reset_index(), origin, train_start=BASE_START)
    arima_fit_id = str(a_published.fit_id.iloc[0]); sarimax_fit_id = str(s_published.fit_id.iloc[0]); reference = _transformed_future(training, columns, preprocessing).mean()
    for item in explained.itertuples(index=False):
        local_rows.append({"method_id": "arima", "config_id": arima_config, "fit_id": arima_fit_id, "phase": "cv", "fold_id": "F1", "origin": origin, "target_ts": item.target_ts, "h": int(item.h), "explanation_method": "last_innovation", "component": "state", "group": "state", "base": float(item.base), "contribution": float(item.contribution), "point": float(item.point), "source_ts": item.source_ts, "source_utc": None, "reference": item.reference})
    for horizon, timestamp in enumerate(timestamps, 1):
        terms = {column: float(s_state.params[column]) * (float(future.iloc[horizon - 1][column]) - float(reference[column])) for column in columns}; base = float(issued_s[horizon - 1] - sum(terms.values()))
        for component, contribution in terms.items():
            group = "lag" if component == "y_lag168" else ("interaction" if component.startswith("weekend_") else "calendar")
            local_rows.append({"method_id": "sarimax", "config_id": sarimax_config, "fit_id": sarimax_fit_id, "phase": "cv", "fold_id": "F1", "origin": origin, "target_ts": timestamp, "h": horizon, "explanation_method": "reference_exog", "component": component, "group": group, "base": base, "contribution": contribution, "point": float(issued_s[horizon - 1]), "source_ts": None, "source_utc": None, "reference": "training transformed-exog mean"})
    local = pd.DataFrame(local_rows); residual = local.groupby(FORECAST_KEY).apply(lambda group: abs(float(group.base.iloc[0] + group.contribution.sum() - group.point.iloc[0])), include_groups=False)
    if float(residual.max()) > 1e-6: raise RuntimeError("development local XAI reconciliation failed")
    local.to_parquet(paths.out_stat / "local_xai.parquet", index=False); _global_xai(local).to_csv(paths.out_stat / "global_xai.csv", index=False)
    write_stage_manifest(paths, "n5_dev.json", {"task": "N5.dev", "status": "staged_not_accepted", "origin": origin.isoformat(), "max_xai_abs": float(residual.max())})
    return paths.out_stat / "local_xai.parquet"


def run_final_xai_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, allow_synthetic: bool = False) -> Path:
    """Build N5.final local/global XAI strictly from staged final bundles/PRED."""
    _gate(prerequisite_manifest, ("N6.fit", "N5.dev", "Y6"), allow_synthetic=allow_synthetic)
    paths = _stage_context(stage_root); predictions = pd.read_parquet(paths.out_stat / "predictions.parquet")
    frame = enrich(load_hourly(data_path)).set_index("hour_start")
    local_rows: list[dict[str, object]] = []
    arima, arima_meta = load_bundle(paths.models_arima / "bundle.zip")
    sarimax, sarimax_meta = load_bundle(paths.models_sarimax / "bundle.zip")
    columns = list(sarimax_meta["ordered_features"]); prep = sarimax_meta.get("preprocessing", {})
    transformed = _transformed_future(frame, columns, prep) if columns else pd.DataFrame(index=frame.index)
    training = select_fit_rows(frame, TEST_START, train_start=BASE_START)
    reference = _transformed_future(training, columns, prep).mean() if columns else pd.Series(dtype=float)
    state_a, state_s = arima, sarimax
    origins = sorted(pd.to_datetime(predictions.loc[predictions.phase.eq("test"), "origin"].unique()))
    for origin in origins:
        timestamps = pd.date_range(origin, periods=24, freq="h"); future = transformed.loc[timestamps].copy(); future.index = pd.DatetimeIndex(future.index, freq="h")
        issued_a = np.asarray(state_a.forecast(24), float)
        issued_s = np.asarray(state_s.get_forecast(24, exog=future).predicted_mean, float)
        for method, meta, issued in (("arima", arima_meta, issued_a), ("sarimax", sarimax_meta, issued_s)):
            published = predictions[(predictions.method_id == method) & (predictions.phase == "test") & (predictions.origin == origin)].sort_values("h")
            if len(published) != 24 or not np.allclose(published.y_pred, issued, atol=1e-6, rtol=0):
                raise RuntimeError(f"staged {method} issued point does not match staged PRED at {origin}")
        explained = arima_last_innovation_from_state(state_a, frame.reset_index(), origin, train_start=arima_meta["train_start"])
        for item in explained.itertuples(index=False):
            local_rows.append({"method_id": "arima", "config_id": arima_meta["config_id"], "fit_id": arima_meta["fit_id"], "phase": "test", "fold_id": "none", "origin": origin, "target_ts": item.target_ts, "h": int(item.h), "explanation_method": "last_innovation", "component": "state", "group": "state", "base": float(item.base), "contribution": float(item.contribution), "point": float(item.point), "source_ts": item.source_ts, "source_utc": None, "reference": item.reference})
        for horizon, timestamp in enumerate(timestamps, 1):
            terms = {column: float(state_s.params[column]) * (float(future.iloc[horizon - 1][column]) - float(reference[column])) for column in columns}
            base = float(issued_s[horizon - 1] - sum(terms.values()))
            for component, contribution in terms.items():
                group = "lag" if component == "y_lag168" else ("interaction" if component.startswith("weekend_") else "calendar")
                local_rows.append({"method_id": "sarimax", "config_id": sarimax_meta["config_id"], "fit_id": sarimax_meta["fit_id"], "phase": "test", "fold_id": "none", "origin": origin, "target_ts": timestamp, "h": horizon, "explanation_method": "reference_exog", "component": component, "group": group, "base": base, "contribution": contribution, "point": float(issued_s[horizon - 1]), "source_ts": None, "source_utc": None, "reference": "training transformed-exog mean"})
        actual = frame.loc[timestamps, TARGET].to_numpy(float); observed = pd.Series(actual, index=pd.DatetimeIndex(timestamps, freq="h"), name=TARGET)
        state_a = state_a.append(observed, refit=False); state_s = state_s.append(observed, exog=future, refit=False)
    local = pd.DataFrame(local_rows)
    grouped = local.groupby(FORECAST_KEY, dropna=False)
    residual = grouped.apply(lambda group: abs(float(group.base.iloc[0] + group.contribution.sum() - group.point.iloc[0])), include_groups=False)
    if float(residual.max()) > 1e-6:
        raise RuntimeError("staged local XAI additive reconciliation failed")
    local.to_parquet(paths.out_stat / "local_xai.parquet", index=False)
    _global_xai(local).to_csv(paths.out_stat / "global_xai.csv", index=False)
    write_stage_manifest(paths, "n5_final.json", {"task": "N5.final", "status": "staged_not_accepted", "max_xai_abs": float(residual.max()), "rows": int(len(local))})
    return paths.out_stat / "local_xai.parquet"


def _advance_loaded_state(state, method: str, frame: pd.DataFrame, origin: pd.Timestamp, transformed: pd.DataFrame | None):
    history = pd.date_range(TEST_START, origin, freq="h", inclusive="left") if origin > TEST_START else pd.DatetimeIndex([])
    if not len(history): return state
    observed = pd.Series(frame.loc[history, TARGET].to_numpy(float), index=pd.DatetimeIndex(history, freq="h"), name=TARGET)
    return state.append(observed, refit=False) if method == "arima" else state.append(observed, exog=transformed.loc[history], refit=False)


def run_cold_reload_stage(*, stage_root: str | Path, prerequisite_manifest: str | Path, data_path: str | Path, allow_synthetic: bool = False) -> Path:
    """Run N6.verify fresh-load point/XAI parity only from staged artifacts."""
    _gate(prerequisite_manifest, ("N6.fit", "N5.final", "Y1", "Y6"), allow_synthetic=allow_synthetic)
    paths = _stage_context(stage_root); frame = enrich(load_hourly(data_path)).set_index("hour_start")
    predictions = pd.read_parquet(paths.out_stat / "predictions.parquet"); local = pd.read_parquet(paths.out_stat / "local_xai.parquet")
    report: list[dict[str, object]] = []
    available = sorted(pd.to_datetime(predictions.loc[predictions.phase.eq("test"), "origin"].unique()))
    if len(available) < 3:
        raise RuntimeError("cold reload requires at least three staged test origins")
    candidates = [available[0], available[len(available) // 2], available[-1]]
    for method, directory in (("arima", paths.models_arima), ("sarimax", paths.models_sarimax)):
        state, meta = load_bundle(directory / "bundle.zip"); columns = list(meta["ordered_features"]); transformed = _transformed_future(frame, columns, meta.get("preprocessing", {})) if columns else None
        reference = _transformed_future(select_fit_rows(frame, TEST_START, train_start=BASE_START), columns, meta.get("preprocessing", {})).mean() if columns else pd.Series(dtype=float)
        for origin in candidates:
            replay = _advance_loaded_state(state, method, frame, origin, transformed); timestamps = pd.date_range(origin, periods=24, freq="h")
            future = None if transformed is None else transformed.loc[timestamps]
            point = np.asarray(replay.forecast(24) if method == "arima" else replay.get_forecast(24, exog=future).predicted_mean, float)
            published = predictions[(predictions.method_id == method) & (predictions.phase == "test") & (predictions.origin == origin)].sort_values("h").y_pred.to_numpy(float)
            difference = float(np.max(np.abs(point - published)))
            stored = local[(local.method_id == method) & (local.phase == "test") & (local.origin == origin)][FORECAST_KEY + ["component", "base", "contribution", "point"]]
            if method == "arima":
                fresh = arima_last_innovation_from_state(replay, frame.reset_index(), origin, train_start=meta["train_start"])
                fresh_rows = pd.DataFrame({"method_id": method, "config_id": meta["config_id"], "fit_id": meta["fit_id"], "phase": "test", "fold_id": "none", "origin": origin, "target_ts": fresh.target_ts, "h": fresh.h, "component": "state", "base": fresh.base, "contribution": fresh.contribution, "point": fresh.point})
            else:
                fresh_rows = []
                for horizon, timestamp in enumerate(timestamps, 1):
                    terms = {column: float(replay.params[column]) * (float(future.iloc[horizon - 1][column]) - float(reference[column])) for column in columns}
                    base = float(point[horizon - 1] - sum(terms.values()))
                    fresh_rows.extend({"method_id": method, "config_id": meta["config_id"], "fit_id": meta["fit_id"], "phase": "test", "fold_id": "none", "origin": origin, "target_ts": timestamp, "h": horizon, "component": component, "base": base, "contribution": contribution, "point": float(point[horizon - 1])} for component, contribution in terms.items())
                fresh_rows = pd.DataFrame(fresh_rows)
            joined = fresh_rows.merge(stored, on=FORECAST_KEY + ["component"], suffixes=("_fresh", "_stored"), validate="one_to_one")
            if len(joined) != len(fresh_rows): raise RuntimeError(f"cold reload XAI key mismatch for {method} at {origin}")
            xai_difference = float(max(np.max(np.abs(joined[f"{field}_fresh"] - joined[f"{field}_stored"])) for field in ("base", "contribution", "point")))
            if difference > 1e-6 or xai_difference > 1e-6:
                raise RuntimeError(f"cold reload parity failed for {method} at {origin}")
            report.append({"method_id": method, "origin": origin.isoformat(), "n": 24, "max_prediction_abs": difference, "max_xai_abs": xai_difference, "fit_called": False})
    paths.out_stat.joinpath("cold_reload.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    write_stage_manifest(paths, "n6_verify.json", {"task": "N6.verify", "status": "staged_not_accepted", "checks": report})
    return paths.out_stat / "cold_reload.json"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("arima-cv", "sarimax-cv", "validation", "final-refit", "dev-xai", "final-xai", "cold-reload"):
        command = sub.add_parser(name); command.add_argument("--stage-root", required=True); command.add_argument("--prerequisite-manifest", required=True); command.add_argument("--data", required=True); command.add_argument("--origins")
        if name == "dev-xai":
            command.add_argument("--origin", required=True); command.add_argument("--arima-config", required=True); command.add_argument("--sarimax-config", required=True)
    args = parser.parse_args()
    common = {"stage_root": args.stage_root, "prerequisite_manifest": args.prerequisite_manifest, "data_path": args.data}
    if args.command == "arima-cv": destination = run_arima_cv_stage(origins_path=args.origins, **common)
    elif args.command == "sarimax-cv": destination = run_sarimax_cv_stage(origins_path=args.origins, **common)
    elif args.command == "validation": destination = run_validation_stage(origins_path=args.origins, **common)
    elif args.command == "final-refit": destination = run_final_refit_stage(origins_path=args.origins, **common)
    elif args.command == "dev-xai": destination = run_development_xai_stage(origin=args.origin, arima_config=args.arima_config, sarimax_config=args.sarimax_config, **common)
    elif args.command == "final-xai": destination = run_final_xai_stage(**common)
    else: destination = run_cold_reload_stage(**common)
    print(json.dumps({"path": str(destination), "status": "staged_not_accepted"}))


if __name__ == "__main__":
    main()
