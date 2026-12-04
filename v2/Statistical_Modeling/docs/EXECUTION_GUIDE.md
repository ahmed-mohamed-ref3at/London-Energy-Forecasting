# Execution guide

Tested Python runtime: see `RELEASE_VALIDATION.md` for the actual environment record.

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
python -m pytest -q
```

For the read-only notebook evidence review:

```bash
pip install -r requirements-notebook.txt
jupyter nbconvert --to notebook --execute --inplace notebooks/01_Public_Release_Evidence_Audit.ipynb
```

The notebook reads only included aggregate evidence. Do not use this release to fit models, assess final-test data, or promote a model. `src/statistical/public_release_validator.py` rejects public packages containing prohibited final-test rows, unapproved binaries, synthetic governance evidence, caches, manifest mismatches, secrets, or machine-specific paths.
