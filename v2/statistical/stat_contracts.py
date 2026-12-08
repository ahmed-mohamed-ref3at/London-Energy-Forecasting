"""Shared contract helpers, canonical loaders, and approval-gate guards for v2/statistical/.

Provenance:
- Recovered and refined from Noura's PR #9 (`b598136`):
  `v2/Statistical_Modeling/src/statistical/contracts.py`,
  `v2/Statistical_Modeling/src/statistical/prerequisites.py`, and
  `v2/Statistical_Modeling/src/statistical/statistical.py`.
- Updated in Phase 2A to enforce canonical `model_rows.parquet` consumption
  (eliminating the `month/12` harmonic discrepancy), strict exclusive `train_end`
  convention (`train_start <= target_ts < train_end`), lowercase CSV boolean
  serialization, and live verification of `v2/config/protocol.json` and
  `v2/docs/acceptance.md` approval gates.

Note: Primary ARIMA, SARIMAX, benchmark, and XAI implementations live visibly
inside the Jupyter notebooks (`01_ARIMA.ipynb`..`04_Statistical_XAI_and_Verification.ipynb`).
"""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json
import os
from pathlib import Path
import pickle
import re
import uuid
import zipfile
from typing import Any, Iterable, Mapping, Sequence

import numpy as np
import pandas as pd


TARGET = "avg_kwh_per_complete_home"
TRAIN_START = pd.Timestamp("2012-07-01T00:00:00")
VALIDATION_START = pd.Timestamp("2013-07-01T00:00:00")
TEST_START = pd.Timestamp("2013-09-01T00:00:00")
TEST_END_EXCLUSIVE = pd.Timestamp("2014-02-28T00:00:00")

ARIMA_ATOL = 1e-6
SARIMAX_ATOL = 1e-6
ACTUAL_AGREEMENT_ATOL = 1e-10
METRIC_RECOMP_ATOL = 1e-10

PRED_COLUMNS = [
    "method_id", "config_id", "fit_id", "phase", "fold_id",
    "origin", "target_ts", "h", "y_true", "y_pred", "role",
]
FORECAST_KEY = [
    "method_id", "config_id", "fit_id", "phase", "fold_id",
    "origin", "target_ts", "h",
]
CROSS_METHOD_KEY = ["phase", "fold_id", "origin", "target_ts", "h"]

FIT_COLUMNS = [
    "method_id", "config_id", "fit_id", "phase", "fold_id",
    "train_start", "train_end", "n_train", "params", "warnings",
    "converged", "eligible", "elapsed_s", "reason",
]
FIT_KEY = ["method_id", "config_id", "fit_id", "phase", "fold_id"]

METRIC_COLUMNS = [
    "method_id", "config_id", "phase", "fold_id", "role",
    "n_origins", "n_hours", "mae", "rmse", "bias", "r2",
]
METRIC_KEY = ["method_id", "config_id", "phase", "fold_id", "role"]

FEATURE_COLUMNS = [
    "method_id", "config_id", "stage", "group",
    "ordered_features", "chosen", "evidence_window", "reason",
]
FEATURE_KEY = ["method_id", "config_id", "stage", "group"]

LOCAL_XAI_COLUMNS = [
    *FORECAST_KEY,
    "explanation_method", "component", "group",
    "base", "contribution", "point", "source_ts", "source_utc", "reference",
]
LOCAL_XAI_KEY = [*FORECAST_KEY, "component"]

GLOBAL_XAI_COLUMNS = [
    "method_id", "config_id", "fit_id", "phase", "fold_id",
    "group", "stat", "value", "unit", "n_forecasts",
    "h_or_all", "day_type", "reference", "interpretation",
]
GLOBAL_XAI_KEY = [
    "method_id", "config_id", "fit_id", "phase", "fold_id",
    "group", "stat", "h_or_all", "day_type",
]

APPROVED_GATE_STATUSES = {"approved", "passed", "locked", "frozen"}


class GateBlockedError(RuntimeError):
    """Raised when an official stage lacks verified governance approval."""


@dataclass(frozen=True)
class GateVerificationResult:
    authorized: bool
    required_gates: tuple[str, ...]
    protocol_status: str
    protocol_version: str
    protocol_sha256: str
    acceptance_sha256: str
    gate_statuses: dict[str, str]
    missing_reasons: tuple[str, ...]


def file_sha256(path: str | Path) -> str:
    return sha256(Path(path).read_bytes()).hexdigest()


def find_repo_root(start: str | Path | None = None) -> Path:
    """Locate repository root containing `Task 2/eda_hourly_history.parquet` and `v2/`."""
    cur = Path(start).resolve() if start is not None else Path.cwd().resolve()
    for candidate in (cur, *cur.parents):
        if (candidate / "Task 2" / "eda_hourly_history.parquet").exists() and (candidate / "v2").exists():
            return candidate
    raise FileNotFoundError(
        f"Could not locate repository root from {cur}. Expected 'Task 2/eda_hourly_history.parquet' and 'v2/'."
    )


def parse_acceptance_gates(acceptance_md_text: str) -> dict[str, str]:
    """Parse the `## Approval Gates` Markdown table from `v2/docs/acceptance.md`."""
    gates: dict[str, str] = {}
    in_table = False
    for raw_line in acceptance_md_text.splitlines():
        line = raw_line.strip()
        if line.lower().startswith("## approval gates"):
            in_table = True
            continue
        if in_table and line.startswith("## "):
            break
        if not in_table or not line.startswith("|"):
            continue
        parts = [p.strip() for p in line.strip("|").split("|")]
        if len(parts) < 3:
            continue
        gate_id = parts[0].strip("`* ")
        status = parts[2].strip("`* ").lower()
        if gate_id.lower() in {"checkpoint", "---", ""} or set(gate_id) <= {"-"}:
            continue
        gates[gate_id] = status
    return gates


def check_approval_gates(
    repo_root: str | Path,
    required_gates: Sequence[str],
    *,
    require_locked_protocol: bool = True,
    raise_on_block: bool = True,
) -> GateVerificationResult:
    """Verify actual governance records on disk before executing any official stage.

    Checks:
    1. `v2/config/protocol.json` exists and has `status == "approved"` (when required).
    2. `v2/docs/acceptance.md` exists and every gate in `required_gates` has an
       approved/locked/frozen/passed status in the `## Approval Gates` table.
    3. If `A4.freeze` is required, `v2/comparison/selection.json` exists, has
       `status == "frozen"`, and its SHA-256 or filename is cited in `acceptance.md`.
    """
    root = Path(repo_root).resolve()
    proto_path = root / "v2" / "config" / "protocol.json"
    acc_path = root / "v2" / "docs" / "acceptance.md"

    reasons: list[str] = []
    if not proto_path.exists():
        raise GateBlockedError(f"Missing protocol file: {proto_path}")
    if not acc_path.exists():
        raise GateBlockedError(f"Missing acceptance record: {acc_path}")

    proto = json.loads(proto_path.read_text(encoding="utf-8"))
    proto_status = str(proto.get("status", "unknown")).strip().lower()
    proto_version = str(proto.get("version", "unknown"))
    proto_sha = file_sha256(proto_path)

    acc_text = acc_path.read_text(encoding="utf-8")
    acc_sha = file_sha256(acc_path)
    parsed_gates = parse_acceptance_gates(acc_text)

    if require_locked_protocol and proto_status != "approved":
        reasons.append(
            f"protocol.json status is '{proto_status}' (version '{proto_version}'); must be 'approved' (A2.lock)."
        )

    observed: dict[str, str] = {}
    for gate in required_gates:
        st = parsed_gates.get(gate, "missing")
        observed[gate] = st
        if st not in APPROVED_GATE_STATUSES:
            reasons.append(f"Gate '{gate}' in v2/docs/acceptance.md is '{st}' (requires Ahmed approval).")

    if "A4.freeze" in required_gates:
        sel_path = root / "v2" / "comparison" / "selection.json"
        if not sel_path.exists():
            reasons.append("A4.freeze requires v2/comparison/selection.json to exist.")
        else:
            sel = json.loads(sel_path.read_text(encoding="utf-8"))
            if str(sel.get("status", "")).lower() != "frozen":
                reasons.append(f"selection.json status is '{sel.get('status')}'; must be 'frozen'.")
            sel_sha = file_sha256(sel_path)
            if sel_sha[:12] not in acc_text and sel_sha not in acc_text:
                reasons.append(
                    f"selection.json SHA-256 ({sel_sha[:12]}...) is not recorded in v2/docs/acceptance.md."
                )

    result = GateVerificationResult(
        authorized=(len(reasons) == 0),
        required_gates=tuple(required_gates),
        protocol_status=proto_status,
        protocol_version=proto_version,
        protocol_sha256=proto_sha,
        acceptance_sha256=acc_sha,
        gate_statuses=observed,
        missing_reasons=tuple(reasons),
    )
    if raise_on_block and not result.authorized:
        detail = "; ".join(reasons)
        raise GateBlockedError(f"Execution blocked by governance gates ({list(required_gates)}): {detail}")
    return result


def load_canonical_base(repo_root: str | Path) -> pd.DataFrame:
    """Load and validate canonical `Task 2/eda_hourly_history.parquet` (`BASE`)."""
    path = Path(repo_root) / "Task 2" / "eda_hourly_history.parquet"
    df = pd.read_parquet(path).copy()
    df["hour_start"] = pd.to_datetime(df["hour_start"])
    df = df.sort_values("hour_start").reset_index(drop=True)
    if not df["hour_start"].is_unique:
        raise ValueError("BASE contains duplicate hour_start timestamps")
    if not (df["hour_start"].diff().dropna() == pd.Timedelta(hours=1)).all():
        raise ValueError("BASE contains non-hourly gaps")
    if (df["energy_kwh_observed"] < 0).any() or (df["energy_kwh_complete_homes"] < 0).any():
        raise ValueError("BASE contains negative consumption values")
    if ((df["homes_complete"] < 0) | (df["homes_complete"] > df["homes_reporting"])).any():
        raise ValueError("BASE violates 0 <= homes_complete <= homes_reporting")
    expected = df["energy_kwh_complete_homes"] / df["homes_complete"].replace(0, np.nan)
    if not np.allclose(
        expected.to_numpy(dtype=float),
        df[TARGET].to_numpy(dtype=float),
        equal_nan=True,
        atol=ACTUAL_AGREEMENT_ATOL,
        rtol=0.0,
    ):
        raise ValueError("BASE target ratio mismatch (> 1e-10)")
    return df


def load_canonical_model_rows(repo_root: str | Path, *, verify_month_harmonics: bool = True) -> pd.DataFrame:
    """Load canonical Youssef `v2/data/derived/model_rows.parquet` (`FEATURE`)."""
    path = Path(repo_root) / "v2" / "data" / "derived" / "model_rows.parquet"
    df = pd.read_parquet(path).copy()
    df["origin"] = pd.to_datetime(df["origin"])
    df["target_ts"] = pd.to_datetime(df["target_ts"])
    if verify_month_harmonics:
        t = df["target_ts"]
        expected_msin = np.sin(2.0 * np.pi * (t.dt.month - 1) / 12.0)
        expected_mcos = np.cos(2.0 * np.pi * (t.dt.month - 1) / 12.0)
        if not np.allclose(df["month_sin"].to_numpy(float), expected_msin.to_numpy(float), atol=1e-12, rtol=0.0):
            raise ValueError("model_rows.parquet month_sin deviates from sin(2*pi*(month-1)/12)")
        if not np.allclose(df["month_cos"].to_numpy(float), expected_mcos.to_numpy(float), atol=1e-12, rtol=0.0):
            raise ValueError("model_rows.parquet month_cos deviates from cos(2*pi*(month-1)/12)")
    return df


def load_canonical_origins(
    repo_root: str | Path,
    *,
    phase: str | None = None,
    folds: Sequence[str] | None = None,
    eligible_only: bool = True,
) -> pd.DataFrame:
    """Load canonical `v2/data/derived/origins.csv` (`ORIG`)."""
    path = Path(repo_root) / "v2" / "data" / "derived" / "origins.csv"
    df = pd.read_csv(path)
    required = {"origin", "phase", "fold_id", "eligible", "reason"}
    if missing := required.difference(df.columns):
        raise ValueError(f"ORIG missing required columns: {sorted(missing)}")
    df["origin"] = pd.to_datetime(df["origin"])
    elig_bool = df["eligible"].astype(str).str.lower().eq("true")
    mask = pd.Series(True, index=df.index)
    if eligible_only:
        mask &= elig_bool
    if phase is not None:
        mask &= df["phase"].astype(str).eq(phase)
    if folds is not None:
        mask &= df["fold_id"].astype(str).isin(list(folds))
    return df.loc[mask].sort_values(["phase", "fold_id", "origin"]).reset_index(drop=True)


def select_fit_rows(
    frame: pd.DataFrame,
    fit_cutoff: str | pd.Timestamp,
    *,
    train_start: str | pd.Timestamp = TRAIN_START,
    timestamp_column: str = "hour_start",
) -> pd.DataFrame:
    """Return strictly half-open fit window `train_start <= ts < fit_cutoff`."""
    index = pd.to_datetime(frame[timestamp_column]) if timestamp_column in frame.columns else pd.to_datetime(frame.index)
    start, cutoff = pd.Timestamp(train_start), pd.Timestamp(fit_cutoff)
    if cutoff <= start:
        raise ValueError(f"fit_cutoff ({cutoff}) must be strictly after train_start ({start})")
    result = frame.loc[(index >= start) & (index < cutoff)].copy()
    if result.empty:
        raise ValueError(f"No rows found in [{start}, {cutoff})")
    return result


def validate_pred_df(pred: pd.DataFrame, *, require_finite: bool = True) -> None:
    """Validate PRED schema, unique forecast key K, and complete 24-hour vectors."""
    if list(pred.columns) != PRED_COLUMNS:
        raise ValueError(f"PRED column order mismatch: got {list(pred.columns)}, expected {PRED_COLUMNS}")
    if pred.empty:
        raise ValueError("PRED DataFrame is empty")
    if pred.duplicated(FORECAST_KEY).any():
        raise ValueError("PRED contains duplicate forecast keys K")
    issue_key = [c for c in FORECAST_KEY if c not in {"target_ts", "h"}]
    for issue, grp in pred.groupby(issue_key, dropna=False):
        hs = grp["h"].astype(int)
        if len(grp) != 24 or set(hs) != set(range(1, 25)) or hs.duplicated().any():
            raise ValueError(f"Incomplete or duplicate 24h forecast vector for {issue}")
        origin_ts = pd.Timestamp(grp["origin"].iloc[0])
        if origin_ts.hour != 0 or origin_ts.minute != 0 or origin_ts.second != 0:
            raise ValueError(f"Non-midnight forecast origin: {origin_ts}")
        expected_ts = origin_ts + pd.to_timedelta(hs - 1, unit="h")
        if not np.array_equal(pd.to_datetime(grp["target_ts"]).to_numpy(), expected_ts.to_numpy()):
            raise ValueError(f"target_ts != origin + (h-1)h for {issue}")
        if require_finite:
            if not np.isfinite(grp["y_true"].to_numpy(float)).all() or not np.isfinite(grp["y_pred"].to_numpy(float)).all():
                raise ValueError(f"Non-finite y_true or y_pred for {issue}")


def validate_local_xai_df(local: pd.DataFrame, pred: pd.DataFrame | None = None, *, atol: float = ARIMA_ATOL) -> float:
    """Validate LOCAL schema, unique K+component, constant base/point, and additive reconciliation."""
    if list(local.columns) != LOCAL_XAI_COLUMNS:
        raise ValueError(f"LOCAL column mismatch: got {list(local.columns)}")
    if local.duplicated(LOCAL_XAI_KEY).any():
        raise ValueError("LOCAL contains duplicate K+component keys")
    agg = local.groupby(FORECAST_KEY, dropna=False).agg(
        base_min=("base", "min"),
        base_max=("base", "max"),
        point_min=("point", "min"),
        point_max=("point", "max"),
        sum_contrib=("contribution", "sum"),
    ).reset_index()
    if float((agg["base_max"] - agg["base_min"]).max()) > 1e-12:
        raise ValueError("LOCAL base is not constant across components for a forecast key K")
    if float((agg["point_max"] - agg["point_min"]).max()) > 1e-12:
        raise ValueError("LOCAL point is not constant across components for a forecast key K")
    max_recon = float(np.max(np.abs((agg["base_min"] + agg["sum_contrib"]) - agg["point_min"])))
    if max_recon > atol:
        raise ValueError(f"LOCAL additive reconciliation failed: max_err={max_recon:.3e} > atol={atol:.1e}")
    if pred is not None:
        joined = agg.merge(pred[FORECAST_KEY + ["y_pred"]], on=FORECAST_KEY, how="left", validate="one_to_one")
        if joined["y_pred"].isna().any():
            raise ValueError("LOCAL contains forecast keys absent from PRED")
        max_pred_diff = float(np.max(np.abs(joined["point_min"] - joined["y_pred"])))
        if max_pred_diff > atol:
            raise ValueError(f"LOCAL point differs from PRED y_pred: max_diff={max_pred_diff:.3e} > atol={atol:.1e}")
    return max_recon


def validate_global_xai_df(glob: pd.DataFrame) -> None:
    """Validate GLOBAL schema and key uniqueness."""
    if list(glob.columns) != GLOBAL_XAI_COLUMNS:
        raise ValueError(f"GLOBAL column mismatch: got {list(glob.columns)}")
    if glob.duplicated(GLOBAL_XAI_KEY).any():
        raise ValueError("GLOBAL contains duplicate composite keys")
    if not np.isfinite(glob["value"].to_numpy(float)).all():
        raise ValueError("GLOBAL contains non-finite values")


def make_fit_record(
    *,
    method_id: str,
    config_id: str,
    fit_id: str,
    phase: str,
    fold_id: str,
    train_start: str | pd.Timestamp,
    train_end_exclusive: str | pd.Timestamp,
    n_train: int,
    params: Mapping[str, Any],
    warnings_list: Sequence[str],
    converged: bool | None,
    eligible: bool,
    elapsed_s: float,
    reason: str,
) -> dict[str, Any]:
    """Build a canonical 14-column `statF` record using exclusive `train_end` convention."""
    return {
        "method_id": str(method_id),
        "config_id": str(config_id),
        "fit_id": str(fit_id),
        "phase": str(phase),
        "fold_id": str(fold_id),
        "train_start": pd.Timestamp(train_start).strftime("%Y-%m-%dT%H:%M:%S"),
        "train_end": pd.Timestamp(train_end_exclusive).strftime("%Y-%m-%dT%H:%M:%S"),
        "n_train": int(n_train),
        "params": json.dumps(params, sort_keys=True, default=str),
        "warnings": json.dumps(list(warnings_list), default=str),
        "converged": converged,
        "eligible": bool(eligible),
        "elapsed_s": float(elapsed_s),
        "reason": str(reason),
    }


def _serialize_bool_cell(val: Any) -> str:
    if pd.isna(val):
        return ""
    if isinstance(val, (bool, np.bool_)):
        return "true" if bool(val) else "false"
    s = str(val).strip().lower()
    if s in {"true", "1", "1.0"}:
        return "true"
    if s in {"false", "0", "0.0"}:
        return "false"
    return str(val)


def write_csv_strict(df: pd.DataFrame, path: str | Path, *, bool_columns: Sequence[str] = ()) -> Path:
    """Write UTF-8 CSV with lowercase `true`/`false` booleans and empty cells for nulls."""
    out = df.copy()
    for col in bool_columns:
        if col in out.columns:
            out[col] = out[col].map(_serialize_bool_cell)
    dest = Path(path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.{uuid.uuid4().hex}.tmp")
    out.to_csv(tmp, index=False, na_rep="", encoding="utf-8", lineterminator="\n")
    os.replace(tmp, dest)
    return dest


def validate_bundle_metadata(bundle_path: str | Path, metadata_path: str | Path) -> dict[str, Any]:
    """Validate statistical model bundle ZIP and external `metadata.json` contract."""
    bundle, meta_p = Path(bundle_path), Path(metadata_path)
    outer = json.loads(meta_p.read_text(encoding="utf-8"))
    with zipfile.ZipFile(bundle, "r") as zf:
        members = set(zf.namelist())
        if "metadata.json" not in members or "fit.pkl" not in members:
            raise ValueError("Bundle missing required 'fit.pkl' or 'metadata.json'")
        inner = json.loads(zf.read("metadata.json").decode("utf-8"))
        fit = pickle.loads(zf.read("fit.pkl"))
    if outer != inner:
        raise ValueError("External metadata.json differs from embedded bundle metadata.json")
    required = {
        "method_id", "config_id", "fit_id", "train_start", "train_end", "state_cutoff",
        "clock", "unit", "ordered_features", "bundle_members", "environment",
        "history_and_state", "preprocessing", "missing_policy", "reload_command",
        "atol", "history_assets", "fit_id_alias_resolution", "feature_dtypes",
        "transformed_order", "reference_values", "dependency_pins",
    }
    if missing := required.difference(outer):
        raise ValueError(f"metadata.json missing required fields: {sorted(missing)}")
    if not set(outer["bundle_members"]).issubset(members):
        raise ValueError("metadata.json declares bundle_members absent from ZIP")
    if outer["method_id"] == "arima" and outer["ordered_features"]:
        raise ValueError("ARIMA bundle must have empty ordered_features")
    if outer["method_id"] == "sarimax" and hasattr(getattr(fit, "model", None), "exog_names"):
        actual = list(fit.model.exog_names)
        if list(outer["ordered_features"]) != actual[: len(outer["ordered_features"])]:
            raise ValueError("SARIMAX metadata ordered_features mismatches serialized model exog_names")
    return outer
