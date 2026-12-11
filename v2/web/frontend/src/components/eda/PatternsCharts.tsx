import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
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
  { label: "Overnight", from: 0, to: 5.5, fill: "rgba(16, 29, 51, 0.55)" },
  { label: "Morning", from: 5.5, to: 11.5, fill: "rgba(121, 201, 242, 0.04)" },
  { label: "Afternoon", from: 11.5, to: 16.5, fill: "rgba(16, 29, 51, 0.4)" },
  { label: "Evening Peak", from: 16.5, to: 21.5, fill: "rgba(237, 190, 112, 0.085)" },
  { label: "Late", from: 21.5, to: 23, fill: "rgba(16, 29, 51, 0.55)" }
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
            <span className="legend-swatch" style={{ background: "#A0AFC3", marginRight: 0 }} />
            {showMean ? "Mean Overlay: On" : "Show Mean Overlay"}
          </button>
          {points.some((p) => p.sparse_cell) && (
            <span>
              <span className="legend-swatch" style={{ background: "#EDBE70" }} />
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
                <rect x={x1} y={pad.top} width={x2 - x1} height={innerH} fill={b.fill} />
                <text x={(x1 + x2) / 2} y={pad.top + 12} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#A8B8CB">
                  {b.label}
                </text>
              </g>
            );
          })}

          {ticks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {iqrPath && <path d={iqrPath} fill={theme.iqrFill} opacity={0.7} />}
          {showMean && meanPath && (
            <path d={meanPath} fill="none" stroke="#A0AFC3" strokeWidth={1.8} strokeDasharray="5 3" />
          )}
          {medPath && <path d={medPath} fill="none" stroke={theme.line} strokeWidth={2.6} strokeLinejoin="round" />}

          {/* Peak & Trough callouts */}
          {peakPt.median !== null && (
            <g>
              <circle cx={xPos(peakPt.hour)} cy={yPos(peakPt.median)} r={6} fill="#EDBE70" stroke="#070E1A" strokeWidth={1.6} />
              <text
                x={peakPt.hour > 18 ? xPos(peakPt.hour) - 8 : xPos(peakPt.hour) + 8}
                y={Math.max(pad.top + 22, yPos(peakPt.median) - 10)}
                textAnchor={peakPt.hour > 18 ? "end" : "start"}
                fontSize="10.5"
                fontWeight="700"
                fill="#EDBE70"
              >
                {`Peak ${peakPt.label} (${peakPt.median.toFixed(3)})`}
              </text>
            </g>
          )}
          {troughPt.median !== null && troughPt.hour !== peakPt.hour && (
            <g>
              <circle cx={xPos(troughPt.hour)} cy={yPos(troughPt.median)} r={6} fill="#64D8AD" stroke="#070E1A" strokeWidth={1.6} />
              <text
                x={troughPt.hour < 5 ? xPos(troughPt.hour) + 8 : xPos(troughPt.hour)}
                y={Math.min(H - pad.bottom - 6, yPos(troughPt.median) + 17)}
                textAnchor={troughPt.hour < 5 ? "start" : "middle"}
                fontSize="10.5"
                fontWeight="700"
                fill="#64D8AD"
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
              stroke="#EDBE70"
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
          )}

          {points.map((p) => {
            const x = xPos(p.hour);
            const showTick = p.hour % 2 === 0 || p.hour === 23;
            const skip22 = p.hour === 22;
            const sliceW = innerW / 23;
            return (
              <g key={p.hour}>
                {p.median !== null && (
                  <circle
                    cx={x}
                    cy={yPos(p.median)}
                    r={hoverHour === p.hour ? 5.2 : p.sparse_cell ? 4.4 : 3.3}
                    fill={p.sparse_cell ? "#EDBE70" : theme.line}
                  />
                )}
                {showTick && !skip22 && (
                  <text
                    x={x}
                    y={H - 15}
                    textAnchor={p.hour === 0 ? "start" : p.hour === 23 ? "end" : "middle"}
                    fontSize="10.5"
                    fill="#A8B8CB"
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
            fill="#A8B8CB"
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

  const buildRibbon = (
    lo: (r: WeekdayWeekendHourRow) => number | null,
    hi: (r: WeekdayWeekendHourRow) => number | null
  ) => {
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
  const active = rows[hoverHour ?? 12];

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#79C9F2" }} />
            Weekday (Mon–Fri)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#EDBE70" }} />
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
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {showIqr && (
            <>
              <path
                d={buildRibbon((r) => r.weekdayQ25, (r) => r.weekdayQ75)}
                fill="rgba(121, 201, 242, 0.22)"
              />
              <path
                d={buildRibbon((r) => r.weekendQ25, (r) => r.weekendQ75)}
                fill="rgba(237, 190, 112, 0.22)"
              />
            </>
          )}

          <path d={buildCurve((r) => r.weekdayMed)} fill="none" stroke="#79C9F2" strokeWidth={2.5} />
          <path d={buildCurve((r) => r.weekendMed)} fill="none" stroke="#EDBE70" strokeWidth={2.5} strokeDasharray="6 3" />

          {/* Lower contrast panel */}
          <text x={padL} y={p2Top - 10} fontSize="11" fontWeight="700" fill="#D5E0EC">
            {diffMode === "pct"
              ? "Weekend − Weekday Difference (%)"
              : "Weekend − Weekday Difference (kWh / home-hr)"}
          </text>
          <line x1={padL} y1={p2Top} x2={W - padR} y2={p2Top} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
          <line x1={padL} y1={p2Bottom} x2={W - padR} y2={p2Bottom} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
          <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="#A0AFC3" strokeWidth={1.2} />
          <text x={padL - 8} y={p2Top + 4} textAnchor="end" fontSize="10" fill="#A8B8CB">
            {diffMode === "pct" ? `+${maxAbsD.toFixed(0)}%` : `+${maxAbsD.toFixed(2)}`}
          </text>
          <text x={padL - 8} y={zeroY + 4} textAnchor="end" fontSize="10" fill="#A8B8CB">
            0
          </text>
          <text x={padL - 8} y={p2Bottom + 4} textAnchor="end" fontSize="10" fill="#A8B8CB">
            {diffMode === "pct" ? `-${maxAbsD.toFixed(0)}%` : `-${maxAbsD.toFixed(2)}`}
          </text>

          {hoverHour !== null && (
            <line
              x1={xPos(hoverHour)}
              y1={p1Top}
              x2={xPos(hoverHour)}
              y2={p2Bottom}
              stroke="#EDBE70"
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
                  <circle cx={x} cy={yE(r.weekdayMed)} r={hoverHour === r.hour ? 4.8 : 3.3} fill="#79C9F2" />
                )}
                {r.weekendMed !== null && (
                  <rect
                    x={x - (hoverHour === r.hour ? 4.2 : 3)}
                    y={yE(r.weekendMed) - (hoverHour === r.hour ? 4.2 : 3)}
                    width={hoverHour === r.hour ? 8.4 : 6}
                    height={hoverHour === r.hour ? 8.4 : 6}
                    fill="#EDBE70"
                  />
                )}
                <rect
                  x={x - barW / 2}
                  y={Math.min(zeroY, dy)}
                  width={barW}
                  height={Math.max(1.5, Math.abs(dy - zeroY))}
                  fill={dv >= 0 ? "#EDBE70" : "#79C9F2"}
                  opacity={hoverHour === r.hour ? 0.98 : 0.8}
                  rx={2}
                />
                {showTick && (
                  <text
                    x={x}
                    y={H - 12}
                    textAnchor={r.hour === 0 ? "start" : r.hour === 23 ? "end" : "middle"}
                    fontSize="10.5"
                    fill="#A8B8CB"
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
            fill="#A8B8CB"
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

const METRIC_LABELS: Record<HeatmapMetric, string> = {
  median: "Median",
  iqr: "IQR Dispersion",
  mean: "Mean"
};

/**
 * Approved Refinement B — Traditional 7 x 24 Heatmap + Dedicated Side Inspector + Separate Peak Summary
 */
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
  // Pinned selection persists across hover exit & filter updates; default to Mon-19 so Selected vs Peak distinction is clear immediately
  const [selectedKey, setSelectedKey] = useState<string>("Mon-19");
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const cellRefs = useRef<Map<string, SVGRectElement>>(new Map());

  const cellMap = useMemo(() => {
    const map = new Map<string, WeekdayHeatmapAnalyticsRow>();
    for (const c of cells) {
      map.set(`${c.weekday}-${c.hour_bin}`, c);
    }
    return map;
  }, [cells]);

  const getVal = (c: WeekdayHeatmapAnalyticsRow | undefined): number | null => {
    if (!c || c.n_hours === 0) return null;
    if (metric === "median") return c.median;
    if (metric === "iqr") return c.iqr;
    return c.mean;
  };

  // Recalculate overall slice statistics and Peak Cell dynamically whenever cells or metric changes
  const { minVal, maxVal, span, meanOfValid, peakCell, peakKey, peakVal } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    let count = 0;
    let best: WeekdayHeatmapAnalyticsRow | undefined;
    let bestVal = -Infinity;

    for (const c of cells) {
      const v = getVal(c);
      if (v !== null && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
        count += 1;
        if (v > bestVal) {
          bestVal = v;
          best = c;
        }
      }
    }

    const safeMin = Number.isFinite(min) ? min : 0;
    const safeMax = Number.isFinite(max) ? max : 1;
    return {
      minVal: safeMin,
      maxVal: safeMax,
      span: Math.max(safeMax - safeMin, 1e-6),
      meanOfValid: count > 0 ? sum / count : null,
      peakCell: best,
      peakKey: best ? `${best.weekday}-${best.hour_bin}` : null,
      peakVal: Number.isFinite(bestVal) ? bestVal : null
    };
  }, [cells, metric]);

  // Keep selectedKey valid syntactically (always a 7x24 coordinate)
  useEffect(() => {
    const [wd, hb] = selectedKey.split("-");
    if (!WEEKDAY_ORDER.includes(wd as (typeof WEEKDAY_ORDER)[number]) || !/^\d{2}$/.test(hb ?? "")) {
      setSelectedKey("Mon-19");
    }
  }, [selectedKey]);

  const activeKey = hoverKey ?? selectedKey;
  const [activeWd, activeHb] = activeKey.split("-");
  const activeCell = cellMap.get(activeKey);
  const activeVal = getVal(activeCell);
  const activeIsMissing = !activeCell || activeCell.n_hours === 0 || activeVal === null;
  const activeMatchesPeak = Boolean(peakKey && activeKey === peakKey && !activeIsMissing);
  const deltaFromPeak =
    !activeIsMissing && activeVal !== null && peakVal !== null ? activeVal - peakVal : null;
  const pctFromPeak =
    deltaFromPeak !== null && peakVal !== null && peakVal > 0 ? (deltaFromPeak / peakVal) * 100 : null;
  const deltaFromMean =
    !activeIsMissing && activeVal !== null && meanOfValid !== null ? activeVal - meanOfValid : null;

  const moveFocus = (wdIdx: number, hr: number) => {
    const clampedWd = Math.max(0, Math.min(WEEKDAY_ORDER.length - 1, wdIdx));
    const clampedHr = Math.max(0, Math.min(23, hr));
    const nextKey = `${WEEKDAY_ORDER[clampedWd]}-${String(clampedHr).padStart(2, "0")}`;
    setSelectedKey(nextKey);
    setHoverKey(null);
    cellRefs.current.get(nextKey)?.focus();
  };

  const handleCellKeyDown = (e: KeyboardEvent<SVGRectElement>, wdIdx: number, hr: number, key: string) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      moveFocus(wdIdx, hr + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveFocus(wdIdx, hr - 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveFocus(wdIdx + 1, hr);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveFocus(wdIdx - 1, hr);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelectedKey(key);
      setHoverKey(null);
    }
  };

  const W = 860;
  const H = 304;
  const padL = 84;
  const padR = 14;
  const padT = 28;
  const padB = 34;
  const gridW = W - padL - padR;
  const gridH = H - padT - padB;
  const cellW = gridW / 24;
  const cellH = gridH / 7;

  return (
    <div className="eda-heatmap-workspace">
      {/* A. Traditional 7 x 24 Rectangular Heatmap */}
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
                  background: "repeating-linear-gradient(45deg,#101D33,#101D33 2px,#485F78 2px,#485F78 4px)",
                  border: "1px solid #647B96"
                }}
              />
              Null / Missing (0 obs)
            </span>
            <span>
              <span className="legend-swatch" style={{ background: "#EDBE70", borderRadius: "999px", width: 9, height: 9 }} />
              Sparse (n &lt; 30h)
            </span>
          </div>
        </div>

        <div className="eda-svg-scroll">
          <svg
            className="eda-svg"
            viewBox={`0 0 ${W} ${H}`}
            role="grid"
            aria-label="7 weekday by 24 recorded-hour electricity consumption heatmap. Click or use arrow keys to inspect cells."
            onMouseLeave={() => setHoverKey(null)}
          >
            <defs>
              <pattern id="eda-null-hatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <rect width="6" height="6" fill="#0B1526" />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#4D637D" strokeWidth="2" />
              </pattern>
            </defs>

            {/* Column headers (00..23) */}
            {Array.from({ length: 24 }, (_, hr) => {
              const hb = String(hr).padStart(2, "0");
              const isActiveCol = activeHb === hb;
              return (
                <text
                  key={`col-${hb}`}
                  x={padL + (hr + 0.5) * cellW}
                  y={padT - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isActiveCol ? "700" : "600"}
                  fill={isActiveCol ? "#EDBE70" : "#A8B8CB"}
                >
                  {hb}
                </text>
              );
            })}

            {WEEKDAY_ORDER.map((wd, rowIdx) => {
              const y = padT + rowIdx * cellH;
              const isActiveRow = activeWd === wd;
              return (
                <g key={wd} role="row">
                  <text
                    x={padL - 8}
                    y={y + cellH / 2 + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontWeight={isActiveRow || rowIdx >= 5 ? "700" : "600"}
                    fill={isActiveRow ? "#EDBE70" : rowIdx >= 5 ? "#79C9F2" : "#D5E0EC"}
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
                    const isSelected = selectedKey === key;
                    const isHovered = hoverKey === key;
                    const isPeak = peakKey === key && !isMissing;

                    return (
                      <g key={key}>
                        <rect
                          ref={(el) => {
                            if (el) cellRefs.current.set(key, el);
                            else cellRefs.current.delete(key);
                          }}
                          x={x + 0.9}
                          y={y + 0.9}
                          width={Math.max(2, cellW - 1.8)}
                          height={Math.max(2, cellH - 1.8)}
                          rx={3}
                          fill={isMissing ? "url(#eda-null-hatch)" : bg}
                          stroke={isSelected ? "#EDBE70" : isHovered ? "#79C9F2" : "#070E1A"}
                          strokeWidth={isSelected ? 2.2 : isHovered ? 1.6 : 0.9}
                          role="gridcell"
                          aria-selected={isSelected}
                          tabIndex={isSelected ? 0 : -1}
                          style={{ cursor: "pointer" }}
                          aria-label={
                            isMissing
                              ? `${WEEKDAY_FULL_NAMES[wd]} ${hb}:00 — Missing / Null (0 observations)`
                              : `${WEEKDAY_FULL_NAMES[wd]} ${hb}:00 — ${METRIC_LABELS[metric]} ${val.toFixed(4)} kWh, n_hours=${cell.n_hours}${isPeak ? " (Overall slice peak)" : ""}`
                          }
                          onClick={() => {
                            setSelectedKey(key);
                            setHoverKey(null);
                          }}
                          onMouseEnter={() => setHoverKey(key)}
                          onFocus={() => setSelectedKey(key)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, hr, key)}
                        />
                        {showValues && !isMissing && (
                          <text
                            x={x + cellW / 2}
                            y={y + cellH / 2 + 3.5}
                            textAnchor="middle"
                            fontSize="8.5"
                            fontWeight="600"
                            fill={textColor}
                            pointerEvents="none"
                          >
                            {val.toFixed(2)}
                          </text>
                        )}
                        {isPeak && !showValues && (
                          <circle
                            cx={x + 5.2}
                            cy={y + 5.2}
                            r={2.4}
                            fill="#070E1A"
                            stroke="#F5F0E7"
                            strokeWidth={1}
                            pointerEvents="none"
                          />
                        )}
                        {!isMissing && cell.sparse_cell && (
                          <circle
                            cx={x + cellW - 4.8}
                            cy={y + 4.8}
                            r={2.5}
                            fill="#EDBE70"
                            stroke="#070E1A"
                            strokeWidth={0.8}
                            pointerEvents="none"
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            <text x={padL + gridW / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#A8B8CB">
              Recorded Hour of Day (00:00 – 23:00, assumed_gmt) · Click or use arrow keys to inspect any cell
            </text>
          </svg>
        </div>
      </div>

      {/* B & C. Dedicated Side Inspector + Separate Peak Summary */}
      <aside className="eda-side-inspector" aria-label="Heatmap Cell Inspector and Peak Summary">
        {/* B. Currently Selected Cell */}
        <section className="eda-selected-cell-card" aria-live="polite" aria-label="Selected Heatmap Cell">
          <div className="chart-header-row" style={{ marginBottom: 0 }}>
            <span className="eda-inspector-kicker">
              {hoverKey ? "Hover Preview" : "Selected Cell"}
            </span>
            <span className={activeIsMissing ? "badge badge-blocked" : activeCell?.sparse_cell ? "badge badge-warn" : "badge badge-info"}>
              {activeIsMissing ? "Missing / Null" : activeCell?.sparse_cell ? "Sparse (<30h)" : "Supported"}
            </span>
          </div>

          <h3 className="eda-inspector-heading">
            {WEEKDAY_FULL_NAMES[activeWd] ?? activeWd} · {activeHb}:00
          </h3>

          {activeIsMissing ? (
            <div className="notice" style={{ marginBottom: 0, fontSize: "0.82rem" }}>
              <strong>No Observations (0 hours):</strong> This weekday-hour coordinate is missing or excluded by the
              current filter. Missing cells are hatched and never imputed to zero.
            </div>
          ) : (
            <>
              <div>
                <div className="eda-inspector-big-val">
                  {fmtVal(activeVal, 4)} <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "var(--text-muted)" }}>kWh/home-hr</span>
                </div>
                <div className="field-hint">
                  Active statistic: <strong>{METRIC_LABELS[metric]}</strong>
                  {deltaFromMean !== null && (
                    <>
                      {" · "}
                      <span className="mono">{fmtSigned(deltaFromMean, 4)}</span> vs. 168-cell mean
                    </>
                  )}
                </div>
              </div>

              <div className="eda-inspector-grid">
                <div className="eda-inspector-stat">
                  <span className="eda-inspector-stat-label">Median</span>
                  <span className="eda-inspector-stat-val">{fmtVal(activeCell?.median, 4)}</span>
                </div>
                <div className="eda-inspector-stat">
                  <span className="eda-inspector-stat-label">Mean</span>
                  <span className="eda-inspector-stat-val">{fmtVal(activeCell?.mean, 4)}</span>
                </div>
                <div className="eda-inspector-stat">
                  <span className="eda-inspector-stat-label">IQR (Q25–Q75)</span>
                  <span className="eda-inspector-stat-val">
                    {fmtVal(activeCell?.iqr, 4)}
                  </span>
                </div>
                <div className="eda-inspector-stat">
                  <span className="eda-inspector-stat-label">Q25 – Q75 Range</span>
                  <span className="eda-inspector-stat-val">
                    {fmtVal(activeCell?.q25, 3)}–{fmtVal(activeCell?.q75, 3)}
                  </span>
                </div>
                <div className="eda-inspector-stat">
                  <span className="eda-inspector-stat-label">Sample Support</span>
                  <span className="eda-inspector-stat-val">
                    {fmtInt(activeCell?.n_hours)}h · {fmtInt(activeCell?.n_days)}d
                  </span>
                </div>
                <div className="eda-inspector-stat">
                  <span className="eda-inspector-stat-label">Clock / Day Type</span>
                  <span className="eda-inspector-stat-val">
                    {activeWd === "Sat" || activeWd === "Sun" ? "Weekend" : "Weekday"}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* C. Separate Peak Summary (Never conflated with Selected Cell) */}
        <section className="eda-peak-summary-card" aria-label="Overall Slice Peak Summary">
          <div className="chart-header-row" style={{ marginBottom: 0 }}>
            <span className="eda-inspector-kicker">Overall Slice Peak ({METRIC_LABELS[metric]})</span>
            {activeMatchesPeak ? (
              <span className="badge badge-ok">Matches Selected Cell</span>
            ) : (
              <span className="badge badge-gold">Distinct from Selection</span>
            )}
          </div>

          {peakCell && peakVal !== null ? (
            <>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                <strong style={{ fontFamily: "var(--font-display)", fontSize: "1.22rem", color: "var(--text-primary)" }}>
                  {WEEKDAY_FULL_NAMES[peakCell.weekday] ?? peakCell.weekday} · {peakCell.hour_bin}:00
                </strong>
                <span className="eda-inspector-big-val">{fmtVal(peakVal, 4)} kWh</span>
              </div>

              <div className="field-hint">
                Highest {METRIC_LABELS[metric].toLowerCase()} across all valid cells in this filtered slice (n=
                {fmtInt(peakCell.n_hours)}h across {fmtInt(peakCell.n_days)}d).
              </div>

              {!activeMatchesPeak && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                    paddingTop: "0.45rem",
                    borderTop: "1px dashed rgba(237, 190, 112, 0.28)"
                  }}
                >
                  <span className="field-hint mono">
                    {deltaFromPeak !== null
                      ? `Selected is ${fmtSigned(deltaFromPeak, 4)} kWh (${fmtSigned(pctFromPeak, 1, "%")}) vs. peak`
                      : "Selected coordinate has no observations"}
                  </span>
                  {peakKey && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setSelectedKey(peakKey);
                        setHoverKey(null);
                      }}
                    >
                      Jump to Peak
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="field-hint" style={{ margin: 0 }}>
              No finite peak cell exists for the current filter and statistic.
            </p>
          )}
        </section>
      </aside>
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
      if (!Object.values(next).some(Boolean)) return prev;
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
                <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {bandTarget && bandPath && (
            <path d={bandPath} fill={SEASON_THEMES[bandTarget.seasonCode].iqrFill} opacity={0.68} />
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
                    stroke="#070E1A"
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
              stroke="#EDBE70"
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
                    fill="#A8B8CB"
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
            fill="#A8B8CB"
            transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
          >
            kWh / home-hr
          </text>
        </svg>
      </div>
    </div>
  );
}
