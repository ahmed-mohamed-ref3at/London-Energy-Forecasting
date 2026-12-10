import { useState } from "react";
import { QuantilePoint } from "../Charts";
import { SeasonTheme } from "../../styles/seasons";
import {
  AcfAnalyticsRow,
  CoverageDetailAnalyticsRow,
  RecurrenceAnalyticsRow,
  WeatherAssocAnalyticsRow
} from "../../types/api";
import { fmtInt, fmtSigned, fmtVal, WEATHER_FIELD_META } from "./edaConstants";

export function WeatherBinsChart({
  points,
  fieldLabel,
  fieldUnit,
  adjustment,
  theme
}: {
  points: QuantilePoint[];
  fieldLabel: string;
  fieldUnit: string;
  adjustment: string;
  theme: SeasonTheme;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const valid = points.filter((p) => p.median !== null);
  if (valid.length === 0) {
    return <div className="notice">No finite weather-bin quantiles exist for this filter combination.</div>;
  }

  const W = 820;
  const H = 290;
  const pad = { top: 26, right: 26, bottom: 50, left: 68 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const vals: number[] = [];
  for (const p of valid) {
    if (p.median !== null) vals.push(p.median);
    if (p.q25 !== null) vals.push(p.q25);
    if (p.q75 !== null) vals.push(p.q75);
  }
  if (adjustment === "calendar_residual") vals.push(0);

  const minRaw = Math.min(...vals);
  const maxRaw = Math.max(...vals);
  const span = Math.max(maxRaw - minRaw, 0.04);
  const minY = adjustment === "raw" ? Math.max(0, minRaw - span * 0.16) : minRaw - span * 0.16;
  const maxY = maxRaw + span * 0.18;

  const yPos = (v: number) => pad.top + ((maxY - v) / (maxY - minY)) * innerH;
  const barStep = innerW / Math.max(points.length, 1);
  const ticks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);

  const defaultIdx = points.findIndex((p) => !p.sparse_cell && p.median !== null);
  const activePt = points[hoverIdx ?? (defaultIdx >= 0 ? defaultIdx : 0)];

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: theme.line }} />
            Bin Median ({adjustment === "calendar_residual" ? "Residual kWh/home-hr" : "Observed kWh/home-hr"})
          </span>
          <span>
            <span className="legend-swatch" style={{ background: theme.iqrFill, border: `1px solid ${theme.accent}` }} />
            IQR Box (Q25–Q75)
          </span>
          {points.some((p) => p.sparse_cell) && (
            <span>
              <span className="legend-swatch" style={{ background: "#fde68a", border: "1px dashed #d97706" }} />
              Sparse Bin (n_hours &lt; 30 · interpret cautiously)
            </span>
          )}
        </div>
      </div>

      {activePt && (
        <div className="eda-inspector" aria-live="polite">
          <strong>
            Bin <span className="mono">{activePt.label}</span> ({fieldUnit}):
          </strong>
          <span>Median <strong>{fmtVal(activePt.median)}</strong></span>
          <span>IQR <strong>{fmtVal(activePt.iqr)}</strong> ({fmtVal(activePt.q25)} to {fmtVal(activePt.q75)})</span>
          <span className="eda-inspector-muted">
            n_hours={fmtInt(activePt.n_hours)} · n_days={fmtInt(activePt.n_days)} · n_missing={fmtInt(activePt.n_missing ?? 0)}
            {activePt.sparse_cell ? " · SPARSE (<30h)" : ""}
          </span>
        </div>
      )}

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${fieldLabel} binned electricity consumption median and IQR`}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {ticks.map((tv, i) => {
            const y = yPos(tv);
            return (
              <g key={i}>
                <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                  {tv.toFixed(3)}
                </text>
              </g>
            );
          })}

          {adjustment === "calendar_residual" && (
            <line
              x1={pad.left}
              y1={yPos(0)}
              x2={W - pad.right}
              y2={yPos(0)}
              stroke="#A0AFC3"
              strokeWidth={1.3}
              strokeDasharray="5 3"
            />
          )}

          {/* Connecting line through non-null medians */}
          <path
            d={points
              .map((p, i) =>
                p.median !== null
                  ? `${i === 0 ? "M" : "L"} ${(pad.left + (i + 0.5) * barStep).toFixed(1)} ${yPos(p.median).toFixed(1)}`
                  : ""
              )
              .filter(Boolean)
              .join(" ")}
            fill="none"
            stroke={theme.accent}
            strokeWidth={1.4}
            strokeDasharray="3 3"
            opacity={0.65}
          />

          {points.map((p, idx) => {
            const cx = pad.left + (idx + 0.5) * barStep;
            const barW = Math.max(12, Math.min(44, barStep * 0.54));
            const q75Y = p.q75 !== null ? yPos(p.q75) : p.median !== null ? yPos(p.median) : pad.top;
            const q25Y = p.q25 !== null ? yPos(p.q25) : p.median !== null ? yPos(p.median) : pad.top;
            const medY = p.median !== null ? yPos(p.median) : pad.top;
            const isHovered = hoverIdx === idx;

            return (
              <g key={`${p.label}-${idx}`}>
                {p.median !== null && (
                  <>
                    <rect
                      x={cx - barW / 2}
                      y={Math.min(q75Y, q25Y)}
                      width={barW}
                      height={Math.max(3, Math.abs(q25Y - q75Y))}
                      fill={p.sparse_cell ? "rgba(237, 190, 112, 0.22)" : theme.iqrFill}
                      stroke={p.sparse_cell ? "#EDBE70" : theme.accent}
                      strokeWidth={isHovered ? 2.2 : 1.4}
                      strokeDasharray={p.sparse_cell ? "3 2" : undefined}
                      rx={4}
                    />
                    <line
                      x1={cx - barW / 2 - 3}
                      y1={medY}
                      x2={cx + barW / 2 + 3}
                      y2={medY}
                      stroke={p.sparse_cell ? "#EDBE70" : theme.line}
                      strokeWidth={2.8}
                    />
                  </>
                )}
                <text
                  x={cx}
                  y={H - 22}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isHovered ? "700" : "500"}
                  fill="#D5E0EC"
                >
                  {p.label}
                </text>
                <text x={cx} y={H - 8} textAnchor="middle" fontSize="9.5" fill={p.sparse_cell ? "#EDBE70" : "#A8B8CB"}>
                  n={p.n_hours}
                </text>
                <rect
                  x={pad.left + idx * barStep}
                  y={pad.top}
                  width={barStep}
                  height={innerH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`Bin ${p.label}: median ${fmtVal(p.median)}, IQR ${fmtVal(p.iqr)}, n_hours=${p.n_hours}`}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onFocus={() => setHoverIdx(idx)}
                />
              </g>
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
            {adjustment === "calendar_residual" ? "Residual kWh / home-hr" : "kWh / home-hr"}
          </text>
        </svg>
      </div>
    </div>
  );
}

export function WeatherAssocDivergingChart({
  residualRows,
  rawRows,
  selectedField,
  onSelectField
}: {
  residualRows: WeatherAssocAnalyticsRow[];
  rawRows: WeatherAssocAnalyticsRow[];
  selectedField: string;
  onSelectField: (field: string) => void;
}) {
  const fields = Object.keys(WEATHER_FIELD_META);
  const resMap = new Map(residualRows.map((r) => [r.field, r]));
  const rawMap = new Map(rawRows.map((r) => [r.field, r]));

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#79C9F2" }} />
            Calendar Residual Spearman ρ (diurnal/weekly cycle removed)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#94a3b8" }} />
            Raw Observed Spearman ρ
          </span>
        </div>
        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Click any row to inspect its bins</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", marginTop: "0.25rem" }}>
        {fields.map((f) => {
          const meta = WEATHER_FIELD_META[f];
          const rRes = resMap.get(f);
          const rRaw = rawMap.get(f);
          const vRes = rRes?.value ?? null;
          const vRaw = rRaw?.value ?? null;
          const isSelected = selectedField === f;

          const toBarStyle = (val: number | null, color: string) => {
            if (val === null || !Number.isFinite(val)) return { left: "50%", width: "0%" };
            const pct = Math.min(50, Math.abs(val) * 50);
            return {
              left: val >= 0 ? "50%" : `${50 - pct}%`,
              width: `${pct}%`,
              background: color
            };
          };

          return (
            <button
              key={f}
              type="button"
              onClick={() => onSelectField(f)}
              style={{
                display: "grid",
                gridTemplateColumns: "165px minmax(140px, 1fr) 150px",
                alignItems: "center",
                gap: "0.7rem",
                padding: "0.55rem 0.7rem",
                borderRadius: "8px",
                border: isSelected ? "1.5px solid var(--accent-gold)" : "1px solid var(--border-structural)",
                background: isSelected ? "rgba(237, 190, 112, 0.1)" : "var(--bg-inset)",
                cursor: "pointer",
                textAlign: "left"
              }}
            >
              <div>
                <div style={{ fontSize: "0.83rem", fontWeight: 700, color: "var(--text-primary)" }}>{meta.label}</div>
                <div className="mono" style={{ fontSize: "0.73rem", color: "var(--text-muted)" }}>
                  {f} ({meta.unit})
                </div>
              </div>

              <div style={{ position: "relative", height: "28px", background: "var(--bg-surface-2)", borderRadius: "6px" }}>
                {/* Center 0 axis */}
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: 0,
                    bottom: 0,
                    width: "1px",
                    background: "#A0AFC3",
                    zIndex: 2
                  }}
                />
                {/* Calendar Residual bar (top) */}
                <div
                  style={{
                    position: "absolute",
                    top: "4px",
                    height: "9px",
                    borderRadius: "3px",
                    ...toBarStyle(vRes, vRes !== null && vRes < 0 ? "#79C9F2" : "#EDBE70")
                  }}
                />
                {/* Raw bar (bottom) */}
                <div
                  style={{
                    position: "absolute",
                    top: "15px",
                    height: "8px",
                    borderRadius: "3px",
                    opacity: 0.85,
                    ...toBarStyle(vRaw, "#94a3b8")
                  }}
                />
              </div>

              <div style={{ fontSize: "0.78rem", fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
                <div>
                  Res: <strong>{fmtSigned(vRes, 3)}</strong>
                </div>
                <div style={{ color: "var(--text-muted)" }}>Raw: {fmtSigned(vRaw, 3)}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CoverageAuditDualChart({
  monthlyRows
}: {
  monthlyRows: CoverageDetailAnalyticsRow[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (monthlyRows.length === 0) {
    return <div className="notice">No monthly coverage detail rows available.</div>;
  }

  const W = 820;
  const H = 415;
  const padL = 66;
  const padR = 26;
  const innerW = W - padL - padR;

  const p1Top = 24;
  const p1Bottom = 228;
  const p1H = p1Bottom - p1Top;

  const p2Top = 272;
  const p2Bottom = 372;
  const p2H = p2Bottom - p2Top;

  const maxHomes = Math.max(6600, Math.max(...monthlyRows.map((r) => r.median_homes_reporting ?? 0)) * 1.18);
  const minCov = Math.min(96.5, ...monthlyRows.map((r) => (r.pooled_coverage_pct ?? 100) - 0.5));
  const maxCov = 100.25;

  const xPos = (i: number) =>
    monthlyRows.length <= 1 ? padL + innerW / 2 : padL + (i / (monthlyRows.length - 1)) * innerW;
  const yH = (v: number) => p1Top + ((maxHomes - Math.max(0, v)) / maxHomes) * p1H;
  const yC = (v: number) => p2Top + ((maxCov - v) / (maxCov - minCov)) * p2H;

  let peakHomesIdx = 0;
  let minCovIdx = 0;
  monthlyRows.forEach((r, idx) => {
    if ((r.median_homes_complete ?? 0) > (monthlyRows[peakHomesIdx].median_homes_complete ?? 0)) {
      peakHomesIdx = idx;
    }
    if ((r.pooled_coverage_pct ?? 100) < (monthlyRows[minCovIdx].pooled_coverage_pct ?? 100)) {
      minCovIdx = idx;
    }
  });

  const repPath = monthlyRows
    .map((r, i) =>
      r.median_homes_reporting !== null ? `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yH(r.median_homes_reporting).toFixed(1)}` : ""
    )
    .filter(Boolean)
    .join(" ");

  const compPath = monthlyRows
    .map((r, i) =>
      r.median_homes_complete !== null ? `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yH(r.median_homes_complete).toFixed(1)}` : ""
    )
    .filter(Boolean)
    .join(" ");

  const covPath = monthlyRows
    .map((r, i) =>
      r.pooled_coverage_pct !== null ? `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yC(r.pooled_coverage_pct).toFixed(1)}` : ""
    )
    .filter(Boolean)
    .join(" ");

  const hTicks = [0, 2000, 4000, 6000];
  const cTicks = [97, 98, 99, 100];
  const active = monthlyRows[hoverIdx ?? minCovIdx];

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#79C9F2" }} />
            Homes Reporting (Median)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#64D8AD" }} />
            Homes Complete (2/2 half-hours · Median)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#B6A0E1" }} />
            Recomputed Observed-Span Coverage (%)
          </span>
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>{hoverIdx !== null ? `Month ${active.period}:` : `Onboarding Dip (${active.period}):`}</strong>
        <span>Reporting <strong>{fmtInt(active.median_homes_reporting)}</strong> homes</span>
        <span>Complete <strong>{fmtInt(active.median_homes_complete)}</strong> homes</span>
        <span>Span Coverage <strong>{fmtVal(active.pooled_coverage_pct, 2)}%</strong></span>
        <span className="eda-inspector-muted">
          Missing half-hours in span: {fmtInt(active.missing_readings_in_span)} / {fmtInt(active.sum_readings_expected)}
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Two-panel household participation rollout and recomputed observed-span coverage audit"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Rollout phase shading (matches Notebook A7) */}
          {monthlyRows.length >= 28 && (
            <>
              <rect x={xPos(0)} y={p1Top} width={xPos(5) - xPos(0)} height={p1H} fill="#e0f2fe" opacity={0.45} />
              <text x={(xPos(0) + xPos(5)) / 2} y={p1Top + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#79C9F2">
                Pilot (Nov 11–Apr 12)
              </text>
              <rect x={xPos(5)} y={p1Top} width={xPos(13) - xPos(5)} height={p1H} fill="rgba(237, 190, 112, 0.12)" opacity={0.45} />
              <text x={(xPos(5) + xPos(13)) / 2} y={p1Top + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400e">
                Rapid Scaling (May–Dec 12)
              </text>
              <rect x={xPos(13)} y={p1Top} width={xPos(27) - xPos(13)} height={p1H} fill="#ecfdf5" opacity={0.45} />
              <text x={(xPos(13) + xPos(27)) / 2} y={p1Top + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065f46">
                Mature Stable Cohort (Jan 13–Feb 14)
              </text>
            </>
          )}

          {hTicks.map((hv) => {
            const y = yH(hv);
            return (
              <g key={`h-${hv}`}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#A8B8CB">
                  {hv.toLocaleString()}
                </text>
              </g>
            );
          })}

          <path d={repPath} fill="none" stroke="#79C9F2" strokeWidth={2.4} />
          <path d={compPath} fill="none" stroke="#64D8AD" strokeWidth={2.1} strokeDasharray="5 3" />

          {/* Peak cohort callout */}
          {monthlyRows[peakHomesIdx]?.median_homes_complete !== null && (
            <g>
              <circle
                cx={xPos(peakHomesIdx)}
                cy={yH(monthlyRows[peakHomesIdx].median_homes_complete!)}
                r={5.5}
                fill="#64D8AD"
                stroke="#070E1A"
                strokeWidth={1.5}
              />
              <text
                x={xPos(peakHomesIdx) + 8}
                y={yH(monthlyRows[peakHomesIdx].median_homes_complete!) + 17}
                textAnchor="start"
                fontSize="10.5"
                fontWeight="700"
                fill="#64D8AD"
              >
                {`Peak ${monthlyRows[peakHomesIdx].period}: ${fmtInt(monthlyRows[peakHomesIdx].median_homes_complete)} homes`}
              </text>
            </g>
          )}

          {/* Panel 2: Span coverage */}
          <text x={padL} y={p2Top - 10} fontSize="11" fontWeight="700" fill="#D5E0EC">
            Recomputed Observed-Span Coverage: 100 × Σ readings_observed / Σ readings_expected_in_span (%)
          </text>
          {cTicks.map((cv) => {
            const y = yC(cv);
            return (
              <g key={`c-${cv}`}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#A8B8CB">
                  {cv.toFixed(0)}%
                </text>
              </g>
            );
          })}
          {/* 99% benchmark line */}
          <line x1={padL} y1={yC(99)} x2={W - padR} y2={yC(99)} stroke="#EB8580" strokeWidth={1.2} strokeDasharray="4 3" />
          <text x={W - padR - 4} y={yC(99) + 12} textAnchor="end" fontSize="9.5" fontWeight="600" fill="#b91c1c">
            99.0% Benchmark
          </text>

          <path d={covPath} fill="none" stroke="#B6A0E1" strokeWidth={2.2} />

          {/* Lowest coverage callout (2012-06 onboarding surge) */}
          {monthlyRows[minCovIdx]?.pooled_coverage_pct !== null && (
            <g>
              <circle
                cx={xPos(minCovIdx)}
                cy={yC(monthlyRows[minCovIdx].pooled_coverage_pct!)}
                r={5.5}
                fill="#EB8580"
                stroke="#070E1A"
                strokeWidth={1.5}
              />
              <text
                x={xPos(minCovIdx) + 9}
                y={Math.min(p2Bottom - 4, yC(monthlyRows[minCovIdx].pooled_coverage_pct!) + 4)}
                textAnchor="start"
                fontSize="10.5"
                fontWeight="700"
                fill="#991b1b"
              >
                {`Lowest: ${monthlyRows[minCovIdx].period} (${monthlyRows[minCovIdx].pooled_coverage_pct!.toFixed(2)}% · onboarding surge)`}
              </text>
            </g>
          )}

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

          {monthlyRows.map((r, idx) => {
            const x = xPos(idx);
            const step = 3;
            const isLast = idx === monthlyRows.length - 1;
            const showLabel = (idx % step === 0 && idx < monthlyRows.length - 2) || isLast;
            const anchor = idx === 0 ? "start" : isLast ? "end" : "middle";
            const sliceW = innerW / Math.max(monthlyRows.length, 1);

            return (
              <g key={r.period}>
                {r.median_homes_reporting !== null && (
                  <circle cx={x} cy={yH(r.median_homes_reporting)} r={3} fill="#9CD9F8" />
                )}
                {r.pooled_coverage_pct !== null && (
                  <circle cx={x} cy={yC(r.pooled_coverage_pct)} r={3} fill="#B6A0E1" />
                )}
                {showLabel && (
                  <text x={x} y={H - 14} textAnchor={anchor} fontSize="10.5" fill="#A8B8CB">
                    {r.period}
                  </text>
                )}
                <rect
                  x={x - sliceW / 2}
                  y={p1Top}
                  width={sliceW}
                  height={p2Bottom - p1Top}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${r.period}: reporting ${fmtInt(r.median_homes_reporting)}, complete ${fmtInt(r.median_homes_complete)}, span coverage ${fmtVal(r.pooled_coverage_pct, 2)}%`}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onFocus={() => setHoverIdx(idx)}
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
            Active Homes
          </text>
          <text
            x={16}
            y={p2Top + p2H / 2}
            textAnchor="middle"
            fontSize="10.5"
            fill="#A8B8CB"
            transform={`rotate(-90 16 ${p2Top + p2H / 2})`}
          >
            Coverage (%)
          </text>
        </svg>
      </div>
    </div>
  );
}

const HIGHLIGHT_ACF_LAGS = [
  { lag: 24, label: "24h (1d)", color: "#EDBE70" },
  { lag: 168, label: "168h (1w)", color: "#EB8580" },
  { lag: 336, label: "336h (2w)", color: "#B6A0E1" }
];

export function AcfCorrelogramPairChart({
  rawRows,
  diffRows,
  maxLag,
  onChangeMaxLag
}: {
  rawRows: AcfAnalyticsRow[];
  diffRows: AcfAnalyticsRow[];
  maxLag: 72 | 192 | 336;
  onChangeMaxLag: (lag: 72 | 192 | 336) => void;
}) {
  const [hoverLag, setHoverLag] = useState<number | null>(null);

  const visRaw = rawRows.filter((r) => r.lag_hours <= maxLag).sort((a, b) => a.lag_hours - b.lag_hours);
  const visDiff = diffRows.filter((r) => r.lag_hours <= maxLag).sort((a, b) => a.lag_hours - b.lag_hours);

  if (visRaw.length === 0 || visDiff.length === 0) {
    return <div className="notice">No autocorrelation rows available for the selected window.</div>;
  }

  const W = 820;
  const H = 420;
  const padL = 62;
  const padR = 26;
  const innerW = W - padL - padR;

  const p1Top = 24;
  const p1Bottom = 192;
  const p1H = p1Bottom - p1Top;

  const p2Top = 236;
  const p2Bottom = 382;
  const p2H = p2Bottom - p2Top;

  const xPos = (lag: number) => padL + (lag / maxLag) * innerW;

  const minR1 = Math.min(-0.15, ...visRaw.map((r) => r.acf ?? 0));
  const maxR1 = 1.05;
  const y1 = (v: number) => p1Top + ((maxR1 - v) / (maxR1 - minR1)) * p1H;

  const minR2 = Math.min(-0.32, ...visDiff.map((r) => r.acf ?? 0)) - 0.05;
  const maxR2 = 1.05;
  const y2 = (v: number) => p2Top + ((maxR2 - v) / (maxR2 - minR2)) * p2H;

  const rawPath = visRaw
    .map((r, i) => (r.acf !== null ? `${i === 0 ? "M" : "L"} ${xPos(r.lag_hours).toFixed(1)} ${y1(r.acf).toFixed(1)}` : ""))
    .filter(Boolean)
    .join(" ");

  const diffPath = visDiff
    .map((r, i) => (r.acf !== null ? `${i === 0 ? "M" : "L"} ${xPos(r.lag_hours).toFixed(1)} ${y2(r.acf).toFixed(1)}` : ""))
    .filter(Boolean)
    .join(" ");

  const ciRaw = visRaw[1]?.ci95_bound ?? 0.014;
  const ciDiff = visDiff[1]?.ci95_bound ?? 0.014;

  const inspectLag = hoverLag !== null && hoverLag <= maxLag ? hoverLag : maxLag >= 168 ? 168 : 24;
  const activeRaw = visRaw.find((r) => r.lag_hours === inspectLag);
  const activeDiff = visDiff.find((r) => r.lag_hours === inspectLag);

  const tickStep = maxLag === 72 ? 12 : 24;
  const xTicks = Array.from({ length: Math.floor(maxLag / tickStep) + 1 }, (_, i) => i * tickStep);

  return (
    <div className="eda-chart-frame">
      <div className="eda-chart-topbar">
        <div className="eda-legend">
          <span>
            <span className="legend-swatch" style={{ background: "#79C9F2" }} />
            Raw Level ACF (E_t)
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#64D8AD" }} />
            24h-Differenced ACF (Δ₂₄ E_t = E_t − E_{"{t-24}"})
          </span>
          <span>
            <span className="legend-swatch" style={{ background: "#cbd5e1" }} />
            ±1.96/√N White-Noise Ref (±{ciRaw.toFixed(3)})
          </span>
        </div>

        <div className="eda-segmented" role="group" aria-label="Autocorrelation lag horizon zoom">
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={maxLag === 72}
            onClick={() => onChangeMaxLag(72)}
          >
            0–72h (3d)
          </button>
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={maxLag === 192}
            onClick={() => onChangeMaxLag(192)}
          >
            0–192h (8d)
          </button>
          <button
            type="button"
            className="eda-seg-btn"
            aria-pressed={maxLag === 336}
            onClick={() => onChangeMaxLag(336)}
          >
            0–336h (2w)
          </button>
        </div>
      </div>

      <div className="eda-inspector" aria-live="polite">
        <strong>
          Lag {inspectLag}h ({(inspectLag / 24).toFixed(2)}d):
        </strong>
        <span>
          Raw ACF: <strong>{fmtSigned(activeRaw?.acf, 4)}</strong> (n={fmtInt(activeRaw?.n_hours)})
        </span>
        <span>
          24h-Differenced ACF: <strong>{fmtSigned(activeDiff?.acf, 4)}</strong> (n={fmtInt(activeDiff?.n_hours)})
        </span>
      </div>

      <div className="eda-svg-scroll">
        <svg
          className="eda-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Raw and 24-hour differenced autocorrelation functions from lag 0 to ${maxLag} hours`}
          onMouseLeave={() => setHoverLag(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            if (relX < padL || relX > W - padR) {
              setHoverLag(null);
              return;
            }
            const lag = Math.round(((relX - padL) / innerW) * maxLag);
            setHoverLag(Math.max(0, Math.min(maxLag, lag)));
          }}
        >
          {/* Panel 1: Raw ACF */}
          <text x={padL} y={p1Top - 8} fontSize="11" fontWeight="700" fill="#F5F0E7">
            Panel A — Raw Hourly Level Series Autocorrelation (E_t)
          </text>
          {[0, 0.5, 1.0].map((tv) => (
            <g key={`r1-${tv}`}>
              <line x1={padL} y1={y1(tv)} x2={W - padR} y2={y1(tv)} stroke={tv === 0 ? "#64748b" : "#e2e8f0"} strokeWidth={1} />
              <text x={padL - 8} y={y1(tv) + 4} textAnchor="end" fontSize="10.5" fill="#A8B8CB">
                {tv.toFixed(1)}
              </text>
            </g>
          ))}
          <rect
            x={padL}
            y={y1(ciRaw)}
            width={innerW}
            height={Math.max(2, y1(-ciRaw) - y1(ciRaw))}
            fill="#cbd5e1"
            opacity={0.45}
          />
          <path d={rawPath} fill="none" stroke="#79C9F2" strokeWidth={1.85} strokeLinejoin="round" />

          {/* Panel 2: Diff24 ACF */}
          <text x={padL} y={p2Top - 8} fontSize="11" fontWeight="700" fill="#F5F0E7">
            Panel B — 24-Hour Seasonally Differenced Autocorrelation (Δ₂₄ E_t = E_t − E_{"{t-24}"})
          </text>
          {[-0.25, 0, 0.5, 1.0].map((tv) => (
            <g key={`r2-${tv}`}>
              <line x1={padL} y1={y2(tv)} x2={W - padR} y2={y2(tv)} stroke={tv === 0 ? "#64748b" : "#e2e8f0"} strokeWidth={1} />
              <text x={padL - 8} y={y2(tv) + 4} textAnchor="end" fontSize="10.5" fill="#A8B8CB">
                {tv.toFixed(2)}
              </text>
            </g>
          ))}
          <rect
            x={padL}
            y={y2(ciDiff)}
            width={innerW}
            height={Math.max(2, y2(-ciDiff) - y2(ciDiff))}
            fill="#cbd5e1"
            opacity={0.45}
          />
          <path d={diffPath} fill="none" stroke="#64D8AD" strokeWidth={1.85} strokeLinejoin="round" />

          {/* Highlighted diurnal/weekly lag guides */}
          {HIGHLIGHT_ACF_LAGS.filter((h) => h.lag <= maxLag).map((hl) => {
            const rPt = visRaw.find((r) => r.lag_hours === hl.lag);
            const dPt = visDiff.find((r) => r.lag_hours === hl.lag);
            const x = xPos(hl.lag);
            return (
              <g key={hl.lag}>
                <line x1={x} y1={p1Top} x2={x} y2={p1Bottom} stroke={hl.color} strokeWidth={1.2} strokeDasharray="4 3" />
                <line x1={x} y1={p2Top} x2={x} y2={p2Bottom} stroke={hl.color} strokeWidth={1.2} strokeDasharray="4 3" />
                {rPt?.acf !== null && rPt?.acf !== undefined && (
                  <circle cx={x} cy={y1(rPt.acf)} r={4.8} fill={hl.color} stroke="#070E1A" strokeWidth={1.3} />
                )}
                {dPt?.acf !== null && dPt?.acf !== undefined && (
                  <circle cx={x} cy={y2(dPt.acf)} r={4.8} fill={hl.color} stroke="#070E1A" strokeWidth={1.3} />
                )}
                <text
                  x={hl.lag === 336 ? x - 5 : x + 5}
                  y={p2Top + 13}
                  textAnchor={hl.lag === 336 ? "end" : "start"}
                  fontSize="9.5"
                  fontWeight="700"
                  fill={hl.color}
                >
                  {`${hl.label}: ${fmtSigned(dPt?.acf, 3)}`}
                </text>
              </g>
            );
          })}

          {hoverLag !== null && hoverLag <= maxLag && (
            <line
              x1={xPos(hoverLag)}
              y1={p1Top}
              x2={xPos(hoverLag)}
              y2={p2Bottom}
              stroke="#EDBE70"
              strokeWidth={1.1}
              strokeDasharray="2 2"
            />
          )}

          {xTicks.map((lag) => (
            <text
              key={`xt-${lag}`}
              x={xPos(lag)}
              y={H - 12}
              textAnchor={lag === 0 ? "start" : lag === maxLag ? "end" : "middle"}
              fontSize="10.5"
              fill="#A8B8CB"
            >
              {`${lag}h`}
            </text>
          ))}

          <text
            x={15}
            y={p1Top + p1H / 2}
            textAnchor="middle"
            fontSize="10.5"
            fill="#A8B8CB"
            transform={`rotate(-90 15 ${p1Top + p1H / 2})`}
          >
            Raw ACF
          </text>
          <text
            x={15}
            y={p2Top + p2H / 2}
            textAnchor="middle"
            fontSize="10.5"
            fill="#A8B8CB"
            transform={`rotate(-90 15 ${p2Top + p2H / 2})`}
          >
            Δ24h ACF
          </text>
        </svg>
      </div>
    </div>
  );
}

export function RecurrenceComparisonChart({ rows }: { rows: RecurrenceAnalyticsRow[] }) {
  if (rows.length === 0) {
    return <div className="notice">No matched-timestamp recurrence rows match this slice.</div>;
  }

  const getStat = (lag: number, measure: string, stat: string) =>
    rows.find((r) => r.lag_hours === lag && r.measure === measure && r.stat === stat);

  const r24 = getStat(24, "level_pair", "pearson");
  const r168 = getStat(168, "level_pair", "pearson");

  const d24Med = getStat(24, "lag_difference", "median")?.value ?? null;
  const d24Q25 = getStat(24, "lag_difference", "q25")?.value ?? null;
  const d24Q75 = getStat(24, "lag_difference", "q75")?.value ?? null;

  const d168Med = getStat(168, "lag_difference", "median")?.value ?? null;
  const d168Q25 = getStat(168, "lag_difference", "q25")?.value ?? null;
  const d168Q75 = getStat(168, "lag_difference", "q75")?.value ?? null;

  const maxBound = Math.max(
    0.05,
    Math.abs(d24Q25 ?? 0),
    Math.abs(d24Q75 ?? 0),
    Math.abs(d168Q25 ?? 0),
    Math.abs(d168Q75 ?? 0)
  ) * 1.35;

  const renderRangeBar = (label: string, med: number | null, q25: number | null, q75: number | null, color: string) => {
    if (med === null || q25 === null || q75 === null) return null;
    const toPct = (v: number) => 50 + (v / (2 * maxBound)) * 100;
    const leftPct = toPct(q25);
    const rightPct = toPct(q75);
    const medPct = toPct(med);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
          <strong>{label}</strong>
          <span className="mono">
            Median Δ {fmtSigned(med, 4)} · IQR {(q75 - q25).toFixed(4)} ({fmtSigned(q25, 4)} to {fmtSigned(q75, 4)})
          </span>
        </div>
        <div style={{ position: "relative", height: "22px", background: "var(--bg-surface-2)", borderRadius: "6px" }}>
          <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: "1px", background: "#A0AFC3" }} />
          <div
            style={{
              position: "absolute",
              left: `${leftPct}%`,
              width: `${Math.max(1, rightPct - leftPct)}%`,
              top: "4px",
              height: "14px",
              background: color,
              opacity: 0.28,
              border: `1.5px solid ${color}`,
              borderRadius: "4px"
            }}
          />
          <div
            style={{
              position: "absolute",
              left: `calc(${medPct}% - 2px)`,
              top: "2px",
              width: "4px",
              height: "18px",
              background: color,
              borderRadius: "2px"
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="eda-equal-grid">
      <div className="eda-chart-frame">
        <strong style={{ fontSize: "0.86rem" }}>
          Matched Common-Support Level Persistence (n = {fmtInt(r24?.n_hours)}h)
        </strong>
        {[
          { label: "Lag 24h (Yesterday Same Hour)", val: r24?.value ?? null, color: "#EDBE70" },
          { label: "Lag 168h (Prior Week Same Hour)", val: r168?.value ?? null, color: "#EB8580" }
        ].map((item) => (
          <div key={item.label} style={{ display: "flex", flexDirection: "column", gap: "0.25rem", marginTop: "0.3rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
              <span>{item.label}</span>
              <strong className="mono">Pearson r = {fmtVal(item.val, 4)}</strong>
            </div>
            <div style={{ height: "14px", background: "#eef2f7", borderRadius: "999px", overflow: "hidden" }}>
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, (item.val ?? 0) * 100))}%`,
                  height: "100%",
                  background: item.color,
                  borderRadius: "999px"
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="eda-chart-frame">
        <strong style={{ fontSize: "0.86rem" }}>
          Signed Lag-Difference Dispersion: y_t − y_{"{t−k}"} (kWh / home-hr)
        </strong>
        {renderRangeBar("Lag 24h Difference", d24Med, d24Q25, d24Q75, "#EDBE70")}
        {renderRangeBar("Lag 168h Difference", d168Med, d168Q25, d168Q75, "#EB8580")}
      </div>
    </div>
  );
}
