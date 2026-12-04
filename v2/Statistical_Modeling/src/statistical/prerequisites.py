"""Authenticity checks for externally supplied stage prerequisites.

Noura can validate an approval record supplied by its owner.  This module never
creates, upgrades, or infers an approval.  Synthetic manifests are supported
solely for isolated unit tests and are rejected by default.
"""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
from typing import Iterable, Mapping

import pandas as pd


GATE_OWNERS = {
    "N1": "Noura",
    "N2.cv": "Noura",
    "N3.cv": "Noura",
    "N4.slice": "Noura",
    "N4.dev": "Noura",
    "N5.dev": "Noura",
    "N6.val": "Noura",
    "N6.fit": "Noura",
    "N5.final": "Noura",
    "Y1": "Youssef",
    "Y5": "Youssef",
    "Y6": "Youssef",
    "Y6.keys": "Youssef",
    "A2.lock": "Ahmed",
    "A3.features": "Ahmed",
    "A4.cv": "Ahmed",
    "A4.freeze": "Ahmed",
    "B6.select": "Bishoy",
}
APPROVED_STATUSES = {"approved", "locked", "frozen", "complete"}


@dataclass(frozen=True)
class GateEvidence:
    gate_id: str
    owner: str
    status: str
    approved_at: str
    source_path: Path
    source_sha256: str
    evidence_reference: str
    version: str
    approved_config_ids: tuple[str, ...]
    controls: tuple[str, ...]


def file_sha256(path: str | Path) -> str:
    return sha256(Path(path).read_bytes()).hexdigest()


def _resolve_source(project_v2_root: Path, value: str) -> Path:
    candidate = Path(value)
    if not candidate.is_absolute():
        candidate = project_v2_root / candidate
    resolved = candidate.resolve()
    if not resolved.exists() or not resolved.is_file():
        raise FileNotFoundError(f"prerequisite source file is missing: {resolved}")
    return resolved


def _parse_gate(project_v2_root: Path, raw: Mapping[str, object]) -> GateEvidence:
    required = {
        "gate_id", "owner", "status", "approved_at", "source_path", "source_sha256",
        "evidence_reference", "version",
    }
    missing = required.difference(raw)
    if missing:
        raise ValueError(f"gate record is missing fields: {sorted(missing)}")
    gate_id = str(raw["gate_id"])
    expected_owner = GATE_OWNERS.get(gate_id)
    if expected_owner is None:
        raise ValueError(f"unknown prerequisite gate: {gate_id}")
    if str(raw["owner"]) != expected_owner:
        raise ValueError(f"wrong owner for {gate_id}: expected {expected_owner}")
    status = str(raw["status"]).lower()
    if status not in APPROVED_STATUSES:
        raise ValueError(f"{gate_id} is not approved/locked/frozen: {status}")
    timestamp = pd.Timestamp(str(raw["approved_at"]))
    if pd.isna(timestamp) or timestamp.tzinfo is None:
        raise ValueError(f"{gate_id} approval timestamp must be ISO and timezone-aware")
    source = _resolve_source(project_v2_root, str(raw["source_path"]))
    observed = file_sha256(source)
    if observed.lower() != str(raw["source_sha256"]).lower():
        raise ValueError(f"hash mismatch for {gate_id} source evidence")
    configs = tuple(str(item) for item in raw.get("approved_config_ids", []))
    controls = tuple(str(item) for item in raw.get("controls", []))
    return GateEvidence(
        gate_id=gate_id, owner=expected_owner, status=status, approved_at=timestamp.isoformat(),
        source_path=source, source_sha256=observed, evidence_reference=str(raw["evidence_reference"]),
        version=str(raw["version"]), approved_config_ids=configs, controls=controls,
    )


def validate_prerequisite_manifest(
    manifest_path: str | Path,
    *,
    project_v2_root: str | Path,
    required_gates: Iterable[str],
    require_locked_protocol: bool = True,
    require_config_gates: Iterable[str] = (),
    allow_synthetic: bool = False,
) -> dict[str, GateEvidence]:
    """Validate an externally authored approval manifest before a stage run.

    The protocol evidence must itself hash-match and must not be draft when a
    locked protocol is required.  Duplicate/conflicting gate records are
    rejected rather than resolved heuristically.
    """
    project = Path(project_v2_root).resolve()
    raw = json.loads(Path(manifest_path).read_text(encoding="utf-8"))
    if raw.get("synthetic") is True and not allow_synthetic:
        raise ValueError("synthetic prerequisite manifests are never valid for empirical execution")
    if raw.get("manifest_version") != 1:
        raise ValueError("unsupported or missing prerequisite manifest_version")
    protocol = raw.get("protocol")
    if not isinstance(protocol, Mapping):
        raise ValueError("prerequisite manifest must include protocol evidence")
    protocol_path = _resolve_source(project, str(protocol.get("path", "")))
    if file_sha256(protocol_path).lower() != str(protocol.get("sha256", "")).lower():
        raise ValueError("protocol evidence hash mismatch")
    protocol_data = json.loads(protocol_path.read_text(encoding="utf-8"))
    if require_locked_protocol and str(protocol_data.get("status", "")).lower() not in {"approved", "locked", "frozen"}:
        raise ValueError("protocol is not locked/approved for empirical execution")
    records = raw.get("gates")
    if not isinstance(records, list):
        raise ValueError("prerequisite manifest gates must be a list")
    parsed: dict[str, GateEvidence] = {}
    for record in records:
        if not isinstance(record, Mapping):
            raise ValueError("invalid gate record")
        gate = _parse_gate(project, record)
        if gate.gate_id in parsed:
            raise ValueError(f"contradictory duplicate gate record: {gate.gate_id}")
        parsed[gate.gate_id] = gate
    missing = set(required_gates).difference(parsed)
    if missing:
        raise ValueError(f"missing prerequisite gate records: {sorted(missing)}")
    for gate_id in require_config_gates:
        if not parsed[gate_id].approved_config_ids:
            raise ValueError(f"{gate_id} must name approved configuration IDs")
    return parsed


def synthetic_manifest_schema() -> dict[str, object]:
    """Return an explicit non-approving fixture shape for unit tests/docs."""
    return {
        "manifest_version": 1,
        "synthetic": True,
        "protocol": {"path": "config/protocol.json", "sha256": "<sha256>"},
        "gates": [{
            "gate_id": "A2.lock", "owner": "Ahmed", "status": "locked",
            "approved_at": "2026-12-04T00:00:00+00:00", "source_path": "fixtures/a2-lock.json",
            "source_sha256": "<sha256>", "evidence_reference": "synthetic-fixture-only",
            "version": "fixture", "approved_config_ids": [], "controls": [],
        }],
    }
