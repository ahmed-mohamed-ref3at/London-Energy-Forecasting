from __future__ import annotations
import hashlib
import json
from pathlib import Path
import sys
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src" / "statistical"))
from public_release_validator import validate_public_release

def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()

def release(root: Path) -> Path:
    for relative in ["README.md", "docs/MODEL_CARD.md", "docs/LIMITATIONS.md", "docs/EXECUTION_GUIDE.md", "docs/RELEASE_VALIDATION.md"]:
        target = root / relative; target.parent.mkdir(parents=True, exist_ok=True); target.write_text("safe", encoding="utf-8")
    return root

def manifest(root: Path) -> Path:
    payload = {p.relative_to(root).as_posix(): {"sha256": digest(p)} for p in root.rglob("*") if p.is_file()}
    path = root.parent / "manifest.json"; path.write_text(json.dumps({"files": payload}), encoding="utf-8"); return path

def test_accepts_manifested_safe_release(tmp_path: Path) -> None:
    root = release(tmp_path / "release")
    assert validate_public_release(root, manifest(root))["status"] == "PASS"

def test_rejects_test_phase_rows(tmp_path: Path) -> None:
    root = release(tmp_path / "release")
    pd.DataFrame({"phase": ["test"], "value": [1.0]}).to_csv(root / "rows.csv", index=False)
    result = validate_public_release(root, manifest(root))
    assert result["status"] == "FAIL" and any("test-phase rows" in e for e in result["errors"])

def test_rejects_test_phase_parquet_xai_rows(tmp_path: Path) -> None:
    root = release(tmp_path / "release")
    pd.DataFrame({"phase": ["test"], "component": ["state"]}).to_parquet(root / "local_xai.parquet", index=False)
    result = validate_public_release(root, manifest(root))
    assert result["status"] == "FAIL" and any("test-phase rows" in e for e in result["errors"])

def test_rejects_unapproved_model_and_synthetic_governance(tmp_path: Path) -> None:
    root = release(tmp_path / "release")
    (root / "candidate.pkl").write_bytes(b"not-a-model")
    (root / "synthetic_approval.json").write_text("{}", encoding="utf-8")
    result = validate_public_release(root, manifest(root))
    assert result["status"] == "FAIL"
    assert any("unapproved model artifact" in e for e in result["errors"])
    assert any("synthetic artifact" in e for e in result["errors"])

def test_rejects_inconsistent_manifest(tmp_path: Path) -> None:
    root = release(tmp_path / "release")
    checked = manifest(root)
    payload = json.loads(checked.read_text(encoding="utf-8"))
    payload["files"]["README.md"]["sha256"] = "0" * 64
    checked.write_text(json.dumps(payload), encoding="utf-8")
    result = validate_public_release(root, checked)
    assert result["status"] == "FAIL" and any("manifest hash mismatch" in e for e in result["errors"])
