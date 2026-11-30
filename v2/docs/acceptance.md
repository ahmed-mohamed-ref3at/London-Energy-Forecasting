# Hindcast London V2 - Acceptance Record

Owner: Ahmed Refaat
Status: Draft - implementation verification pending.

## Purpose

Record scientific, data, integration and release
acceptance decisions against the approved master plan.

## Acceptance Rules

- Verify actual outputs and their versions.
- Record expected and observed results.
- Use the approved scientific protocol.
- Do not approve unsupported or untested claims.
- Record failures, limitations and corrective actions.
- Recheck affected outputs after corrections.
- Preserve independent implementation freedom.

## Approval Gates

| Checkpoint | Responsibility | Status |
|---|---|---|
| A2.lock | Scientific protocol and interfaces | Pending |
| A3.weather | Weather mapping and eligibility | Pending |
| A5.slice | First authentic forecasting slice | Pending |
| A3.features | Feature validation and leakage checks | Pending |
| A3.data | Data and analytical outputs | Pending |
| A4.cv | CV configuration selection | Pending |
| A4.freeze | Pretest selection freeze | Pending |
| A4.final | Final scientific evaluation | Pending |
| A5.candidate | Website integration and QA | Pending |
| A6 | Final release acceptance | Pending |

## A2 - Scientific Protocol

Protocol version: 2.0-draft.2

The draft supports interface design only.

Final approval requires:
- A1 acceptance.
- Y1 dataset certification.
- N1 statistical input requirements.
- B1 machine learning input requirements.
- J1 typed product fixtures.
- Agreement on timestamps, horizons, keys and roles.

Official scientific scoring is not authorized yet.

## A3 - Data and Feature Acceptance

Pending evidence.

## A4 - Model Evaluation and Scientific Freeze

Pending evidence.

## A5 - Website Integration Acceptance

Pending evidence.

## A6 - Final Release Acceptance

Pending evidence.

Release commit: Pending.

## Evidence Record Template

Use one record per check and tested version.

- Task / checkpoint:
- Artifact version / commit:
- Producer:
- Recipient:
- Reviewer:
- Expected result:
- Observed result:
- Sample key:
- Test command:
- Evidence location:
- Outcome: pass / fail / blocked
- Limitations:
- Decision:
- Corrective action (if required):

## Final Submission Checklist

- [ ] Canonical data and lineage verified.
- [ ] Weather and feature eligibility verified.
- [ ] Scientific protocol approved.
- [ ] Four trained model families evaluated.
- [ ] Three benchmarks evaluated.
- [ ] Fair comparison on common evaluation keys.
- [ ] Pretest selection freeze recorded.
- [ ] Global and local explanations verified.
- [ ] Saved models independently reloaded.
- [ ] React frontend and backend verified.
- [ ] CSV export verified.
- [ ] Website launch verified.
- [ ] Documentation and limitations reviewed.
- [ ] Final release commit approved.

No acceptance is implied by this draft.

