import { useMemo } from "react";
import { formatFixed, formatSigned } from "../utils/time";

export interface WaterfallItem {
  id: string;
  label: string;
  group: string;
  contribution: number;
  source_ts?: string | null;
  count?: number;
}

interface XaiWaterfallChartProps {
  base: number;
  point: number;
  unit: string;
  items: WaterfallItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function XaiWaterfallChart({
  base,
  point,
  unit,
  items,
  selectedId,
  onSelect
}: XaiWaterfallChartProps) {
  const layout = useMemo(() => {
    // Order largest absolute drivers first so the waterfall tells the story from strongest to smallest
    const ordered = [...items].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    let running = base;
    const steps = ordered.map((item) => {
      const start = running;
      const end = running + item.contribution;
      running = end;
      return { item, start, end };
    });

    const allValues = [0, base, point, running];
    for (const st of steps) {
      allValues.push(st.start, st.end);
    }

    const rawMin = Math.min(...allValues);
    const rawMax = Math.max(...allValues);
    const span = Math.max(0.02, rawMax - rawMin);
    const minVal = Math.min(0, rawMin - span * 0.08);
    const maxVal = rawMax + span * 0.1;

    return { steps, minVal, maxVal };
  }, [base, point, items]);

  const width = 920;
  const rowH = 30;
  const padTop = 26;
  const padBottom = 38;
  const padLeft = 228;
  const padRight = 104;
  const plotW = width - padLeft - padRight;
  const totalRows = layout.steps.length + 2; // base + steps + final point
  const height = padTop + totalRows * rowH + padBottom;

  const toX = (val: number) =>
    padLeft + ((val - layout.minVal) / Math.max(1e-9, layout.maxVal - layout.minVal)) * plotW;

  const zeroX = toX(0);
  const ticks = 5;
  const tickValues = Array.from({ length: ticks + 1 }, (_, i) => {
    return layout.minVal + ((layout.maxVal - layout.minVal) * i) / ticks;
  });

  const baseY = padTop;
  const finalY = padTop + (layout.steps.length + 1) * rowH;

  const truncateLabel = (text: string, maxLen = 28) =>
    text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;

  return (
    <div className="chart-shell">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="svg-chart"
        role="img"
        aria-label={`Additive attribution waterfall from baseline ${formatFixed(base, 4)} to forecast ${formatFixed(
          point,
          4
        )} ${unit}`}
      >
        {/* Vertical gridlines */}
        {tickValues.map((tv, idx) => {
          const x = toX(tv);
          return (
            <g key={idx}>
              <line
                x1={x}
                x2={x}
                y1={padTop - 8}
                y2={height - padBottom}
                stroke={Math.abs(tv) < 1e-9 ? "#94a3b8" : "#e5e9ee"}
                strokeWidth={Math.abs(tv) < 1e-9 ? 1.2 : 1}
              />
              <text
                x={x}
                y={height - padBottom + 16}
                textAnchor="middle"
                fontSize="10.5"
                fill="#5a6573"
              >
                {formatFixed(tv, 2)}
              </text>
            </g>
          );
        })}

        {/* Zero reference line if inside range */}
        {layout.minVal < 0 && layout.maxVal > 0 && (
          <line x1={zeroX} x2={zeroX} y1={padTop - 8} y2={height - padBottom} stroke="#64748b" strokeWidth="1.2" />
        )}

        {/* Row 0: Baseline */}
        <g>
          <text x={padLeft - 10} y={baseY + 18} textAnchor="end" fontSize="11.5" fontWeight="700" fill="#18242e">
            Baseline (base)
          </text>
          <rect
            x={Math.min(zeroX, toX(base))}
            y={baseY + 6}
            width={Math.max(3, Math.abs(toX(base) - zeroX))}
            height={17}
            rx={3}
            fill="#526470"
          />
          <text
            x={width - 8}
            y={baseY + 18}
            textAnchor="end"
            fontSize="11"
            fontFamily="ui-monospace, Consolas, monospace"
            fill="#18242e"
          >
            {formatFixed(base, 4)}
          </text>
        </g>

        {/* Component steps */}
        {layout.steps.map((st, idx) => {
          const y = padTop + (idx + 1) * rowH;
          const x1 = toX(st.start);
          const x2 = toX(st.end);
          const barX = Math.min(x1, x2);
          const barW = Math.max(3, Math.abs(x2 - x1));
          const isPositive = st.item.contribution >= 0;
          const isSelected = selectedId === st.item.id;
          const fill = isPositive ? "#205F55" : "#8D453A";

          return (
            <g
              key={st.item.id}
              tabIndex={0}
              role="button"
              aria-pressed={isSelected}
              aria-label={`${st.item.label}: ${formatSigned(st.item.contribution, 4)} ${unit}`}
              style={{ cursor: "pointer" }}
              onClick={() => onSelect(st.item.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(st.item.id);
                }
              }}
            >
              {/* Row highlight */}
              <rect
                x={4}
                y={y + 1}
                width={width - 8}
                height={rowH - 2}
                rx={4}
                fill={isSelected ? "#eaf2f8" : "transparent"}
                stroke={isSelected ? "#225885" : "none"}
                strokeWidth={isSelected ? 1.2 : 0}
              />

              {/* Connector dashed line from previous end */}
              <line
                x1={x1}
                x2={x1}
                y1={y - 6}
                y2={y + 6}
                stroke="#94a3b8"
                strokeDasharray="2 2"
                strokeWidth="1"
              />

              {/* Label */}
              <text
                x={padLeft - 10}
                y={y + 18}
                textAnchor="end"
                fontSize="11.2"
                fontWeight={isSelected ? "700" : "500"}
                fill={isSelected ? "#102831" : "#334155"}
              >
                {truncateLabel(
                  st.item.count && st.item.count > 1 ? `${st.item.label} (${st.item.count})` : st.item.label
                )}
              </text>

              {/* Contribution bar */}
              <rect x={barX} y={y + 6} width={barW} height={17} rx={3} fill={fill} opacity={isSelected ? 1 : 0.9} />

              {/* Signed numeric readout */}
              <text
                x={width - 8}
                y={y + 18}
                textAnchor="end"
                fontSize="11"
                fontWeight={isSelected ? "700" : "500"}
                fontFamily="ui-monospace, Consolas, monospace"
                fill={fill}
              >
                {formatSigned(st.item.contribution, 4)}
              </text>
            </g>
          );
        })}

        {/* Final row: Forecast point */}
        <g>
          <line
            x1={toX(point)}
            x2={toX(point)}
            y1={finalY - 6}
            y2={finalY + 6}
            stroke="#225885"
            strokeDasharray="2 2"
            strokeWidth="1"
          />
          <text x={padLeft - 10} y={finalY + 18} textAnchor="end" fontSize="11.5" fontWeight="700" fill="#102831">
            Model Forecast (point)
          </text>
          <rect
            x={Math.min(zeroX, toX(point))}
            y={finalY + 6}
            width={Math.max(3, Math.abs(toX(point) - zeroX))}
            height={17}
            rx={3}
            fill="#225885"
          />
          <text
            x={width - 8}
            y={finalY + 18}
            textAnchor="end"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="ui-monospace, Consolas, monospace"
            fill="#225885"
          >
            {formatFixed(point, 4)}
          </text>
        </g>

        {/* Unit axis label */}
        <text
          x={padLeft + plotW / 2}
          y={height - 6}
          textAnchor="middle"
          fontSize="10.5"
          fill="#5a6573"
        >
          {unit} (click any driver row to inspect source timestamp and plain-language meaning)
        </text>
      </svg>

      <div className="chart-legend" style={{ marginTop: "0.4rem" }}>
        <span>
          <i className="swatch" style={{ background: "#526470" }} /> Baseline (base)
        </span>
        <span>
          <i className="swatch" style={{ background: "#205F55" }} /> Positive contribution (+)
        </span>
        <span>
          <i className="swatch" style={{ background: "#8D453A" }} /> Negative contribution (−)
        </span>
        <span>
          <i className="swatch" style={{ background: "#225885" }} /> Final forecast (point)
        </span>
      </div>
    </div>
  );
}
