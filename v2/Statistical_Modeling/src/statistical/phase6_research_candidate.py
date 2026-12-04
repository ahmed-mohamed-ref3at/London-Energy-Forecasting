"""Phase 6 research-candidate analysis with no selection, freeze, or refit authority."""
from __future__ import annotations
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from typing import Any
import numpy as np
import pandas as pd
from contracts import protected_artifact_hashes, stage_paths

V2=Path(__file__).resolve().parents[1]; ROOT=V2.parent
PHASE4=V2/'statistical/staging/2026-12-04-phase4-user-auth-03'
PHASE6=V2/'statistical/staging/2026-12-04-phase6-independent-track-01'
RUN=V2/'statistical/staging/2026-12-04-phase6-research-candidate-01'
PROTOCOL=V2/'config/protocol.json'
def _now(): return datetime.now(timezone.utc).isoformat()
def _sha(p:Path): return sha256(p.read_bytes()).hexdigest()
def _load(p:Path): return json.loads(p.read_text(encoding='utf-8'))
def _write(n:str,x:dict[str,Any]):
 p=RUN/n; p.parent.mkdir(parents=True,exist_ok=True); p.write_text(json.dumps(x,indent=2,sort_keys=True,default=str)+'\n',encoding='utf-8')
def _prepare():
 stage_paths(V2,RUN)
 for p in ('evidence','analysis','design','logs'): (RUN/p).mkdir(parents=True,exist_ok=True)
def _metrics(frame:pd.DataFrame):
 e=frame.y_pred-frame.y_true; s=float(((frame.y_true-frame.y_true.mean())**2).sum())
 return {'n_hours':int(len(frame)),'mae':float(abs(e).mean()),'rmse':float(np.sqrt((e*e).mean())),'bias':float(e.mean()),'r2':None if s==0 else float(1-(e*e).sum()/s),'folds':sorted(frame.fold_id.astype(str).unique())}
def decision():
 _prepare(); pred=pd.read_parquet(PHASE4/'out/stat/predictions.parquet'); assert set(pred.phase.unique())=={'cv'}
 interaction=pred[(pred.method_id=='sarimax')&(pred.config_id=='sarimax_interaction')]; reference=pred[(pred.method_id=='sarimax')&(pred.config_id=='sarimax_reference')]
 sources={'phase4_predictions':PHASE4/'out/stat/predictions.parquet','phase4_fits':PHASE4/'out/stat/fits.csv','phase4_comparison':PHASE4/'phase4_comparison_report.json','phase6_independent':PHASE6/'phase6_readiness_report.json'}
 record={'run_id':RUN.name,'timestamp_utc':_now(),'decision':'USER_APPROVED_RESEARCH_CANDIDATE','primary_candidate':'SARIMAX Interaction','primary_config_id':'sarimax_interaction','reference_candidate':'SARIMAX Reference','reference_config_id':'sarimax_reference','decision_authority':'explicit user instruction in the current conversation','decision_scope':'independent statistical research and Phase 6 exploratory analysis','evidence_source':'authentic Phase 4 pooled CV results','official_B6_select_status':'NOT_ESTABLISHED','official_A4_freeze_status':'NOT_ESTABLISHED','final_validation_status':'NOT_EXECUTED','final_model_status':'NOT_FROZEN','interpretation':'Research progression only; not an owner approval, validation pass, freeze, or production acceptance.'}
 evidence={'run_id':RUN.name,'timestamp_utc':_now(),'sources':{k:{'path':str(v.relative_to(ROOT)).replace('\\','/'),'sha256':_sha(v)} for k,v in sources.items()},'sarimax_interaction':_metrics(interaction),'sarimax_reference':_metrics(reference),'precision_policy':'Metrics are recomputed directly from the authentic staged Phase 4 prediction ledger; display rounding is not substituted for stored values.','comparison_note':'Interaction is the strongest fully observed five-fold SARIMAX research candidate. sarimax_lag168 has a lower partial-support pooled MAE but retains its F2 failed fit and is not eligible for all-five-fold promotion.'}
 _write('independent_candidate_decision.json',record); _write('candidate_evidence_manifest.json',evidence); return {'decision':record,'evidence':evidence}
def explainability():
 evidence=_load(RUN/'candidate_evidence_manifest.json'); result={'run_id':RUN.name,'execution_status':'PARTIAL','candidate':'sarimax_interaction','reference':'sarimax_reference','methodology':'CV-level structural and forecast-error interpretation only. Calendar and weekend interaction covariates are predictive inputs, not causal effects.','fitted_parameters':{'status':'NOT_EXECUTED','reason':'No authentic Phase 4 persisted fitted parameter vectors exist.'},'out_of_sample_scope':'Use issued CV prediction errors only; do not call them in-sample residuals.','metrics':{'interaction':evidence['sarimax_interaction'],'reference':evidence['sarimax_reference']},'limitations':['No locked validation result exists.','No final selected/frozen model exists.','Weather remains excluded from predictive modeling.']}; _write('phase6_explainability_report.json',result); return result
def diagnostics():
 pred=pd.read_parquet(PHASE4/'out/stat/predictions.parquet'); fits=pd.read_csv(PHASE4/'out/stat/fits.csv'); sub=pred[pred.config_id.isin(['sarimax_interaction','sarimax_reference'])].assign(error=lambda x:x.y_pred-x.y_true)
 fold=sub.groupby(['config_id','fold_id']).error.agg(mae=lambda x:float(abs(x).mean()),rmse=lambda x:float(np.sqrt(np.mean(x*x))),bias='mean').reset_index(); horizon=sub.groupby(['config_id','h']).error.agg(mae=lambda x:float(abs(x).mean()),rmse=lambda x:float(np.sqrt(np.mean(x*x))),bias='mean').reset_index()
 result={'run_id':RUN.name,'execution_status':'PARTIAL','methodology':'Out-of-sample CV forecast-error diagnostics; not fitted-model residuals.','fold_errors':fold.to_dict('records'),'horizon_errors':horizon.to_dict('records'),'in_sample_residuals':{'status':'NOT_EXECUTED','reason':'No authentic persisted residual arrays exist.'},'relevant_failure_lineage':fits[(fits.method_id=='sarimax')&(fits.eligible.astype(str).str.lower()!='true')].to_dict('records')}; _write('phase6_diagnostics_report.json',result); return result
def stability_and_sensitivity():
 pred=pd.read_parquet(PHASE4/'out/stat/predictions.parquet').assign(error=lambda x:x.y_pred-x.y_true); fits=pd.read_csv(PHASE4/'out/stat/fits.csv')
 configs=['sarimax_interaction','sarimax_reference','sarimax_lag168']; z=pred[pred.config_id.isin(configs)]
 stability=z.groupby(['config_id','fold_id']).error.agg(mae=lambda x:float(abs(x).mean()),bias='mean').reset_index().to_dict('records')
 stable={'run_id':RUN.name,'execution_status':'PASS','candidate_scope':configs,'fold_evidence':stability,'failed_attempts':fits[(fits.method_id=='sarimax')&(fits.eligible.astype(str).str.lower()!='true')].to_dict('records'),'interpretation':'All candidate/failure evidence is retained; no model is selected by this report.'}
 sensitivity={'run_id':RUN.name,'execution_status':'PARTIAL','candidate':'sarimax_interaction','feature_blocks':{'calendar':['hour_sin','hour_cos','dow_sin','dow_cos','month_sin','month_cos','is_weekend'],'interaction':['weekend_hour_sin','weekend_hour_cos']},'exploratory_comparison':'Interaction versus reference pooled CV metrics are documented in candidate_evidence_manifest.json. This is an observed configuration comparison, not coefficient importance or causal attribution.','weather_status':'EXCLUDED: historical as-issued provenance is not established.','coefficient_or_perturbation_analysis':{'status':'NOT_EXECUTED','reason':'No persisted eligible fitted parameters/preprocessing state available.'}}
 _write('phase6_stability_report.json',stable); _write('phase6_sensitivity_report.json',sensitivity); _write('phase6_failure_register.json',{'run_id':RUN.name,'records':stable['failed_attempts'],'count':len(stable['failed_attempts'])}); return {'stability':stable,'sensitivity':sensitivity}
def design_and_readiness():
 design={'run_id':RUN.name,'execution_status':'NOT_EXECUTED','candidate':'sarimax_interaction','reason':'Research candidate is not officially selected or frozen.','cold_reload_design':['Clean process loads bundle without .fit().','Verify internal/external metadata parity, ordered features, preprocessing, training window, state cutoff, and dtypes.','Replay revealed pre-origin history only at early/middle/late origins.','Compare 24 predictions and local XAI with max absolute discrepancy <= 1e-6.'],'prediction_parity_design':['Eight-part forecast-key match.','h=1..24 and target_ts=origin+(h-1) hours.','Capture warnings and failed checks as evidence.']}
 readiness={'run_id':RUN.name,'execution_status':'PHASE6_EXPLORATORY_COMPLETE_WITH_BLOCKERS','candidate_decision':'USER_APPROVED_RESEARCH_CANDIDATE','completed':['Candidate-specific CV evidence analysis','Candidate/reference forecast-error diagnostics','Stability and feature sensitivity preparation','Cold-reload/parity test design'],'blocked':['Official B6.select','Authentic A4.cv locked validation controls','Authentic A4.freeze','Final refit, persistence, final XAI, cold reload, and parity acceptance'],'final_status':'SARIMAX Interaction is the user-approved primary research candidate. It is not officially selected, validated, frozen, or production-approved.'}
 _write('phase6_verification_design.json',design); _write('phase6_readiness_report.json',readiness); return {'design':design,'readiness':readiness}
def finalise():
 before=_load(RUN/'evidence/protected_hashes_before.json'); after=protected_artifact_hashes(V2); changed={k:{'before':before.get(k),'after':after.get(k)} for k in set(before)|set(after) if before.get(k)!=after.get(k)}
 _write('phase6_hash_manifest.json',{'run_id':RUN.name,'protected_before':before,'protected_after':after,'changed_protected_paths':changed,'status':'PASS' if not changed else 'FAILED'})
 (RUN/'phase6_handoff.md').write_text('# Phase 6 research-candidate handoff\n\n**SARIMAX Interaction is the user-approved primary research candidate for the independent statistical workstream. It is not yet an officially selected, validated, frozen, or production-approved model.**\n',encoding='utf-8')
 return {'run_id':RUN.name,'status':'PHASE6_EXPLORATORY_COMPLETE_WITH_BLOCKERS','protected_artifacts_unchanged':not changed,'final_test_evaluated':False,'final_model_promoted':False}
def preflight():
 _prepare(); baseline=protected_artifact_hashes(V2); _write('evidence/protected_hashes_before.json',baseline)
 return {'run_id':RUN.name,'status':'PASS','protocol_fingerprint':_sha(PROTOCOL),'protected_baseline':baseline,'phase4_prediction_hash':_sha(PHASE4/'out/stat/predictions.parquet'),'boundary':'research-candidate analysis only'}
