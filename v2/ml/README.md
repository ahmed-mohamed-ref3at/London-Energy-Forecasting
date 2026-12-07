# Hindcast London V2 - ML Modeling (v2/ml/)
Owner: Bishoy (bishoy/ml-modeling) | Python: 3.11.18
Dependencies: v2/ml/requirements.txt (install via pip install -r v2/ml/requirements.txt)
Entrypoints: v2/ml/01_b1_and_slice.ipynb, v2/ml/02_cv_and_validation.ipynb
Features: calendar, interaction, lag, history (weather blocked in Y2/Y6 fallback).
CV Finalists: ridge=ridge_cal_int_lag_hist_a1 (MAE=0.022458), xgboost=xgb_cal_int_lag_hist_d4_lr0p05_n250 (MAE=0.021779)
XAI: Ridge linear_centered (atol<1e-6), XGBoost tree_contrib pred_contribs=True (atol<1e-5).
Validation Metrics (2013-07-01 to 2013-09-01, 62 days / 1488 hours):
method_id                           config_id     role  n_origins  n_hours      mae     rmse      bias       r2
  xgboost xgb_cal_int_lag_hist_d4_lr0p05_n250 finalist         62     1488 0.008536 0.011579  0.001185 0.979698
    ridge           ridge_cal_int_lag_hist_a1 finalist         62     1488 0.010146 0.013739 -0.000487 0.971416
  xgboost                     xgb_cal_default  default         62     1488 0.014846 0.018682  0.010114 0.947151
    ridge                        ridge_cal_a1  default         62     1488 0.054918 0.067623  0.002294 0.307564

## Synthetic Fixture Examples for Joyce (B1)

{
  "synthetic": true,
  "ridge": {
    "origin": "2013-09-01T00:00:00",
    "h": 20,
    "base": 0.5,
    "calendar": 0.08,
    "lag": 0.06,
    "history": -0.02,
    "y_pred": 0.62
  },
  "xgboost": {
    "origin": "2013-09-01T00:00:00",
    "h": 20,
    "base": 0.48,
    "calendar": 0.09,
    "lag": 0.07,
    "history": -0.01,
    "y_pred": 0.63
  }
}
