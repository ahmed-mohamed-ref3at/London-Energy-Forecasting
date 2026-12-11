import { useMemo, useState } from "react";
import { DayAnalyticsRow } from "../../types/api";
import { fmtInt, fmtSigned, fmtVal, MONTH_NAMES } from "./edaConstants";

export interface MonthlyTrendPoint {
  ym: string;
  median: number | null;
  q25: number | null;
  q75: number | null;
  iqr: number | null;
  mean: number | null;
  n_hours: number;
  n_days: number;
  complete_homes: number | null;
  reporting_homes: number | null;
  coverage_pct: number | null;
}

export function MonthlyEvolutionDualChart({
  points,
  showMean,
  onToggleMean
}: {
  points: MonthlyTrendPoint[];
  showMean: boolean;
  onToggleMean: () => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const valid = points.filter((p) => p.median !== null);
  if (valid.length === 0) {
    return <div className="notice">No monthly evolution observations match the selected slice.</div>;
  }

  const W = 820;
  const H = 415;
  const padL = 64;
  const padR = 26;
  const innerW = W - padL - padR;

  // Panel 1: Monthly per-home consumption (y: 22..242)
  const p1Top = 24;
  const p1Bottom = 236;
  const p1H = p1Bottom - p1Top;

  // Panel 2: Complete homes context (y: 274..374)
  const p2Top = 276;
  const p2Bottom = 372;
  const p2H = p2Bottom - p2Top;

  const energyVals: number[] = [];
  for (const p of valid) {
    if (p.median !== null) energyVals.push(p.median);
    if (p.q25 !== null) energyVals.push(p.q25);
    if (p.q75 !== null) energyVals.push(p.q75);
    if (showMean && p.mean !== null) energyVals.push(p.mean);
  }
  const rawMinE = Math.min(...energyVals);
  const rawMaxE = Math.max(...energyVals);
  const spanE = Math.max(rawMaxE - rawMinE, 0.05);
  const minE = Math.max(0, rawMinE - spanE * 0.14);
  const maxE = rawMaxE + spanE * 0.18;

  const maxHomes = Math.max(
    100,
    ...points.map((p) => p.complete_homes ?? 0)
  ) * 1.12;

  const xPos = (i: number) =>
    points.length <= 1 ? padL + innerW / 2 : padL + (i / (points.length - 1)) * innerW;
  const yE = (v: number) => p1Top + ((maxE - v) / (maxE - minE)) * p1H;
  const yH = (v: number) => p2Top + ((maxHomes - Math.max(0, v)) / maxHomes) * p2H;

  let peakIdx = -1;
  let troughIdx = -1;
  points.forEach((p, idx) => {
    if (p.median === null) return;
    if (peakIdx === -1 || p.median > (points[peakIdx].median ?? -Infinity)) peakIdx = idx;
    if (troughIdx === -1 || p.median < (points[troughIdx].median ?? Infinity)) troughIdx = idx;
  });

  const iqrPts = points
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.q25 !== null && p.q75 !== null);
  const iqrPath =
    iqrPts.length >= 2
      ? [
          ...iqrPts.map(({ p, idx }, k) => `${k === 0 ? "M" : "L"} ${xPos(idx).toFixed(1)} ${yE(p.q75!).toFixed(1)}`),
          ...iqrPts
            .slice()
            .reverse()
            .map(({ p, idx }) => `L ${xPos(idx).toFixed(1)} ${yE(p.q25!).toFixed(1)}`),
          "Z"
        ].join(" ")
      : "";

  const medPath = points
    .map((p, idx) => (p.median !== null ? `${idx === 0 ? "M" : "L"} ${xPos(idx).toFixed(1)} ${yE(p.median).toFixed(1)}` : ""))
    .filter(Boolean)
    .join(" ");

  const meanPath = showMean
    ? points
        .map((p, idx) => (p.mean !== null ? `${idx === 0 ? "M" : "L"} ${xPos(idx).toFixed(1)} ${yE(p.mean).toFixed(1)}` : ""))
        .filter(Boolean)
        .join(" ")
    : "";

  const eTicks = Array.from({ length: 5 }, (_, i) => minE + ((maxE - minE) * i) / 4);
  const hTicks = [0, Math.round(maxHomes / 2 / 500) * 500, Math.round(maxHomes / 1000) * 1000];
  const barW = Math.max(6, Math.min(20, (innerW / Math.max(points.length, 1)) * 0.64));

  const activePt = hoverIdx !== null ? points[hoverIdx] : points[peakIdx >= 0 ? peakIdx : 0];

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#79C9F2" }} />
            Monthly Median (kWh/home-hr)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "rgba(121, 201, 242, 0.28)", border: "1px solid #60a5fa" }} />
            IQR (Q25–Q75)
          </span>
          <button
            type="button"
            className="eda-legend-btn"
            aria-pressed={showMean}
            onClick={onToggleMean}
          >
            <span className="legend-swatch" style={{ background: "#64D8AD", marginRight: 0 }} />
            {showMean ? "Mean Overlay: On" : "Show Mean Overlay"}
          </button>
          <span>
            <span className="legend-swatch" style={{ background: "#A0AFC3" }} />
            Median Complete Homes (lower panel)
          </span>
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{hoverIdx !== null ? `Month ${activePt.ym}:` : `Peak Month (${activePt.ym}):`}</strong>
        <span>Median <strong>{fmtVal(activePt.median)}</strong> kWh</span>
        <span>IQR <strong>{fmtVal(activePt.iqr)}</strong> ({fmtVal(activePt.q25)}–{fmtVal(activePt.q75)})</span>
        {activePt.mean !== null && <span>Mean <strong>{fmtVal(activePt.mean)}</strong></span>}
        <span>Complete Homes <strong>{fmtInt(activePt.complete_homes)}</strong></span>
        <span className="eda-inspector-muted">
          Support: {fmtInt(activePt.n_hours)}h across {fmtInt(activePt.n_days)}d
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Two-panel historical monthly electricity consumption median and IQR with complete-reporting household context"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Energy panel grid */}
          {eTicks.map((tv, i) => {
            const y = yE(tv);
            return (
              <g key={`et-${i}`}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* IQR & Median & Mean */}
          {iqrPath && <path d={iqrPath} fill="rgba(121, 201, 242, 0.24)" opacity={0.5} />}
          {showMean && meanPath && (
            <path d={meanPath} fill="none" stroke="#64D8AD" strokeWidth={1.9} strokeDasharray="5 3" />
          )}
          {medPath && <path d={medPath} fill="none" stroke="#79C9F2" strokeWidth={2.5} strokeLinejoin="round" />}

          {/* Peak & Trough badges */}
          {peakIdx >= 0 && points[peakIdx].median !== null && (
            <g>
              <circle
                cx={xPos(peakIdx)}
                cy={yE(points[peakIdx].median!)}
                r={5.5}
                fill="#EDBE70"
                stroke="#070E1A"
                strokeWidth={1.6}
              />
              <text
                x={Math.min(W - padR - 4, Math.max(padL + 4, xPos(peakIdx) + 8))}
                y={Math.max(p1Top + 12, yE(points[peakIdx].median!) - 9)}
                textAnchor={peakIdx > points.length * 0.7 ? "end" : "start"}
                fontSize="10.5"
                fontWeight="700"
                fill="#EDBE70"
              >
                {`Peak ${points[peakIdx].ym}: ${points[peakIdx].median!.toFixed(3)}`}
              </text>
            </g>
          )}
          {troughIdx >= 0 && troughIdx !== peakIdx && points[troughIdx].median !== null && (
            <g>
              <circle
                cx={xPos(troughIdx)}
                cy={yE(points[troughIdx].median!)}
                r={5.5}
                fill="#64D8AD"
                stroke="#070E1A"
                strokeWidth={1.6}
              />
              <text
                x={Math.min(W - padR - 4, Math.max(padL + 4, xPos(troughIdx)))}
                y={Math.min(p1Bottom - 6, yE(points[troughIdx].median!) + 16)}
                textAnchor={troughIdx > points.length * 0.75 ? "end" : "middle"}
                fontSize="10.5"
                fontWeight="700"
                fill="#64D8AD"
              >
                {`Trough ${points[troughIdx].ym}: ${points[troughIdx].median!.toFixed(3)}`}
              </text>
            </g>
          )}

          {/* Panel 2 subtitle & grid */}
          <text x={padL} y={p2Top - 10} fontSize="11" fontWeight="700" fill="#D5E0EC">
            Cohort Context: Monthly Median Complete Homes (0-anchored)
          </text>
          {hTicks.map((hv, i) => {
            const y = yH(hv);
            return (
              <g key={`ht-${i}`}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#A8B8CB">
                  {hv.toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* Complete homes bars colored by trial rollout phase */}
          {points.map((p, idx) => {
            const ch = p.complete_homes ?? 0;
            const x = xPos(idx);
            const y = yH(ch);
            const barFill =
              p.ym <= "2012-04" ? "#79C9F2" : p.ym <= "2012-12" ? "#EDBE70" : "#64D8AD";
            return (
              <rect
                key={`bar-${p.ym}`}
                x={x - barW / 2}
                y={y}
                width={barW}
                height={Math.max(1, p2Bottom - y)}
                fill={barFill}
                opacity={hoverIdx === idx ? 0.95 : 0.75}
                rx={2}
              />
            );
          })}

          {/* Hover crosshair & interactive points */}
          {hoverIdx !== null && (
            <line
              x1={xPos(hoverIdx)}
              y1={p1Top}
              x2={xPos(hoverIdx)}
              y2={p2Bottom}
              stroke="#79C9F2"
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
          )}

          {points.map((p, idx) => {
            const step = points.length > 16 ? 3 : points.length > 9 ? 2 : 1;
            const isLast = idx === points.length - 1;
            const showLabel =
              (idx % step === 0 && !(step > 1 && idx >= points.length - 2 && !isLast)) || isLast;
            const anchor = idx === 0 ? "start" : isLast ? "end" : "middle";
            const sliceW = innerW / Math.max(points.length, 1);

            return (
              <g key={`pt-${p.ym}`}>
                {p.median !== null && (
                  <circle
                    cx={xPos(idx)}
                    cy={yE(p.median)}
                    r={hoverIdx === idx ? 5 : 3.2}
                    fill={hoverIdx === idx ? "#79C9F2" : "#79C9F2"}
                  />
                )}
                {showLabel && (
                  <text x={xPos(idx)} y={H - 14} textAnchor={anchor} fontSize="10.5" fill="#A8B8CB">
                    {p.ym}
                  </text>
                )}
                <rect
                  x={xPos(idx) - sliceW / 2}
                  y={p1Top}
                  width={sliceW}
                  height={p2Bottom - p1Top}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${p.ym}: median ${fmtVal(p.median)} kWh, IQR ${fmtVal(p.iqr)}, complete homes ${fmtInt(p.complete_homes)}`}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onFocus={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}

          {/* Axis labels */}
          <text
            x={16}
            y={p1Top + p1H / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#A8B8CB"
            transform={`rotate(-90 16 ${p1Top + p1H / 2})`}
          >
            kWh / home-hr
          </text>
          <text
            x={16}
            y={p2Top + p2H / 2}
            textAnchor="middle"
            fontSize="10.5"
            fill="#A8B8CB"
            transform={`rotate(-90 16 ${p2Top + p2H / 2})`}
          >
            Homes
          </text>
        </svg>
      </div>
    </div>
  );
}

export type DailySeriesMetric = "daily_panel_sum" | "peak_level" | "eve_spread";

const SPLIT_WINDOWS = [
  { label: "Train", start: "2012-07-01", end: "2013-06-30", fill: "rgba(121, 201, 242, 0.12)", ink: "#79C9F2" },
  { label: "Val", start: "2013-07-01", end: "2013-08-31", fill: "rgba(237, 190, 112, 0.12)", ink: "#EDBE70" },
  { label: "Exposed Test", start: "2013-09-01", end: "2014-02-27", fill: "rgba(182, 160, 225, 0.12)", ink: "#B6A0E1" }
];

export function DailyZoomSeriesChart({
  rows,
  metric,
  showSplits,
  startIdx,
  endIdx,
  onChangeZoom,
  onResetZoom
}: {
  rows: DayAnalyticsRow[];
  metric: DailySeriesMetric;
  showSplits: boolean;
  startIdx: number;
  endIdx: number;
  onChangeZoom: (nextStart: number, nextEnd: number) => void;
  onResetZoom: () => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const safeStart = Math.max(0, Math.min(startIdx, Math.max(0, rows.length - 1)));
  const safeEnd = Math.max(safeStart, Math.min(endIdx, Math.max(0, rows.length - 1)));
  const visible = rows.slice(safeStart, safeEnd + 1);

  const getVal = (r: DayAnalyticsRow): number | null => {
    if (metric === "daily_panel_sum") return r.daily_panel_sum;
    if (metric === "peak_level") return r.peak_level;
    if (r.evening_mean !== null && r.offpeak_mean !== null) return r.evening_mean - r.offpeak_mean;
    return null;
  };

  const yUnit =
    metric === "daily_panel_sum"
      ? "kWh / home-day (24h sum)"
      : metric === "peak_level"
      ? "Daily peak (kWh / home-hr)"
      : "Evening − Off-peak (kWh / home-hr)";

  const finiteVals = visible.map(getVal).filter((v): v is number => v !== null && Number.isFinite(v));
  if (visible.length === 0 || finiteVals.length === 0) {
    return <div className="notice">No complete daily observations exist in the selected range.</div>;
  }

  const W = 820;
  const H = 265;
  const pad = { top: 24, right: 24, bottom: 42, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const minRaw = Math.min(...finiteVals);
  const maxRaw = Math.max(...finiteVals);
  const span = Math.max(maxRaw - minRaw, 0.1);
  const minY = metric === "eve_spread" ? minRaw - span * 0.1 : Math.max(0, minRaw - span * 0.1);
  const maxY = maxRaw + span * 0.14;

  const xPos = (i: number) =>
    visible.length <= 1 ? pad.left + innerW / 2 : pad.left + (i / (visible.length - 1)) * innerW;
  const yPos = (v: number) => pad.top + ((maxY - v) / (maxY - minY)) * innerH;

  let pathD = "";
  let pen = false;
  visible.forEach((r, idx) => {
    const v = getVal(r);
    if (v === null) {
      pen = false;
      return;
    }
    pathD += `${pen ? "L" : "M"} ${xPos(idx).toFixed(1)} ${yPos(v).toFixed(1)} `;
    pen = true;
  });

  let maxIdx = 0;
  visible.forEach((r, idx) => {
    const v = getVal(r);
    const curMax = getVal(visible[maxIdx]);
    if (v !== null && (curMax === null || v > curMax)) maxIdx = idx;
  });

  const incompleteVisible = visible
    .map((r, idx) => ({ r, idx }))
    .filter(({ r }) => !r.is_complete_day);

  const ticks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const labelIndices = Array.from(
    new Set([
      0,
      Math.floor(visible.length * 0.25),
      Math.floor(visible.length * 0.5),
      Math.floor(visible.length * 0.75),
      visible.length - 1
    ])
  );

  const activeRow = hoverIdx !== null && visible[hoverIdx] ? visible[hoverIdx] : visible[maxIdx];
  const isZoomed = safeStart > 0 || safeEnd < rows.length - 1;

  return (
    <div className="eda-chart-frame">
      <div className="eda-zoom-bar">
        <div className="eda-zoom-sliders">
          <span className="mono">
            Window: <strong>{visible[0]?.date}</strong> → <strong>{visible[visible.length - 1]?.date}</strong> (
            {visible.length}d)
          </span>
          <label htmlFor="daily-zoom-start" className="eda-control-label">
            From
          </label>
          <input
            id="daily-zoom-start"
            type="range"
            min={0}
            max={Math.max(0, rows.length - 14)}
            value={safeStart}
            aria-label="Daily series start date slider"
            onChange={(e) => {
              const nextS = Number(e.target.value);
              onChangeZoom(nextS, Math.max(nextS + 13, safeEnd));
            }}
          />
          <label htmlFor="daily-zoom-end" className="eda-control-label">
            To
          </label>
          <input
            id="daily-zoom-end"
            type="range"
            min={Math.min(rows.length - 1, safeStart + 13)}
            max={Math.max(0, rows.length - 1)}
            value={safeEnd}
            aria-label="Daily series end date slider"
            onChange={(e) => {
              const nextE = Number(e.target.value);
              onChangeZoom(Math.min(safeStart, nextE - 13), nextE);
            }}
          />
        </div>
        {isZoomed && (
          <button type="button" className="eda-seg-btn" aria-pressed="true" onClick={onResetZoom}>
            Reset Zoom ({rows.length}d)
          </button>
        )}
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{hoverIdx !== null ? `Date ${activeRow.date}:` : `Window Max (${activeRow.date}):`}</strong>
        <span>
          {activeRow.is_complete_day ? (
            <>
              Sum <strong>{fmtVal(activeRow.daily_panel_sum, 3)}</strong> · Peak{" "}
              <strong>{fmtVal(activeRow.peak_level, 4)}</strong> at{" "}
              <strong>{activeRow.peak_hour !== null ? `${String(activeRow.peak_hour).padStart(2, "0")}:00` : "—"}</strong>
            </>
          ) : (
            <span className="badge badge-warn">Incomplete boundary day ({activeRow.n_hours}/24h · explicit null sum)</span>
          )}
        </span>
        <span className="eda-inspector-muted">
          Evening {fmtVal(activeRow.evening_mean, 3)} · Off-peak {fmtVal(activeRow.offpeak_mean, 3)} · Hours: {activeRow.n_hours}
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Daily panel series showing ${yUnit} across ${visible.length} calendar days`}
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            if (relX < pad.left || relX > W - pad.right) {
              setHoverIdx(null);
              return;
            }
            const idx = Math.round(((relX - pad.left) / innerW) * (visible.length - 1));
            setHoverIdx(Math.max(0, Math.min(visible.length - 1, idx)));
          }}
        >
          {/* Optional Protocol Split Backdrops */}
          {showSplits &&
            SPLIT_WINDOWS.map((sw) => {
              const sIdx = visible.findIndex((r) => r.date >= sw.start);
              let eIdx = -1;
              for (let k = visible.length - 1; k >= 0; k--) {
                if (visible[k].date <= sw.end) {
                  eIdx = k;
                  break;
                }
              }
              if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) return null;
              const x1 = xPos(sIdx);
              const x2 = xPos(eIdx);
              return (
                <g key={sw.label}>
                  <rect x={x1} y={pad.top} width={Math.max(2, x2 - x1)} height={innerH} fill={sw.fill} opacity={0.45} />
                  {x2 - x1 > 44 && (
                    <text x={x1 + 5} y={pad.top + 13} fontSize="10" fontWeight="700" fill={sw.ink}>
                      {sw.label}
                    </text>
                  )}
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

          <path d={pathD} fill="none" stroke="#79C9F2" strokeWidth={visible.length > 250 ? 1.45 : 2.0} strokeLinejoin="round" />

          {/* Incomplete boundary day markers */}
          {incompleteVisible.map(({ r, idx }) => (
            <g key={`inc-${r.date}`}>
              <line
                x1={xPos(idx)}
                y1={pad.top}
                x2={xPos(idx)}
                y2={H - pad.bottom}
                stroke="#EDBE70"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
            </g>
          ))}

          {hoverIdx !== null && visible[hoverIdx] && (
            <g>
              <line
                x1={xPos(hoverIdx)}
                y1={pad.top}
                x2={xPos(hoverIdx)}
                y2={H - pad.bottom}
                stroke="#EDBE70"
                strokeWidth={1.1}
                strokeDasharray="3 2"
              />
              {getVal(visible[hoverIdx]) !== null && (
                <circle
                  cx={xPos(hoverIdx)}
                  cy={yPos(getVal(visible[hoverIdx])!)}
                  r={4.5}
                  fill="#EDBE70"
                  stroke="#070E1A"
                  strokeWidth={1.5}
                />
              )}
            </g>
          )}

          {labelIndices.map((idx) => {
            const r = visible[idx];
            if (!r) return null;
            const anchor = idx === 0 ? "start" : idx === visible.length - 1 ? "end" : "middle";
            return (
              <text key={`lbl-${r.date}`} x={xPos(idx)} y={H - 14} textAnchor={anchor} fontSize="10.5" fill="#A8B8CB">
                {r.date}
              </text>
            );
          })}

          <text
            x={16}
            y={pad.top + innerH / 2}
            textAnchor="middle"
            fontSize="10.5"
            fill="#A8B8CB"
            transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
          >
            {metric === "daily_panel_sum" ? "kWh / home-day" : "kWh / home-hr"}
          </text>
        </svg>
      </div>
    </div>
  );
}

export function PeakHourDistributionChart({ rows }: { rows: DayAnalyticsRow[] }) {
  const stats = useMemo(() => {
    const complete = rows.filter((r) => r.is_complete_day && r.peak_hour !== null);
    const total = complete.length;
    const counts = new Map<number, number>();
    for (const r of complete) {
      const h = r.peak_hour!;
      counts.set(h, (counts.get(h) ?? 0) + 1);
    }
    const ordered = Array.from(counts.entries())
      .map(([hour, count]) => ({
        hour,
        label: `${String(hour).padStart(2, "0")}:00`,
        count,
        pct: total > 0 ? (100 * count) / total : 0
      }))
      .sort((a, b) => b.count - a.count);
    const eve18to21 = complete.filter((r) => r.peak_hour! >= 18 && r.peak_hour! <= 21).length;
    return {
      total,
      evePct: total > 0 ? (100 * eve18to21) / total : 0,
      eveCount: eve18to21,
      bars: ordered
    };
  }, [rows]);

  if (stats.total === 0) {
    return <div className="notice">No complete 24-hour days in slice to evaluate peak-hour stability.</div>;
  }

  const maxPct = Math.max(...stats.bars.map((b) => b.pct), 10);

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <strong style={{ fontSize: "0.86rem" }}>Daily Peak-Hour Concentration ({stats.total} complete days)</strong>
        <span className="badge badge-ok">
          {stats.evePct.toFixed(1)}% ({stats.eveCount}/{stats.total}) in 18:00–21:00
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", marginTop: "0.25rem" }}>
        {stats.bars.map((b) => (
          <div
            key={b.hour}
            style={{
              display: "grid",
              gridTemplateColumns: "52px minmax(0, 1fr) 108px",
              alignItems: "center",
              gap: "0.55rem",
              fontSize: "0.81rem"
            }}
          >
            <span className="mono" style={{ fontWeight: 700 }}>
              {b.label}
            </span>
            <div
              style={{
                height: "16px",
                background: "#eef2f7",
                borderRadius: "4px",
                overflow: "hidden"
              }}
            >
              <div
                style={{
                  width: `${Math.max(2, (b.pct / maxPct) * 100)}%`,
                  height: "100%",
                  background: b.hour >= 18 && b.hour <= 21 ? "#79C9F2" : "#64748b",
                  borderRadius: "4px"
                }}
              />
            </div>
            <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>
              <strong>{b.pct.toFixed(1)}%</strong> ({b.count}d)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface YoYMonthRow {
  month: number;
  monthLabel: string;
  med2012: number | null;
  q25_2012: number | null;
  q75_2012: number | null;
  hours2012: number;
  homes2012: number | null;
  med2013: number | null;
  q25_2013: number | null;
  q75_2013: number | null;
  hours2013: number;
  homes2013: number | null;
  absDiff: number | null;
  pctDiff: number | null;
}

export function YoYComparisonChart({
  rows,
  deltaMode,
  showIqr,
  onToggleDeltaMode,
  onToggleIqr
}: {
  rows: YoYMonthRow[];
  deltaMode: "pct" | "abs";
  showIqr: boolean;
  onToggleDeltaMode: (m: "pct" | "abs") => void;
  onToggleIqr: () => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 820;
  const H = 390;
  const padL = 64;
  const padR = 26;
  const innerW = W - padL - padR;

  const p1Top = 22;
  const p1Bottom = 222;
  const p1H = p1Bottom - p1Top;

  const p2Top = 264;
  const p2Bottom = 352;
  const p2H = p2Bottom - p2Top;

  const vals: number[] = [];
  for (const r of rows) {
    if (r.med2012 !== null) vals.push(r.med2012);
    if (r.med2013 !== null) vals.push(r.med2013);
    if (showIqr) {
      if (r.q25_2012 !== null) vals.push(r.q25_2012);
      if (r.q75_2012 !== null) vals.push(r.q75_2012);
      if (r.q25_2013 !== null) vals.push(r.q25_2013);
      if (r.q75_2013 !== null) vals.push(r.q75_2013);
    }
  }
  const minRaw = Math.min(...vals, 0.25);
  const maxRaw = Math.max(...vals, 0.6);
  const span = Math.max(maxRaw - minRaw, 0.08);
  const minY = Math.max(0, minRaw - span * 0.14);
  const maxY = maxRaw + span * 0.16;

  const deltas = rows.map((r) => (deltaMode === "pct" ? r.pctDiff ?? 0 : r.absDiff ?? 0));
  const maxAbsDelta = Math.max(...deltas.map((d) => Math.abs(d)), deltaMode === "pct" ? 5 : 0.02) * 1.22;

  const xPos = (i: number) => padL + (i / 11) * innerW;
  const yE = (v: number) => p1Top + ((maxY - v) / (maxY - minY)) * p1H;
  const yD = (d: number) => p2Top + ((maxAbsDelta - d) / (2 * maxAbsDelta)) * p2H;
  const zeroY = yD(0);

  const buildLine = (getter: (r: YoYMonthRow) => number | null) =>
    rows
      .map((r, i) => {
        const v = getter(r);
        return v !== null ? `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yE(v).toFixed(1)}` : "";
      })
      .filter(Boolean)
      .join(" ");

  const buildBand = (qLow: (r: YoYMonthRow) => number | null, qHigh: (r: YoYMonthRow) => number | null) => {
    const validPts = rows
      .map((r, i) => ({ lo: qLow(r), hi: qHigh(r), i }))
      .filter((x) => x.lo !== null && x.hi !== null);
    if (validPts.length < 2) return "";
    return [
      ...validPts.map((x, k) => `${k === 0 ? "M" : "L"} ${xPos(x.i).toFixed(1)} ${yE(x.hi!).toFixed(1)}`),
      ...validPts
        .slice()
        .reverse()
        .map((x) => `L ${xPos(x.i).toFixed(1)} ${yE(x.lo!).toFixed(1)}`),
      "Z"
    ].join(" ");
  };

  const eTicks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const barW = 24;
  const active = rows[hoverIdx ?? 1]; // Default spotlight: Feb (largest shift) or hovered month

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#79C9F2" }} />
            2012 Monthly Median (Leap Year · 366d)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#EDBE70" }} />
            2013 Monthly Median (Full Year · 365d)
          </span>
          <button type="button" className="eda-legend-btn" aria-pressed={showIqr} onClick={onToggleIqr}>
            {showIqr ? "IQR Bands: Visible" : "Show IQR Bands"}
          </button>
        </div>

        <div className="eda-segmented" role="group" aria-label="Year-over-year difference mode">
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={deltaMode === "pct"}
            onClick={() => onToggleDeltaMode("pct")}
          >
            Relative Δ (%)
          </button>
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={deltaMode === "abs"}
            onClick={() => onToggleDeltaMode("abs")}
          >
            Absolute Δ (kWh)
          </button>
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{MONTH_NAMES[active.month - 1]} (2013 vs 2012):</strong>
        <span>2012: <strong>{fmtVal(active.med2012)}</strong> ({active.hours2012}h · {fmtInt(active.homes2012)} homes)</span>
        <span>2013: <strong>{fmtVal(active.med2013)}</strong> ({active.hours2013}h · {fmtInt(active.homes2013)} homes)</span>
        <span>
          YoY Shift: <strong>{fmtSigned(active.absDiff, 4, " kWh")}</strong> (
          <strong>{fmtSigned(active.pctDiff, 2, "%")}</strong>)
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Year-over-year monthly consumption comparison for complete calendar years 2012 and 2013"
          onMouseLeave={() => setHoverIdx(null)}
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
              <path d={buildBand((r) => r.q25_2012, (r) => r.q75_2012)} fill="rgba(121, 201, 242, 0.24)" opacity={0.35} />
              <path d={buildBand((r) => r.q25_2013, (r) => r.q75_2013)} fill="#fed7aa" opacity={0.38} />
            </>
          )}

          <path d={buildLine((r) => r.med2012)} fill="none" stroke="#79C9F2" strokeWidth={2.5} />
          <path
            d={buildLine((r) => r.med2013)}
            fill="none"
            stroke="#EDBE70"
            strokeWidth={2.5}
            strokeDasharray="6 3"
          />

          {/* Lower panel: Diverging YoY shift */}
          <text x={padL} y={p2Top - 10} fontSize="11" fontWeight="700" fill="#D5E0EC">
            {deltaMode === "pct"
              ? "2013 minus 2012 Relative Change (%)"
              : "2013 minus 2012 Absolute Change (kWh / home-hr)"}
          </text>
          <line x1={padL} y1={p2Top} x2={W - padR} y2={p2Top} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
          <line x1={padL} y1={p2Bottom} x2={W - padR} y2={p2Bottom} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
          <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="#64748b" strokeWidth={1.2} />
          <text x={padL - 8} y={p2Top + 4} textAnchor="end" fontSize="10" fill="#A8B8CB">
            {deltaMode === "pct" ? `+${maxAbsDelta.toFixed(0)}%` : `+${maxAbsDelta.toFixed(2)}`}
          </text>
          <text x={padL - 8} y={zeroY + 4} textAnchor="end" fontSize="10" fill="#A8B8CB">
            0
          </text>
          <text x={padL - 8} y={p2Bottom + 4} textAnchor="end" fontSize="10" fill="#A8B8CB">
            {deltaMode === "pct" ? `-${maxAbsDelta.toFixed(0)}%` : `-${maxAbsDelta.toFixed(2)}`}
          </text>

          {hoverIdx !== null && (
            <line
              x1={xPos(hoverIdx)}
              y1={p1Top}
              x2={xPos(hoverIdx)}
              y2={p2Bottom}
              stroke="#EDBE70"
              strokeWidth={1.1}
              strokeDasharray="3 3"
            />
          )}

          {rows.map((r, i) => {
            const x = xPos(i);
            const dVal = deltaMode === "pct" ? r.pctDiff ?? 0 : r.absDiff ?? 0;
            const dy = yD(dVal);
            const isPos = dVal >= 0;
            const sliceW = innerW / 11;
            return (
              <g key={r.monthLabel}>
                {r.med2012 !== null && (
                  <circle cx={x} cy={yE(r.med2012)} r={hoverIdx === i ? 5 : 3.8} fill="#79C9F2" />
                )}
                {r.med2013 !== null && (
                  <rect
                    x={x - (hoverIdx === i ? 4.5 : 3.4)}
                    y={yE(r.med2013) - (hoverIdx === i ? 4.5 : 3.4)}
                    width={hoverIdx === i ? 9 : 6.8}
                    height={hoverIdx === i ? 9 : 6.8}
                    fill="#EDBE70"
                  />
                )}
                <rect
                  x={x - barW / 2}
                  y={Math.min(zeroY, dy)}
                  width={barW}
                  height={Math.max(1.5, Math.abs(dy - zeroY))}
                  fill={isPos ? "#EDBE70" : "#79C9F2"}
                  opacity={hoverIdx === i ? 0.95 : 0.78}
                  rx={2}
                />
                <text x={x} y={H - 12} textAnchor="middle" fontSize="11" fontWeight="600" fill="#D5E0EC">
                  {r.monthLabel}
                </text>
                <rect
                  x={x - sliceW / 2}
                  y={p1Top}
                  width={sliceW}
                  height={p2Bottom - p1Top}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${r.monthLabel}: 2012 median ${fmtVal(r.med2012)}, 2013 median ${fmtVal(r.med2013)}, change ${fmtSigned(r.pctDiff, 2, "%")}`}
                  onMouseEnter={() => setHoverIdx(i)}
                  onFocus={() => setHoverIdx(i)}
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
            transform={`rotate(-90 16 ${p1Top + p1H / 2})`}
          >
            kWh / home-hr
          </text>
        </svg>
      </div>
    </div>
  );
}
