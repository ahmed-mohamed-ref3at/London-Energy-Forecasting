"""Independent verifier for a self-contained Noura staging package.

The verifier is intentionally unable to read a final artifact as fallback.  A
technically valid result is always ``staged_not_accepted`` until the external
human governance process promotes a coherent package.
"""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from contracts import FIT_COLUMNS, FORECAST_KEY, TRAIN_START, stage_paths, validate_bundle_metadata, validate_complete_forecast_vectors
from statistical import TARGET, load_hourly


ROOT = Path(__file__).resolve().parents[1]


def _hashes(root: Path) -> dict[str, str]:
    return {str(path.relative_to(root)).replace("\\", "/"): sha256(path.read_bytes()).hexdigest() for path in sorted(root.rglob("*")) if path.is_file()}


def _inside(root: Path, path: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve()); return True
    except ValueError:
        return False


def _fit_lineage(predictions: pd.DataFrame, fits: pd.DataFrame) -> list[str]:
    errors: list[str] = []
    if list(fits.columns) != FIT_COLUMNS:
        return ["statF column contract mismatch"]
    fit_key = ["method_id", "config_id", "fit_id", "phase", "fold_id"]
    if fits.duplicated(fit_key).any(): errors.append("statF duplicate immutable lineage key")
    eligible = fits.eligible if pd.api.types.is_bool_dtype(fits.eligible) else fits.eligible.astype(str).str.lower().eq("true")
    published = predictions[fit_key].drop_duplicates().merge(fits[fit_key + ["eligible", "train_start", "train_end"]], on=fit_key, how="left", validate="one_to_one")
    if published.eligible.isna().any(): errors.append("published PRED fit_id has no statF record")
    else:
        published_eligible = published.eligible if pd.api.types.is_bool_dtype(published.eligible) else published.eligible.astype(str).str.lower().eq("true")
        if not published_eligible.all(): errors.append("published PRED resolves to an ineligible statF record")
    parsed_start = pd.to_datetime(fits.train_start, errors="coerce")
    parsed_end = pd.to_datetime(fits.train_end, errors="coerce")
    if parsed_start.isna().any() or parsed_end.isna().any() or (parsed_start[eligible] < TRAIN_START).any() or (parsed_end[eligible] < parsed_start[eligible]).any():
        errors.append("eligible statF fit window is invalid or begins before approved train_start")
    failed = fits.loc[~eligible]
    if not failed.empty and failed.reason.astype(str).str.strip().eq("").any(): errors.append("failed statF attempt lacks an explicit reason")
    return errors


def _base_alignment(predictions: pd.DataFrame, base_path: str | Path | None) -> list[str]:
    if base_path is None:
        return []
    base = load_hourly(base_path).set_index("hour_start")[TARGET].astype(float)
    expected = base.reindex(pd.to_datetime(predictions.target_ts)).to_numpy(float)
    return [] if np.allclose(expected, predictions.y_true.to_numpy(float), atol=1e-10, rtol=0, equal_nan=False) else ["staged y_true does not align with BASE"]


def verify_stage(stage_root: str | Path, *, project_v2_root: str | Path = ROOT, base_path: str | Path | None = None) -> dict[str, Any]:
    """Verify one stage package and write only its staged verification report."""
    paths = stage_paths(project_v2_root, stage_root)
    errors: list[str] = []; warnings: list[str] = []
    expected_paths = [paths.out_stat, paths.out_benchmarks, paths.models_arima, paths.models_sarimax, paths.manifests]
    if not all(_inside(paths.root, path) for path in expected_paths):
        raise RuntimeError("stage destination escapes requested staging root")
    pred_path = paths.out_stat / "predictions.parquet"; fits_path = paths.out_stat / "fits.csv"
    if not pred_path.exists() or not fits_path.exists():
        result = {"technical_status": "staged_blocked", "release_status": "staged_not_accepted", "errors": ["staged statP/statF not both present"], "artifact_hashes": _hashes(paths.root)}
    else:
        try:
            predictions = pd.read_parquet(pred_path); fits = pd.read_csv(fits_path)
            if list(predictions.columns) != FORECAST_KEY + ["y_true", "y_pred", "role"]: errors.append("statP column contract mismatch")
            if predictions.duplicated(FORECAST_KEY).any(): errors.append("statP duplicate eight-part forecast key")
            try: validate_complete_forecast_vectors(predictions)
            except ValueError as exc: errors.append(str(exc))
            if not set(predictions.phase).issubset({"cv", "validation", "test"}): errors.append("invalid stage phase")
            if (predictions.loc[predictions.phase.eq("cv"), "fold_id"].astype(str).str.fullmatch("F[1-5]").eq(False)).any(): errors.append("invalid CV fold_id")
            if (predictions.loc[predictions.phase.ne("cv"), "fold_id"].astype(str) != "none").any(): errors.append("non-CV stage row must use fold_id=none")
            errors.extend(_base_alignment(predictions, base_path))
            errors.extend(_fit_lineage(predictions, fits))
            metric_path = paths.out_stat / "metrics.csv"
            if metric_path.exists():
                stored = pd.read_csv(metric_path); direct = __import__("statistical").metrics(predictions)
                if not stored.equals(direct): warnings.append("staged statM differs in CSV representation; compare numeric values before promotion")
        except Exception as exc:
            errors.append(f"stage read/validation error:{type(exc).__name__}:{exc}")
        for method, directory in (("arima", paths.models_arima), ("sarimax", paths.models_sarimax)):
            bundle, metadata = directory / "bundle.zip", directory / "metadata.json"
            if bundle.exists() or metadata.exists():
                if not bundle.exists() or not metadata.exists(): errors.append(f"staged {method} bundle/metadata pair incomplete")
                else:
                    try: validate_bundle_metadata(bundle, metadata)
                    except Exception as exc: errors.append(f"staged {method} metadata invalid:{exc}")
        result = {"technical_status": "staged_invalid" if errors else "staged_valid", "release_status": "staged_not_accepted", "errors": errors, "warnings": warnings, "artifact_hashes": _hashes(paths.root)}
    result["status"] = result["release_status"]
    paths.out_stat.mkdir(parents=True, exist_ok=True)
    (paths.out_stat / "verification.json").write_text(json.dumps(result, indent=2, default=str), encoding="utf-8")
    summary = ["# Staged statistical verification", "", f"Technical status: {result['technical_status']}", "Release status: staged_not_accepted", ""]
    if result.get("errors"): summary += ["## Errors", *[f"- {value}" for value in result["errors"]]]
    if result.get("warnings"): summary += ["## Warnings", *[f"- {value}" for value in result["warnings"]]]
    if not result.get("errors"): summary.append("All checked technical contracts passed for this isolated package. Human governance and promotion remain external.")
    (paths.out_stat / "verification.md").write_text("\n".join(summary) + "\n", encoding="utf-8")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage-root", required=True)
    parser.add_argument("--base")
    args = parser.parse_args()
    print(json.dumps(verify_stage(args.stage_root, base_path=args.base), indent=2, default=str))


if __name__ == "__main__":
    main()
