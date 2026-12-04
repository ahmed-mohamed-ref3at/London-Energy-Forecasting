"""Build one complete evidence-driven Noura statistical handover notebook.

It merges the distinct content of the legacy master/final/audit notebooks without
refitting models, accessing final-test records, or changing stored evidence.
"""
from pathlib import Path
import textwrap

import nbformat as nbf

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "notebooks" / "Noura_Statistical_Modeling_UNIFIED_Master.ipynb"


def md(source: str):
    return nbf.v4.new_markdown_cell(textwrap.dedent(source).strip())


def code(source: str):
    return nbf.v4.new_code_cell(textwrap.dedent(source).strip())


nb = nbf.v4.new_notebook()
nb.metadata.update({
    "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
    "language_info": {"name": "python", "version": "3"},
    "notebook_role": "PRIMARY_UNIFIED_HANDOVER",
    "execution_policy": "evidence_only_no_fit_no_final_test",
})

nb.cells = [
    md("""
    # Hindcast London — Noura Statistical Modeling: Unified Master Notebook

    **Primary team handover and review notebook.** This is the one notebook a reviewer needs to open first. It consolidates the distinct content of the historical Master Submission, audited Final Notebook, Public Release Evidence Audit, and Complete Workstream Handover.

    It is deliberately evidence-driven: all figures and tables are read from the package's actual records. It never retrains models, accesses protected final-test outcomes, modifies artifacts, or claims missing approvals.

    **Truthful release state:** technically documented handover; **not an officially accepted production release**. Phase 10A is `EXPERIMENTAL_NON_PROMOTABLE`.
    """),
    md("""
    ## Contents

    1. Environment, safety, and package inventory  
    2. Dataset identity, data validation, and contract  
    3. Forecast protocol and feature engineering  
    4. Exploratory data analysis  
    5. Deterministic benchmarks (N4)  
    6. ARIMA evidence and historical disclosure (N2)  
    7. SARIMAX evidence and Phase 10A experiment (N3)  
    8. Evaluation, common-support context, and skill  
    9. Explainability requirements and status (N5)  
    10. Reproducibility, persistence, and verification (N6)  
    11. N1–N6 contract matrix and artifacts  
    12. Public-release safety review, governance, and next handover steps
    """),
    code("""
    from pathlib import Path
    import hashlib, json, sys
    import pandas as pd
    import matplotlib.pyplot as plt
    from IPython.display import display, Markdown

    ROOT = Path.cwd().resolve()
    if not (ROOT / 'README.md').exists():
        ROOT = ROOT.parent
    assert (ROOT / 'README.md').exists(), 'Run from package root or notebooks directory.'
    print('Package root:', ROOT)
    print('Python:', sys.version.split()[0])
    print('Safety mode: evidence-only; no fitting/refitting, no final-test data access, no writes to scientific artifacts.')

    def read_json(rel):
        return json.loads((ROOT / rel).read_text(encoding='utf-8'))

    def frame_json(rel):
        x = read_json(rel)
        return pd.json_normalize(x, sep='.')

    def sha(rel):
        h = hashlib.sha256()
        with (ROOT / rel).open('rb') as f:
            for block in iter(lambda: f.read(1_048_576), b''):
                h.update(block)
        return h.hexdigest()
    """),
    md("""
    ## 1. Environment, safety, and package inventory

    This notebook replaces multiple reviewer-facing narratives, not their historical records. The older notebooks remain preserved in `notebooks/` for provenance. The package contains no raw dataset, model binary, final-test ledger, or production bundle; this is intentional public-safe packaging.
    """),
    code("""
    files = [p for p in ROOT.rglob('*') if p.is_file()]
    legacy_notebooks = [
        '01_Public_Release_Evidence_Audit.ipynb',
        'Noura_Statistical_Modeling_FINAL.ipynb',
        'Noura_Statistical_Modeling_Master_Submission.ipynb',
        'Noura_Complete_Statistical_Workstream_Handover.ipynb',
    ]
    inventory = pd.DataFrame({
        'package_files': [len(files)],
        'source_modules': [len(list((ROOT/'src/statistical').glob('*.py')))],
        'legacy_notebooks_preserved': [sum((ROOT/'notebooks'/n).exists() for n in legacy_notebooks)],
        'unified_notebook': ['notebooks/Noura_Statistical_Modeling_UNIFIED_Master.ipynb'],
    })
    display(inventory)
    """),
    md("""
    ## 2. Dataset identity, understanding, and data validation

    **Target:** `avg_kwh_per_complete_home`, measured in kWh per complete home-hour.

    The located supplied Parquet file was compared at schema, timestamp, and value level before package creation. Its byte serialization differs from the derived project file, but all 26 stored fields, timestamps, and values are identical. The BASE file shares the same 18 non-weather fields and target values.
    """),
    code("""
    dataset = read_json('docs/DATASET_VERIFICATION_REPORT.json')
    print('Dataset identity status:', dataset['status'])
    display(pd.DataFrame([dataset['supplied_dataset']]).T.rename(columns={0:'value'}))
    display(pd.DataFrame(dataset['comparisons']))
    """),
    md("""
    ## 3. Forecast protocol and feature engineering

    A recorded-midnight forecast origin issues 24 points: `h = 1…24`, `target_ts = origin + (h - 1) hours`. Only observations strictly before the origin can enter state or features. Forecast-day outcomes, home counts, and realized weather must not leak.

    Weather remains excluded from predictive modeling without authentic as-issued provenance. The feature contract below is a handover record, not permission to introduce unapproved features.
    """),
    code("""
    protocol = read_json('contracts/protocol_reference.json')
    features = pd.read_csv(ROOT/'contracts/features.csv')
    display(pd.DataFrame([protocol]))
    display(features)
    """),
    md("""
    ## 4. Exploratory data analysis — pre-test aggregates only

    The included EDA is aggregate and pre-test. It supports understanding seasonal/diurnal target behavior but is not a model-selection result and does not expose final-test outcomes.
    """),
    code("""
    eda = read_json('evidence/pretest_eda/summary.json')
    hourly = pd.read_csv(ROOT/'evidence/pretest_eda/hourly_profile.csv')
    weekday = pd.read_csv(ROOT/'evidence/pretest_eda/weekday_profile.csv')
    display(pd.DataFrame([eda]))
    fig, axes = plt.subplots(1, 2, figsize=(13, 4))
    axes[0].plot(hourly.iloc[:, 0], hourly.iloc[:, -1], marker='o')
    axes[0].set(title='Pre-test hourly target profile', xlabel=hourly.columns[0], ylabel=hourly.columns[-1])
    axes[1].bar(weekday.iloc[:, 0].astype(str), weekday.iloc[:, -1])
    axes[1].set(title='Pre-test weekday target profile', xlabel=weekday.columns[0], ylabel=weekday.columns[-1])
    plt.tight_layout(); plt.show()
    """),
    md("""
    ## 5. N4 — deterministic benchmark models

    The benchmark definitions are fixed:

    - Yesterday: `y[t−24h]`
    - Weekly: `y[t−168h]`
    - Four-week: mean of `y[t−168j]`, `j=1…4`, only when all four values are finite.

    The four-week benchmark must never use `nanmean`, partial averages, interpolation, or a fallback substitution. The staged report below is retained as evidence, while the experimental comparison is separately labelled.
    """),
    code("""
    benchmark = read_json('evidence/phase4/benchmark_report.json')
    display(pd.json_normalize({k: benchmark.get(k) for k in ['execution_status','run_id','notebook_identity','diagnostics','warnings','limitations']}, sep='.'))
    skills = read_json('evidence/phase10a/benchmark_skill_summary.json')
    display(pd.json_normalize(skills, sep='.'))
    """),
    md("""
    ## 6. N2 — ARIMA modeling, diagnostics, and disclosure

    Historical ARIMA attempts, diagnostics, candidate comparisons, and lineage are preserved. However, the audit found fit records that used pre-`2012-07-01` history. This is a protocol nonconformance, not a harmless formatting issue; it remains visibly disclosed and is not accepted as final guide-compliant CV evidence.
    """),
    code("""
    arima_window = read_json('evidence/historical_training_window_audit.json')
    arima_lineage = read_json('evidence/historical_prediction_lineage_audit.json')
    arima_cv = read_json('evidence/phase4/arima_cv_report.json')
    display(pd.json_normalize(arima_window, sep='.'))
    display(pd.json_normalize(arima_lineage, sep='.'))
    display(pd.json_normalize({k: arima_cv.get(k) for k in ['execution_status','run_id','diagnostics','warnings','limitations']}, sep='.'))
    """),
    md("""
    ## 7. N3 — SARIMAX modeling, feature controls, and Phase 10A experiment

    The package contains staged SARIMAX CV evidence and a later nine-feature interaction SARIMAX experiment. The experiment used the training window only and its validation replay is complete over 62 origins / 1,488 rows, but it remains **EXPERIMENTAL_NON_PROMOTABLE**. It neither selects a winner nor substitutes for B6/A4 governance.
    """),
    code("""
    sarimax_cv = read_json('evidence/phase4/sarimax_cv_report.json')
    p10_metrics = read_json('evidence/phase10a/validation_metrics.json')
    display(pd.json_normalize({k: sarimax_cv.get(k) for k in ['execution_status','run_id','diagnostics','warnings','limitations']}, sep='.'))
    display(pd.DataFrame([p10_metrics.get('metrics', {})]))
    print('Phase 10A validation completeness:', p10_metrics.get('complete'), '| origins:', p10_metrics.get('expected_origins'), '| predictions:', p10_metrics.get('prediction_rows'))
    """),
    md("""
    ## 8. Model evaluation, common support, daily/horizon diagnostics, and skill

    MAE, RMSE, Bias, and R² describe distinct aspects of error. Skill is reported as `1 - MAE_model / MAE_reference` on common eligible support. A high R² does not override negative benchmark skill. The experimental SARIMAX Interaction candidate underperformed the supplied benchmarks on MAE; this notebook does not select a new winner.
    """),
    code("""
    daily = pd.read_csv(ROOT/'evidence/phase10a/daily_metrics.csv')
    horizon = pd.read_csv(ROOT/'evidence/phase10a/horizon_metrics.csv')
    display(daily.head())
    display(horizon)
    fig, axes = plt.subplots(1, 2, figsize=(13,4))
    dnums = [c for c in daily.columns if pd.api.types.is_numeric_dtype(daily[c])]
    hnums = [c for c in horizon.columns if pd.api.types.is_numeric_dtype(horizon[c])]
    if len(dnums) > 1:
        axes[0].plot(daily[dnums[0]], daily[dnums[-1]], marker='o')
        axes[0].set(title='Experimental validation daily diagnostic', xlabel=dnums[0], ylabel=dnums[-1])
    if len(hnums) > 1:
        axes[1].plot(horizon[hnums[0]], horizon[hnums[-1]], marker='o')
        axes[1].set(title='Experimental validation horizon diagnostic', xlabel=hnums[0], ylabel=hnums[-1])
    plt.tight_layout(); plt.show()
    """),
    md("""
    ## 9. N5 — explainability

    The explainability contract requires an eight-part forecast key and additive reconciliation: `point = base + sum(contributions)`. ARIMA uses an auditable last-innovation approach and SARIMAX uses reference-exogenous attribution. The package preserves methodology and contract evidence, but does **not** claim accepted final XAI: that requires an approved final refit and its dependent governance gates.
    """),
    code("""
    compliance = pd.read_csv(ROOT/'docs/GUIDE_COMPLIANCE_MATRIX.csv')
    xai_rows = compliance[compliance.astype(str).apply(lambda r: r.str.contains('N5|XAI|statL|statG', case=False, regex=True).any(), axis=1)]
    display(xai_rows)
    """),
    md("""
    ## 10. N6 — persistence, fresh-process reload, and reproducibility

    The Phase 10A pickle was loaded in fresh processes and produced repeatable 24-horizon output. This is a **fresh-load repeatability** result—not original in-memory versus reloaded parity—because the pre-serialization baseline was not retained. The serialization warning and its investigation are included without being hidden.
    """),
    code("""
    reload_check = read_json('evidence/phase10a/fresh_load_repeatability.json')
    serialization = read_json('evidence/phase10a/serialization_warning_investigation.json')
    display(pd.json_normalize(reload_check, sep='.'))
    display(pd.json_normalize(serialization, sep='.'))
    """),
    md("""
    ## 11. Implementation map and retained builder provenance

    The original builder script is retained for reproducibility. This unified notebook has its own generator, which merges the prior reviewer notebooks semantically rather than concatenating duplicated cells. Reusable Python modules remain included for implementation review.
    """),
    code("""
    modules=[]
    for p in sorted((ROOT/'src/statistical').glob('*.py')):
        lines=[line.strip() for line in p.read_text(encoding='utf-8').splitlines() if line.strip()]
        modules.append({'module':str(p.relative_to(ROOT)), 'bytes':p.stat().st_size, 'opening':lines[0][:120] if lines else ''})
    display(pd.DataFrame(modules))
    builder_paths = ['notebooks/build_complete_master_notebook.py', 'notebooks/build_unified_master_notebook.py']
    display(pd.DataFrame([{'builder':x, 'exists':(ROOT/x).exists(), 'sha256':sha(x) if (ROOT/x).exists() else None} for x in builder_paths]))
    """),
    md("""
    ## 12. N1–N6 contract ledger and public-release evidence audit

    The following contract matrices distinguish implementation, experimental evidence, methodology-only statements, and genuine blockers. This prevents the notebook from treating explanation as acceptance. The public release audit safety assertions are also read below.
    """),
    code("""
    deliverables = pd.read_csv(ROOT/'docs/GUIDE_DELIVERABLE_AUDIT.csv')
    display(deliverables)
    display(compliance)
    """),
    code("""
    audit_nb = ROOT/'notebooks/01_Public_Release_Evidence_Audit.ipynb'
    print('Public-release audit notebook preserved:', audit_nb.exists())
    print('Public release boundaries: no raw datasets, final-test ledger, model binary, or production bundle are included.')
    """),
    md("""
    ## 13. Governance, final handover, and what the team continues

    **Noura’s work is ready for technical review through this one notebook and the linked package artifacts.** It is not final scientific acceptance. The remaining team-controlled decisions are authentic A4.cv/A4.freeze and B6.select evidence, followed—only when authorized—by controlled final refit, final XAI, cold-reload acceptance, and release integration.
    """),
    code("""
    blockers = (ROOT/'docs/UNRESOLVED_BLOCKERS.md').read_text(encoding='utf-8')
    display(Markdown(blockers))
    source_map = pd.read_csv(ROOT/'docs/MASTER_SOURCE_MAP.csv')
    display(source_map)
    """),
    md("""
    ## 14. Unified notebook contract verification and sign-off

    This check proves that the principal files displayed in this notebook exist in the package and records their hashes. It is a traceability check—not a replacement for external governance approval.
    """),
    code("""
    required = [
        'docs/DATASET_VERIFICATION_REPORT.md', 'docs/GUIDE_COMPLIANCE_REPORT.md',
        'docs/GUIDE_DELIVERABLE_AUDIT.csv', 'docs/UNRESOLVED_BLOCKERS.md',
        'evidence/phase4/arima_cv_report.json', 'evidence/phase4/sarimax_cv_report.json',
        'evidence/phase4/benchmark_report.json', 'evidence/phase10a/validation_metrics.json',
        'evidence/phase10a/fresh_load_repeatability.json',
    ]
    checks = pd.DataFrame([{'artifact':r, 'exists':(ROOT/r).exists(), 'sha256':sha(r) if (ROOT/r).exists() else None} for r in required])
    display(checks)
    assert checks.exists.all(), 'Required evidence missing.'
    print('UNIFIED HANDOVER COMPLETE: presentation evidence verified. Official acceptance remains limited by documented external gates.')
    """),
]

nbf.write(nb, OUT)
print(OUT)
