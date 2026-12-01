#!/usr/bin/env python3
"""Regression & Anti-Leakage Verification Suite for Hindcast London V2 (Tasks Y1-Y6).

Run from the repository root using either:
  python v2/data_prep/tests/test_youssef_pipeline.py
or:
  pytest v2/data_prep/tests/test_youssef_pipeline.py
"""

from __future__ import annotations

import importlib.util
import json
import math
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[3]
V2_ROOT = REPO_ROOT / "v2"
BASE_PATH = REPO_ROOT / "Task 2" / "eda_hourly_history.parquet"
ENRICH_PATH = V2_ROOT / "data" / "derived" / "energy_weather_hourly.parquet"
WXRAW_PATH = V2_ROOT / "data" / "raw_weather" / "source_extract.zip"
WEATHER_MD_PATH = V2_ROOT / "docs" / "weather.md"
MODEL_ROWS_PATH = V2_ROOT / "data" / "derived" / "model_rows.parquet"
ORIGINS_PATH = V2_ROOT / "data" / "derived" / "origins.csv"
DICT_PATH = V2_ROOT / "features" / "dictionary.csv"
AVAIL_PATH = V2_ROOT / "features" / "availability.csv"
SCREEN_PATH = V2_ROOT / "features" / "screening.csv"
ANALYTICS_DIR = V2_ROOT / "analytics"
JOYCE_REAL_PATH = V2_ROOT / "data_prep" / "joyce_dev_slice_20130204.json"
JOYCE_SYNTH_PATH = V2_ROOT / "data_prep" / "joyce_synthetic_fixture.json"


def _load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


Y123 = _load_module(V2_ROOT / "data_prep" / "run_y1_y2_y3.py", "hindcast_run_y1_y2_y3")
Y56 = _load_module(V2_ROOT / "data_prep" / "build_features_and_origins.py", "hindcast_build_features_and_origins")
Y4 = _load_module(V2_ROOT / "analytics" / "build_analytics.py", "hindcast_build_analytics")


class TestHindcastYoussefPipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.base_df = pd.read_parquet(BASE_PATH) if BASE_PATH.exists() else None
        cls.enrich_df = pd.read_parquet(ENRICH_PATH)
        cls.model_rows = pd.read_parquet(MODEL_ROWS_PATH)

    # ------------------------------------------------------------------
    # A. Baseline and Weather
    # ------------------------------------------------------------------
    def test_a1_canonical_baseline_certification(self) -> None:
        if not BASE_PATH.exists():
            self.skipTest(f"Canonical BASE not present at {BASE_PATH}")
        df, audit = Y123.verify_y1(BASE_PATH)
        self.assertEqual(len(df), 19864)
        self.assertEqual(audit["git_blob_sha1"], "ae8c0f3b9a79365153f217c5aa47f12e159b325f")
        self.assertEqual(audit["non_1h_gaps"], 0)
        self.assertEqual(audit["homes_complete_eq_0"], 1)
        self.assertTrue(audit["terminal_null_preserved"])
        self.assertEqual(audit["dst_windows_hours"], {"2012-03-25": 4, "2012-10-28": 4, "2013-03-31": 4, "2013-10-27": 4})

    def test_a2_wxraw_archive_join_and_weather_doc(self) -> None:
        self.assertTrue(WXRAW_PATH.exists())
        with zipfile.ZipFile(WXRAW_PATH, "r") as zf:
            self.assertEqual(set(zf.namelist()), {"source.json", "manifest.json"})
            source = json.loads(zf.read("source.json").decode("utf-8"))
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))

        self.assertEqual(manifest["retrieval_utc"], "2026-11-30T12:20:12Z")
        self.assertFalse(manifest["predictive_eligibility"]["known_at_issue"])

        # Independently verify join & wet-hour u+1h precipitation alignment
        hourly = source["hourly"]
        wx_ts = pd.to_datetime(hourly["time"], format="%Y-%m-%dT%H:%M").astype("datetime64[us]")
        wx_temp = pd.Series(pd.to_numeric(hourly["temperature_2m"]), index=wx_ts)
        wx_prec = pd.Series(pd.to_numeric(hourly["precipitation"]), index=wx_ts)

        enr = self.enrich_df
        self.assertEqual(enr.shape, (19864, 26))
        if self.base_df is not None:
            pd.testing.assert_frame_equal(
                enr[list(self.base_df.columns)], self.base_df, check_dtype=True, check_exact=True
            )
        np.testing.assert_allclose(
            enr["wx_temp_c"].to_numpy(),
            wx_temp.reindex(enr["hour_start"]).to_numpy(dtype="float64"),
            rtol=0.0,
            atol=0.0,
        )
        np.testing.assert_allclose(
            enr["wx_precip_mm"].to_numpy(),
            wx_prec.reindex(enr["hour_start"] + pd.Timedelta(hours=1)).to_numpy(dtype="float64"),
            rtol=0.0,
            atol=0.0,
        )
        wet_row = enr[enr["hour_start"] == pd.Timestamp("2011-11-29 16:00:00")].iloc[0]
        self.assertAlmostEqual(float(wet_row["wx_precip_mm"]), 1.6, places=12)
        self.assertTrue((enr["clock_status"] == "assumed_gmt").all())
        self.assertTrue((enr["wx_match_status"] == "full").all())

        # Weather documentation completeness
        wmd = WEATHER_MD_PATH.read_text(encoding="utf-8")
        for token in ["2026-11-30T12:20:12Z", "2012-03-25", "2012-10-28", "2013-03-31", "2013-10-27", "BST", "Ahmed Refaat", "Noura", "Bishoy", "Joyce", "source_extract.zip"]:
            self.assertIn(token, wmd)

    # ------------------------------------------------------------------
    # B. Analytics (Standalone, Corrected Support, Matched Recurrence)
    # ------------------------------------------------------------------
    def test_b1_analytics_tables_keys_and_corrected_support(self) -> None:
        prof = pd.read_csv(ANALYTICS_DIR / "profiles.csv", dtype={"period": str, "hour_bin": str})
        days = pd.read_parquet(ANALYTICS_DIR / "days.parquet")
        cov = pd.read_csv(ANALYTICS_DIR / "coverage.csv", dtype={"period": str})
        wbins = pd.read_csv(ANALYTICS_DIR / "weather_bins.csv", dtype={"period": str, "hour_bin": str})
        wassoc = pd.read_csv(ANALYTICS_DIR / "weather_assoc.csv", dtype={"period": str, "hour_bin": str})
        recur = pd.read_csv(ANALYTICS_DIR / "recurrence.csv", dtype={"period": str})

        self.assertFalse(prof.duplicated(subset=["period", "season", "day_type", "weekday", "hour_bin", "measure", "stat"]).any())
        self.assertFalse(days.duplicated(subset=["date"]).any())
        self.assertFalse(cov.duplicated(subset=["period", "count_band", "stat"]).any())
        self.assertFalse(wbins.duplicated(subset=["period", "season", "day_type", "time_band", "hour_bin", "field", "bin", "adjustment", "stat"]).any())
        self.assertFalse(wassoc.duplicated(subset=["period", "season", "day_type", "time_band", "hour_bin", "field", "adjustment", "stat"]).any())
        self.assertFalse(recur.duplicated(subset=["period", "season", "day_type", "lag_hours", "measure", "stat"]).any())

        # Corrected coverage.csv median_y support counts (all 6 previously defective rows)
        expected_cov = {
            ("all", "all"): (19863, 828, False),
            ("all", "missing"): (0, 0, True),
            ("2014", "all"): (1392, 58, False),
            ("2014", "missing"): (0, 0, True),
            ("2014-02", "all"): (648, 27, False),
            ("2014-02", "missing"): (0, 0, True),
        }
        for (per, band), (eh, ed, is_na) in expected_cov.items():
            row = cov[(cov["period"] == per) & (cov["count_band"] == band) & (cov["stat"] == "median_y")].iloc[0]
            self.assertEqual(int(row["n_hours"]), eh, f"median_y n_hours wrong for {per}/{band}")
            self.assertEqual(int(row["n_days"]), ed, f"median_y n_days wrong for {per}/{band}")
            self.assertEqual(bool(pd.isna(row["value"])), is_na)

        # Other coverage stats still count total hours including terminal row on all/missing
        row_rep = cov[(cov["period"] == "all") & (cov["count_band"] == "missing") & (cov["stat"] == "median_homes_reporting")].iloc[0]
        self.assertEqual(int(row_rep["n_hours"]), 1)
        self.assertEqual(float(row_rep["value"]), 4987.0)

        # Corrected profiles.csv evening_minus_overnight n_hours = 11 * n_days
        contrasts = prof[prof["measure"] == "evening_minus_overnight"]
        self.assertTrue((contrasts["n_hours"] == contrasts["n_days"] * 11).all())
        p19 = prof[(prof["period"] == "all") & (prof["season"] == "all") & (prof["day_type"] == "all") & (prof["weekday"] == "all") & (prof["hour_bin"] == "19") & (prof["measure"] == "hourly_panel_energy") & (prof["stat"] == "median")].iloc[0]
        self.assertAlmostEqual(float(p19["value"]), 0.672076, places=5)

        # Days checks
        self.assertEqual(len(days), 829)
        self.assertEqual(int((days["n_hours"] == 24).sum()), 827)

        # Matched support between lag_hours=24 and lag_hours=168 in every slice of recurrence.csv
        piv = recur[recur["measure"] == "level_pair"].pivot(
            index=["period", "season", "day_type"], columns="lag_hours", values="n_hours"
        )
        self.assertTrue((piv[24] == piv[168]).all())
        self.assertEqual(int(piv.loc[("all", "all", "all"), 24]), 19695)
        self.assertEqual(int(piv.loc[("train", "all", "all"), 24]), 8760)

    def test_b2_standalone_analytics_runs_without_model_rows(self) -> None:
        src_text = (ANALYTICS_DIR / "build_analytics.py").read_text(encoding="utf-8")
        self.assertNotIn("MODEL_ROWS_PATH", src_text)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            enr_dst = tmp_root / "v2" / "data" / "derived" / "energy_weather_hourly.parquet"
            enr_dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ENRICH_PATH, enr_dst)
            script_dst = tmp_root / "v2" / "analytics" / "build_analytics.py"
            script_dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ANALYTICS_DIR / "build_analytics.py", script_dst)

            proc = subprocess.run(
                [sys.executable, str(script_dst), "--root", str(tmp_root / "v2")],
                cwd=tmp_root,
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc.returncode, 0, f"Standalone analytics failed:\n{proc.stderr}")
            for fname in ["profiles.csv", "days.parquet", "coverage.csv", "weather_bins.csv", "weather_assoc.csv", "recurrence.csv"]:
                self.assertTrue((tmp_root / "v2" / "analytics" / fname).exists())
            self.assertTrue((tmp_root / "v2" / "data_prep" / "joyce_dev_slice_20130204.json").exists())
            self.assertTrue((tmp_root / "v2" / "data_prep" / "joyce_synthetic_fixture.json").exists())

    # ------------------------------------------------------------------
    # C. Features, Leakage, Boundaries, Availability & Dictionary
    # ------------------------------------------------------------------
    def test_c1_model_rows_schema_no_prohibited_and_exact_values(self) -> None:
        mr = self.model_rows
        self.assertEqual(mr.shape, (14568, 25))
        prohibited = {
            "homes_reporting", "homes_complete", "energy_kwh_observed",
            "energy_kwh_complete_homes", "readings_observed", "readings_expected_in_span",
            "coverage_pct_in_span", "wx_temp_c", "wx_apparent_c", "wx_rh_pct",
            "wx_wind_ms", "wx_precip_mm",
        }
        self.assertEqual(prohibited.intersection(set(mr.columns)), set())
        self.assertTrue((mr["target_ts"] == mr["origin"] + pd.to_timedelta(mr["h"].astype(int) - 1, unit="h")).all())
        self.assertFalse(mr.duplicated(subset=["origin", "h"]).any())
        self.assertTrue((mr["weather_available"] == False).all())
        for wx_c in ["wx_hist_temp_mean_c", "wx_hist_cold_c", "wx_hist_temp_evening"]:
            self.assertTrue(mr[wx_c].isna().all())

        # Independent spot & full check of lag/history values from ENRICH
        y_map = pd.Series(self.enrich_df["avg_kwh_per_complete_home"].to_numpy(), index=self.enrich_df["hour_start"])
        np.testing.assert_allclose(mr["y_true"].to_numpy(), y_map.reindex(mr["target_ts"]).to_numpy(), rtol=0, atol=0)
        np.testing.assert_allclose(mr["y_lag24"].to_numpy(), y_map.reindex(mr["target_ts"] - pd.Timedelta(hours=24)).to_numpy(), rtol=0, atol=0)
        np.testing.assert_allclose(mr["y_lag48"].to_numpy(), y_map.reindex(mr["target_ts"] - pd.Timedelta(hours=48)).to_numpy(), rtol=0, atol=0)
        np.testing.assert_allclose(mr["y_lag168"].to_numpy(), y_map.reindex(mr["target_ts"] - pd.Timedelta(hours=168)).to_numpy(), rtol=0, atol=0)
        w4_ind = sum(y_map.reindex(mr["target_ts"] - pd.Timedelta(hours=168 * j)).to_numpy() for j in (1, 2, 3, 4)) / 4.0
        np.testing.assert_allclose(mr["y_samehour_4w"].to_numpy(), w4_ind, rtol=0, atol=1e-15)
        self.assertTrue((mr.groupby("origin")["y_prevday_mean"].nunique() == 1).all())
        self.assertTrue((mr.groupby("origin")["y_prevday_max"].nunique() == 1).all())

    def test_c2_future_perturbation_and_boundary_tightness(self) -> None:
        all_origins = Y56.build_all_origins()
        baseline_mr = self.model_rows

        for o_str in [
            "2012-07-01 00:00:00",
            "2013-02-01 00:00:00",
            "2013-02-04 00:00:00",
            "2013-07-01 00:00:00",
            "2013-09-01 00:00:00",
            "2014-02-27 00:00:00",
        ]:
            o = pd.Timestamp(o_str)
            pert = self.enrich_df.copy(deep=True)
            mask = pert["hour_start"] >= o
            pert.loc[mask, "avg_kwh_per_complete_home"] = 99999.0
            for c in ["wx_temp_c", "wx_apparent_c", "wx_rh_pct", "wx_wind_ms", "wx_precip_mm"]:
                pert.loc[mask, c] = -999.0
            sub_o = all_origins[all_origins["origin"] <= o].copy()
            recomp = Y56.compute_model_rows(pert, all_origins=sub_o)
            base_sub = baseline_mr[baseline_mr["origin"] <= o].reset_index(drop=True)
            for feat in Y56.FEATURE_COLS:
                np.testing.assert_allclose(
                    base_sub[feat].to_numpy(dtype="float64"),
                    recomp[feat].to_numpy(dtype="float64"),
                    rtol=0.0,
                    atol=0.0,
                    equal_nan=True,
                )

        # Boundary tightness: O - 1h must affect y_lag24(h=24) and prevday_mean/max(h=1..24) ONLY
        o_ref = pd.Timestamp("2013-02-04 00:00:00")
        pert_m1 = self.enrich_df.copy(deep=True)
        pert_m1.loc[pert_m1["hour_start"] == o_ref - pd.Timedelta(hours=1), "avg_kwh_per_complete_home"] = 999.0
        rec_m1 = Y56.compute_model_rows(pert_m1, all_origins=all_origins[all_origins["origin"] == o_ref].copy())
        base_ref = baseline_mr[baseline_mr["origin"] == o_ref].reset_index(drop=True)
        changed = {}
        for feat in Y56.FEATURE_COLS:
            a = base_ref[feat].to_numpy(dtype="float64")
            b = rec_m1[feat].to_numpy(dtype="float64")
            if not np.array_equal(a, b, equal_nan=True):
                changed[feat] = rec_m1.loc[~np.isclose(a, b, rtol=0, atol=0, equal_nan=True), "h"].tolist()
        self.assertEqual(
            changed,
            {"y_lag24": [24], "y_prevday_mean": list(range(1, 25)), "y_prevday_max": list(range(1, 25))},
        )

        # O - 25h must NOT affect prevday_mean or prevday_max
        pert_m25 = self.enrich_df.copy(deep=True)
        pert_m25.loc[pert_m25["hour_start"] == o_ref - pd.Timedelta(hours=25), "avg_kwh_per_complete_home"] = 7777.0
        rec_m25 = Y56.compute_model_rows(pert_m25, all_origins=all_origins[all_origins["origin"] == o_ref].copy())
        np.testing.assert_array_equal(base_ref["y_prevday_mean"].to_numpy(), rec_m25["y_prevday_mean"].to_numpy())
        np.testing.assert_array_equal(base_ref["y_prevday_max"].to_numpy(), rec_m25["y_prevday_max"].to_numpy())

    def test_c3_missing_predecessors_nan_dropped_row_and_availability_safety(self) -> None:
        all_origins = Y56.build_all_origins()
        o_ref = pd.Timestamp("2013-02-04 00:00:00")
        o_ref_df = all_origins[all_origins["origin"] == o_ref].copy()

        # 1. NaN vs physically dropped row at 2013-02-03 19:00:00
        gap_ts = pd.Timestamp("2013-02-03 19:00:00")
        g_nan = self.enrich_df.copy(deep=True)
        g_nan.loc[g_nan["hour_start"] == gap_ts, "avg_kwh_per_complete_home"] = np.nan
        g_drop = self.enrich_df[self.enrich_df["hour_start"] != gap_ts].copy(deep=True)

        rec_nan = Y56.compute_model_rows(g_nan, all_origins=o_ref_df)
        rec_drop = Y56.compute_model_rows(g_drop, all_origins=o_ref_df)
        for feat in Y56.FEATURE_COLS:
            np.testing.assert_array_equal(
                rec_nan[feat].to_numpy(dtype="float64"),
                rec_drop[feat].to_numpy(dtype="float64"),
            ) if not rec_nan[feat].isna().any() else np.testing.assert_allclose(
                rec_nan[feat].to_numpy(dtype="float64"),
                rec_drop[feat].to_numpy(dtype="float64"),
                rtol=0,
                atol=0,
                equal_nan=True,
            )
        self.assertTrue(pd.isna(rec_nan.loc[rec_nan["h"] == 20, "y_lag24"].iloc[0]))
        self.assertTrue(pd.notna(rec_nan.loc[rec_nan["h"] == 19, "y_lag24"].iloc[0]))
        self.assertTrue(rec_nan["y_prevday_mean"].isna().all())
        self.assertTrue(rec_nan["y_prevday_max"].isna().all())

        # Full-range availability MUST NOT crash on missing prev-24h hour!
        av_full_nan = Y56.build_availability_csv(all_origins, Y56.build_y_lookup(g_nan))
        self.assertEqual(len(av_full_nan), 3035)
        r_lag = av_full_nan[(av_full_nan["origin"] == "2013-02-04T00:00:00") & (av_full_nan["feature_group"] == "lag")].iloc[0]
        r_hist = av_full_nan[(av_full_nan["origin"] == "2013-02-04T00:00:00") & (av_full_nan["feature_group"] == "history")].iloc[0]
        self.assertEqual(r_lag["known_at_issue"], "false")
        self.assertEqual(r_lag["n_valid_bins"], "71")
        self.assertEqual(r_hist["known_at_issue"], "false")
        self.assertEqual(r_hist["n_valid_bins"], "119")

        # 2. Missing lag-48 predecessor (2013-02-02 19:00:00) -> detected by lag group
        g_48 = self.enrich_df.copy(deep=True)
        g_48.loc[g_48["hour_start"] == pd.Timestamp("2013-02-02 19:00:00"), "avg_kwh_per_complete_home"] = np.nan
        av_48 = Y56.build_availability_csv(o_ref_df, Y56.build_y_lookup(g_48))
        self.assertEqual(av_48[av_48["feature_group"] == "lag"].iloc[0]["known_at_issue"], "false")
        self.assertEqual(av_48[av_48["feature_group"] == "lag"].iloc[0]["n_valid_bins"], "71")

        # 3. Missing lag-168 predecessor (2013-01-28 19:00:00) -> detected by BOTH lag & history & origins
        g_168 = self.enrich_df.copy(deep=True)
        g_168.loc[g_168["hour_start"] == pd.Timestamp("2013-01-28 19:00:00"), "avg_kwh_per_complete_home"] = np.nan
        y_168 = Y56.build_y_lookup(g_168)
        av_168 = Y56.build_availability_csv(o_ref_df, y_168)
        self.assertEqual(av_168[av_168["feature_group"] == "lag"].iloc[0]["known_at_issue"], "false")
        self.assertEqual(av_168[av_168["feature_group"] == "history"].iloc[0]["known_at_issue"], "false")
        orig_168 = Y56.build_origins_csv(all_origins, y_168)
        self.assertEqual(orig_168[orig_168["origin"] == "2013-02-04T00:00:00"].iloc[0]["eligible"], "false")

        # 4. Missing 4-week predecessor (2013-01-07 19:00:00) -> detected by history & origins & model_rows
        g_672 = self.enrich_df.copy(deep=True)
        g_672.loc[g_672["hour_start"] == pd.Timestamp("2013-01-07 19:00:00"), "avg_kwh_per_complete_home"] = np.nan
        y_672 = Y56.build_y_lookup(g_672)
        av_672 = Y56.build_availability_csv(all_origins, y_672)
        r_h672 = av_672[(av_672["origin"] == "2013-02-04T00:00:00") & (av_672["feature_group"] == "history")].iloc[0]
        self.assertEqual(r_h672["known_at_issue"], "false")
        self.assertEqual(r_h672["n_valid_bins"], "119")
        rec_672 = Y56.compute_model_rows(g_672, all_origins=o_ref_df)
        self.assertTrue(pd.isna(rec_672.loc[rec_672["h"] == 20, "y_samehour_4w"].iloc[0]))
        self.assertTrue(pd.notna(rec_672.loc[rec_672["h"] == 20, "y_lag168"].iloc[0]))

    def test_c4_availability_bst_cutoff_and_no_fabricated_utc(self) -> None:
        av = pd.read_csv(AVAIL_PATH, dtype=str, keep_default_na=False)
        self.assertEqual(list(av.columns), Y56.AVAIL_COLUMNS)
        self.assertEqual(len(av), 3035)
        # No fabricated UTC or receipt timestamps for assumed_gmt energy groups or blocked weather
        self.assertTrue((av["latest_source_utc"] == "").all())
        self.assertTrue((av["available_utc"] == "").all())

        wx = av[av["feature_group"] == "weather"].copy()
        self.assertTrue((wx["known_at_issue"] == "false").all())
        self.assertTrue((wx["n_valid_bins"] == "0").all())
        wx["o_dt"] = pd.to_datetime(wx["origin"])
        wx["c_dt"] = pd.to_datetime(wx["cutoff_utc"]).dt.tz_localize(None)
        wx["diff_h"] = (wx["o_dt"] - wx["c_dt"]).dt.total_seconds() / 3600.0
        self.assertEqual(int((wx["diff_h"] == 3.0).sum()), 330)  # BST origins
        self.assertEqual(int((wx["diff_h"] == 2.0).sum()), 277)  # GMT origins

        wx_idx = wx.set_index("origin")
        self.assertEqual(wx_idx.loc["2013-03-31T00:00:00", "cutoff_utc"], "2013-03-30T22:00:00Z")  # GMT before 01:00 jump
        self.assertEqual(wx_idx.loc["2013-04-01T00:00:00", "cutoff_utc"], "2013-03-31T21:00:00Z")  # BST
        self.assertEqual(wx_idx.loc["2013-10-27T00:00:00", "cutoff_utc"], "2013-10-26T21:00:00Z")  # Still BST at 00:00
        self.assertEqual(wx_idx.loc["2013-10-28T00:00:00", "cutoff_utc"], "2013-10-27T22:00:00Z")  # GMT

    def test_c5_dictionary_exact_formulas_and_bounds(self) -> None:
        dd = pd.read_csv(DICT_PATH, dtype=str, keep_default_na=False).set_index("feature")
        self.assertEqual(len(dd), 18)
        self.assertIn("max(0.0, 15.0 - wx_hist_temp_mean_c)", dd.loc["wx_hist_cold_c", "formula"])
        self.assertIn("I(hour(target_ts) in {17, 18, 19, 20, 21})", dd.loc["wx_hist_temp_evening", "formula"])
        self.assertIn("O - 25h", dd.loc["y_lag48", "latest_allowed"])
        self.assertIn("O - 145h", dd.loc["y_lag168", "latest_allowed"])
        self.assertIn("O - 145h", dd.loc["y_samehour_4w", "latest_allowed"])
        for mc in dd["model_candidates"]:
            self.assertIsInstance(json.loads(mc), list)

    # ------------------------------------------------------------------
    # D. Origins & Fold Screening Isolation
    # ------------------------------------------------------------------
    def test_d1_origins_and_screening_isolation(self) -> None:
        orig = pd.read_csv(ORIGINS_PATH, dtype=str, keep_default_na=False)
        self.assertEqual(len(orig), 392)
        self.assertTrue((orig["eligible"] == "true").all())
        counts = orig.groupby(["phase", "fold_id"]).size().to_dict()
        self.assertEqual(counts[("cv", "F1")], 30)
        self.assertEqual(counts[("cv", "F5")], 30)
        self.assertEqual(counts[("validation", "none")], 62)
        self.assertEqual(counts[("test", "none")], 180)

        screen = pd.read_csv(SCREEN_PATH, dtype=str, keep_default_na=False)
        self.assertEqual(len(screen), 90)

        # Mutate validation & test rows -> all 5 folds MUST stay identical
        mr_mut = self.model_rows.copy(deep=True)
        mask_vt = mr_mut["phase"].isin(["validation", "test"])
        for feat in Y56.FEATURE_COLS:
            if feat not in Y56.BLOCKED_WEATHER_FEATURES and feat != "is_weekend":
                mr_mut.loc[mask_vt, feat] = 999999.0
        re_screen = Y56.build_screening_csv(mr_mut).astype(str)
        pd.testing.assert_frame_equal(screen, re_screen)

    # ------------------------------------------------------------------
    # E. Joyce Fixtures Reveal Safety
    # ------------------------------------------------------------------
    def test_e1_joyce_fixtures_reveal_safety_and_alignment(self) -> None:
        real = json.loads(JOYCE_REAL_PATH.read_text(encoding="utf-8"))
        synth = json.loads(JOYCE_SYNTH_PATH.read_text(encoding="utf-8"))

        self.assertFalse(real["synthetic"])
        self.assertTrue(synth["synthetic"])

        # Meta must NOT expose y_true, weekly_signed_error, or reference_h20_check
        self.assertNotIn("reference_h20_check", real["meta"])
        self.assertNotIn("y_true", real["meta"])
        self.assertNotIn("weekly_signed_error", real["meta"])

        # Pre-reveal payload MUST omit all protected fields
        pre = real["pre_reveal_payload"]
        self.assertFalse(pre["revealed"])
        self.assertEqual(len(pre["points"]), 24)
        forbidden_keys = {
            "y_true", "weekly_signed_error", "signed_error", "post_reveal_context",
            "homes_reporting", "homes_complete", "coverage_pct_in_span",
            "wx_temp_c", "wx_apparent_c", "wx_rh_pct", "wx_wind_ms", "wx_precip_mm",
            "reference_h20_check",
        }
        self.assertEqual(forbidden_keys.intersection(set(pre.keys())), set())
        for pt in pre["points"]:
            self.assertEqual(forbidden_keys.intersection(set(pt.keys())), set())

        # Post-reveal payload carries verified 2013-02-04 h=20 reference values & matches model_rows
        post = real["post_reveal_payload"]
        self.assertTrue(post["revealed"])
        self.assertEqual(len(post["points"]), 24)
        h20 = post["points"][19]
        self.assertEqual(h20["h"], 20)
        self.assertEqual(h20["target_ts"], "2013-02-04T19:00:00")
        self.assertAlmostEqual(h20["y_true"], 0.802572132099, places=10)
        self.assertAlmostEqual(h20["weekly_benchmark_pred"], 0.830417486193, places=10)
        self.assertAlmostEqual(h20["weekly_signed_error"], 0.027845354094, places=10)

        mr_day = self.model_rows[self.model_rows["origin"] == pd.Timestamp("2013-02-04")].sort_values("h").reset_index(drop=True)
        for i, pt in enumerate(post["points"]):
            self.assertAlmostEqual(pt["y_true"], float(mr_day.iloc[i]["y_true"]), places=12)
            self.assertAlmostEqual(pt["weekly_benchmark_pred"], float(mr_day.iloc[i]["y_lag168"]), places=12)

        # Synthetic pre-reveal must omit protected keys entirely (not set to null)
        s_pre = synth["reveal_states"]["pre_reveal"]
        self.assertEqual(forbidden_keys.intersection(set(s_pre.keys())), set())
        self.assertFalse(s_pre["revealed"])

    # ------------------------------------------------------------------
    # F. Downstream Consumer Loader Smoke Checks (Noura, Bishoy, Joyce)
    # ------------------------------------------------------------------
    def test_f1_consumer_date_predicate_and_loader_checks(self) -> None:
        mr = self.model_rows
        train_start = pd.Timestamp("2012-07-01 00:00:00")
        # Expanding fit cutoffs for F1..F5, validation, and final test
        expected_fit_rows = {
            "2013-02-01": 5160,  # F1
            "2013-03-03": 5880,  # F2
            "2013-04-02": 6600,  # F3
            "2013-05-02": 7320,  # F4
            "2013-06-01": 8040,  # F5
            "2013-07-01": 8760,  # Validation fit (full train year)
            "2013-09-01": 10248, # Final fit (train + validation)
        }
        for cutoff_str, exp_n in expected_fit_rows.items():
            cutoff = pd.Timestamp(cutoff_str)
            fit_df = mr[(mr["target_ts"] >= train_start) & (mr["target_ts"] < cutoff)]
            self.assertEqual(len(fit_df), exp_n, f"Fit count mismatch at cutoff {cutoff_str}")
            self.assertTrue((fit_df["target_ts"] < cutoff).all())

        # Eligible predictors (excluding metadata, target, and 100%-missing blocked weather)
        screen = pd.read_csv(SCREEN_PATH)
        usable = sorted(screen[screen["proposed_action"] != "exclude"]["feature"].unique().tolist())
        self.assertEqual(len(usable), 15)
        self.assertEqual(int(mr[usable].isna().sum().sum()), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
