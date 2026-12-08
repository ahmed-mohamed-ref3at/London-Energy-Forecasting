"""Automated scientific integrity, leakage, persistence, comparison, and portability tests for v2/ml/."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ML_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_DIR.parents[1]
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

import ml_contracts as mc
import ml_pipeline as mp

FROZEN_SEL_EXPECTED_SHA = "a4cbf6b477519914b88c0d1d17ca9e75135e9b1938318b87778a49fa00dd0177"


def test_ml_features_csv_request_and_selected_contract():
    df = pd.read_csv(REPO_ROOT / "v2/out/ml/features.csv")
    assert list(df.columns) == mc.FEATURE_COLUMNS
    assert not df.duplicated(mc.FEATURE_KEY).any()
    for mid, cfg in [("ridge", "ridge_cal_int_lag_hist_a0p1"), ("xgboost", "xgb_cal_int_lag_hist_default")]:
        sel_rows = df[(df["method_id"] == mid) & (df["config_id"] == cfg) & (df["stage"] == "selected") & (df["chosen"].astype(str).str.lower() == "true")]
        feats = [f for s in sel_rows["ordered_features"] for f in json.loads(s)]
        assert feats == mp.ALL_15


def test_ml_governance_gates_phase2d_stop_boundary_and_mock(tmp_path: Path):
    res_ok = mc.check_approval_gates(
        REPO_ROOT,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze", "A4.final"],
        raise_on_block=True,
    )
    assert res_ok.authorized and res_ok.gate_statuses["A4.final"] == "approved"
    for blocked in (["A5.slice"], ["A5.candidate"], ["A6"]):
        with pytest.raises(mc.GateBlockedError):
            mc.check_approval_gates(REPO_ROOT, required_gates=blocked, raise_on_block=True)

    # Mock unfrozen selection must block A4.freeze
    (tmp_path / "v2/config").mkdir(parents=True)
    (tmp_path / "v2/docs").mkdir(parents=True)
    (tmp_path / "v2/comparison").mkdir(parents=True)
    (tmp_path / "v2/config/protocol.json").write_text(json.dumps({"version": "2.0", "status": "approved"}), encoding="utf-8")
    (tmp_path / "v2/docs/acceptance.md").write_text("## Approval Gates\n| Checkpoint | R | Status |\n|---|---|---|\n| A4.freeze | P | Approved |\n", encoding="utf-8")
    (tmp_path / "v2/comparison/selection.json").write_text(json.dumps({"status": "proposed"}), encoding="utf-8")
    with pytest.raises(mc.GateBlockedError):
        mc.check_approval_gates(tmp_path, required_gates=["A4.freeze"], raise_on_block=True)


def test_frozen_selection_immutability_and_task3_reference_closure():
    sel_p = REPO_ROOT / "v2/comparison/selection.json"
    assert mc.file_sha256(sel_p) == FROZEN_SEL_EXPECTED_SHA
    sel = json.loads(sel_p.read_text(encoding="utf-8"))
    assert sel["status"] == "frozen"
    assert sel["best_trained"] == "xgboost"
    assert sel["best_benchmark"] == "weekly"
    assert sel["selection_rationale"]["trained_min_validation_family"] == "sarimax"

    ml_f = pd.read_csv(REPO_ROOT / "v2/out/ml/fits.csv")
    ref_val = ml_f[(ml_f["config_id"] == "xgb_cal_reference") & (ml_f["phase"] == "validation")].iloc[0]
    p_ref = json.loads(ref_val["params"])
    assert p_ref["historical_task3_verified"] is True and p_ref["historical_task3_id"] == "XGBoost-09"
    assert p_ref["max_depth"] == 6 and p_ref["learning_rate"] == 0.03 and p_ref["n_estimators"] == 150


def test_real_cv_val_test_ml_ledgers_and_xai_integrity():
    ml_out = REPO_ROOT / "v2/out/ml"
    ml_p = pd.read_parquet(ml_out / "predictions.parquet")
    ml_f = pd.read_csv(ml_out / "fits.csv")
    ml_m = pd.read_csv(ml_out / "metrics.csv")
    ml_l = pd.read_parquet(ml_out / "local_xai.parquet")
    ml_g = pd.read_csv(ml_out / "global_xai.csv")

    for df in (ml_p, ml_f, ml_m, ml_l, ml_g):
        assert set(df["phase"].unique()) == {"cv", "validation", "test"}

    mc.validate_pred_df(ml_p)
    assert not ml_f.duplicated(mc.FIT_KEY).any()
    assert not ml_m.duplicated(mc.METRIC_KEY).any()

    # Independent metric recomputation (<= 1e-10)
    recomp = mp.compute_metrics_table(ml_p).sort_values(mc.METRIC_KEY).reset_index(drop=True)
    stored = ml_m.sort_values(mc.METRIC_KEY).reset_index(drop=True)
    assert len(recomp) == len(stored)
    for col in ("mae", "rmse", "bias", "r2"):
        assert np.allclose(recomp[col].to_numpy(float), stored[col].to_numpy(float), atol=mc.METRIC_RECOMP_ATOL, rtol=0.0, equal_nan=True)

    # Full XAI reconciliation across CV + Val + Test (282,240 local rows)
    assert len(ml_l) == 282240
    mc.validate_global_xai_df(ml_g)
    for m, atol in [("ridge", mc.RIDGE_ATOL), ("xgboost", mc.XGBOOST_ATOL)]:
        sub_l = ml_l[ml_l["method_id"] == m]
        sub_p = ml_p[ml_p["fit_id"].isin(set(sub_l["fit_id"].unique()))]
        err = mc.validate_local_xai_df(sub_l, sub_p, atol=atol)
        assert err <= atol
        non_null = sub_l[sub_l["source_ts"].notna()]
        assert (pd.to_datetime(non_null["source_ts"]) < pd.to_datetime(non_null["origin"])).all()


def test_persisted_ml_bundles_and_fresh_subprocess_cold_reload():
    for mid, atol in [("ridge", mc.RIDGE_ATOL), ("xgboost", mc.XGBOOST_ATOL)]:
        bp = REPO_ROOT / f"v2/models/{mid}/bundle.zip"
        mp_p = REPO_ROOT / f"v2/models/{mid}/metadata.json"
        meta = mc.validate_ml_bundle_metadata(bp, mp_p)
        assert meta["state_cutoff"] == "2013-08-31T23:00:00"
        assert meta["train_end"] == "2013-09-01T00:00:00"
        assert meta["n_train"] == 10248
        if mid == "xgboost":
            assert meta["iteration_range"] == [0, 100]

        proc = subprocess.run(
            [
                sys.executable, str(ML_DIR / "reload_check.py"),
                "--bundle", str(bp), "--metadata", str(mp_p),
                "--features", str(REPO_ROOT / "v2/data/derived/model_rows.parquet"),
                "--predictions", str(REPO_ROOT / "v2/out/ml/predictions.parquet"),
                "--local-xai", str(REPO_ROOT / "v2/out/ml/local_xai.parquet"),
                "--origins", "2013-09-01T00:00:00", "2013-11-30T00:00:00", "2014-02-27T00:00:00",
            ],
            cwd=str(REPO_ROOT), capture_output=True, text=True, check=True,
        )
        rep = json.loads(proc.stdout)
        assert rep["passed"] and rep["missing_col_rejected"] is True and len(rep["checks"]) == 3
        for c in rep["checks"]:
            assert c["max_pred_abs_err"] <= atol and c["max_xai_abs_err"] <= atol and c["fit_called"] is False


def test_unified_comparison_sco_cas_bootstrap_and_slice_rules():
    # 1. Coverage band frozen Y4 boundaries
    cb = mc.assign_coverage_band(pd.Series([0, np.nan, 4758.0, 4758.1, 5262.5, 5512.0, 5513.0]))
    assert list(cb) == ["missing", "missing", "Q1", "Q2", "Q2", "Q3", "Q4"]

    # 2. Peak-hour earliest-hour tie-breaking
    o = pd.Timestamp("2020-09-01T00:00:00")
    yt = np.full(24, 0.3); yt[18] = 0.9; yt[19] = 0.9
    yp = np.full(24, 0.3); yp[20] = 0.85; yp[21] = 0.85
    pk_df = pd.DataFrame({"origin": o, "h": np.arange(1, 25), "y_true": yt, "y_pred": yp})
    pk_err, pk_n = mp.compute_peak_hour_abs_error(pk_df)
    assert pk_n == 1 and pk_err == 2.0

    # 3. Real SCO & CAS validation + single contracted CI row check
    sco = pd.read_csv(REPO_ROOT / "v2/comparison/scores.csv")
    cas = pd.read_csv(REPO_ROOT / "v2/comparison/cases.csv")
    mc.validate_sco_df(sco)
    mc.validate_cas_df(cas)
    assert set(sco["phase"].unique()) == {"cv", "validation", "test"}
    assert len(cas) == 5 and set(cas["reason"]) == mc.VALID_CAS_REASONS

    ci_rows = sco[sco["interval_low"].notna() | sco["interval_high"].notna()]
    assert len(ci_rows) == 1
    r0 = ci_rows.iloc[0]
    assert (r0["phase"], r0["fold_id"], r0["method_id"], r0["ref_id"], r0["slice"], r0["slice_value"], r0["metric"]) == (
        "test", "none", "xgboost", "weekly", "all", "all", "paired_mae_delta"
    )
    assert float(r0["interval_low"]) < float(r0["interval_high"]) < 0.0

    # 4. Bootstrap determinism
    rng_arr = np.linspace(-0.02, 0.01, 180)
    b1 = mp.paired_moving_block_bootstrap(rng_arr, block_length=7, n_replicates=200, seed=42)
    b2 = mp.paired_moving_block_bootstrap(rng_arr, block_length=7, n_replicates=200, seed=42)
    assert b1 == b2


def test_ml_portability_no_scratch_references():
    needles = (".gemini", "antigravity", "nour soft", "hindcast_scientific_recovery")
    for p in ML_DIR.rglob("*"):
        if not p.is_file() or "__pycache__" in p.parts or p.suffix in {".pyc"}:
            continue
        if p.name == "test_ml_foundation.py":
            continue
        txt = p.read_text(encoding="utf-8", errors="ignore").lower()
        for nd in needles:
            assert nd not in txt, f"Non-portable string '{nd}' found in {p.relative_to(REPO_ROOT)}"
