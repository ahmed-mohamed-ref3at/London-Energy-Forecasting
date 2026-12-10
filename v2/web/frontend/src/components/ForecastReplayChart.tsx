import { HistoryPoint, MethodId } from "../types/api";
import {
  formatFixed,
  formatRecordedHour,
  formatRecordedShortDate,
  METHOD_COLORS,
  METHOD_LABELS
} from "../utils/time";

export interface ForecastOverlaySeries {
  method_id: MethodId;
  label?: string;
  color?: string;
  isPrimary?: boolean;
  points: Array<{ h: number; target_ts: string; y_pred: number }>;
}

export interface ForecastReplayChartProps {
  origin: string;
  unit: string;
  history: HistoryPoint[];
  series: ForecastOverlaySeries[];
  actuals?: Array<{ h: number; target_ts: string; y_true: number }>;
  revealed: boolean;
  displayMode?: "with-history" | "forecast-only";
  selectedForecastH?: number | null;
  selectedHistoryTs?: string | null;
  onSelectForecastH?: (h: number) => void;
  onSelectHistoryTs?: (ts: string) => void;
  compact?: boolean;
}

export function ForecastReplayChart({
  origin,
  unit,
  history,
  series,
  actuals,
  revealed,
  displayMode = "with-history",
  selectedForecastH = null,
  selectedHistoryTs = null,
  onSelectForecastH,
  onSelectHistoryTs,
  compact = false
}: ForecastReplayChartProps) {
  const showHistory = displayMode === "with-history";
  const W = showHistory ? 900 : 1040;
  const H = compact ? 255 : showHistory ? 320 : 352;
  const pad = { top: 32, right: 24, bottom: 52, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  // Dual-scale layout (Landing "with-history") vs full-width 24h forecast window (Forecast Lab "forecast-only")
  const splitRatio = showHistory ? 0.42 : 0;
  const histW = innerW * splitRatio;
  const fcstW = innerW * (1 - splitRatio);
  const originX = pad.left + histW;
  const xInset = showHistory ? 0 : 22;

  const allVals: number[] = [];
  if (showHistory) {
    for (const hPt of history) {
      if (hPt.y !== null && Number.isFinite(hPt.y)) allVals.push(hPt.y);
    }
  }
  for (const s of series) {
    for (const pt of s.points) {
      if (Number.isFinite(pt.y_pred)) allVals.push(pt.y_pred);
    }
  }
  if (revealed && actuals) {
    for (const a of actuals) {
      if (Number.isFinite(a.y_true)) allVals.push(a.y_true);
    }
  }

  let minY = allVals.length > 0 ? Math.min(...allVals) : 0;
  let maxY = allVals.length > 0 ? Math.max(...allVals) : 1;
  if (minY === maxY) {
    minY = Math.max(0, minY - 0.1);
    maxY += 0.1;
  }
  const yMargin = (maxY - minY) * 0.12;
  minY = Math.max(0, minY - yMargin);
  maxY += yMargin;

  const yPos = (val: number): number => pad.top + ((maxY - val) / (maxY - minY)) * innerH;
  const histX = (idx: number): number => {
    if (history.length <= 1) return pad.left + histW / 2;
    return pad.left + (idx / history.length) * histW;
  };
  const fcstX = (h: number): number => {
    if (showHistory) {
      return originX + ((h - 0.5) / 24) * fcstW;
    }
    return pad.left + xInset + ((h - 1) / 23) * (fcstW - xInset * 2);
  };

  // Build history polyline path (breaks on null) only when showHistory is active
  let histPath = "";
  if (showHistory) {
    let penDown = false;
    history.forEach((pt, idx) => {
      if (pt.y === null || !Number.isFinite(pt.y)) {
        penDown = false;
        return;
      }
      histPath += `${penDown ? "L" : "M"} ${histX(idx).toFixed(1)} ${yPos(pt.y).toFixed(1)} `;
      penDown = true;
    });
  }

  const yTicks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const primarySeries = series.find((s) => s.isPrimary) ?? series[0];

  const actualByH = new Map<number, number>();
  if (revealed && actuals) {
    for (const a of actuals) {
      actualByH.set(a.h, a.y_true);
    }
  }

  // Subtle area fill beneath primary forecast curve (only in forecast-only instrument view)
  let primaryAreaPath = "";
  if (!showHistory && primarySeries && primarySeries.points.length > 1) {
    const pts = primarySeries.points;
    const baseY = pad.top + innerH;
    primaryAreaPath =
      `M ${fcstX(pts[0].h).toFixed(1)} ${baseY.toFixed(1)} ` +
      pts.map((pt) => `L ${fcstX(pt.h).toFixed(1)} ${yPos(pt.y_pred).toFixed(1)}`).join(" ") +
      ` L ${fcstX(pts[pts.length - 1].h).toFixed(1)} ${baseY.toFixed(1)} Z`;
  }

  // Subtle residual ribbon between primary forecast and observed actuals (strictly post-reveal)
  let residualRibbonPath = "";
  if (revealed && actuals && actuals.length > 1 && primarySeries && primarySeries.points.length === actuals.length) {
    const upper = primarySeries.points
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${fcstX(pt.h).toFixed(1)} ${yPos(pt.y_pred).toFixed(1)}`)
      .join(" ");
    const lower = [...actuals]
      .reverse()
      .map((a) => `L ${fcstX(a.h).toFixed(1)} ${yPos(a.y_true).toFixed(1)}`)
      .join(" ");
    residualRibbonPath = `${upper} ${lower} Z`;
  }

  // Sample clickable history markers only when showHistory + onSelectHistoryTs
  const historyMarkerIndices = new Set<number>();
  if (showHistory && onSelectHistoryTs) {
    for (let i = 0; i < history.length; i += 6) historyMarkerIndices.add(i);
    if (history.length > 0) historyMarkerIndices.add(history.length - 1);
    if (selectedHistoryTs) {
      const idx = history.findIndex((p) => p.target_ts === selectedHistoryTs);
      if (idx >= 0) historyMarkerIndices.add(idx);
    }
  }

  const forecastTicks = showHistory ? [1, 7, 13, 19, 24] : [1, 4, 7, 10, 13, 16, 19, 22, 24];
  const primaryColor = primarySeries?.color ?? (primarySeries ? METHOD_COLORS[primarySeries.method_id] : "#79C9F2");

  return (
    <div>
      <div className="chart-legend" aria-label="Chart legend">
        {showHistory && (
          <span>
            <span className="legend-swatch" style={{ background: "#A0AFC3" }} />
            168h observed history (compressed)
          </span>
        )}
        {series.map((s) => (
          <span key={s.method_id}>
            <span
              className="legend-swatch"
              style={{ background: s.color ?? METHOD_COLORS[s.method_id] }}
            />
            {s.label ?? METHOD_LABELS[s.method_id]} forecast
          </span>
        ))}
        {revealed && actuals && actuals.length > 0 && (
          <span>
            <span
              className="legend-swatch"
              style={{ background: "transparent", border: "2px dashed #64D8AD" }}
            />
            Revealed observed actual
          </span>
        )}
      </div>

      <div className="chart-wrap">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={
            showHistory
              ? `Forecast replay chart with 168-hour history and 24-hour forecast for midnight origin ${origin} in ${unit}. ${
                  revealed ? "Observed actuals revealed." : "Pre-reveal blind state; forecast-day actuals hidden."
                }`
              : `24-hour forecast chart (00:00 to 23:00) for ${origin.slice(0, 10)} in ${unit}. ${
                  revealed ? "Predicted and observed actual values shown." : "Blind pre-reveal predicted values only."
                }`
          }
        >
          <defs>
            <linearGradient id="wrm-fcst-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primaryColor} stopOpacity="0.2" />
              <stop offset="100%" stopColor={primaryColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Forecast window subtle chamber tint */}
          <rect
            x={originX}
            y={pad.top}
            width={fcstW}
            height={innerH}
            fill={showHistory ? "rgba(121, 201, 242, 0.055)" : "rgba(121, 201, 242, 0.025)"}
          />

          {/* Horizontal Y gridlines */}
          {yTicks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={W - pad.right}
                  y2={y}
                  stroke="rgba(168, 184, 203, 0.14)"
                  strokeWidth={1}
                />
                <text x={pad.left - 10} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                  {tv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Subtle vertical hour gridlines in forecast-only mode */}
          {!showHistory &&
            forecastTicks.map((h) => {
              const x = fcstX(h);
              return (
                <line
                  key={`vg-${h}`}
                  x1={x}
                  y1={pad.top}
                  x2={x}
                  y2={pad.top + innerH}
                  stroke="rgba(168, 184, 203, 0.08)"
                  strokeWidth={1}
                />
              );
            })}

          {/* Scale labels at top */}
          {showHistory ? (
            <>
              <text x={pad.left + histW / 2} y={17} textAnchor="middle" fontSize="11" fill="#A8B8CB" fontWeight="600">
                7-day observed history (168h, compressed scale)
              </text>
              <text x={originX + fcstW / 2} y={17} textAnchor="middle" fontSize="11" fill="#EDBE70" fontWeight="600">
                24h forecast window ({origin.slice(0, 10)} 00:00–23:00{revealed ? " · Revealed" : " · Blind"})
              </text>
            </>
          ) : (
            <text x={pad.left + innerW / 2} y={18} textAnchor="middle" fontSize="11.5" fill="#EDBE70" fontWeight="600">
              Selected Forecast Day · {origin.slice(0, 10)} (00:00–23:00
              {revealed ? " · Observed Revealed" : " · Blind Pre-Reveal"})
            </text>
          )}

          {/* Midnight origin vertical gold meridian divider (with-history mode only) */}
          {showHistory && (
            <line
              x1={originX}
              y1={pad.top}
              x2={originX}
              y2={pad.top + innerH}
              stroke="#EDBE70"
              strokeWidth={1.7}
              strokeDasharray="5 3"
            />
          )}

          {/* 168h observed history line (with-history mode only) */}
          {showHistory && histPath && (
            <path d={histPath} fill="none" stroke="#A0AFC3" strokeWidth={1.85} strokeLinejoin="round" />
          )}

          {/* Clickable history markers (with-history mode only) */}
          {showHistory &&
            onSelectHistoryTs &&
            Array.from(historyMarkerIndices).map((idx) => {
              const pt = history[idx];
              if (!pt || pt.y === null) return null;
              const isSelected = selectedHistoryTs === pt.target_ts;
              return (
                <circle
                  key={pt.target_ts}
                  cx={histX(idx)}
                  cy={yPos(pt.y)}
                  r={isSelected ? 6 : 3.2}
                  fill={isSelected ? "#EDBE70" : "#A0AFC3"}
                  stroke={isSelected ? "#070E1A" : "none"}
                  strokeWidth={isSelected ? 2 : 0}
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelectHistoryTs(pt.target_ts)}
                >
                  <title>{`History ${pt.target_ts}: ${formatFixed(pt.y, 4)} ${unit} (click to inspect construction)`}</title>
                </circle>
              );
            })}

          {/* Primary forecast subtle area tint in forecast-only mode */}
          {!showHistory && primaryAreaPath && <path d={primaryAreaPath} fill="url(#wrm-fcst-area)" />}

          {/* Residual gap shading strictly after reveal */}
          {residualRibbonPath && (
            <path d={residualRibbonPath} fill="rgba(100, 216, 173, 0.13)" className="reveal-fade-in" />
          )}

          {/* Forecast series lines (24 hourly points) */}
          {series.map((s) => {
            const color = s.color ?? METHOD_COLORS[s.method_id];
            const pathStr = s.points
              .map((pt, i) => `${i === 0 ? "M" : "L"} ${fcstX(pt.h).toFixed(1)} ${yPos(pt.y_pred).toFixed(1)}`)
              .join(" ");
            return (
              <path
                key={s.method_id}
                d={pathStr}
                fill="none"
                stroke={color}
                strokeWidth={s.isPrimary ? 2.8 : 1.95}
                strokeLinejoin="round"
                opacity={s.isPrimary ? 1 : 0.88}
              />
            );
          })}

          {/* Revealed observed actuals (STRICTLY only when revealed === true) */}
          {revealed && actuals && actuals.length > 0 && (
            <g className="reveal-fade-in">
              <path
                d={actuals
                  .map((a, i) => `${i === 0 ? "M" : "L"} ${fcstX(a.h).toFixed(1)} ${yPos(a.y_true).toFixed(1)}`)
                  .join(" ")}
                fill="none"
                stroke="#64D8AD"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                strokeLinejoin="round"
              />
              {actuals.map((a) => (
                <circle
                  key={`act-${a.h}`}
                  cx={fcstX(a.h)}
                  cy={yPos(a.y_true)}
                  r={selectedForecastH === a.h ? 5.6 : 3.2}
                  fill="#64D8AD"
                  stroke="#070E1A"
                  strokeWidth={1.1}
                  style={{ cursor: onSelectForecastH ? "pointer" : "default" }}
                  onClick={() => onSelectForecastH?.(a.h)}
                >
                  <title>{`Observed actual h=${a.h} (${formatRecordedHour(a.target_ts)}): ${formatFixed(
                    a.y_true,
                    4
                  )} ${unit}`}</title>
                </circle>
              ))}
            </g>
          )}

          {/* Interactive forecast markers on primary series */}
          {primarySeries &&
            primarySeries.points.map((pt) => {
              const isSelected = selectedForecastH === pt.h;
              const cx = fcstX(pt.h);
              const cy = yPos(pt.y_pred);
              const color = primarySeries.color ?? METHOD_COLORS[primarySeries.method_id];
              const actVal = actualByH.get(pt.h);
              const tooltipText =
                revealed && actVal !== undefined
                  ? `${METHOD_LABELS[primarySeries.method_id]} ${formatRecordedHour(pt.target_ts)} (h=${
                      pt.h
                    }): predicted ${formatFixed(pt.y_pred, 4)} · actual ${formatFixed(actVal, 4)} ${unit}`
                  : `${METHOD_LABELS[primarySeries.method_id]} ${formatRecordedHour(pt.target_ts)} (h=${
                      pt.h
                    }): predicted ${formatFixed(pt.y_pred, 4)} ${unit}`;

              return (
                <g key={`f-${pt.h}`}>
                  {isSelected && (
                    <>
                      <line
                        x1={cx}
                        y1={pad.top}
                        x2={cx}
                        y2={pad.top + innerH}
                        stroke="#EDBE70"
                        strokeWidth={1.25}
                        strokeDasharray="3 3"
                      />
                      <circle cx={cx} cy={cy} r={11} fill="rgba(237, 190, 112, 0.2)" pointerEvents="none" />
                    </>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 6.4 : showHistory ? 3.6 : 4.4}
                    fill={isSelected ? "#EDBE70" : color}
                    stroke="#070E1A"
                    strokeWidth={isSelected ? 2 : 1.3}
                    role={onSelectForecastH ? "button" : undefined}
                    tabIndex={onSelectForecastH ? 0 : undefined}
                    aria-label={tooltipText}
                    style={{ cursor: onSelectForecastH ? "pointer" : "default" }}
                    onClick={() => onSelectForecastH?.(pt.h)}
                    onKeyDown={(e) => {
                      if (onSelectForecastH && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        onSelectForecastH(pt.h);
                      }
                    }}
                  >
                    <title>{tooltipText}</title>
                  </circle>
                </g>
              );
            })}

          {/* X-axis tick labels */}
          {showHistory && history.length > 0 && (
            <>
              <text x={pad.left + 4} y={H - 22} textAnchor="start" fontSize="11" fill="#A8B8CB">
                {formatRecordedShortDate(history[0].target_ts)}
              </text>
              {history[84] && (
                <text x={histX(84)} y={H - 22} textAnchor="middle" fontSize="11" fill="#A8B8CB">
                  {formatRecordedShortDate(history[84].target_ts)}
                </text>
              )}
              <text x={originX} y={H - 8} textAnchor="middle" fontSize="11" fill="#EDBE70" fontWeight="700">
                Midnight 00:00
              </text>
            </>
          )}

          {forecastTicks.map((h) => {
            const pt = primarySeries?.points[h - 1];
            const isTickSelected = selectedForecastH === h;
            return (
              <text
                key={`xh-${h}`}
                x={fcstX(h)}
                y={H - 24}
                textAnchor="middle"
                fontSize="11"
                fontWeight={isTickSelected ? "700" : "500"}
                fill={isTickSelected ? "#EDBE70" : "#D5E0EC"}
              >
                {pt ? formatRecordedHour(pt.target_ts) : `${String(h - 1).padStart(2, "0")}:00`}
              </text>
            );
          })}

          {!showHistory && (
            <text x={pad.left + innerW / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fill="#A8B8CB">
              Recorded hour ({origin.slice(0, 10)} · 00:00–23:00 assumed_gmt)
            </text>
          )}

          {/* Y-axis unit label */}
          <text
            x={16}
            y={pad.top + innerH / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#A8B8CB"
            transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
          >
            {unit}
          </text>
        </svg>
      </div>
    </div>
  );
}
