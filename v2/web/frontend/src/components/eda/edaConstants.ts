export type EdaTabId = "trends" | "patterns" | "weather" | "coverage" | "diagnostics";

export interface EdaTabSpec {
  id: EdaTabId;
  indexLabel: string;
  title: string;
  subtitle: string;
}

export const EDA_TABS: ReadonlyArray<EdaTabSpec> = [
  {
    id: "trends",
    indexLabel: "01",
    title: "Historical Trends",
    subtitle: "Monthly evolution, daily series & YoY"
  },
  {
    id: "patterns",
    indexLabel: "02",
    title: "Consumption Patterns",
    subtitle: "Intraday, weekday/weekend, 7×24 & seasons"
  },
  {
    id: "weather",
    indexLabel: "03",
    title: "Weather & Energy",
    subtitle: "5 ERA5 fields, bins & Spearman ρ"
  },
  {
    id: "coverage",
    indexLabel: "04",
    title: "Data Quality & Coverage",
    subtitle: "Cohort scaling, span coverage & F1 bands"
  },
  {
    id: "diagnostics",
    indexLabel: "05",
    title: "Time Series Diagnostics",
    subtitle: "Raw & Δ24h ACF (0–336h) & recurrence"
  }
];

export const PERIOD_LABELS: Record<string, string> = {
  all: "Full Trial History (Nov 2011 – Feb 2014)",
  train: "Train Window (Jul 2012 – Jun 2013)",
  cv: "CV Folds F1–F5 (Feb 2013 – Jun 2013)",
  validation: "Validation Window (Jul 2013 – Aug 2013)",
  test: "Exposed Final Test (Sep 2013 – Feb 2014)",
  "2011": "2011 (Partial: Nov 23 – Dec 31)",
  "2012": "2012 (Full Leap Year: 366d)",
  "2013": "2013 (Full Year: 365d)",
  "2014": "2014 (Partial: Jan 1 – Feb 28)"
};

export const SHORT_PERIOD_LABELS: Record<string, string> = {
  all: "Full History",
  train: "Train (12–13)",
  cv: "CV (F1–F5)",
  validation: "Validation",
  test: "Exposed Test"
};

export const DAY_TYPE_LABELS: Record<string, string> = {
  all: "All Days",
  weekday: "Weekdays (Mon–Fri)",
  weekend: "Weekends (Sat–Sun)"
};

export const TIME_BAND_LABELS: Record<string, string> = {
  all: "All 24 Hours",
  overnight: "Overnight (00:00–05:59)",
  morning: "Morning (06:00–11:59)",
  afternoon: "Afternoon (12:00–16:59)",
  evening: "Evening Peak (17:00–21:59)",
  late: "Late Night (22:00–23:59)"
};

export const COUNT_BAND_LABELS: Record<string, string> = {
  all: "All Participation Levels",
  Q1: "Q1 (≤ 4,758 complete homes)",
  Q2: "Q2 (4,759 – 5,262 homes)",
  Q3: "Q3 (5,263 – 5,512 homes)",
  Q4: "Q4 (> 5,512 complete homes)",
  missing: "Missing Target (0 complete homes)"
};

export const WEATHER_FIELD_META: Record<
  string,
  { label: string; shortLabel: string; unit: string; ruleNote: string }
> = {
  wx_temp_c: {
    label: "Air Temperature (2m)",
    shortLabel: "Temp (2m)",
    unit: "°C",
    ruleNote: "5 °C left-closed bins [a, a+5); matched instantaneously at hour_start (assumed_gmt)."
  },
  wx_apparent_c: {
    label: "Apparent Temperature",
    shortLabel: "Apparent Temp",
    unit: "°C",
    ruleNote: "5 °C left-closed bins [a, a+5); combines temperature, humidity, and wind chill."
  },
  wx_rh_pct: {
    label: "Relative Humidity (2m)",
    shortLabel: "Humidity",
    unit: "%",
    ruleNote: "Frozen F1-train quartile bands (Q1 ≤ 78%, Q2 ≤ 87%, Q3 ≤ 93%, Q4 > 93%)."
  },
  wx_wind_ms: {
    label: "Wind Speed (10m)",
    shortLabel: "Wind (10m)",
    unit: "m/s",
    ruleNote: "Frozen F1-train quartile bands (Q1 ≤ 2.66, Q2 ≤ 3.89, Q3 ≤ 5.13, Q4 > 5.13 m/s)."
  },
  wx_precip_mm: {
    label: "Hourly Precipitation",
    shortLabel: "Precipitation",
    unit: "mm",
    ruleNote: "Dry (== 0.0 mm) vs Wet (> 0.0 mm); matched to u + 1h to align preceding-hour accumulation."
  }
};

export const WEEKDAY_FULL_NAMES: Record<string, string> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday"
};

export const WEEKDAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export function fmtVal(val: number | null | undefined, digits = 4): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

export function fmtSigned(val: number | null | undefined, digits = 4, suffix = ""): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(digits)}${suffix}`;
}

export function fmtInt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return Math.round(val).toLocaleString();
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

// Approved Westminster Royal Midnight perceptual ramp: Deep Navy -> Steel Blue -> Warm Gold
const HEATMAP_STOPS: Array<{ t: number; rgb: Rgb }> = [
  { t: 0.0, rgb: { r: 18, g: 31, b: 51 } },    // #121F33
  { t: 0.18, rgb: { r: 29, g: 52, b: 80 } },   // #1D3450
  { t: 0.36, rgb: { r: 42, g: 76, b: 112 } },  // #2A4C70
  { t: 0.54, rgb: { r: 61, g: 106, b: 146 } }, // #3D6A92
  { t: 0.72, rgb: { r: 88, g: 140, b: 178 } }, // #588CB2
  { t: 0.86, rgb: { r: 127, g: 178, b: 206 } },// #7FB2CE
  { t: 1.0, rgb: { r: 242, g: 193, b: 90 } }   // #F2C15A
];

export function interpolateHeatmapColor(norm: number): { bg: string; textColor: string } {
  const clamped = Math.max(0, Math.min(1, norm));
  let lo = HEATMAP_STOPS[0];
  let hi = HEATMAP_STOPS[HEATMAP_STOPS.length - 1];
  for (let i = 0; i < HEATMAP_STOPS.length - 1; i++) {
    if (clamped >= HEATMAP_STOPS[i].t && clamped <= HEATMAP_STOPS[i + 1].t) {
      lo = HEATMAP_STOPS[i];
      hi = HEATMAP_STOPS[i + 1];
      break;
    }
  }
  const span = hi.t - lo.t || 1;
  const f = (clamped - lo.t) / span;
  const r = Math.round(lo.rgb.r + (hi.rgb.r - lo.rgb.r) * f);
  const g = Math.round(lo.rgb.g + (hi.rgb.g - lo.rgb.g) * f);
  const b = Math.round(lo.rgb.b + (hi.rgb.b - lo.rgb.b) * f);
  // Relative luminance check for readable foreground text on Deep Navy -> Gold ramp
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return {
    bg: `rgb(${r}, ${g}, ${b})`,
    textColor: lum < 0.54 ? "#F5F0E7" : "#070E1A"
  };
}
