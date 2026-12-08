"""Automated scientific integrity, leakage, persistence, and portability tests for v2/statistical/."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

STAT_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = STAT_DIR.parents[1]
if str(STAT_DIR) not in sys.path:
    sys.path.insert(0, str(STAT_DIR))

import stat_contracts as sc
import statistical_pipeline as sp


def test_canonical_base_integrity_and_ratio():
    base = sc.load_canonical_base(REPO_ROOT)
    assert len(base) == 19864 and base.shape[1] == 18
    assert base["hour_start"].is_monotonic_increasing and base["hour_start"].is_unique
    assert pd.isna(base.iloc[-1][sc.TARGET]) and base.iloc[:-1][sc.TARGET].notna().all()


def test_train_start_and_exclusive_boundary_no_overlap():
    base = sc.load_canonical_base(REPO_ROOT)
    f1 = sc.select_fit_rows(base, "2013-02-01T00:00:00")
    val_tr = sc.select_fit_rows(base, sc.VALIDATION_START)
    fin_tr = sc.select_fit_rows(base, sc.TEST_START)
    assert len(f1) == 5160 and f1["hour_start"].max() == pd.Timestamp("2013-01-31T23:00:00")
    assert len(val_tr) == 8760 and val_tr["hour_start"].max() == pd.Timestamp("2013-06-30T23:00:00")
    assert len(fin_tr) == 10248 and fin_tr["hour_start"].max() == pd.Timestamp("2013-08-31T23:00:00")


def test_canonical_feature_month_harmonics_and_weather_fallback():
    mrows = sc.load_canonical_model_rows(REPO_ROOT, verify_month_harmonics=True)
    assert len(mrows) == 14568
    assert (mrows["weather_available"] == False).all()  # noqa: E712


def test_stat_features_csv_request_and_selected_contract():
    df = pd.read_csv(REPO_ROOT / "v2/out/stat/features.csv")
    assert list(df.columns) == sc.FEATURE_COLUMNS
    assert not df.duplicated(sc.FEATURE_KEY).any()
    ar_sel = df[(df["method_id"] == "arima") & (df["stage"] == "selected")]
    assert len(ar_sel) == 1 and json.loads(ar_sel["ordered_features"].iloc[0]) == []
    sx_sel = df[(df["method_id"] == "sarimax") & (df["stage"] == "selected") & (df["chosen"].astype(str).str.lower() == "true")]
    chosen_feats = [f for s in sx_sel["ordered_features"] for f in json.loads(s)]
    assert chosen_feats == sp.SARIMAX_10


def test_24h_midnight_origin_and_validation_rejects_defects():
    o = pd.Timestamp("2013-09-01T00:00:00")
    good = pd.DataFrame({
        "method_id": "arima", "config_id": "c", "fit_id": "f", "phase": "test", "fold_id": "none",
        "origin": o, "target_ts": pd.date_range(o, periods=24, freq="h"),
        "h": np.arange(1, 25, dtype=np.int8), "y_true": np.ones(24), "y_pred": np.ones(24), "role": "finalist",
    }, columns=sc.PRED_COLUMNS)
    sc.validate_pred_df(good)
    with pytest.raises(ValueError):
        sc.validate_pred_df(good.iloc[:-1])
    bad_ts = good.copy()
    bad_ts.loc[0, "target_ts"] = o + pd.Timedelta(hours=1)
    with pytest.raises(ValueError):
        sc.validate_pred_df(bad_ts)


def test_csv_strict_lowercase_booleans_and_empty_nulls(tmp_path: Path):
    df = pd.DataFrame({"a": [True, False, None], "b": [1.0, np.nan, 3.0]})
    p = sc.write_csv_strict(df, tmp_path / "strict.csv", bool_columns=("a",))
    lines = p.read_text(encoding="utf-8").splitlines()
    assert lines == ["a,b", "true,1.0", "false,", ",3.0"]


def test_governance_gates_phase2d_stop_boundary_and_mock(tmp_path: Path):
    # Real repository has A2.lock..A4.final approved; A5.slice/A5.candidate/A6 MUST remain blocked!
    res_ok = sc.check_approval_gates(
        REPO_ROOT,
        required_gates=["A2.lock", "A3.weather", "A3.features", "A3.data", "A4.cv", "A4.freeze", "A4.final"],
        raise_on_block=True,
    )
    assert res_ok.authorized and res_ok.protocol_version == "2.0" and res_ok.protocol_status == "approved"
    assert res_ok.gate_statuses["A4.final"] == "approved"
    for blocked in (["A5.slice"], ["A5.candidate"], ["A6"]):
        with pytest.raises(sc.GateBlockedError):
            sc.check_approval_gates(REPO_ROOT, required_gates=blocked, raise_on_block=True)

    # Mock repo with draft protocol must block A2.lock
    (tmp_path / "v2/config").mkdir(parents=True)
    (tmp_path / "v2/docs").mkdir(parents=True)
    (tmp_path / "v2/config/protocol.json").write_text(json.dumps({"version": "2.0-draft", "status": "draft"}), encoding="utf-8")
    (tmp_path / "v2/docs/acceptance.md").write_text("## Approval Gates\n| Checkpoint | R | Status |\n|---|---|---|\n| A2.lock | P | Pending |\n", encoding="utf-8")
    with pytest.raises(sc.GateBlockedError):
        sc.check_approval_gates(tmp_path, required_gates=["A2.lock"], raise_on_block=True)


def test_real_cv_val_test_statistical_ledgers_benchmarks_and_xai():
    stat_out = REPO_ROOT / "v2/out/stat"
    ben_p = pd.read_parquet(REPO_ROOT / "v2/out/benchmarks/predictions.parquet")
    stat_p = pd.read_parquet(stat_out / "predictions.parquet")
    stat_f = pd.read_csv(stat_out / "fits.csv")
    stat_m = pd.read_csv(stat_out / "metrics.csv")
    stat_l = pd.read_parquet(stat_out / "local_xai.parquet")
    stat_g = pd.read_csv(stat_out / "global_xai.csv")

    for df in (ben_p, stat_p, stat_f, stat_m, stat_l, stat_g):
        assert set(df["phase"].unique()) == {"cv", "validation", "test"}

    # Exact benchmark counts & pinned 2013-02-04 h=20 check
    assert len(ben_p) == 28224
    sc.validate_pred_df(ben_p)
    wk_pin = ben_p[(ben_p["method_id"] == "weekly") & (ben_p["origin"] == pd.Timestamp("2013-02-04")) & (ben_p["h"] == 20)].iloc[0]
    assert abs(float(wk_pin["y_true"]) - 0.802572132099) < 1e-10
    assert abs(float(wk_pin["y_pred"]) - 0.830417486193) < 1e-10

    # Statistical predictions, fits, metrics, honest non-convergence preserved
    sc.validate_pred_df(stat_p)
    assert not stat_f.duplicated(sc.FIT_KEY).any()
    assert not stat_m.duplicated(sc.METRIC_KEY).any()
    def_f = stat_f[stat_f["config_id"] == "sarimax_installed_default"]
    assert len(def_f) == 7 and (def_f["eligible"].astype(str).str.lower() == "false").all()

    # Independent metric recomputation (<= 1e-10)
    recomp = sp.compute_metrics_table(stat_p).sort_values(sc.METRIC_KEY).reset_index(drop=True)
    stored = stat_m.sort_values(sc.METRIC_KEY).reset_index(drop=True)
    assert len(recomp) == len(stored)
    for col in ("mae", "rmse", "bias", "r2"):
        assert np.allclose(recomp[col].to_numpy(float), stored[col].to_numpy(float), atol=sc.METRIC_RECOMP_ATOL, rtol=0.0, equal_nan=True)

    # Full XAI reconciliation across CV + Val + Test (103,488 local rows)
    assert len(stat_l) == 103488
    sc.validate_global_xai_df(stat_g)
    for m in ("arima", "sarimax"):
        sub_l = stat_l[stat_l["method_id"] == m]
        sub_p = stat_p[stat_p["fit_id"].isin(set(sub_l["fit_id"].unique()))]
        err = sc.validate_local_xai_df(sub_l, sub_p, atol=sc.ARIMA_ATOL)
        assert err <= sc.ARIMA_ATOL


def test_persisted_statistical_bundles_and_fresh_subprocess_cold_reload():
    for mid, hist_rel in [("arima", "Task 2/eda_hourly_history.parquet"), ("sarimax", "v2/data/derived/model_rows.parquet")]:
        bp = REPO_ROOT / f"v2/models/{mid}/bundle.zip"
        mp = REPO_ROOT / f"v2/models/{mid}/metadata.json"
        meta = sc.validate_bundle_metadata(bp, mp)
        assert meta["state_cutoff"] == "2013-08-31T23:00:00"
        assert meta["train_end"] == "2013-09-01T00:00:00"
        assert meta["n_train"] == 10248

        proc = subprocess.run(
            [
                sys.executable, str(STAT_DIR / "reload_check.py"),
                "--bundle", str(bp), "--metadata", str(mp),
                "--history", str(REPO_ROOT / hist_rel),
                "--predictions", str(REPO_ROOT / "v2/out/stat/predictions.parquet"),
                "--local-xai", str(REPO_ROOT / "v2/out/stat/local_xai.parquet"),
                "--origins", "2013-09-01T00:00:00",
            ],
            cwd=str(REPO_ROOT), capture_output=True, text=True, check=True,
        )
        rep = json.loads(proc.stdout)
        assert rep["passed"] and rep["checks"][0]["max_pred_abs_err"] <= sc.ARIMA_ATOL
        assert rep["checks"][0]["max_xai_abs_err"] <= sc.ARIMA_ATOL
        assert rep["checks"][0]["fit_called"] is False
        if mid == "sarimax":
            assert rep["missing_col_rejected"] is True


def test_statistical_portability_no_scratch_references():
    needles = (".gemini", "antigravity", "nour soft", "hindcast_scientific_recovery")
    for p in STAT_DIR.rglob("*"):
        if not p.is_file() or "__pycache__" in p.parts or p.suffix in {".pyc"}:
            continue
        txt = p.read_text(encoding="utf-8", errors="ignore").lower()
        for nd in needles:
            if p.name == "test_statistical_foundation.py":
                continue
            assert nd not in txt, f"Non-portable string '{nd}' found in {p.relative_to(REPO_ROOT)}"
