import { MethodId } from "../types/api";

export type BarMetricKey = "mae" | "rmse" | "mse" | "r2" | "bias";

export interface BarMetricSpec {
  key: BarMetricKey;
  label: string;
  unit: string;
  direction: "lower" | "higher" | "zero";
  directionLabel: string;
  note: string;
  tickDigits: number;
}

export const PERF_METHOD_LABELS: Record<MethodId, string> = {
  xgboost: "XGBoost",
  sarimax: "SARIMAX",
  ridge: "Ridge",
  arima: "ARIMA",
  weekly: "Weekly Naïve",
  yesterday: "Yesterday Naïve",
  four_week: "Four-Week Mean"
};

export const BAR_METRIC_SPECS: ReadonlyArray<BarMetricSpec> = [
  {
    key: "mae",
    label: "MAE",
    unit: "kWh / home-hr",
    direction: "lower",
    directionLabel: "Lower is better",
    note: "Mean absolute error across all hourly forecast origins in the selected phase.",
    tickDigits: 3
  },
  {
    key: "rmse",
    label: "RMSE",
    unit: "kWh / home-hr",
    direction: "lower",
    directionLabel: "Lower is better",
    note: "Root mean squared error; penalizes larger hourly forecast misses more strongly than MAE.",
    tickDigits: 3
  },
  {
    key: "mse",
    label: "MSE",
    unit: "(kWh / home-hr)²",
    direction: "lower",
    directionLabel: "Lower is better",
    note: "Mean squared error (derived directly as RMSE² from verified release scores).",
    tickDigits: 4
  },
  {
    key: "r2",
    label: "R²",
    unit: "dimensionless",
    direction: "higher",
    directionLabel: "Higher is better (1.00 = perfect)",
    note: "Proportion of hourly demand variance explained. Negative values extend left of 0.00 (worse than constant mean).",
    tickDigits: 2
  },
  {
    key: "bias",
    label: "Bias",
    unit: "kWh / home-hr",
    direction: "zero",
    directionLabel: "Closer to 0.0000 is better (signed: pred − actual)",
    note: "Signed mean error: negative (left) under-predicts demand; positive (right) over-predicts demand.",
    tickDigits: 3
  }
];

export interface PrimaryMethodMetricsBundle {
  method_id: MethodId;
  config_id: string;
  role: string;
  mae: number | null;
  rmse: number | null;
  mse: number | null;
  r2: number | null;
  bias: number | null;
}

export interface MetricScaleTick {
  value: number;
  pct: number;
  isZero: boolean;
}

export interface MetricScale {
  mode: "positive" | "diverging";
  min: number;
  max: number;
  zeroPct: number;
  ticks: MetricScaleTick[];
}

export interface BarGeometry {
  leftPct: number;
  widthPct: number;
  direction: "positive" | "negative" | "zero";
}

/**
 * Compute a clean, human-readable upper bound >= rawMax on a truthful linear scale.
 */
export function niceCeiling(rawMax: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 1;
  const exp = Math.floor(Math.log10(rawMax));
  const pow = Math.pow(10, exp);
  const frac = rawMax / pow;
  let niceFrac = 1;
  if (frac <= 1.0) niceFrac = 1.0;
  else if (frac <= 1.2) niceFrac = 1.2;
  else if (frac <= 1.5) niceFrac = 1.5;
  else if (frac <= 1.6) niceFrac = 1.6;
  else if (frac <= 2.0) niceFrac = 2.0;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 3.0) niceFrac = 3.0;
  else if (frac <= 4.0) niceFrac = 4.0;
  else if (frac <= 5.0) niceFrac = 5.0;
  else if (frac <= 6.0) niceFrac = 6.0;
  else if (frac <= 8.0) niceFrac = 8.0;
  else niceFrac = 10.0;
  return niceFrac * pow;
}

/**
 * Shared, truthful linear numerical scale for the active metric:
 * - Bias: symmetric zero-centered [-bound, +bound]
 * - R²: [0, 1] when all values >= 0; zero-anchored diverging [minNeg, maxPos] when any value < 0
 * - MAE / RMSE / MSE: [0, niceCeiling(max)]
 */
export function computeMetricScale(metric: BarMetricKey, values: number[]): MetricScale {
  const finite = values.filter((v) => Number.isFinite(v));

  if (metric === "bias") {
    const maxAbs = finite.length > 0 ? Math.max(...finite.map((v) => Math.abs(v))) : 0.01;
    const bound = niceCeiling(Math.max(maxAbs, 1e-4));
    const min = -bound;
    const max = bound;
    const tickValues = [-bound, -bound / 2, 0, bound / 2, bound];
    return {
      mode: "diverging",
      min,
      max,
      zeroPct: 50,
      ticks: tickValues.map((v) => ({
        value: v,
        pct: ((v - min) / (max - min)) * 100,
        isZero: Math.abs(v) < 1e-12
      }))
    };
  }

  if (metric === "r2") {
    const minVal = finite.length > 0 ? Math.min(...finite) : 0;
    const maxVal = finite.length > 0 ? Math.max(...finite) : 1;

    if (minVal < 0) {
      const negBound = -niceCeiling(Math.abs(minVal));
      const posBound = maxVal > 1 ? niceCeiling(maxVal) : 1.0;
      const span = posBound - negBound;
      const zeroPct = ((0 - negBound) / span) * 100;
      const tickVals = [negBound, negBound / 2, 0, posBound / 2, posBound];
      return {
        mode: "diverging",
        min: negBound,
        max: posBound,
        zeroPct,
        ticks: tickVals.map((v) => ({
          value: v,
          pct: ((v - negBound) / span) * 100,
          isZero: Math.abs(v) < 1e-12
        }))
      };
    }

    const posMax = maxVal > 1 ? niceCeiling(maxVal) : 1.0;
    const tickVals = [0, posMax * 0.25, posMax * 0.5, posMax * 0.75, posMax];
    return {
      mode: "positive",
      min: 0,
      max: posMax,
      zeroPct: 0,
      ticks: tickVals.map((v) => ({
        value: v,
        pct: (v / posMax) * 100,
        isZero: Math.abs(v) < 1e-12
      }))
    };
  }

  // MAE, RMSE, MSE — strictly non-negative linear scale from 0 to niceCeiling(max)
  const rawMax = finite.length > 0 ? Math.max(...finite.map((v) => Math.max(0, v))) : 0.1;
  const max = niceCeiling(Math.max(rawMax, 1e-6));
  const tickVals = [0, max * 0.25, max * 0.5, max * 0.75, max];
  return {
    mode: "positive",
    min: 0,
    max,
    zeroPct: 0,
    ticks: tickVals.map((v) => ({
      value: v,
      pct: (v / max) * 100,
      isZero: Math.abs(v) < 1e-12
    }))
  };
}

/**
 * Exact proportional left/width percentages on the shared numerical scale.
 * Never clamps negative values to zero when on a diverging scale.
 */
export function computeBarGeometry(value: number, scale: MetricScale): BarGeometry {
  if (!Number.isFinite(value)) {
    return { leftPct: scale.zeroPct, widthPct: 0, direction: "zero" };
  }
  const span = Math.max(scale.max - scale.min, 1e-12);
  const clamped = Math.max(scale.min, Math.min(scale.max, value));
  const valuePct = ((clamped - scale.min) / span) * 100;

  if (scale.mode === "diverging") {
    if (value > 0) {
      return {
        leftPct: scale.zeroPct,
        widthPct: Math.max(0, valuePct - scale.zeroPct),
        direction: "positive"
      };
    }
    if (value < 0) {
      return {
        leftPct: valuePct,
        widthPct: Math.max(0, scale.zeroPct - valuePct),
        direction: "negative"
      };
    }
    return { leftPct: scale.zeroPct, widthPct: 0, direction: "zero" };
  }

  return {
    leftPct: 0,
    widthPct: Math.max(0, Math.min(100, valuePct)),
    direction: value === 0 ? "zero" : "positive"
  };
}

export function rankBundlesForMetric(
  bundles: PrimaryMethodMetricsBundle[],
  metric: BarMetricKey
): Array<{ bundle: PrimaryMethodMetricsBundle; value: number }> {
  const spec = BAR_METRIC_SPECS.find((s) => s.key === metric) ?? BAR_METRIC_SPECS[0];
  const valid = bundles
    .map((bundle) => ({ bundle, value: bundle[metric] }))
    .filter(
      (x): x is { bundle: PrimaryMethodMetricsBundle; value: number } =>
        x.value !== null && Number.isFinite(x.value)
    );

  return valid.sort((a, b) => {
    if (spec.direction === "higher") return b.value - a.value;
    if (spec.direction === "zero") return Math.abs(a.value) - Math.abs(b.value);
    return a.value - b.value;
  });
}
