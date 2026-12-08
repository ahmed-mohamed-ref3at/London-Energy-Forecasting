"""Evidence-only discovery for a real A4.cv lock.

This helper creates a *blocked* Phase 4 validation handoff when no owner-
supplied A4.cv configuration record can be found.  It never infers configs
from CV results, evaluates validation origins, or mutates protected paths.
"""
from __future__ import annotations

from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path

from contracts import protected_artifact_hashes, stage_paths


V2 = Path(__file__).resolve().parents[1]
ROOT = V2.parent
PREVIOUS = V2 / "statistical" / "staging" / "2026-12-04-phase4-user-auth-03"
RUN = V2 / "statistical" / "staging" / "2026-12-04-phase4-validation-discovery-01"


def sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def write(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def main() -> None:
    stage_paths(V2, RUN)
    RUN.mkdir(parents=True, exist_ok=True)
    acceptance = V2 / "docs" / "acceptance.md"
    protocol = V2 / "config" / "protocol.json"
    selection = V2 / "comparison" / "selection.json"
    prior_auth = PREVIOUS / "phase4_authorization_record.json"
    prior_preflight = PREVIOUS / "phase4_preflight_report.json"
    before = protected_artifact_hashes(V2)
    discovered = [
        {"path": str(acceptance.relative_to(ROOT)).replace("\\", "/"), "sha256": sha(acceptance), "owner": "Ahmed", "finding": "A4.cv is marked Pending; it names no configuration IDs or locked controls."},
        {"path": str(protocol.relative_to(ROOT)).replace("\\", "/"), "sha256": sha(protocol), "owner": "Ahmed", "finding": "Protocol supplies scientific windows but is draft and is not an A4.cv configuration lock."},
        {"path": str(prior_auth.relative_to(ROOT)).replace("\\", "/"), "sha256": sha(prior_auth), "owner": "Noura", "finding": "Prior authorization is user_confirmed_assumption, not independently verified A4.cv evidence."},
        {"path": str(prior_preflight.relative_to(ROOT)).replace("\\", "/"), "sha256": sha(prior_preflight), "owner": "Noura", "finding": "Prior Phase 4 inputs/hash baseline are retained."},
        {"path": str(selection.relative_to(ROOT)).replace("\\", "/"), "sha256": None, "owner": "Bishoy", "finding": "Missing: no selection/lock file exists."},
    ]
    missing = [
        "Owner-supplied A4.cv configuration identifiers for locked ARIMA and SARIMAX validation models.",
        "Predeclared validation controls (including benchmark/control configuration references).",
        "Owner/provenance record identifying Ahmed A4.cv evidence, status, and approval timestamp or equivalent reviewed evidence.",
        "Exact feature configuration reference for each locked SARIMAX model.",
        "Configuration-specific forecast-origin rule/reference, if it differs from the protocol default.",
    ]
    verification = {
        "run_id": RUN.name,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "execution_status": "BLOCKED",
        "approval_basis": "user_confirmed_assumption (preserved from Phase 4 CV run; insufficient to fabricate a lock)",
        "protocol_fingerprint": sha(protocol),
        "source_paths": discovered,
        "actual_a4_cv_lock_found": False,
        "missing_required_fields": missing,
        "decision": "Do not execute 16_Locked_Validation.ipynb; no model configuration is eligible for locked validation without an authentic lock.",
    }
    write(RUN / "phase4_locked_config_verification.json", verification)
    write(RUN / "phase4_validation_report.json", {**verification, "validation_window": ["2013-07-01T00:00:00", "2013-09-01T00:00:00"], "expected_hours": 1488, "prediction_rows": 0, "test_accessed": False})
    write(RUN / "phase4_validation_failure_register.json", {"run_id": RUN.name, "failures": [{"kind": "missing_locked_configuration", "reason": "A4.cv lacks approved_config_ids and controls; no validation fit or forecast was attempted."}]})
    write(RUN / "phase4_validation_common_support.json", {"run_id": RUN.name, "status": "NOT_COMPUTED", "reason": "No locked-model validation predictions exist."})
    after = protected_artifact_hashes(V2)
    changed = {key: {"before": before.get(key), "after": after.get(key)} for key in set(before) | set(after) if before.get(key) != after.get(key)}
    write(RUN / "phase4_validation_hash_manifest.json", {"run_id": RUN.name, "protected_before": before, "protected_after": after, "changed_protected_paths": changed, "status": "PASS" if not changed else "FAILED"})
    (RUN / "phase4_validation_handoff.md").write_text(
        "# Locked validation handoff\n\nStatus: **BLOCKED**. No authentic A4.cv lock with configuration IDs and controls was discovered. No validation, test evaluation, selection, refit, XAI, bundle, or protected-path write occurred. Supply the owner-authored A4.cv evidence described in `phase4_locked_config_verification.json`, then create a new validation-only staging run.\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
