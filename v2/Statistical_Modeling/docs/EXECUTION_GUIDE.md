# Execution guide

## Primary entrypoint

Open `notebooks/Noura_Statistical_Modeling_Master_Submission.ipynb`. It is an executed, read-only scientific narrative that consumes only aggregate evidence included in this release.

## Environment and safe commands

Run from the release root:

```powershell
pip install -r requirements-notebook.txt
python -m pytest -q tests
python -m jupyter nbconvert --to notebook --execute --inplace notebooks/Noura_Statistical_Modeling_Master_Submission.ipynb
```

If `nbconvert` is unavailable, execute the notebook with `nbclient` using a fresh kernel. It may read only `contracts/`, `evidence/`, and `docs/`.

## Interpretation boundary

No network call, model fitting, raw dataset, final-test ledger, or model binary is required. This release is `EXPERIMENTAL_NON_PROMOTABLE`; successful execution is not model selection, freeze, production readiness, or external governance approval.
