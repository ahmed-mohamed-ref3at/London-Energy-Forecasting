"""Validate a public GitHub release without treating technical validity as approval."""
from __future__ import annotations
import hashlib
import json
import re
from pathlib import Path
from typing import Any
import pandas as pd

REQUIRED_DOCS = {"README.md", "docs/MODEL_CARD.md", "docs/LIMITATIONS.md", "docs/EXECUTION_GUIDE.md", "docs/RELEASE_VALIDATION.md"}
PROHIBITED_SUFFIXES = {".pkl", ".pickle"}
SECRET = re.compile(r"(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][A-Za-z0-9_./+-]{8,}")
LOCAL_PATH = re.compile(r"(?i)(?:[A-Z]:\\Users\\|/Users/|/home/)")

def _hash(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def _rows_with_test_phase(path: Path) -> bool:
    if path.suffix.lower() == ".parquet":
        frame = pd.read_parquet(path)
    elif path.suffix.lower() == ".csv":
        frame = pd.read_csv(path)
    else:
        return False
    return "phase" in frame.columns and frame["phase"].astype(str).str.lower().eq("test").any()

def validate_public_release(root: str | Path, manifest_path: str | Path | None = None) -> dict[str, Any]:
    root = Path(root)
    errors: list[str] = []
    files = {p.relative_to(root).as_posix(): p for p in root.rglob("*") if p.is_file()}
    for required in sorted(REQUIRED_DOCS):
        if required not in files:
            errors.append(f"missing required documentation: {required}")
    for relative, path in sorted(files.items()):
        lowered = relative.lower()
        if path.suffix.lower() in PROHIBITED_SUFFIXES or "/models/" in f"/{lowered}" or "bundle" in lowered:
            errors.append(f"unapproved model artifact: {relative}")
        if "synthetic" in lowered and "tests/" not in lowered:
            errors.append(f"synthetic artifact outside tests: {relative}")
        if "__pycache__" in lowered or lowered.endswith(".pyc") or lowered.endswith("~"):
            errors.append(f"temporary/cache artifact: {relative}")
        if path.suffix.lower() in {".csv", ".parquet"}:
            try:
                if _rows_with_test_phase(path):
                    errors.append(f"test-phase rows are prohibited: {relative}")
            except Exception as exc:
                errors.append(f"uninspectable tabular artifact: {relative}: {type(exc).__name__}: {exc}")
        if path.suffix.lower() in {".json", ".md", ".py", ".txt", ".ipynb", ".csv"}:
            text = path.read_text(encoding="utf-8", errors="replace")
            if SECRET.search(text):
                errors.append(f"possible secret: {relative}")
            # The scanner's own regex literal necessarily contains a path pattern;
            # scanning that implementation file would be a false positive.
            if path.name != "public_release_validator.py" and LOCAL_PATH.search(text):
                errors.append(f"machine-specific local path: {relative}")
            if path.suffix.lower() == ".json":
                try:
                    value = json.loads(text)
                    if isinstance(value, dict) and str(value.get("phase", "")).lower() == "test":
                        errors.append(f"test-phase JSON evidence is prohibited: {relative}")
                except json.JSONDecodeError:
                    errors.append(f"invalid JSON: {relative}")
    if manifest_path is not None:
        manifest = json.loads(Path(manifest_path).read_text(encoding="utf-8"))
        declared = manifest.get("files", {})
        actual = {name: _hash(path) for name, path in files.items()}
        if set(declared) != set(actual):
            errors.append("manifest file set does not match release file set")
        for name in set(declared) & set(actual):
            expected = declared[name]["sha256"] if isinstance(declared[name], dict) else declared[name]
            if expected != actual[name]:
                errors.append(f"manifest hash mismatch: {name}")
    return {"status": "PASS" if not errors else "FAIL", "errors": errors, "files_checked": len(files)}
