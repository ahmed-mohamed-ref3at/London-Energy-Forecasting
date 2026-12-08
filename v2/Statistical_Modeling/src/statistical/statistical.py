"""Independent ARIMA/SARIMAX and benchmark implementation for Hindcast London.

The module is deliberately library-first: every forecast is keyed by the V2
origin/horizon contract, fit operations are explicit, and bundles can be loaded
without fitting.  Weather columns are never used unless the caller explicitly
passes an admitted, provenance-checked list.
"""
from __future__ import annotations

import json, pickle, platform, sys, zipfile
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Iterable, Sequence

import numpy as np
import pandas as pd

from contracts import TRAIN_START, select_fit_rows, validate_complete_forecast_vectors

TARGET = "avg_kwh_per_complete_home"
KEY = ["method_id", "config_id", "fit_id", "phase", "fold_id", "origin", "target_ts", "h"]
BENCHMARKS = ("yesterday", "weekly", "four_week")


def load_hourly(path: str | Path) -> pd.DataFrame:
    df = pd.read_parquet(path).copy()
    df["hour_start"] = pd.to_datetime(df["hour_start"])
    df = df.sort_values("hour_start").reset_index(drop=True)
    if not df["hour_start"].is_unique:
        raise ValueError("hourly source contains duplicate timestamps")
    delta = df["hour_start"].diff().dropna()
    if not (delta == pd.Timedelta(hours=1)).all():
        raise ValueError("hourly source contains a gap or non-hourly interval")
    if (df["energy_kwh_observed"] < 0).any() or (df["homes_complete"] > df["homes_reporting"]).any():
        raise ValueError("source eligibility checks failed")
    expected = df["energy_kwh_complete_homes"] / df["homes_complete"].replace(0, np.nan)
    if not np.allclose(expected.fillna(np.nan), df[TARGET].fillna(np.nan), equal_nan=True, atol=1e-10):
        raise ValueError("target denominator does not match source definition")
    return df


def _target_series(df: pd.DataFrame) -> pd.Series:
    return df.set_index("hour_start")[TARGET].astype(float)


def _origins(df: pd.DataFrame, start: str | pd.Timestamp, end: str | pd.Timestamp) -> pd.DatetimeIndex:
    start, end = pd.Timestamp(start), pd.Timestamp(end)
    y = _target_series(df)
    out = []
    for o in pd.date_range(start, end, freq="D", inclusive="left"):
        ix = pd.date_range(o, o + pd.Timedelta(hours=23), freq="h")
        need = [o - pd.Timedelta(hours=24 * j) + pd.Timedelta(hours=h) for j in (1, 7, 14, 28) for h in range(24)]
        if ix.isin(y.index).all() and y.loc[ix].notna().all() and y.index.isin(need).sum() >= 0:
            out.append(o)
    return pd.DatetimeIndex(out)


def benchmark_predictions(df: pd.DataFrame, origins: Iterable[pd.Timestamp], phase: str, fold_id: str = "none") -> pd.DataFrame:
    """Issue the three exact deterministic benchmark rules for supplied ORIG rows.

    Four-week forecasts are deliberately unavailable when *any* of their four
    predecessors is unavailable; a partial average is not a valid benchmark.
    """
    y = _target_series(df)
    rows = []
    for origin in pd.to_datetime(list(origins)):
        for h in range(1, 25):
            ts = origin + pd.Timedelta(hours=h - 1)
            four_history = [y.get(ts - pd.Timedelta(hours=168 * j), np.nan) for j in range(1, 5)]
            vals = {
                "yesterday": y.get(ts - pd.Timedelta(hours=24), np.nan),
                "weekly": y.get(ts - pd.Timedelta(hours=168), np.nan),
                "four_week": float(np.mean(four_history)) if np.isfinite(four_history).all() else np.nan,
            }
            truth = y.get(ts, np.nan)
            for method, pred in vals.items():
                rows.append({"method_id": method, "config_id": "rule_v1", "fit_id": "no_fit",
                             "phase": phase, "fold_id": fold_id, "origin": origin, "target_ts": ts,
                             "h": h, "y_true": truth, "y_pred": pred, "role": "benchmark"})
    return pd.DataFrame(rows, columns=[*KEY, "y_true", "y_pred", "role"])


def metrics(pred: pd.DataFrame) -> pd.DataFrame:
    """Compute the exact 11-column statM schema on complete scored vectors.

    Skill is intentionally excluded: the approved contract places Skill in
    Bishoy's comparison/SCO evidence, where the named reference and common
    support can be recorded without altering statM's schema.
    """
    validate_complete_forecast_vectors(pred)
    rows = []
    for (method, config, phase, fold, role), g in pred.groupby(["method_id", "config_id", "phase", "fold_id", "role"], dropna=False):
        e = g.y_pred.to_numpy() - g.y_true.to_numpy()
        sst = float(((g.y_true - g.y_true.mean()) ** 2).sum())
        rows.append({"method_id": method, "config_id": config, "phase": phase, "fold_id": fold, "role": role,
                     "n_origins": int(g.origin.nunique()), "n_hours": int(len(g)),
                     "mae": float(np.mean(np.abs(e))) if len(e) else np.nan,
                     "rmse": float(np.sqrt(np.mean(e**2))) if len(e) else np.nan,
                     "bias": float(np.mean(e)) if len(e) else np.nan,
                     "r2": (1 - float((e**2).sum()) / sst) if sst > 0 else np.nan})
    return pd.DataFrame(rows)


def _fit_model(model_id: str, y: pd.Series, exog: pd.DataFrame | None = None, order=(1, 0, 0), seasonal_order=(0, 0, 0, 0)):
    if model_id == "arima":
        from statsmodels.tsa.arima.model import ARIMA
        return ARIMA(y, order=order, trend="c").fit()
    from statsmodels.tsa.statespace.sarimax import SARIMAX
    return SARIMAX(y, exog=exog, order=order, seasonal_order=seasonal_order, trend="c",
                   enforce_stationarity=False, enforce_invertibility=False,
                   concentrate_scale=True).fit(method="lbfgs", disp=False)


def forecast_model(
    model_id: str,
    history: pd.DataFrame,
    origin: pd.Timestamp,
    *,
    order=(1, 0, 0),
    seasonal_order=(1, 0, 0, 24),
    exog_columns: Sequence[str] = (),
    train_start: str | pd.Timestamp = TRAIN_START,
):
    """Fit on approved labels before origin and issue exactly 24 points.

    The full input may retain earlier rows for separately documented lag
    construction, but model labels are always selected through the protocol
    lower bound.
    """
    h = select_fit_rows(history, origin, train_start=train_start)
    y = h.set_index("hour_start")[TARGET].astype(float).dropna()
    y.index = pd.DatetimeIndex(y.index, freq="h", name="hour_start")
    if model_id == "arima":
        fit = _fit_model("arima", y, order=order)
        pred = fit.forecast(24)
    else:
        cols = list(exog_columns)
        if not cols: raise ValueError("SARIMAX requires an explicit exog whitelist")
        train = h.set_index("hour_start").loc[y.index, cols].astype(float)
        future_ix = pd.date_range(origin, periods=24, freq="h")
        future = history.set_index("hour_start").reindex(future_ix)[cols].astype(float)
        if train.isna().any().any() or future.isna().any().any(): raise ValueError("non-finite SARIMAX exog")
        fit = _fit_model("sarimax", y, train, order=order, seasonal_order=seasonal_order)
        pred = fit.get_forecast(24, exog=future).predicted_mean
    out = pd.DataFrame({"target_ts": pd.date_range(origin, periods=24, freq="h"), "y_pred": np.asarray(pred, float)})
    return fit, out


def save_bundle(path: str | Path, fit, metadata: dict):
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    payload = pickle.dumps(fit, protocol=5)
    metadata = dict(metadata)
    metadata.setdefault("environment", {"python": sys.version, "platform": platform.platform()})
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("fit.pkl", payload); z.writestr("metadata.json", json.dumps(metadata, indent=2, default=str))


def load_bundle(path: str | Path):
    with zipfile.ZipFile(path) as z:
        fit = pickle.loads(z.read("fit.pkl")); meta = json.loads(z.read("metadata.json"))
    return fit, meta


def linear_xai(fit, pred: float, *, exog: dict[str, float] | None = None, reference: dict[str, float] | None = None):
    """Return additive reference-exog terms for a fixed linear SARIMAX design."""
    exog, reference = exog or {}, reference or {}
    params = getattr(fit, "params", pd.Series(dtype=float))
    terms = []
    for k, x in exog.items():
        if k in params.index:
            c = float(params[k]) * (float(x) - float(reference.get(k, 0.0)))
            terms.append((k, c))
    total = sum(v for _, v in terms)
    return {"base": float(pred - total), "terms": terms, "point": float(pred)}


def arima_innovation_xai(history: pd.DataFrame, origin: pd.Timestamp, *, order=(1, 0, 0)) -> pd.DataFrame:
    """Issue a reproducible last-innovation counterfactual for one origin.

    The fit stops before ``origin``. The last observed hour is forecast from the
    prefix, then the prefix is extended once with the actual and once with the
    conditional mean. No future observation or refit is used in either branch.
    """
    h = select_fit_rows(history, origin).sort_values("hour_start")
    y = h.set_index("hour_start")[TARGET].astype(float).dropna()
    if len(y) < 20: raise ValueError("insufficient history for innovation explanation")
    prefix, last = y.iloc[:-1], float(y.iloc[-1])
    fit = _fit_model("arima", prefix, order=order)
    expected = float(np.asarray(fit.forecast(1))[0])
    actual_branch = fit.append([last], refit=False).forecast(24).to_numpy(float)
    neutral_branch = fit.append([expected], refit=False).forecast(24).to_numpy(float)
    ts = pd.date_range(origin, periods=24, freq="h")
    return pd.DataFrame({"target_ts": ts, "h": np.arange(1, 25), "base": neutral_branch,
                         "contribution": actual_branch - neutral_branch, "y_pred": actual_branch,
                         "last_observed": last, "last_expected": expected})


def arima_last_innovation_from_state(
    state,
    history: pd.DataFrame,
    origin: pd.Timestamp,
    *,
    train_start: str | pd.Timestamp = TRAIN_START,
    atol: float = 1e-6,
) -> pd.DataFrame:
    """Explain a persisted ARIMA forecast from its exact pre-last-update state.

    ``state`` is the loaded issuing state at ``origin``.  The predecessor state
    is reconstructed with fixed serialized parameters using ``apply``—never
    ``fit``—and is then updated once with either the actual final observation
    or its one-step conditional expectation.  The actual branch is required to
    reproduce the published issuing state before a contribution is emitted.
    """
    observed = select_fit_rows(history, origin, train_start=train_start).sort_values("hour_start")
    y = observed.set_index("hour_start")[TARGET].astype(float).dropna()
    if len(y) < 2:
        raise ValueError("insufficient approved history for last-innovation explanation")
    prefix, last = y.iloc[:-1], float(y.iloc[-1])
    prefix.index = pd.DatetimeIndex(prefix.index, freq="h", name="hour_start")
    pre_state = state.apply(prefix, refit=False)
    expected = float(np.asarray(pre_state.forecast(1))[0])
    actual_path = np.asarray(pre_state.append([last], refit=False).forecast(24), dtype=float)
    neutral_path = np.asarray(pre_state.append([expected], refit=False).forecast(24), dtype=float)
    issued = np.asarray(state.forecast(24), dtype=float)
    if not np.allclose(actual_path, issued, atol=atol, rtol=0):
        discrepancy = float(np.max(np.abs(actual_path - issued)))
        raise RuntimeError(f"ARIMA actual-update branch does not reproduce issued forecast: {discrepancy}")
    target_ts = pd.date_range(origin, periods=24, freq="h")
    return pd.DataFrame({
        "target_ts": target_ts,
        "h": np.arange(1, 25, dtype="int8"),
        "base": neutral_path,
        "contribution": actual_path - neutral_path,
        "point": issued,
        "source_ts": y.index[-1],
        "reference": "zero final innovation",
    })


def write_metadata(path: str | Path, **kwargs):
    Path(path).write_text(json.dumps(kwargs, indent=2, default=str), encoding="utf-8")

