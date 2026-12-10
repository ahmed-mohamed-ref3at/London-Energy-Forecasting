export interface QuantilePoint {
  label: string;
  median: number | null;
  q25: number | null;
  q75: number | null;
  iqr: number | null;
  n_hours: number;
  n_days: number;
  n_missing?: number;
  sparse_cell: boolean;
}

export function fmtNum(val: number | null | undefined, digits = 3): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

interface QuantileChartProps {
  title: string;
  yLabel: string;
  points: QuantilePoint[];
  mode?: "line" | "bar";
  zeroLine?: boolean;
  lineColor?: string;
  iqrFill?: string;
  barStroke?: string;
}

export function QuantileChart({
  title,
  yLabel,
  points,
  mode = "line",
  zeroLine = false,
  lineColor = "#79C9F2",
  iqrFill = "rgba(121, 201, 242, 0.22)",
  barStroke = "#79C9F2"
}: QuantileChartProps) {
  const valid = points.filter((p) => p.median !== null);
  if (valid.length === 0) {
    return (
      <div className="notice">
        No finite numeric points available to plot for <strong>{title}</strong>.
      </div>
    );
  }

  const W = 720;
  const H = 260;
  const pad = { top: 20, right: 20, bottom: 48, left: 60 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const allVals: number[] = [];
  for (const p of valid) {
    if (p.median !== null) allVals.push(p.median);
    if (p.q25 !== null) allVals.push(p.q25);
    if (p.q75 !== null) allVals.push(p.q75);
  }
  if (zeroLine) allVals.push(0);

  let minY = Math.min(...allVals);
  let maxY = Math.max(...allVals);
  if (minY === maxY) {
    minY -= 0.1;
    maxY += 0.1;
  }
  const margin = (maxY - minY) * 0.1;
  minY -= margin;
  maxY += margin;

  const xPos = (idx: number): number => {
    if (points.length === 1) return pad.left + innerW / 2;
    return pad.left + (idx / (points.length - 1)) * innerW;
  };
  const yPos = (val: number): number => pad.top + ((maxY - val) / (maxY - minY)) * innerH;

  const yTicks = 4;
  const tickVals = Array.from({ length: yTicks + 1 }, (_, i) => minY + ((maxY - minY) * i) / yTicks);

  // Build IQR polygon for line mode
  const iqrPoints = points
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.q25 !== null && p.q75 !== null);

  const areaPath =
    mode === "line" && iqrPoints.length >= 2
      ? [
          ...iqrPoints.map(({ p, idx }, i) => `${i === 0 ? "M" : "L"} ${xPos(idx).toFixed(1)} ${yPos(p.q75!).toFixed(1)}`),
          ...iqrPoints
            .slice()
            .reverse()
            .map(({ p, idx }) => `L ${xPos(idx).toFixed(1)} ${yPos(p.q25!).toFixed(1)}`),
          "Z"
        ].join(" ")
      : "";

  const linePath =
    mode === "line"
      ? points
          .map((p, idx) => (p.median !== null ? `${idx === 0 ? "M" : "L"} ${xPos(idx).toFixed(1)} ${yPos(p.median).toFixed(1)}` : ""))
          .filter(Boolean)
          .join(" ")
      : "";

  const barStep = innerW / Math.max(points.length, 1);

  return (
    <div>
      <div className="chart-legend" aria-hidden="true">
        <span>
          <span className="legend-swatch" style={{ background: lineColor }} />
          Median ({yLabel})
        </span>
        <span>
          <span className="legend-swatch" style={{ background: iqrFill, border: `1px solid ${barStroke}` }} />
          IQR (Q25–Q75)
        </span>
        {points.some((p) => p.sparse_cell) && (
          <span>
            <span className="legend-swatch" style={{ background: "#EDBE70" }} />
            Sparse cell (n_hours &lt; 30)
          </span>
        )}
      </div>

      <div className="chart-wrap">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${title} chart showing median and interquartile range in ${yLabel}`}
        >
          {tickVals.map((tv, i) => {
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

          {zeroLine && (
            <line
              x1={pad.left}
              y1={yPos(0)}
              x2={W - pad.right}
              y2={yPos(0)}
              stroke="#A0AFC3"
              strokeWidth={1.25}
              strokeDasharray="4 3"
            />
          )}

          {mode === "line" && areaPath && <path d={areaPath} fill={iqrFill} opacity={0.7} />}
          {mode === "line" && linePath && (
            <path d={linePath} fill="none" stroke={lineColor} strokeWidth={2.4} strokeLinejoin="round" />
          )}

          {mode === "line" &&
            points.map((p, idx) =>
              p.median !== null ? (
                <circle
                  key={p.label}
                  cx={xPos(idx)}
                  cy={yPos(p.median)}
                  r={p.sparse_cell ? 4.5 : 3.4}
                  fill={p.sparse_cell ? "#EDBE70" : lineColor}
                >
                  <title>{`${p.label}: median=${fmtNum(p.median)}, IQR=${fmtNum(p.iqr)}, n_hours=${p.n_hours}`}</title>
                </circle>
              ) : null
            )}

          {mode === "bar" &&
            points.map((p, idx) => {
              if (p.median === null) return null;
              const cx = pad.left + (idx + 0.5) * barStep;
              const barW = Math.max(8, Math.min(34, barStep * 0.52));
              const q75Y = p.q75 !== null ? yPos(p.q75) : yPos(p.median);
              const q25Y = p.q25 !== null ? yPos(p.q25) : yPos(p.median);
              const medY = yPos(p.median);
              return (
                <g key={p.label}>
                  <rect
                    x={cx - barW / 2}
                    y={Math.min(q75Y, q25Y)}
                    width={barW}
                    height={Math.max(2, Math.abs(q25Y - q75Y))}
                    fill={p.sparse_cell ? "rgba(237, 190, 112, 0.25)" : iqrFill}
                    stroke={p.sparse_cell ? "#EDBE70" : barStroke}
                    strokeWidth={1.3}
                    rx={3}
                  />
                  <line
                    x1={cx - barW / 2 - 2}
                    y1={medY}
                    x2={cx + barW / 2 + 2}
                    y2={medY}
                    stroke={lineColor}
                    strokeWidth={2.6}
                  />
                  <title>{`${p.label}: median=${fmtNum(p.median)}, Q25=${fmtNum(p.q25)}, Q75=${fmtNum(p.q75)}, n_hours=${p.n_hours}`}</title>
                </g>
              );
            })}

          {/* X-axis labels */}
          {points.map((p, idx) => {
            const step = points.length > 14 ? 2 : 1;
            const isLast = idx === points.length - 1;
            if (step > 1 && idx === points.length - 2 && (points.length - 1) % step !== 0) {
              return null;
            }
            if (idx % step !== 0 && !isLast) return null;
            const cx = mode === "bar" ? pad.left + (idx + 0.5) * barStep : xPos(idx);
            return (
              <text key={`${p.label}-${idx}`} x={cx} y={H - 18} textAnchor="middle" fontSize="11" fill="#A8B8CB">
                {p.label}
              </text>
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
            {yLabel}
          </text>
        </svg>
      </div>
    </div>
  );
}

interface SimpleSeriesPoint {
  label: string;
  value: number | null;
}

export function SimpleLineChart({
  title,
  yLabel,
  points,
  color = "#79C9F2"
}: {
  title: string;
  yLabel: string;
  points: SimpleSeriesPoint[];
  color?: string;
}) {
  const valid = points.filter((p) => p.value !== null) as Array<{ label: string; value: number }>;
  if (valid.length === 0) {
    return <div className="notice">No finite data points available for {title}.</div>;
  }

  const W = 720;
  const H = 220;
  const pad = { top: 18, right: 20, bottom: 40, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  let minY = Math.min(...valid.map((p) => p.value));
  let maxY = Math.max(...valid.map((p) => p.value));
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  const margin = (maxY - minY) * 0.08;
  minY -= margin;
  maxY += margin;

  const xPos = (idx: number): number =>
    points.length <= 1 ? pad.left + innerW / 2 : pad.left + (idx / (points.length - 1)) * innerW;
  const yPos = (val: number): number => pad.top + ((maxY - val) / (maxY - minY)) * innerH;

  let d = "";
  let penDown = false;
  points.forEach((p, idx) => {
    if (p.value === null) {
      penDown = false;
      return;
    }
    d += `${penDown ? "L" : "M"} ${xPos(idx).toFixed(1)} ${yPos(p.value).toFixed(1)} `;
    penDown = true;
  });

  const tickVals = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const labelIndices = [0, Math.floor(points.length / 3), Math.floor((2 * points.length) / 3), points.length - 1];

  return (
    <div className="chart-wrap">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} (${yLabel})`}>
        {tickVals.map((tv, i) => {
          const y = yPos(tv);
          return (
            <g key={i}>
              <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="rgba(168, 184, 203, 0.14)" strokeWidth={1} />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#A8B8CB">
                {tv >= 100 ? Math.round(tv).toLocaleString() : tv.toFixed(2)}
              </text>
            </g>
          );
        })}
        <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {Array.from(new Set(labelIndices)).map((idx) => {
          const p = points[idx];
          if (!p) return null;
          return (
            <text key={idx} x={xPos(idx)} y={H - 12} textAnchor="middle" fontSize="11" fill="#A8B8CB">
              {p.label}
            </text>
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
          {yLabel}
        </text>
      </svg>
    </div>
  );
}
