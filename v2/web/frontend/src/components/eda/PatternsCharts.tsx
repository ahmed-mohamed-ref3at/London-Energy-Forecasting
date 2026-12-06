import { useState } from "react";
import { SEASON_THEMES, SeasonTheme } from "../../styles/seasons";
import { WeekdayHeatmapAnalyticsRow } from "../../types/api";
import {
  fmtInt,
  fmtSigned,
  fmtVal,
  interpolateHeatmapColor,
  WEEKDAY_FULL_NAMES,
  WEEKDAY_ORDER
} from "./edaConstants";

export interface HourlyProfilePoint {
  hour: number;
  label: string;
  median: number | null;
  q25: number | null;
  q75: number | null;
  iqr: number | null;
  mean: number | null;
  n_hours: number;
  n_days: number;
  sparse_cell: boolean;
}

const DIURNAL_BANDS = [
  { label: "Overnight", from: 0, to: 5.5, fill: "#f8fafc" },
  { label: "Morning", from: 5.5, to: 11.5, fill: "#ffffff" },
  { label: "Afternoon", from: 11.5, to: 16.5, fill: "#f8fafc" },
  { label: "Evening Peak", from: 16.5, to: 21.5, fill: "#fff7ed" },
  { label: "Late", from: 21.5, to: 23, fill: "#f8fafc" }
];

export function IntradayProfileChart({
  points,
  theme,
  showMean,
  onToggleMean
}: {
  points: HourlyProfilePoint[];
  theme: SeasonTheme;
  showMean: boolean;
  onToggleMean: () => void;
}) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  const valid = points.filter((p) => p.median !== null);
  if (valid.length === 0) {
    return <div className="notice">No valid intraday profile observations for this filter combination.</div>;
  }

  const W = 820;
  const H = 290;
  const pad = { top: 28, right: 26, bottom: 44, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const vals: number[] = [];
  for (const p of valid) {
    if (p.median !== null) vals.push(p.median);
    if (p.q25 !== null) vals.push(p.q25);
    if (p.q75 !== null) vals.push(p.q75);
    if (showMean && p.mean !== null) vals.push(p.mean);
  }
  const minRaw = Math.min(...vals);
  const maxRaw = Math.max(...vals);
  const span = Math.max(maxRaw - minRaw, 0.05);
  const minY = Math.max(0, minRaw - span * 0.16);
  const maxY = maxRaw + span * 0.18;

  const xPos = (h: number) => pad.left + (h / 23) * innerW;
  const yPos = (v: number) => pad.top + ((maxY - v) / (maxY - minY)) * innerH;

  let peakPt = valid[0];
  let troughPt = valid[0];
  for (const p of valid) {
    if ((p.median ?? -Infinity) > (peakPt.median ?? -Infinity)) peakPt = p;
    if ((p.median ?? Infinity) < (troughPt.median ?? Infinity)) troughPt = p;
  }

  const iqrPts = points.filter((p) => p.q25 !== null && p.q75 !== null);
  const iqrPath =
    iqrPts.length >= 2
      ? [
          ...iqrPts.map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(p.hour).toFixed(1)} ${yPos(p.q75!).toFixed(1)}`),
          ...iqrPts
            .slice()
            .reverse()
            .map((p) => `L ${xPos(p.hour).toFixed(1)} ${yPos(p.q25!).toFixed(1)}`),
          "Z"
        ].join(" ")
      : "";

  const medPath = points
    .map((p, i) => (p.median !== null ? `${i === 0 ? "M" : "L"} ${xPos(p.hour).toFixed(1)} ${yPos(p.median).toFixed(1)}` : ""))
    .filter(Boolean)
    .join(" ");

  const meanPath = showMean
    ? points
        .map((p, i) => (p.mean !== null ? `${i === 0 ? "M" : "L"} ${xPos(p.hour).toFixed(1)} ${yPos(p.mean).toFixed(1)}` : ""))
        .filter(Boolean)
        .join(" ")
    : "";

  const ticks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const activePt = hoverHour !== null ? points.find((p) => p.hour === hoverHour) ?? peakPt : peakPt;

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: theme.line }} />
            Median Hourly Demand
          </span>
          <span>
            <span className="legend-swatch" style={{ background: theme.iqrFill, border: `1px solid ${theme.accent}` }} />
            IQR (Q25–Q75)
          </span>
          <button type="button" className="eda-legend-btn" aria-pressed={showMean} onClick={onToggleMean}>
            <span className="legend-swatch" style={{ background: "#475569", marginRight: 0 }} />
            {showMean ? "Mean Overlay: On" : "Show Mean Overlay"}
          </button>
          {points.some((p) => p.sparse_cell) && (
            <span>
              <span className="legend-swatch" style={{ background: "#d97706" }} />
              Sparse (&lt;30h)
            </span>
          )}
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{hoverHour !== null ? `Recorded Hour ${activePt.label}:` : `Peak Hour (${activePt.label}):`}</strong>
        <span>Median <strong>{fmtVal(activePt.median)}</strong> kWh/home-hr</span>
        <span>IQR <strong>{fmtVal(activePt.iqr)}</strong> ({fmtVal(activePt.q25)}–{fmtVal(activePt.q75)})</span>
        {activePt.mean !== null && <span>Mean <strong>{fmtVal(activePt.mean)}</strong></span>}
        <span className="eda-inspector-muted">
          Support: {fmtInt(activePt.n_hours)}h across {fmtInt(activePt.n_days)}d
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="24-hour electricity consumption profile showing median and interquartile range"
          onMouseLeave={() => setHoverHour(null)}
        >
          {/* Diurnal regime backdrop */}
          {DIURNAL_BANDS.map((b) => {
            const x1 = xPos(b.from);
            const x2 = xPos(b.to);
            return (
              <g key={b.label}>
                <rect x={x1} y={pad.top} width={x2 - x1} height={innerH} fill={b.fill} opacity={0.7} />
                <text x={(x1 + x2) / 2} y={pad.top + 12} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#64748b">
                  {b.label}
                </text>
              </g>
            );
          })}

          {ticks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#475569">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {iqrPath && <path d={iqrPath} fill={theme.iqrFill} opacity={0.55} />}
          {showMean && meanPath && (
            <path d={meanPath} fill="none" stroke="#475569" strokeWidth={1.8} strokeDasharray="5 3" />
          )}
          {medPath && <path d={medPath} fill="none" stroke={theme.line} strokeWidth={2.6} strokeLinejoin="round" />}

          {/* Peak & Trough callouts */}
          {peakPt.median !== null && (
            <g>
              <circle cx={xPos(peakPt.hour)} cy={yPos(peakPt.median)} r={6} fill="#c2410c" stroke="#fff" strokeWidth={1.6} />
              <text
                x={peakPt.hour > 18 ? xPos(peakPt.hour) - 8 : xPos(peakPt.hour) + 8}
                y={Math.max(pad.top + 22, yPos(peakPt.median) - 10)}
                textAnchor={peakPt.hour > 18 ? "end" : "start"}
                fontSize="10.5"
                fontWeight="700"
                fill="#9a3412"
              >
                {`Peak ${peakPt.label} (${peakPt.median.toFixed(3)})`}
              </text>
            </g>
          )}
          {troughPt.median !== null && troughPt.hour !== peakPt.hour && (
            <g>
              <circle cx={xPos(troughPt.hour)} cy={yPos(troughPt.median)} r={6} fill="#0f766e" stroke="#fff" strokeWidth={1.6} />
              <text
                x={troughPt.hour < 5 ? xPos(troughPt.hour) + 8 : xPos(troughPt.hour)}
                y={Math.min(H - pad.bottom - 6, yPos(troughPt.median) + 17)}
                textAnchor={troughPt.hour < 5 ? "start" : "middle"}
                fontSize="10.5"
                fontWeight="700"
                fill="#115e59"
              >
                {`Trough ${troughPt.label} (${troughPt.median.toFixed(3)})`}
              </text>
            </g>
          )}

          {hoverHour !== null && (
            <line
              x1={xPos(hoverHour)}
              y1={pad.top}
              x2={xPos(hoverHour)}
              y2={H - pad.bottom}
              stroke={theme.accent}
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
          )}

          {points.map((p) => {
            const x = xPos(p.hour);
            const showTick = p.hour % 2 === 0 || p.hour === 23;
            const skip22 = p.hour === 22; // keep 20:00 and 23:00 cleanly spaced without collision
            const sliceW = innerW / 23;
            return (
              <g key={p.hour}>
                {p.median !== null && (
                  <circle
                    cx={x}
                    cy={yPos(p.median)}
                    r={hoverHour === p.hour ? 5.2 : p.sparse_cell ? 4.4 : 3.3}
                    fill={p.sparse_cell ? "#d97706" : theme.line}
                  />
                )}
                {showTick && !skip22 && (
                  <text
                    x={x}
                    y={H - 15}
                    textAnchor={p.hour === 0 ? "start" : p.hour === 23 ? "end" : "middle"}
                    fontSize="10.5"
                    fill="#475569"
                  >
                    {p.label}
                  </text>
                )}
                <rect
                  x={x - sliceW / 2}
                  y={pad.top}
                  width={sliceW}
                  height={innerH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${p.label}: median ${fmtVal(p.median)} kWh, IQR ${fmtVal(p.iqr)}, ${p.n_hours} hours`}
                  onMouseEnter={() => setHoverHour(p.hour)}
                  onFocus={() => setHoverHour(p.hour)}
                />
              </g>
            );
          })}

          <text
            x={16}
            y={pad.top + innerH / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#475569"
            transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
          >
            kWh / home-hr
          </text>
        </svg>
      </div>
    </div>
  );
}

export interface WeekdayWeekendHourRow {
  hour: number;
  label: string;
  weekdayMed: number | null;
  weekdayQ25: number | null;
  weekdayQ75: number | null;
  weekdayHours: number;
  weekendMed: number | null;
  weekendQ25: number | null;
  weekendQ75: number | null;
  weekendHours: number;
  diffKwh: number | null;
  pctDiff: number | null;
}

export function WeekdayWeekendChart({
  rows,
  showIqr,
  diffMode,
  onToggleIqr,
  onToggleDiffMode
}: {
  rows: WeekdayWeekendHourRow[];
  showIqr: boolean;
  diffMode: "pct" | "abs";
  onToggleIqr: () => void;
  onToggleDiffMode: (m: "pct" | "abs") => void;
}) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  const valid = rows.filter((r) => r.weekdayMed !== null || r.weekendMed !== null);
  if (valid.length === 0) {
    return <div className="notice">No weekday vs weekend profile rows available for this slice.</div>;
  }

  const W = 820;
  const H = 385;
  const padL = 64;
  const padR = 26;
  const innerW = W - padL - padR;

  const p1Top = 22;
  const p1Bottom = 220;
  const p1H = p1Bottom - p1Top;

  const p2Top = 262;
  const p2Bottom = 348;
  const p2H = p2Bottom - p2Top;

  const vals: number[] = [];
  for (const r of rows) {
    if (r.weekdayMed !== null) vals.push(r.weekdayMed);
    if (r.weekendMed !== null) vals.push(r.weekendMed);
    if (showIqr) {
      if (r.weekdayQ25 !== null) vals.push(r.weekdayQ25);
      if (r.weekdayQ75 !== null) vals.push(r.weekdayQ75);
      if (r.weekendQ25 !== null) vals.push(r.weekendQ25);
      if (r.weekendQ75 !== null) vals.push(r.weekendQ75);
    }
  }
  const minRaw = Math.min(...vals);
  const maxRaw = Math.max(...vals);
  const span = Math.max(maxRaw - minRaw, 0.05);
  const minY = Math.max(0, minRaw - span * 0.14);
  const maxY = maxRaw + span * 0.16;

  const diffs = rows.map((r) => (diffMode === "pct" ? r.pctDiff ?? 0 : r.diffKwh ?? 0));
  const maxAbsD = Math.max(...diffs.map((d) => Math.abs(d)), diffMode === "pct" ? 5 : 0.02) * 1.2;

  const xPos = (h: number) => padL + (h / 23) * innerW;
  const yE = (v: number) => p1Top + ((maxY - v) / (maxY - minY)) * p1H;
  const yD = (d: number) => p2Top + ((maxAbsD - d) / (2 * maxAbsD)) * p2H;
  const zeroY = yD(0);

  const buildCurve = (fn: (r: WeekdayWeekendHourRow) => number | null) =>
    rows
      .map((r, i) => {
        const v = fn(r);
        return v !== null ? `${i === 0 ? "M" : "L"} ${xPos(r.hour).toFixed(1)} ${yE(v).toFixed(1)}` : "";
      })
      .filter(Boolean)
      .join(" ");

  const buildRibbon = (lo: (r: WeekdayWeekendHourRow) => number | null, hi: (r: WeekdayWeekendHourRow) => number | null) => {
    const pts = rows.filter((r) => lo(r) !== null && hi(r) !== null);
    if (pts.length < 2) return "";
    return [
      ...pts.map((r, k) => `${k === 0 ? "M" : "L"} ${xPos(r.hour).toFixed(1)} ${yE(hi(r)!).toFixed(1)}`),
      ...pts
        .slice()
        .reverse()
        .map((r) => `L ${xPos(r.hour).toFixed(1)} ${yE(lo(r)!).toFixed(1)}`),
      "Z"
    ].join(" ");
  };

  const eTicks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const active = rows[hoverHour ?? 12]; // Default spotlight: 12:00 midday uplift

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#1d4ed8" }} />
            Weekday (Mon–Fri)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#ea580c" }} />
            Weekend (Sat–Sun)
          </span>
          <button type="button" className="eda-legend-btn" aria-pressed={showIqr} onClick={onToggleIqr}>
            {showIqr ? "IQR Ribbons: On" : "Show IQR Ribbons"}
          </button>
        </div>

        <div className="eda-segmented" role="group" aria-label="Weekend minus weekday contrast unit">
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={diffMode === "pct"}
            onClick={() => onToggleDiffMode("pct")}
          >
            Contrast (%)
          </button>
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={diffMode === "abs"}
            onClick={() => onToggleDiffMode("abs")}
          >
            Contrast (kWh)
          </button>
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{hoverHour !== null ? `Hour ${active.label}:` : `Midday Contrast (${active.label}):`}</strong>
        <span>Weekday <strong>{fmtVal(active.weekdayMed)}</strong> ({fmtInt(active.weekdayHours)}h)</span>
        <span>Weekend <strong>{fmtVal(active.weekendMed)}</strong> ({fmtInt(active.weekendHours)}h)</span>
        <span>
          Weekend − Weekday: <strong>{fmtSigned(active.diffKwh, 4, " kWh")}</strong> (
          <strong>{fmtSigned(active.pctDiff, 2, "%")}</strong>)
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Weekday versus weekend 24-hour electricity consumption curves and hourly difference bars"
          onMouseLeave={() => setHoverHour(null)}
        >
          {eTicks.map((tv, i) => {
            const y = yE(tv);
            return (
              <g key={i}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#475569">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {showIqr && (
            <>
              <path d={buildRibbon((r) => r.weekdayQ25, (r) => r.weekdayQ75)} fill="#bfdbfe" opacity={0.35} />
              <path d={buildRibbon((r) => r.weekendQ25, (r) => r.weekendQ75)} fill="#fed7aa" opacity={0.35} />
            </>
          )}

          <path d={buildCurve((r) => r.weekdayMed)} fill="none" stroke="#1d4ed8" strokeWidth={2.5} />
          <path d={buildCurve((r) => r.weekendMed)} fill="none" stroke="#ea580c" strokeWidth={2.5} strokeDasharray="6 3" />

          {/* Lower contrast panel */}
          <text x={padL} y={p2Top - 10} fontSize="11" fontWeight="700" fill="#334155">
            {diffMode === "pct"
              ? "Weekend − Weekday Difference (%)"
              : "Weekend − Weekday Difference (kWh / home-hr)"}
          </text>
          <line x1={padL} y1={p2Top} x2={W - padR} y2={p2Top} stroke="#e2e8f0" strokeWidth={1} />
          <line x1={padL} y1={p2Bottom} x2={W - padR} y2={p2Bottom} stroke="#e2e8f0" strokeWidth={1} />
          <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="#64748b" strokeWidth={1.2} />
          <text x={padL - 8} y={p2Top + 4} textAnchor="end" fontSize="10" fill="#475569">
            {diffMode === "pct" ? `+${maxAbsD.toFixed(0)}%` : `+${maxAbsD.toFixed(2)}`}
          </text>
          <text x={padL - 8} y={zeroY + 4} textAnchor="end" fontSize="10" fill="#475569">
            0
          </text>
          <text x={padL - 8} y={p2Bottom + 4} textAnchor="end" fontSize="10" fill="#475569">
            {diffMode === "pct" ? `-${maxAbsD.toFixed(0)}%` : `-${maxAbsD.toFixed(2)}`}
          </text>

          {hoverHour !== null && (
            <line
              x1={xPos(hoverHour)}
              y1={p1Top}
              x2={xPos(hoverHour)}
              y2={p2Bottom}
              stroke="#334155"
              strokeWidth={1.1}
              strokeDasharray="3 3"
            />
          )}

          {rows.map((r) => {
            const x = xPos(r.hour);
            const dv = diffMode === "pct" ? r.pctDiff ?? 0 : r.diffKwh ?? 0;
            const dy = yD(dv);
            const sliceW = innerW / 23;
            const barW = Math.max(8, sliceW * 0.62);
            const showTick = (r.hour % 2 === 0 && r.hour !== 22) || r.hour === 23;
            return (
              <g key={r.hour}>
                {r.weekdayMed !== null && (
                  <circle cx={x} cy={yE(r.weekdayMed)} r={hoverHour === r.hour ? 4.8 : 3.3} fill="#1d4ed8" />
                )}
                {r.weekendMed !== null && (
                  <rect
                    x={x - (hoverHour === r.hour ? 4.2 : 3)}
                    y={yE(r.weekendMed) - (hoverHour === r.hour ? 4.2 : 3)}
                    width={hoverHour === r.hour ? 8.4 : 6}
                    height={hoverHour === r.hour ? 8.4 : 6}
                    fill="#ea580c"
                  />
                )}
                <rect
                  x={x - barW / 2}
                  y={Math.min(zeroY, dy)}
                  width={barW}
                  height={Math.max(1.5, Math.abs(dy - zeroY))}
                  fill={dv >= 0 ? "#ea580c" : "#1d4ed8"}
                  opacity={hoverHour === r.hour ? 0.95 : 0.78}
                  rx={2}
                />
                {showTick && (
                  <text
                    x={x}
                    y={H - 12}
                    textAnchor={r.hour === 0 ? "start" : r.hour === 23 ? "end" : "middle"}
                    fontSize="10.5"
                    fill="#475569"
                  >
                    {r.label}
                  </text>
                )}
                <rect
                  x={x - sliceW / 2}
                  y={p1Top}
                  width={sliceW}
                  height={p2Bottom - p1Top}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${r.label}: weekday ${fmtVal(r.weekdayMed)}, weekend ${fmtVal(r.weekendMed)}, contrast ${fmtSigned(r.pctDiff, 2, "%")}`}
                  onMouseEnter={() => setHoverHour(r.hour)}
                  onFocus={() => setHoverHour(r.hour)}
                />
              </g>
            );
          })}

          <text
            x={16}
            y={p1Top + p1H / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#475569"
            transform={`rotate(-90 16 ${padL + p1H / 2 - 42})`}
          >
            kWh / home-hr
          </text>
        </svg>
      </div>
    </div>
  );
}

export type HeatmapMetric = "median" | "iqr" | "mean";

export function WeekdayHourHeatmap({
  cells,
  metric,
  showValues,
  onChangeMetric,
  onToggleValues
}: {
  cells: WeekdayHeatmapAnalyticsRow[];
  metric: HeatmapMetric;
  showValues: boolean;
  onChangeMetric: (m: HeatmapMetric) => void;
  onToggleValues: () => void;
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const cellMap = new Map<string, WeekdayHeatmapAnalyticsRow>();
  for (const c of cells) {
    cellMap.set(`${c.weekday}-${c.hour_bin}`, c);
  }

  const getVal = (c: WeekdayHeatmapAnalyticsRow | undefined): number | null => {
    if (!c) return null;
    if (metric === "median") return c.median;
    if (metric === "iqr") return c.iqr;
    return c.mean;
  };

  const finiteVals = cells.map(getVal).filter((v): v is number => v !== null && Number.isFinite(v));
  const minVal = finiteVals.length > 0 ? Math.min(...finiteVals) : 0;
  const maxVal = finiteVals.length > 0 ? Math.max(...finiteVals) : 1;
  const span = Math.max(maxVal - minVal, 1e-6);

  // Default highlight: max cell
  let maxCell: WeekdayHeatmapAnalyticsRow | undefined;
  for (const c of cells) {
    const v = getVal(c);
    if (v !== null && (!maxCell || v > (getVal(maxCell) ?? -Infinity))) {
      maxCell = c;
    }
  }
  const activeCell = (activeKey ? cellMap.get(activeKey) : undefined) ?? maxCell;

  const W = 860;
  const H = 292;
  const padL = 82;
  const padR = 14;
  const padT = 28;
  const padB = 34;
  const gridW = W - padL - padR;
  const gridH = H - padT - padB;
  const cellW = gridW / 24;
  const cellH = gridH / 7;

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-segmented" role="group" aria-label="Heatmap cell statistic">
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={metric === "median"}
            onClick={() => onChangeMetric("median")}
          >
            Median kWh
          </button>
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={metric === "iqr"}
            onClick={() => onChangeMetric("iqr")}
          >
            IQR Dispersion
          </button>
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={metric === "mean"}
            onClick={() => onChangeMetric("mean")}
          >
            Mean kWh
          </button>
        </div>

        <button type="button" className="eda-legend-btn" aria-pressed={showValues} onClick={onToggleValues}>
          {showValues ? "Cell Numbers: Shown" : "Show Cell Numbers"}
        </button>
      </div>

      <div className="eda-colorbar-row">
        <div className="eda-colorbar-scale" aria-label="Sequential heatmap color scale">
          <span className="mono">{minVal.toFixed(3)}</span>
          <span className="eda-colorbar-gradient" />
          <span className="mono">{maxVal.toFixed(3)} kWh/home-hr</span>
        </div>
        <div className="eda-legend">
          <span>
            <span
              className="legend-swatch"
              style={{
                background: "repeating-linear-gradient(45deg,#e2e8f0,#e2e8f0 2px,#94a3b8 2px,#94a3b8 4px)",
                border: "1px solid #64748b"
              }}
            />
            Null / Missing (distinct from valid 0.000)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#f59e0b", borderRadius: "999px", width: 9, height: 9 }} />
            Sparse cell (n &lt; 30h)
          </span>
        </div>
      </div>

      {activeCell && (
        <div className="eda-inspector" aria-live="polite">
          <strong>
            {WEEKDAY_FULL_NAMES[activeCell.weekday] ?? activeCell.weekday} · {activeCell.hour_bin}:00
          </strong>
          <span>Median <strong>{fmtVal(activeCell.median)}</strong></span>
          <span>IQR <strong>{fmtVal(activeCell.iqr)}</strong> ({fmtVal(activeCell.q25)}–{fmtVal(activeCell.q75)})</span>
          <span>Mean <strong>{fmtVal(activeCell.mean)}</strong></span>
          <span className="eda-inspector-muted">
            Support: {fmtInt(activeCell.n_hours)}h across {fmtInt(activeCell.n_days)}d
            {activeCell.sparse_cell ? " · Sparse (<30h)" : ""}
          </span>
        </div>
      )}

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="7 weekday by 24 recorded-hour electricity consumption heatmap"
          onMouseLeave={() => setActiveKey(null)}
        >
          <defs>
            <pattern id="eda-null-hatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <rect width="6" height="6" fill="#f1f5f9" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#94a3b8" strokeWidth="2" />
            </pattern>
          </defs>

          {/* Column headers (00..23) */}
          {Array.from({ length: 24 }, (_, hr) => {
            const hb = String(hr).padStart(2, "0");
            return (
              <text
                key={`col-${hb}`}
                x={padL + (hr + 0.5) * cellW}
                y={padT - 8}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="#475569"
              >
                {hb}
              </text>
            );
          })}

          {WEEKDAY_ORDER.map((wd, rowIdx) => {
            const y = padT + rowIdx * cellH;
            return (
              <g key={wd}>
                <text
                  x={padL - 8}
                  y={y + cellH / 2 + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight={rowIdx >= 5 ? "700" : "600"}
                  fill={rowIdx >= 5 ? "#9a3412" : "#1e293b"}
                >
                  {WEEKDAY_FULL_NAMES[wd]}
                </text>

                {Array.from({ length: 24 }, (_, hr) => {
                  const hb = String(hr).padStart(2, "0");
                  const key = `${wd}-${hb}`;
                  const cell = cellMap.get(key);
                  const val = getVal(cell);
                  const isMissing = !cell || cell.n_hours === 0 || val === null;
                  const norm = isMissing ? 0 : (val - minVal) / span;
                  const { bg, textColor } = interpolateHeatmapColor(norm);
                  const x = padL + hr * cellW;
                  const isSelected = activeKey === key;

                  return (
                    <g key={key}>
                      <rect
                        x={x + 0.8}
                        y={y + 0.8}
                        width={Math.max(2, cellW - 1.6)}
                        height={Math.max(2, cellH - 1.6)}
                        rx={3}
                        fill={isMissing ? "url(#eda-null-hatch)" : bg}
                        stroke={isSelected ? "#0f172a" : "#ffffff"}
                        strokeWidth={isSelected ? 2 : 0.8}
                        tabIndex={0}
                        aria-label={
                          isMissing
                            ? `${WEEKDAY_FULL_NAMES[wd]} ${hb}:00 — Missing / Null (0 observations)`
                            : `${WEEKDAY_FULL_NAMES[wd]} ${hb}:00 — ${metric} ${val.toFixed(4)} kWh, n_hours=${cell.n_hours}`
                        }
                        onMouseEnter={() => setActiveKey(key)}
                        onFocus={() => setActiveKey(key)}
                      />
                      {showValues && !isMissing && (
                        <text
                          x={x + cellW / 2}
                          y={y + cellH / 2 + 3.5}
                          textAnchor="middle"
                          fontSize="8.6"
                          fontWeight="600"
                          fill={textColor}
                          pointerEvents="none"
                        >
                          {val.toFixed(2)}
                        </text>
                      )}
                      {!isMissing && cell.sparse_cell && (
                        <circle
                          cx={x + cellW - 4.5}
                          cy={y + 4.5}
                          r={2.5}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={0.7}
                          pointerEvents="none"
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          <text x={padL + gridW / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#475569">
            Recorded Hour of Day (00:00 – 23:00, assumed_gmt)
          </text>
        </svg>
      </div>
    </div>
  );
}

export interface SeasonalSeriesData {
  seasonCode: "DJF" | "MAM" | "JJA" | "SON";
  points: HourlyProfilePoint[];
}

const SEASON_DASH: Record<string, string | undefined> = {
  DJF: undefined,
  MAM: "7 4",
  JJA: "3 3",
  SON: "9 3 2 3"
};

export function SeasonalProfilesChart({
  seriesList
}: {
  seriesList: SeasonalSeriesData[];
}) {
  const [visibleSeasons, setVisibleSeasons] = useState<Record<string, boolean>>({
    DJF: true,
    MAM: true,
    JJA: true,
    SON: true
  });
  const [bandSeason, setBandSeason] = useState<string>("none");
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  const toggleSeason = (code: string) => {
    setVisibleSeasons((prev) => {
      const next = { ...prev, [code]: !prev[code] };
      if (!Object.values(next).some(Boolean)) return prev; // Keep at least 1 active
      return next;
    });
  };

  const activeSeries = seriesList.filter(
    (s) => visibleSeasons[s.seasonCode] && s.points.some((p) => p.median !== null)
  );

  if (activeSeries.length === 0) {
    return <div className="notice">No seasonal profile curves exist for the selected period.</div>;
  }

  const W = 820;
  const H = 295;
  const pad = { top: 24, right: 26, bottom: 44, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const vals: number[] = [];
  for (const s of activeSeries) {
    for (const p of s.points) {
      if (p.median !== null) vals.push(p.median);
      if (bandSeason === s.seasonCode) {
        if (p.q25 !== null) vals.push(p.q25);
        if (p.q75 !== null) vals.push(p.q75);
      }
    }
  }
  const minRaw = Math.min(...vals);
  const maxRaw = Math.max(...vals);
  const span = Math.max(maxRaw - minRaw, 0.05);
  const minY = Math.max(0, minRaw - span * 0.14);
  const maxY = maxRaw + span * 0.16;

  const xPos = (h: number) => pad.left + (h / 23) * innerW;
  const yPos = (v: number) => pad.top + ((maxY - v) / (maxY - minY)) * innerH;
  const ticks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const inspectHour = hoverHour ?? 19;

  const bandTarget = activeSeries.find((s) => s.seasonCode === bandSeason);
  const bandPts = bandTarget?.points.filter((p) => p.q25 !== null && p.q75 !== null) ?? [];
  const bandPath =
    bandPts.length >= 2
      ? [
          ...bandPts.map((p, k) => `${k === 0 ? "M" : "L"} ${xPos(p.hour).toFixed(1)} ${yPos(p.q75!).toFixed(1)}`),
          ...bandPts
            .slice()
            .reverse()
            .map((p) => `L ${xPos(p.hour).toFixed(1)} ${yPos(p.q25!).toFixed(1)}`),
          "Z"
        ].join(" ")
      : "";

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend" role="group" aria-label="Toggle meteorological seasons">
          {(["DJF", "MAM", "JJA", "SON"] as const).map((code) => {
            const theme = SEASON_THEMES[code];
            const hasData = seriesList.find((s) => s.seasonCode === code)?.points.some((p) => p.median !== null);
            return (
              <button
                key={code}
                type="button"
                className="eda-legend-btn"
                aria-pressed={visibleSeasons[code] && Boolean(hasData)}
                disabled={!hasData}
                onClick={() => toggleSeason(code)}
              >
                <span className="season-dot" style={{ background: theme.accent }} />
                {code} · {theme.name} {!hasData ? "(0h)" : ""}
              </button>
            );
          })}
        </div>

        <div className="eda-control-group" style={{ minWidth: "155px" }}>
          <select
            className="eda-select"
            style={{ minHeight: "32px", padding: "0.2rem 0.5rem", fontSize: "0.79rem" }}
            aria-label="Highlight IQR ribbon for season"
            value={bandSeason}
            onChange={(e) => setBandSeason(e.target.value)}
          >
            <option value="none">IQR Ribbon: Off</option>
            <option value="DJF">IQR Ribbon: DJF Winter</option>
            <option value="MAM">IQR Ribbon: MAM Spring</option>
            <option value="JJA">IQR Ribbon: JJA Summer</option>
            <option value="SON">IQR Ribbon: SON Autumn</option>
          </select>
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{hoverHour !== null ? `Hour ${String(inspectHour).padStart(2, "0")}:00:` : "Evening Comparison (19:00):"}</strong>
        {activeSeries.map((s) => {
          const pt = s.points.find((p) => p.hour === inspectHour);
          const theme = SEASON_THEMES[s.seasonCode];
          return (
            <span key={s.seasonCode}>
              <span className="season-dot" style={{ background: theme.accent, marginRight: 4 }} />
              {theme.name}: <strong>{fmtVal(pt?.median)}</strong>
            </span>
          );
        })}
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Four meteorological seasonal 24-hour electricity consumption profiles"
          onMouseLeave={() => setHoverHour(null)}
        >
          {ticks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#475569">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {bandTarget && bandPath && (
            <path d={bandPath} fill={SEASON_THEMES[bandTarget.seasonCode].iqrFill} opacity={0.42} />
          )}

          {activeSeries.map((s) => {
            const theme = SEASON_THEMES[s.seasonCode];
            const d = s.points
              .map((p, k) => (p.median !== null ? `${k === 0 ? "M" : "L"} ${xPos(p.hour).toFixed(1)} ${yPos(p.median).toFixed(1)}` : ""))
              .filter(Boolean)
              .join(" ");
            const validPts = s.points.filter((p) => p.median !== null);
            const peak = validPts.reduce((acc, cur) => ((cur.median ?? -1) > (acc.median ?? -1) ? cur : acc), validPts[0]);

            return (
              <g key={s.seasonCode}>
                <path
                  d={d}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth={2.4}
                  strokeDasharray={SEASON_DASH[s.seasonCode]}
                  strokeLinejoin="round"
                />
                {peak && peak.median !== null && (
                  <circle
                    cx={xPos(peak.hour)}
                    cy={yPos(peak.median)}
                    r={5.4}
                    fill={theme.accent}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  >
                    <title>{`${theme.name} peak at ${peak.label}: ${peak.median.toFixed(4)} kWh`}</title>
                  </circle>
                )}
              </g>
            );
          })}

          {hoverHour !== null && (
            <line
              x1={xPos(hoverHour)}
              y1={pad.top}
              x2={xPos(hoverHour)}
              y2={H - pad.bottom}
              stroke="#334155"
              strokeWidth={1.1}
              strokeDasharray="3 3"
            />
          )}

          {Array.from({ length: 24 }, (_, hr) => {
            const x = xPos(hr);
            const showTick = (hr % 2 === 0 && hr !== 22) || hr === 23;
            const sliceW = innerW / 23;
            return (
              <g key={hr}>
                {showTick && (
                  <text
                    x={x}
                    y={H - 14}
                    textAnchor={hr === 0 ? "start" : hr === 23 ? "end" : "middle"}
                    fontSize="10.5"
                    fill="#475569"
                  >
                    {`${String(hr).padStart(2, "0")}:00`}
                  </text>
                )}
                <rect
                  x={x - sliceW / 2}
                  y={pad.top}
                  width={sliceW}
                  height={innerH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`Inspect seasonal medians at ${String(hr).padStart(2, "0")}:00`}
                  onMouseEnter={() => setHoverHour(hr)}
                  onFocus={() => setHoverHour(hr)}
                />
              </g>
            );
          })}

          <text
            x={16}
            y={pad.top + innerH / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#475569"
            transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
          >
            kWh / home-hr
          </text>
        </svg>
      </div>
    </div>
  );
}
