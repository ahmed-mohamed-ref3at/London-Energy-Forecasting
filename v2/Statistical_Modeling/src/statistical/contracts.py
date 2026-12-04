"""Protocol-safe utilities shared by Noura's statistical workstream.

These helpers deliberately contain no model fitting and no implicit final-output
writes.  They make the approved temporal, selection, lineage, and staging
contracts executable before a gated empirical run is allowed to start.
"""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json
import os
from pathlib import Path
import pickle
import uuid
import zipfile
from typing import Iterable, Mapping, Sequence

import numpy as np
import pandas as pd


TRAIN_START = pd.Timestamp("2012-07-01T00:00:00")
FIT_COLUMNS = [
    "method_id", "config_id", "fit_id", "phase", "fold_id", "train_start",
    "train_end", "n_train", "params", "warnings", "converged", "eligible",
    "elapsed_s", "reason",
]
FORECAST_KEY = [
    "method_id", "config_id", "fit_id", "phase", "fold_id", "origin",
    "target_ts", "h",
]
FIT_LINEAGE_KEY = ["method_id", "config_id", "fit_id", "phase", "fold_id"]


def select_fit_rows(
    frame: pd.DataFrame,
    fit_cutoff: str | pd.Timestamp,
    *,
    train_start: str | pd.Timestamp = TRAIN_START,
    timestamp_column: str = "hour_start",
) -> pd.DataFrame:
    """Return only model-label rows in the approved half-open fit interval.

    Pre-``train_start`` values may be read independently to construct a
    documented lag or state warm-up, but they must never appear in this return
    value or contribute to a fitted target vector.
    """
    if timestamp_column in frame.columns:
        index = pd.to_datetime(frame[timestamp_column])
    else:
        index = pd.to_datetime(frame.index)
    start, cutoff = pd.Timestamp(train_start), pd.Timestamp(fit_cutoff)
    if cutoff <= start:
        raise ValueError("fit_cutoff must be after approved train_start")
    result = frame.loc[(index >= start) & (index < cutoff)].copy()
    if result.empty:
        raise ValueError("approved fit window contains no rows")
    return result


def fit_target(
    frame: pd.DataFrame,
    fit_cutoff: str | pd.Timestamp,
    target: str,
    *,
    train_start: str | pd.Timestamp = TRAIN_START,
    timestamp_column: str = "hour_start",
) -> pd.Series:
    """Return finite fit labels, retaining the approved time window invariant."""
    rows = select_fit_rows(
        frame, fit_cutoff, train_start=train_start, timestamp_column=timestamp_column
    )
    if timestamp_column in rows.columns:
        values = rows.set_index(timestamp_column)[target]
    else:
        values = rows[target]
    values = values.astype(float).dropna()
    if values.empty:
        raise ValueError("approved fit window contains no finite target labels")
    values.index = pd.DatetimeIndex(pd.to_datetime(values.index), freq="h", name=timestamp_column)
    return values


def validate_complete_forecast_vectors(
    predictions: pd.DataFrame,
    *,
    require_finite: bool = True,
) -> None:
    """Require exactly horizons 1..24 once for each forecast issuance key."""
    required = set(FORECAST_KEY + ["y_true", "y_pred", "role"])
    missing = required.difference(predictions.columns)
    if missing:
        raise ValueError(f"prediction ledger is missing columns: {sorted(missing)}")
    issue_key = [c for c in FORECAST_KEY if c not in {"target_ts", "h"}]
    for issue, group in predictions.groupby(issue_key, dropna=False):
        horizons = group["h"].astype(int)
        if len(group) != 24 or set(horizons) != set(range(1, 25)) or horizons.duplicated().any():
            raise ValueError(f"incomplete or duplicate 24-hour forecast vector: {issue}")
        expected = pd.to_datetime(group["origin"].iloc[0]) + pd.to_timedelta(horizons - 1, unit="h")
        if not np.array_equal(pd.to_datetime(group["target_ts"]).to_numpy(), expected.to_numpy()):
            raise ValueError(f"target timestamp/horizon mismatch: {issue}")
        if require_finite and (
            not np.isfinite(group["y_true"].to_numpy(float)).all()
            or not np.isfinite(group["y_pred"].to_numpy(float)).all()
        ):
            raise ValueError(f"non-finite scored forecast vector: {issue}")


def skill_from_common_support(
    model: pd.DataFrame,
    reference: pd.DataFrame,
    *,
    reference_id: str,
) -> dict[str, float | int | str | None]:
    """Calculate ``1 - MAE_model / MAE_reference`` on exact common support.

    ``statM`` intentionally remains its eleven-column contract.  This helper
    creates handover evidence for Bishoy's SCO path instead of adding an
    undocumented field to statM.
    """
    if not reference_id:
        raise ValueError("Skill requires an explicitly named reference_id")
    for name, ledger in {"model": model, "reference": reference}.items():
        missing = set(FORECAST_KEY + ["y_true", "y_pred"]).difference(ledger.columns)
        if missing:
            raise ValueError(f"{name} ledger is missing columns: {sorted(missing)}")
        validate_complete_forecast_vectors(ledger)
    issue_key = ["phase", "fold_id", "origin", "target_ts", "h"]
    left = model[issue_key + ["y_true", "y_pred"]].rename(columns={"y_true": "y_true_model", "y_pred": "y_pred_model"})
    right = reference[issue_key + ["y_true", "y_pred"]].rename(columns={"y_true": "y_true_ref", "y_pred": "y_pred_ref"})
    joined = left.merge(right, on=issue_key, how="inner", validate="one_to_one")
    if len(joined) != len(left) or len(joined) != len(right):
        raise ValueError("Skill requires identical complete forecast-key support")
    if not np.allclose(joined["y_true_model"], joined["y_true_ref"], atol=1e-10, rtol=0):
        raise ValueError("model/reference actuals are not aligned")
    mae_model = float(np.abs(joined.y_pred_model - joined.y_true_model).mean())
    mae_reference = float(np.abs(joined.y_pred_ref - joined.y_true_ref).mean())
    skill: float | None = None if mae_reference == 0 else 1.0 - mae_model / mae_reference
    return {
        "reference_id": reference_id,
        "n_hours": int(len(joined)),
        "mae_model": mae_model,
        "mae_reference": mae_reference,
        "skill": skill,
    }


def cv_only_winner(
    fits: pd.DataFrame,
    predictions: pd.DataFrame,
    *,
    method_id: str,
    complexity: Mapping[str, int],
    cv_folds: Sequence[str] = ("F1", "F2", "F3", "F4", "F5"),
) -> tuple[str, dict[str, float], dict[str, float]]:
    """Select one eligible CV-only candidate using the approved 1% rule.

    The returned score is the arithmetic mean of the five fold MAEs, not a
    pooled validation-inclusive metric.  Configurations missing an eligible
    fit or complete forecast support in any fold are excluded.
    """
    required_fits = set(FIT_COLUMNS).difference(fits.columns)
    if required_fits:
        raise ValueError(f"fit ledger is missing columns: {sorted(required_fits)}")
    subset = fits[(fits.method_id == method_id) & (fits.phase == "cv")].copy()
    eligible: list[str] = []
    for config, group in subset.groupby("config_id"):
        eligible_mask = group.eligible if pd.api.types.is_bool_dtype(group.eligible) else group.eligible.astype(str).str.lower().eq("true")
        folds = group[eligible_mask].fold_id.astype(str).tolist()
        if sorted(folds) == sorted(cv_folds) and len(folds) == len(cv_folds):
            eligible.append(config)
    scores: dict[str, float] = {}
    fold_scores: dict[str, float] = {}
    for config in eligible:
        candidate = predictions[
            (predictions.method_id == method_id)
            & (predictions.config_id == config)
            & (predictions.phase == "cv")
            & (predictions.fold_id.astype(str).isin(cv_folds))
        ].copy()
        per_fold: list[float] = []
        valid = True
        for fold in cv_folds:
            part = candidate[candidate.fold_id.astype(str) == fold]
            try:
                validate_complete_forecast_vectors(part)
            except ValueError:
                valid = False
                break
            per_fold.append(float(np.abs(part.y_pred - part.y_true).mean()))
            fold_scores[f"{config}:{fold}"] = per_fold[-1]
        if valid:
            scores[config] = float(np.mean(per_fold))
    if not scores:
        raise ValueError(f"no fully eligible CV-only {method_id} configuration")
    minimum = min(scores.values())
    within_one_percent = [config for config, score in scores.items() if score <= minimum * 1.01]
    winner = min(within_one_percent, key=lambda config: (complexity.get(config, 2**31 - 1), config))
    return winner, scores, fold_scores


def _atomic_csv(frame: pd.DataFrame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    frame.to_csv(temporary, index=False)
    os.replace(temporary, path)


def append_fit_attempt(path: str | Path, record: Mapping[str, object]) -> pd.DataFrame:
    """Append one immutable fit attempt, rejecting duplicate lineage keys."""
    destination = Path(path)
    unknown = set(record).difference(FIT_COLUMNS)
    missing = set(FIT_COLUMNS).difference(record)
    if unknown or missing:
        raise ValueError(f"fit record schema mismatch; missing={sorted(missing)}, unknown={sorted(unknown)}")
    previous = pd.read_csv(destination) if destination.exists() else pd.DataFrame(columns=FIT_COLUMNS)
    if list(previous.columns) != FIT_COLUMNS:
        raise ValueError("existing fit ledger does not have the statF schema")
    current = pd.DataFrame([record], columns=FIT_COLUMNS)
    merged = current if previous.empty else pd.concat([previous, current], ignore_index=True)
    if merged.duplicated(FIT_LINEAGE_KEY).any():
        raise ValueError("fit attempt lineage key already exists; attempts are immutable")
    _atomic_csv(merged, destination)
    return merged


@dataclass(frozen=True)
class StagePaths:
    """Explicit stage-only destinations; no field points at a final path."""

    root: Path
    out_stat: Path
    out_benchmarks: Path
    models_arima: Path
    models_sarimax: Path
    manifests: Path


def stage_paths(project_v2_root: str | Path, stage_root: str | Path) -> StagePaths:
    """Validate a stage root is below ``v2/statistical/staging`` and isolate it."""
    project = Path(project_v2_root).resolve()
    candidate = Path(stage_root).resolve()
    permitted = (project / "statistical" / "staging").resolve()
    try:
        candidate.relative_to(permitted)
    except ValueError as exc:
        raise ValueError(f"stage root must be below {permitted}, never a final output directory") from exc
    if candidate == permitted:
        raise ValueError("stage root must include a unique run identifier")
    return StagePaths(
        root=candidate,
        out_stat=candidate / "out" / "stat",
        out_benchmarks=candidate / "out" / "benchmarks",
        models_arima=candidate / "models" / "arima",
        models_sarimax=candidate / "models" / "sarimax",
        manifests=candidate / "manifests",
    )


def initialise_stage(paths: StagePaths) -> None:
    """Create only the supplied stage directories."""
    for path in (paths.out_stat, paths.out_benchmarks, paths.models_arima, paths.models_sarimax, paths.manifests):
        path.mkdir(parents=True, exist_ok=True)


def require_prerequisites(
    evidence: Mapping[str, object] | None,
    required: Iterable[str],
    *,
    task: str,
) -> None:
    """Refuse empirical work unless a reviewed prerequisite manifest says true.

    This is an execution guard, not a substitute for human governance: callers
    must retain the supplied manifest in the stage record for reviewer audit.
    """
    evidence = evidence or {}
    missing = [name for name in required if evidence.get(name) is not True]
    if missing:
        raise RuntimeError(f"{task} is blocked; missing prerequisite evidence: {', '.join(missing)}")


def protected_artifact_hashes(project_v2_root: str | Path) -> dict[str, str]:
    """Return SHA-256 hashes for final Noura-owned persisted artifacts."""
    project = Path(project_v2_root)
    roots = [project / "out" / "stat", project / "out" / "benchmarks", project / "models" / "arima", project / "models" / "sarimax"]
    result: dict[str, str] = {}
    for root in roots:
        if not root.exists():
            continue
        for item in sorted(path for path in root.rglob("*") if path.is_file()):
            result[str(item.relative_to(project)).replace("\\", "/")] = sha256(item.read_bytes()).hexdigest()
    return result


def write_stage_manifest(paths: StagePaths, name: str, payload: Mapping[str, object]) -> Path:
    """Write a JSON manifest strictly below the validated stage root."""
    paths.manifests.mkdir(parents=True, exist_ok=True)
    destination = paths.manifests / name
    destination.write_text(json.dumps(payload, indent=2, sort_keys=True, default=str) + "\n", encoding="utf-8")
    return destination


def validate_bundle_metadata(bundle_path: str | Path, metadata_path: str | Path) -> dict[str, object]:
    """Validate inner/outer metadata equality and declared bundle members."""
    bundle, metadata = Path(bundle_path), Path(metadata_path)
    outer = json.loads(metadata.read_text(encoding="utf-8"))
    with zipfile.ZipFile(bundle) as archive:
        members = set(archive.namelist())
        if "metadata.json" not in members or "fit.pkl" not in members:
            raise ValueError("bundle is missing required serialized members")
        inner = json.loads(archive.read("metadata.json"))
        fit = pickle.loads(archive.read("fit.pkl"))
    if outer != inner:
        raise ValueError("external metadata differs from metadata embedded in bundle")
    declared = set(outer.get("bundle_members", []))
    if not declared.issubset(members):
        raise ValueError("metadata declares bundle members that do not exist")
    required = {
        "method_id", "config_id", "fit_id", "train_start", "train_end", "state_cutoff",
        "clock", "unit", "ordered_features", "bundle_members", "environment", "history_and_state",
        "preprocessing", "missing_policy", "reload_command", "atol", "history_assets",
        "fit_id_alias_resolution", "feature_dtypes", "transformed_order", "reference_values",
        "dependency_pins", "status",
    }
    missing = required.difference(outer)
    if missing:
        raise ValueError(f"metadata is missing required keys: {sorted(missing)}")
    if outer["clock"] == "UTC":
        raise ValueError("metadata must not claim UTC without independent clock evidence")
    if outer["method_id"] == "arima" and outer["ordered_features"]:
        raise ValueError("ARIMA bundle must not declare external regressors")
    if outer["method_id"] == "sarimax" and hasattr(getattr(fit, "model", None), "exog_names"):
        actual_order = list(fit.model.exog_names)
        if list(outer["ordered_features"]) != actual_order[:len(outer["ordered_features"])]:
            raise ValueError("SARIMAX metadata ordered_features differs from serialized design order")
    return outer
