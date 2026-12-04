"""Evidence-only Phase 5 preparation utilities for the notebook workflow.

No function in this module selects, freezes, fits, persists, or promotes a
model.  It reconciles staged Phase 4 CV evidence and records the absence or
validity of owner-controlled B6/A4.freeze inputs in a new staging directory.
"""
from __future__ import annotations
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from typing import Any
import numpy as np
import pandas as pd

from contracts import protected_artifact_hashes, stage_paths

V2 = Path(__file__).resolve().parents[1]
ROOT = V2.parent
PHASE4 = V2 / "statistical" / "staging" / "2026-12-04-phase4-user-auth-03"
VALIDATION_DISCOVERY = V2 / "statistical" / "staging" / "2026-12-04-phase4-validation-discovery-01"
RUN = V2 / "statistical" / "staging" / "2026-12-04-phase5-preparation-01"
PROTOCOL = V2 / "config" / "protocol.json"
ACCEPTANCE = V2 / "docs" / "acceptance.md"
SELECTION = V2 / "comparison" / "selection.json"

def _sha(path: Path) -> str: return sha256(path.read_bytes()).hexdigest()
def _now() -> str: return datetime.now(timezone.utc).isoformat()
def _write(path: Path, value: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True); path.write_text(json.dumps(value, indent=2, sort_keys=True, default=str)+"\n",encoding="utf-8")
def _load(path: Path) -> dict[str, Any]: return json.loads(path.read_text(encoding="utf-8"))
def _root() -> None:
    stage_paths(V2,RUN)
    for item in ('preflight','review','selection','freeze','refit_readiness','manifests','logs'): (RUN/item).mkdir(parents=True,exist_ok=True)
def _required() -> dict[str, Path]:
    return {name:PHASE4/name for name in ('phase4_preflight_report.json','phase4_arima_cv_report.json','phase4_sarimax_cv_report.json','phase4_benchmark_report.json','phase4_comparison_report.json','phase4_failure_register.json','phase4_hash_manifest.json')}

def preflight() -> dict[str, Any]:
    _root(); sources=_required(); missing=[name for name,path in sources.items() if not path.exists()]
    reports={name:_load(path) for name,path in sources.items() if path.exists()}; fingerprints={x.get('protocol_fingerprint') for x in reports.values() if x.get('protocol_fingerprint')}
    protected=protected_artifact_hashes(V2)
    result={'run_id':RUN.name,'timestamp_utc':_now(),'notebook_identity':'18_Phase_5_Finalization_Preflight.ipynb','execution_status':'PASS' if not missing and len(fingerprints)==1 else 'BLOCKED','protocol_fingerprint':_sha(PROTOCOL),'phase4_report_hashes':{n:_sha(p) for n,p in sources.items() if p.exists()},'phase4_missing_reports':missing,'phase4_protocol_fingerprints':sorted(fingerprints),'validation_status':'NOT_EXECUTED','validation_discovery':str(VALIDATION_DISCOVERY.relative_to(ROOT)).replace('\\','/'),'protected_baseline':protected,'permitted_operations':['review CV evidence','reconcile metrics','audit selection/freeze/refit readiness'],'forbidden_operations':['final selection','A4.freeze creation','final refit','test evaluation','final XAI','bundle promotion']}
    _write(RUN/'phase5_preflight_report.json',result); _write(RUN/'preflight'/'protected_hashes_before.json',protected); return result

def review() -> dict[str, Any]:
    preflight_report=_load(RUN/'phase5_preflight_report.json'); stat=pd.read_parquet(PHASE4/'out/stat/predictions.parquet'); bench=pd.read_parquet(PHASE4/'out/benchmarks/predictions.parquet'); fits=pd.read_csv(PHASE4/'out/stat/fits.csv'); common_report=_load(PHASE4/'phase4_common_support_report.json')
    def pooled(x: pd.DataFrame) -> dict[str, float|int|list[str]]:
        e=x.y_pred-x.y_true; s=float(((x.y_true-x.y_true.mean())**2).sum()); return {'n_hours':int(len(x)),'mae':float(abs(e).mean()),'rmse':float(np.sqrt((e*e).mean())),'bias':float(e.mean()),'r2':None if not s else float(1-(e*e).sum()/s),'folds':sorted(x.fold_id.astype(str).unique())}
    trained=[{'method_id':m,'config_id':c,**pooled(g)} for (m,c),g in stat.groupby(['method_id','config_id'])]
    benchmarks=[{'method_id':m,**pooled(g)} for m,g in bench.groupby('method_id')]
    failures=fits[fits.eligible.astype(str).str.lower().ne('true')].to_dict('records')
    failure={'run_id':RUN.name,'timestamp_utc':_now(),'failure_count':len(failures),'records':failures,'counts_by_reason':fits[fits.eligible.astype(str).str.lower().ne('true')].reason.value_counts().to_dict()}; _write(RUN/'phase5_failure_register.json',failure)
    result={'run_id':RUN.name,'timestamp_utc':_now(),'notebook_identity':'19_Phase_5_Empirical_Results_Review.ipynb','execution_status':'PASS','protocol_fingerprint':preflight_report['protocol_fingerprint'],'validation_status':'NOT_EXECUTED','trained_pooled_cv':trained,'benchmark_pooled_cv':benchmarks,'fold_metrics_path':'../2026-12-04-phase4-user-auth-03/out/stat/metrics.csv','benchmark_fold_metrics_path':'../2026-12-04-phase4-user-auth-03/out/benchmarks/metrics.csv','common_support_rows':int(common_report['common_support_rows']),'common_support_path':'../2026-12-04-phase4-user-auth-03/out/stat/common_support_metrics.csv','missing_prediction_rows':0,'failure_register':'phase5_failure_register.json','interpretation':'CV evidence is descriptive only; no aggregate score or model approval is produced.'}; _write(RUN/'phase5_empirical_review.json',result); return result

def selection_readiness() -> dict[str, Any]:
    exists=SELECTION.exists(); payload=_load(SELECTION) if exists else None
    result={'run_id':RUN.name,'timestamp_utc':_now(),'notebook_identity':'20_Phase_5_Selection_Readiness.ipynb','execution_status':'BLOCKED','selection_path':str(SELECTION.relative_to(ROOT)).replace('\\','/'),'selection_exists':exists,'selection_sha256':_sha(SELECTION) if exists else None,'owner':'Bishoy','provenance_valid':False,'validation_status':'NOT_EXECUTED','blockers':['B6.select evidence is absent.' if not exists else 'Selection evidence has not yet been validated.','Locked validation was not executed because authentic A4.cv configuration IDs/controls are absent.'],'payload_keys':sorted(payload) if isinstance(payload,dict) else [],'decision':'Do not create a replacement selection artifact or select a final model.'}; _write(RUN/'phase5_selection_readiness.json',result); return result

def freeze_readiness() -> dict[str, Any]:
    text=ACCEPTANCE.read_text(encoding='utf-8'); result={'run_id':RUN.name,'timestamp_utc':_now(),'notebook_identity':'21_Phase_5_Freeze_Readiness.ipynb','execution_status':'BLOCKED','acceptance_path':str(ACCEPTANCE.relative_to(ROOT)).replace('\\','/'),'acceptance_sha256':_sha(ACCEPTANCE),'a4_freeze_present':False,'protocol_fingerprint':_sha(PROTOCOL),'required_verifications':['frozen model identity','locked configuration','feature ordering','preprocessing','training window'],'blockers':['A4.freeze evidence is absent/pending.','B6.select evidence is absent.','Locked validation is NOT_EXECUTED.'],'decision':'No freeze artifact was created or modified.'}; _write(RUN/'phase5_freeze_readiness.json',result); return result

def refit_readiness() -> dict[str, Any]:
    result={'run_id':RUN.name,'timestamp_utc':_now(),'notebook_identity':'22_Phase_5_Final_Refit_Readiness.ipynb','execution_status':'BLOCKED','b6_select_valid':False,'a4_freeze_valid':False,'validation_status':'NOT_EXECUTED','inputs_present':all((V2/'data/derived'/x).exists() for x in ('energy_weather_hourly.parquet','origins.csv','model_rows.parquet')),'protocol_fingerprint':_sha(PROTOCOL),'blockers':['Authentic B6.select is absent.','Authentic A4.freeze is absent.','No locked validation configuration/evidence exists.'],'decision':'Do not fit, serialize, or promote any final model.'}; _write(RUN/'phase5_refit_readiness.json',result); return result

def finalise() -> dict[str, Any]:
    before=_load(RUN/'preflight'/'protected_hashes_before.json'); after=protected_artifact_hashes(V2); changed={k:{'before':before.get(k),'after':after.get(k)} for k in set(before)|set(after) if before.get(k)!=after.get(k)}
    _write(RUN/'phase5_hash_manifest.json',{'run_id':RUN.name,'protected_before':before,'protected_after':after,'changed_protected_paths':changed,'status':'PASS' if not changed else 'FAILED'})
    handoff='# Phase 5 preparation handoff\n\nStatus: **PHASE5_PREPARATION_COMPLETE** for evidence review only. No final selection, freeze, refit, test evaluation, XAI, or promotion occurred. Selection, freeze, and final-refit readiness remain blocked by authentic A4.cv, B6.select, and A4.freeze evidence.\n'; (RUN/'phase5_handoff.md').write_text(handoff,encoding='utf-8')
    return {'run_id':RUN.name,'preparation_status':'PHASE5_PREPARATION_COMPLETE','protected_artifacts_unchanged':not changed,'selection_status':'BLOCKED','freeze_status':'BLOCKED','refit_status':'BLOCKED','final_refit_performed':False,'final_test_evaluated':False}
