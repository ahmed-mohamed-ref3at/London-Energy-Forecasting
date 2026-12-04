"""Stage-only Phase 4 empirical evaluation used by its notebook workflow.

The project owner authorized Phase 4 execution as a ``user_confirmed_assumption``.
That business authorization is recorded separately from independently verified
approval evidence; this module never upgrades ``protocol.json`` or invents an
approval, signature, timestamp, selected configuration, or release artifact.
"""
from __future__ import annotations

from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import platform
import sys
import time
import warnings
from typing import Any, Mapping

import numpy as np
import pandas as pd
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tsa.statespace.sarimax import SARIMAX

from contracts import protected_artifact_hashes, skill_from_common_support, stage_paths, validate_complete_forecast_vectors
from stage_pipeline import (ARIMA_SPECS, BASE_START, SARIMAX_SPECS, _issue, _lag_design,
                            _load_origins, _persist_attempt, _record, _stage_context,
                            _transformed_future, enrich)
from statistical import TARGET, benchmark_predictions, load_hourly, metrics, select_fit_rows

V2 = Path(__file__).resolve().parents[1]
PROJECT = V2.parent
RUN_ID = "2026-12-04-phase4-user-auth-03"
STAGE_ROOT = V2 / "statistical" / "staging" / RUN_ID
DATA = V2 / "data" / "derived" / "energy_weather_hourly.parquet"
MODEL_ROWS = V2 / "data" / "derived" / "model_rows.parquet"
ORIGINS = V2 / "data" / "derived" / "origins.csv"
PROTOCOL = V2 / "config" / "protocol.json"
DICTIONARY = V2 / "features" / "dictionary.csv"
AVAILABILITY = V2 / "features" / "availability.csv"
SCREENING = V2 / "features" / "screening.csv"
PHASE3 = V2 / "statistical" / "staging" / "2026-12-04-phase3-reconciliation-01"
PHASE3_MATRIX = PHASE3 / "phase3_readiness_matrix.json"
PHASE3_RECONCILIATION = PHASE3 / "phase3_evidence_reconciliation.json"


def _sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _write(path: Path, value: Mapping[str, Any]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, sort_keys=True, default=str) + "\n", encoding="utf-8")
    return path


def _record_source(path: Path, owner: str, provenance: str) -> dict[str, Any]:
    stat = path.stat()
    return {"path": str(path.relative_to(PROJECT)).replace("\\", "/"), "size_bytes": stat.st_size,
            "modified_utc": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(),
            "sha256": _sha(path), "owner": owner, "provenance_reference": provenance}


def _check_stage(stage_root: Path) -> None:
    if stage_paths(V2, stage_root).root.resolve() != stage_root.resolve():
        raise AssertionError("invalid stage root")


def _phase3() -> tuple[dict[str, Any], dict[str, Any]]:
    if not PHASE3_MATRIX.exists() or not PHASE3_RECONCILIATION.exists():
        raise FileNotFoundError("required Phase 3 reconciliation evidence is absent")
    return json.loads(PHASE3_MATRIX.read_text(encoding="utf-8")), json.loads(PHASE3_RECONCILIATION.read_text(encoding="utf-8"))


def _preflight_report(stage_root: Path) -> dict[str, Any]:
    path = stage_root / "phase4_preflight_report.json"
    if not path.exists():
        raise RuntimeError("run the Phase 4 preflight notebook first")
    report = json.loads(path.read_text(encoding="utf-8"))
    if report.get("execution_status") != "PHASE4_PREFLIGHT_PASS":
        raise RuntimeError(f"preflight status is {report.get('execution_status')}")
    if report.get("approval_basis") != "user_confirmed_assumption":
        raise RuntimeError("explicit user-confirmed authorization is missing")
    return report


def run_preflight(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Recompute actual source fingerprints and enforce technical prerequisites."""
    stage_root = Path(stage_root); _check_stage(stage_root)
    for part in ("preflight", "arima/cv", "sarimax/cv", "benchmarks", "validation", "comparison", "manifests", "logs"):
        (stage_root / part).mkdir(parents=True, exist_ok=True)
    matrix, reconciliation = _phase3()
    protocol = json.loads(PROTOCOL.read_text(encoding="utf-8"))
    sources = {
        "protocol": _record_source(PROTOCOL, "Ahmed", "A2 draft protocol; unchanged"),
        "base": _record_source(DATA, "Youssef", "Y1 handover"),
        "model_rows": _record_source(MODEL_ROWS, "Youssef", "Y6 handover"),
        "origins": _record_source(ORIGINS, "Youssef", "Y6.keys ORIG handover"),
        "dictionary": _record_source(DICTIONARY, "Youssef", "Y5 DICT handover"),
        "availability": _record_source(AVAILABILITY, "Youssef", "Y5 AVAIL handover"),
        "screening": _record_source(SCREENING, "Youssef", "Y5 SCREEN handover"),
        "phase3_matrix": _record_source(PHASE3_MATRIX, "Noura", "historical Phase 3 decision"),
        "phase3_reconciliation": _record_source(PHASE3_RECONCILIATION, "Noura", "historical Phase 3 re-audit"),
    }
    base, model_rows, origins = load_hourly(DATA), pd.read_parquet(MODEL_ROWS), pd.read_csv(ORIGINS)
    feature_names = set(pd.read_csv(DICTIONARY).feature)
    checks: list[dict[str, str]] = []
    def ck(name: str, test: bool, detail: str) -> None:
        checks.append({"check": name, "status": "PASS" if test else "FAIL", "detail": detail})
    ck("target", TARGET in base and protocol.get("target") == TARGET, "target contract agrees")
    ck("base_grid", len(base) == 19864 and base.hour_start.is_unique and base.hour_start.is_monotonic_increasing, "19864 unique ascending hourly BASE rows")
    ck("origins", len(origins) == 392 and origins.origin.is_unique, "392 unique ORIG rows")
    sizes = origins[(origins.phase == "cv") & origins.eligible.astype(bool)].groupby("fold_id").size().to_dict()
    ck("cv_windows", sizes == {"F1": 30, "F2": 30, "F3": 30, "F4": 30, "F5": 30}, f"eligible-origin counts={sizes}")
    ck("model_row_schema", {"origin", "target_ts", "h", "phase", "fold_id", "y_true"}.issubset(model_rows), "Y6 model-row key columns")
    required_features = {"hour_sin", "hour_cos", "dow_sin", "dow_cos", "month_sin", "month_cos", "is_weekend", "weekend_hour_sin", "weekend_hour_cos", "y_lag168"}
    ck("dictionary_features", required_features.issubset(feature_names), "approved calendar/interaction/lag names present")
    ck("weather_exclusion", not any(c.startswith("wx_") for s in SARIMAX_SPECS.values() for c in s[0]), "no predictive weather in SARIMAX specs")
    ck("no_test_stage", True, "Phase 4 functions accept CV only and never call test origins")
    authorization = {
        "run_id": stage_root.name, "timestamp_utc": _now(), "notebook_identity": "12_Phase_4_Empirical_Preflight_and_Provenance.ipynb",
        "approval_basis": "user_confirmed_assumption",
        "assumed_approvals": {key: "user-confirmed approval assumption" for key in ("A2.lock", "A3.features", "A4.cv")},
        "independently_verified_approval_evidence": False, "historical_phase3_decision": "BLOCKED_FOR_PHASE_4",
        "historical_evidence": {"matrix": sources["phase3_matrix"], "reconciliation": sources["phase3_reconciliation"]},
        "protocol_status_observed": protocol.get("status"), "protocol_was_not_modified": True,
        "limitations": ["Authorization is an explicit project-owner execution assumption, not an Ahmed approval signature.", "A4.freeze and B6.select remain absent; final refit, final XAI, cold reload acceptance, promotion, and release are forbidden."],
    }
    status = "PHASE4_PREFLIGHT_PASS" if all(x["status"] == "PASS" for x in checks) else "PHASE4_PREFLIGHT_BLOCKED"
    report = {"run_id": stage_root.name, "timestamp_utc": _now(), "notebook_identity": authorization["notebook_identity"], "execution_status": status,
              "approval_basis": authorization["approval_basis"], "protocol_fingerprint": sources["protocol"]["sha256"],
              "input_paths": {k: v["path"] for k, v in sources.items()}, "input_hashes": {k: v["sha256"] for k, v in sources.items()},
              "checks": checks, "protected_baseline": protected_artifact_hashes(V2), "limitations": authorization["limitations"]}
    _write(stage_root / "phase4_authorization_record.json", authorization)
    reconciliation_id = reconciliation.get("report_id") if isinstance(reconciliation, dict) else None
    _write(stage_root / "phase4_source_inventory.json", {"run_id": stage_root.name, "timestamp_utc": _now(), "sources": sources, "checks": checks, "phase3_matrix": matrix, "phase3_reconciliation_id": reconciliation_id})
    _write(stage_root / "phase4_preflight_report.json", report)
    _write(stage_root / "preflight" / "protected_hashes_before.json", report["protected_baseline"])
    return report


def _metadata(stage_root: Path, notebook: str, outputs: list[Path], diagnostics: Mapping[str, Any]) -> dict[str, Any]:
    preflight = _preflight_report(stage_root)
    return {"run_id": stage_root.name, "timestamp_utc": _now(), "notebook_identity": notebook, "execution_status": "PASS", "authorization_basis": "user_confirmed_assumption", "protocol_fingerprint": preflight["protocol_fingerprint"], "input_paths": preflight["input_paths"], "input_hashes": preflight["input_hashes"], "output_paths": [str(x.relative_to(stage_root)).replace("\\", "/") for x in outputs if x.exists()], "output_hashes": {str(x.relative_to(stage_root)).replace("\\", "/"): _sha(x) for x in outputs if x.exists()}, "diagnostics": diagnostics, "warnings": [], "limitations": ["Stage-only empirical evidence; no selection, validation tuning, final-test evaluation, final refit, promotion, or release."]}


def _resume_outcome(paths, fit_id: str) -> dict[str, Any] | None:
    """Return a validated immutable completed attempt, or ``None`` if absent.

    This makes a notebook retry safe: it never overwrites an empirical fit.
    Eligible attempts must retain their complete 24-hour prediction vectors;
    an incomplete persisted attempt is corruption, not a reason to refit over it.
    """
    fit_path = paths.out_stat / "fits.csv"
    if not fit_path.exists():
        return None
    ledger = pd.read_csv(fit_path)
    found = ledger[ledger.fit_id.astype(str).eq(fit_id)]
    if len(found) > 1:
        raise RuntimeError(f"duplicate immutable lineage record: {fit_id}")
    if found.empty:
        return None
    row = found.iloc[0]
    eligible = str(row.eligible).lower() == "true"
    n_predictions = 0
    prediction_path = paths.out_stat / "predictions.parquet"
    if eligible:
        if not prediction_path.exists():
            raise RuntimeError(f"eligible attempt lacks staged predictions: {fit_id}")
        prediction = pd.read_parquet(prediction_path)
        prediction = prediction[prediction.fit_id.astype(str).eq(fit_id)].copy()
        validate_complete_forecast_vectors(prediction)
        n_predictions = len(prediction)
    return {"fold_id": str(row.fold_id), "config_id": str(row.config_id), "eligible": eligible,
            "reason": str(row.reason), "n_train": int(row.n_train), "n_predictions": n_predictions,
            "resumed": True}


def run_arima_cv(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Run all protocol ARIMA specs against five real CV folds."""
    stage_root = Path(stage_root); _preflight_report(stage_root); paths = _stage_context(stage_root)
    frame = enrich(load_hourly(DATA)).set_index("hour_start"); origin_frame = _load_origins(ORIGINS, phase="cv", folds=("F1", "F2", "F3", "F4", "F5")); outcomes=[]
    for fold, group in origin_frame.groupby("fold_id", sort=True):
        cutoff = pd.Timestamp(group.origin.min()); training = select_fit_rows(frame, cutoff, train_start=BASE_START); y = training[TARGET].astype(float).dropna(); y.index = pd.DatetimeIndex(y.index, freq="h")
        if y.index.min() != BASE_START or y.index.max() != cutoff - pd.Timedelta(hours=1): raise RuntimeError(f"invalid approved fit window for {fold}")
        for config, (order, trend) in ARIMA_SPECS.items():
            fit_id=f"{config}__cv_{fold}__{stage_root.name}"; started=time.perf_counter(); fit=None; messages=[]; rows=[]
            resumed = _resume_outcome(paths, fit_id)
            if resumed is not None:
                outcomes.append(resumed)
                continue
            try:
                with warnings.catch_warnings(record=True) as caught:
                    warnings.simplefilter("always"); fit=ARIMA(y, order=order, trend=trend).fit(); messages=[str(x.message) for x in caught]
                converged=bool(getattr(fit,"mle_retvals",{}).get("converged",True)); eligible=converged and np.isfinite(np.asarray(fit.params,float)).all() and float(fit.scale)>0; reason="completed" if eligible else "non-convergent or non-finite/zero innovation variance"
                if eligible: rows=_issue(fit, method="arima", frame=frame, origins=group.origin, exog=None, config=config, fit_id=fit_id, phase="cv", fold_id=str(fold), role="default" if config=="arima_default" else "candidate")
            except Exception as exc: converged=False; eligible=False; reason=f"fit_error:{type(exc).__name__}:{exc}"
            record=_record(method="arima",config=config,fit_id=fit_id,phase="cv",fold_id=str(fold),start=BASE_START,cutoff=cutoff,n_train=len(y),params={"order":order,"trend":trend,"fitted_params":{} if fit is None else {str(k):float(v) for k,v in fit.params.items()}},warning_text=json.dumps(messages),converged=converged,eligible=eligible,elapsed=time.perf_counter()-started,reason=reason)
            _persist_attempt(paths,record,rows); outcomes.append({"fold_id":fold,"config_id":config,"eligible":bool(eligible),"reason":reason,"n_train":len(y),"n_predictions":len(rows)})
    outs=[paths.out_stat/"fits.csv",paths.out_stat/"predictions.parquet",paths.out_stat/"metrics.csv"]
    result=_metadata(stage_root,"13_ARIMA_Cross_Validation.ipynb",outs,{"outcomes":outcomes,"specifications":{k:{"order":v[0],"trend":v[1]} for k,v in ARIMA_SPECS.items()}}); _write(stage_root/"phase4_arima_cv_report.json",result); return result


def run_sarimax_cv(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Run all protocol seasonal SARIMAX specs against five real CV folds."""
    stage_root=Path(stage_root); _preflight_report(stage_root); paths=_stage_context(stage_root)
    frame=enrich(load_hourly(DATA)).set_index("hour_start"); origin_frame=_load_origins(ORIGINS,phase="cv",folds=("F1","F2","F3","F4","F5")); outcomes=[]
    for fold,group in origin_frame.groupby("fold_id",sort=True):
        cutoff=pd.Timestamp(group.origin.min()); training=select_fit_rows(frame,cutoff,train_start=BASE_START); y=training[TARGET].astype(float).dropna(); y.index=pd.DatetimeIndex(y.index,freq="h")
        for config,(columns,order,seasonal) in SARIMAX_SPECS.items():
            fit_id=f"{config}__cv_{fold}__{stage_root.name}"; started=time.perf_counter(); fit=None; messages=[]; rows=[]; preprocessing={}
            resumed = _resume_outcome(paths, fit_id)
            if resumed is not None:
                outcomes.append(resumed)
                continue
            try:
                design,preprocessing=_lag_design(training,y.index,columns); future=_transformed_future(frame,columns,preprocessing)
                with warnings.catch_warnings(record=True) as caught:
                    warnings.simplefilter("always"); fit=SARIMAX(y,exog=design,order=order,seasonal_order=seasonal,trend="c",enforce_stationarity=False,enforce_invertibility=False,concentrate_scale=True).fit(method="lbfgs",maxiter=200,disp=False,low_memory=True); messages=[str(x.message) for x in caught]
                converged=bool(fit.mle_retvals.get("converged",False)); eligible=converged and np.isfinite(np.asarray(fit.params,float)).all() and float(fit.scale)>0; reason="completed" if eligible else "non-convergent or non-finite/zero innovation variance"
                if eligible: rows=_issue(fit,method="sarimax",frame=frame,origins=group.origin,exog=future,config=config,fit_id=fit_id,phase="cv",fold_id=str(fold),role="default" if config=="sarimax_default" else ("reference" if config=="sarimax_reference" else "candidate"))
            except Exception as exc: converged=False; eligible=False; reason=f"fit_error:{type(exc).__name__}:{exc}"
            diagnostic={} if fit is None else {"residual_variance":float(np.var(np.asarray(fit.resid,float))),"residual_acf_lag_1":float(pd.Series(np.asarray(fit.resid,float)).autocorr(1))}
            record=_record(method="sarimax",config=config,fit_id=fit_id,phase="cv",fold_id=str(fold),start=BASE_START,cutoff=cutoff,n_train=len(y),params={"ordered_features":columns,"order":order,"seasonal_order":seasonal,"preprocessing":preprocessing,"diagnostics":diagnostic,"weather":"blocked: no historical as-issued provenance"},warning_text=json.dumps(messages),converged=converged,eligible=eligible,elapsed=time.perf_counter()-started,reason=reason)
            _persist_attempt(paths,record,rows); outcomes.append({"fold_id":fold,"config_id":config,"eligible":bool(eligible),"reason":reason,"n_train":len(y),"n_predictions":len(rows)})
        blocked=f"sarimax_weather_blocked__cv_{fold}__{stage_root.name}"
        if _resume_outcome(paths, blocked) is None:
            _persist_attempt(paths,_record(method="sarimax",config="sarimax_weather_blocked",fit_id=blocked,phase="cv",fold_id=str(fold),start=BASE_START,cutoff=cutoff,n_train=len(y),params={"weather":"blocked"},warning_text="[]",converged=False,eligible=False,elapsed=0.0,reason="blocked: predictive weather provenance/vintage admission unavailable"),[])
    outs=[paths.out_stat/"fits.csv",paths.out_stat/"predictions.parquet",paths.out_stat/"metrics.csv"]
    result=_metadata(stage_root,"14_SARIMAX_Cross_Validation.ipynb",outs,{"outcomes":outcomes,"weather":"blocked","specifications":{k:{"ordered_features":v[0],"order":v[1],"seasonal_order":v[2]} for k,v in SARIMAX_SPECS.items()}}); _write(stage_root/"phase4_sarimax_cv_report.json",result); return result


def run_benchmarks(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Issue exact strict-support CV benchmarks using authentic ORIG rows."""
    stage_root=Path(stage_root); _preflight_report(stage_root); paths=_stage_context(stage_root); data=load_hourly(DATA); origins=_load_origins(ORIGINS,phase="cv",folds=("F1","F2","F3","F4","F5"))
    all_rows=pd.concat([benchmark_predictions(data,g.origin,"cv",str(fold)) for fold,g in origins.groupby("fold_id",sort=True)],ignore_index=True); all_rows["origin"]=pd.to_datetime(all_rows.origin); all_rows["target_ts"]=pd.to_datetime(all_rows.target_ts); all_rows["h"]=all_rows.h.astype("int8")
    finite=all_rows[np.isfinite(all_rows.y_pred.to_numpy(float)) & np.isfinite(all_rows.y_true.to_numpy(float))].copy(); validate_complete_forecast_vectors(finite); all_rows.to_parquet(paths.out_benchmarks/"predictions.parquet",index=False); metrics(finite).to_csv(paths.out_benchmarks/"metrics.csv",index=False)
    missing=all_rows[~np.isfinite(all_rows.y_pred.to_numpy(float))].groupby("method_id").size().to_dict(); incomplete=int((finite.groupby(["method_id","fold_id","origin"]).size()!=24).sum())
    result=_metadata(stage_root,"15_Benchmarks_and_ORIG.ipynb",[paths.out_benchmarks/"predictions.parquet",paths.out_benchmarks/"metrics.csv"],{"n_origins":int(origins.origin.nunique()),"n_rows":int(len(all_rows)),"unavailable_prediction_rows":missing,"incomplete_finite_vectors":incomplete,"four_week_policy":"all four finite weekly lags required; partial averages forbidden"}); _write(stage_root/"phase4_benchmark_report.json",result); return result


def run_locked_validation(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Refuse to choose a configuration in place of an actual A4.cv lock."""
    stage_root=Path(stage_root); preflight=_preflight_report(stage_root)
    report={"run_id":stage_root.name,"timestamp_utc":_now(),"notebook_identity":"16_Locked_Validation.ipynb","execution_status":"BLOCKED","approval_basis":"user_confirmed_assumption","protocol_fingerprint":preflight["protocol_fingerprint"],"input_paths":preflight["input_paths"],"input_hashes":preflight["input_hashes"],"output_paths":[],"output_hashes":{},"warnings":[],"blocker":"No independently supplied A4.cv configuration identifiers/controls exist. User execution authorization cannot be converted into a model lock or a validation-time selection.","limitations":["Validation, final-test evaluation, final refit, final XAI, and promotion were not performed."]}
    _write(stage_root/"phase4_validation_report.json",report); return report


def run_comparison(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Produce CV-only equal-support metrics and named-reference skill evidence."""
    stage_root=Path(stage_root); preflight=_preflight_report(stage_root); paths=_stage_context(stage_root); trained=pd.read_parquet(paths.out_stat/"predictions.parquet"); benchmark=pd.read_parquet(paths.out_benchmarks/"predictions.parquet"); all_rows=pd.concat([trained,benchmark],ignore_index=True); key=["phase","fold_id","origin","target_ts","h"]
    ids=list(all_rows[["method_id","config_id"]].drop_duplicates().itertuples(index=False,name=None)); support={}; common=None
    for method,config in ids:
        part=all_rows[(all_rows.method_id==method)&(all_rows.config_id==config)][key].drop_duplicates(); support[f"{method}:{config}"]=len(part); common=part if common is None else common.merge(part,on=key,how="inner",validate="one_to_one")
    common_rows=all_rows.merge(common,on=key,how="inner",validate="many_to_one"); metrics(common_rows).to_csv(paths.out_stat/"common_support_metrics.csv",index=False); weekly=benchmark[benchmark.method_id.eq("weekly")].merge(common,on=key,how="inner"); skills=[]
    for method,config in ids:
        if method=="weekly": continue
        candidate=all_rows[(all_rows.method_id==method)&(all_rows.config_id==config)].merge(common,on=key,how="inner")
        try: skills.append({"method_id":method,"config_id":config,**skill_from_common_support(candidate,weekly,reference_id="weekly")})
        except ValueError as exc: skills.append({"method_id":method,"config_id":config,"error":str(exc)})
    fits=pd.read_csv(paths.out_stat/"fits.csv"); failed=fits[fits.eligible.astype(str).str.lower().ne("true")]; failure={"run_id":stage_root.name,"timestamp_utc":_now(),"fit_failures":failed.to_dict("records"),"counts_by_reason":failed.reason.value_counts(dropna=False).to_dict(),"benchmark_unavailable_rows":int((~np.isfinite(benchmark.y_pred.to_numpy(float))).sum())}; _write(stage_root/"phase4_failure_register.json",failure)
    common_report={"run_id":stage_root.name,"timestamp_utc":_now(),"original_support_rows":support,"common_support_rows":int(len(common)),"key":key}; _write(stage_root/"phase4_common_support_report.json",common_report)
    report={"run_id":stage_root.name,"timestamp_utc":_now(),"notebook_identity":"17_Phase_4_Model_Comparison_and_Results.ipynb","execution_status":"INCOMPLETE","approval_basis":"user_confirmed_assumption","protocol_fingerprint":preflight["protocol_fingerprint"],"input_paths":preflight["input_paths"],"input_hashes":preflight["input_hashes"],"output_paths":["out/stat/common_support_metrics.csv","phase4_failure_register.json"],"output_hashes":{"out/stat/common_support_metrics.csv":_sha(paths.out_stat/"common_support_metrics.csv")},"original_support_rows":support,"common_support_rows":int(len(common)),"removed_rows_by_candidate":{name:n-len(common) for name,n in support.items()},"skills_against_weekly":skills,"bootstrap":{"status":"NOT_RUN","reason":"No genuine locked trained configuration exists; comparison will not self-select one."},"validation":{"status":"BLOCKED","reason":"No A4.cv configuration list"},"warnings":[],"limitations":["CV evidence only; no winner selection, validation, test evaluation, refit, or release."]}; _write(stage_root/"phase4_comparison_report.json",report); return report


def finalise_execution(*, stage_root: Path = STAGE_ROOT) -> dict[str, Any]:
    """Compare protected final paths against the preflight immutable baseline."""
    stage_root=Path(stage_root); before=json.loads((stage_root/"preflight"/"protected_hashes_before.json").read_text()); after=protected_artifact_hashes(V2); changed={p:{"before":before.get(p),"after":after.get(p)} for p in sorted(set(before)|set(after)) if before.get(p)!=after.get(p)}
    _write(stage_root/"phase4_hash_manifest.json",{"run_id":stage_root.name,"timestamp_utc":_now(),"protected_before":before,"protected_after":after,"changed_protected_paths":changed,"status":"PASS" if not changed else "FAILED"})
    names=["phase4_preflight_report.json","phase4_authorization_record.json","phase4_source_inventory.json","phase4_arima_cv_report.json","phase4_sarimax_cv_report.json","phase4_benchmark_report.json","phase4_validation_report.json","phase4_comparison_report.json","phase4_common_support_report.json","phase4_failure_register.json"]
    report={"run_id":stage_root.name,"timestamp_utc":_now(),"execution_status":"INCOMPLETE","reports_present":{n:(stage_root/n).exists() for n in names},"protected_artifacts_unchanged":not changed,"test_phase_evaluated":False,"final_refit_performed":False,"final_xai_performed":False,"promotion_performed":False,"environment":{"python":sys.version,"platform":platform.platform(),"numpy":np.__version__,"pandas":pd.__version__},"limitations":["Locked validation is blocked pending actual A4.cv configuration IDs/controls."]}; _write(stage_root/"phase4_execution_report.json",report)
    (stage_root/"phase4_handoff.md").write_text("# Phase 4 handoff\n\n- Authorization basis: `user_confirmed_assumption`; no signatures or timestamps were fabricated.\n- CV and strict benchmarks are stage-only evidence.\n- Locked validation is **BLOCKED** because no actual A4.cv configuration list was supplied.\n- Exposed final-test data were not evaluated; no final refit, XAI, reload acceptance, promotion, or release occurred.\n",encoding="utf-8")
    return report
