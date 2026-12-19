import React, { useEffect, useState } from "react";
import { UiIcon } from "./components/UiIcon";
import { hours, isPeakIncluded, peakHour, span, time } from "./plan";
import type { CampaignDuration } from "./types/api";

function curve(values: number[]): string {
  // Monotone-preserving horizontal tangents at turning points keep stroke within hourly bounds.
  const m = values.map((y, i) => {
    if (i === 0 || i === values.length - 1) return 0;
    const a = y - values[i - 1];
    const b = values[i + 1] - y;
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  return values
    .map((y, i) =>
      i === 0
        ? `M15 ${y}`
        : `C${[
            30 * i - 5,
            values[i - 1] + m[i - 1] / 3,
            30 * i + 5,
            y - m[i] / 3,
            30 * i + 15,
            y
          ].join(" ")}`
    )
    .join(" ");
}

export interface DemandChartProps {
  forecast: number[];
  actual?: number[];
  selectedStart: number | null;
  suggestedStart: number;
  duration: CampaignDuration;
  showWindow: boolean;
  interactive: boolean;
  onPickStart: (start: number) => void;
}

export function DemandChart({
  forecast,
  actual,
  selectedStart,
  suggestedStart,
  duration,
  showWindow,
  interactive,
  onPickStart
}: DemandChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const forecastPeak = peakHour(forecast);
  const actualPeak = actual ? peakHour(actual) : null;
  const primaryPeak = actualPeak ?? forecastPeak;
  const [focusHour, setFocusHour] = useState<number>(primaryPeak);
  const isRevealed = Boolean(actual);

  useEffect(() => {
    setHover(null);
    setFocusHour(primaryPeak);
  }, [isRevealed, primaryPeak]);

  const maxVal = Math.max(...forecast, ...(actual ?? []), 0.1);
  const top = Math.max(0.2, Math.ceil(maxVal * 5) * 0.2);
  const y = (v: number): number => 100 - (100 * v) / top;
  const xPct = (i: number): string => `${((i + 0.5) * 100) / 24}%`;

  const activeHour = hover ?? primaryPeak;
  const forecastPath = curve(forecast.map(y));
  const actualPath = actual ? curve(actual.map(y)) : null;
  const activeSeries = actual ?? forecast;
  const highlightedValue = activeSeries[activeHour] ?? 0;

  const hasSelectedWindow = showWindow && selectedStart !== null;
  const showSuggestedOutline =
    hasSelectedWindow && !actual && selectedStart !== suggestedStart;

  const buildHourAriaLabel = (i: number): string => {
    const base = `${time(i)}, forecast ${forecast[i].toFixed(3)} kWh per home`;
    if (actual) {
      return `${base}, observed ${actual[i].toFixed(3)} kWh per home`;
    }
    if (interactive && showWindow) {
      const candidateStart = Math.min(i, 24 - duration);
      return `${base}. Activate to select ${span(candidateStart, duration)}`;
    }
    return base;
  };

  const handleHotspotKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = Math.min(23, idx + 1);
    else if (e.key === "ArrowLeft") nextIdx = Math.max(0, idx - 1);
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = 23;

    if (nextIdx !== null) {
      e.preventDefault();
      setFocusHour(nextIdx);
      setHover(nextIdx);
      const container = e.currentTarget.parentElement;
      const btn = container?.children.item(nextIdx) as HTMLButtonElement | null;
      btn?.focus();
    }
  };

  return (
    <section className="plotCard" aria-label="24-hour electricity demand chart">
      <div className="row spread plotHead">
        <div>
          <h2>Electricity demand</h2>
          <p className="unit">Hourly average per trial home (kWh)</p>
        </div>
        <span className={`status ${actual ? "open" : ""}`}>
          {actual ? (
            <UiIcon name="check_circle" size={16} tone="emerald" />
          ) : (
            <UiIcon name="shield_check" size={16} tone="cyan" />
          )}
          {actual ? "Actuals revealed" : "Actuals hidden"}
        </span>
      </div>

      <div className="key row" aria-label="Chart legend">
        <span>
          <i className={`lineSwatch forecastSwatch ${actual ? "dashed" : ""}`} /> Forecast
        </span>
        {actual && (
          <span>
            <i className="lineSwatch real" /> Actual demand
          </span>
        )}
        {hasSelectedWindow && (
          <span>
            <i className="windowSwatch chosen" /> {selectedStart === suggestedStart && !actual ? "Suggested hours" : `Your hours · ${span(selectedStart!, duration)}`}
          </span>
        )}
        {showSuggestedOutline && (
          <span>
            <i className="windowSwatch suggested" /> Suggested hours
          </span>
        )}
      </div>

      <div className="gridPlot" onMouseLeave={() => setHover(null)}>
        {[0, 1, 2, 3, 4].map((t) => (
          <div key={t} className="rule" style={{ bottom: `${t * 25}%` }}>
            <span>{((t * top) / 4).toFixed(2)}</span>
          </div>
        ))}

        {showSuggestedOutline && (
          <div
            className="suggestedBand"
            style={{
              left: `${(suggestedStart * 100) / 24}%`,
              width: `${(duration * 100) / 24}%`
            }}
            aria-hidden="true"
          />
        )}

        {hasSelectedWindow && (
          <div
            className="selection"
            style={{
              left: `${(selectedStart! * 100) / 24}%`,
              width: `${(duration * 100) / 24}%`
            }}
            aria-hidden="true"
          />
        )}

        <svg viewBox="0 0 720 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="forecastAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--forecast-blue)" stopOpacity={actual ? "0.08" : "0.23"} />
              <stop offset="1" stopColor="var(--forecast-blue)" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <path d={`${forecastPath}L705 100H15Z`} fill="url(#forecastAreaGrad)" />
          <path
            d={forecastPath}
            vectorEffect="non-scaling-stroke"
            stroke="var(--forecast-blue)"
            strokeWidth={actual ? "2.4" : "3"}
            strokeDasharray={actual ? "6 5" : undefined}
            fill="none"
          />
          {actualPath && (
            <path
              d={actualPath}
              vectorEffect="non-scaling-stroke"
              stroke="var(--observed)"
              strokeWidth="3.2"
              fill="none"
            />
          )}
        </svg>

        {hours.map((i) => (
          <span key={i} className={`tick ${i % 6 === 0 || i === 23 ? "phoneTick" : ""} ${i % 4 === 0 || i === 23 ? "wideTick" : ""}`} style={{ left: xPct(i) }}>
            {time(i)}
          </span>
        ))}

        {/* Primary peak marker always anchored to forecast peak pre-reveal or actual peak post-reveal */}
        <div
          className={`peakPin ${actual ? "actualPin" : "forecastPin"}`}
          style={{
            left: xPct(primaryPeak),
            top: `${y(activeSeries[primaryPeak])}%`
          }}
          aria-hidden="true"
        />

        {/* Active hover / peak cursor */}
        <div
          className="cursor"
          style={{
            left: xPct(activeHour),
            top: `${y(highlightedValue)}%`
          }}
          aria-hidden="true"
        >
          <i />
        </div>

        <div
          className="bubble"
          style={{
            left: `clamp(62px, ${xPct(activeHour)}, calc(100% - 62px))`,
            top: `${y(highlightedValue)}%`
          }}
          aria-hidden="true"
        >
          <div className="bubbleTitle">
            {hover === null
              ? actual
                ? `Actual peak · ${time(activeHour)}`
                : `Peak · ${time(activeHour)}`
              : time(activeHour)}
          </div>
          {actual && <div className="bubbleActual">{actual[activeHour].toFixed(3)} kWh actual</div>}
          <div className="bubbleForecast">
            {forecast[activeHour].toFixed(3)} kWh {actual ? "forecast" : ""}
          </div>
        </div>

        <div className="hotspots" role="group" aria-label={interactive
          ? "Use Left and Right arrows to inspect hours and Enter to set your start time"
          : "Use Left and Right arrows to inspect hours"}>
          {hours.map((i) => (
            <button
              key={i}
              type="button"
              tabIndex={i === focusHour ? 0 : -1}
              aria-label={buildHourAriaLabel(i)}
              onFocus={() => {
                setFocusHour(i);
                setHover(i);
              }}
              onBlur={() => setHover(null)}
              onMouseEnter={() => setHover(i)}
              onKeyDown={(e) => handleHotspotKeyDown(e, i)}
              onClick={() => {
                setFocusHour(i);
                setHover(i);
                if (!actual && interactive && showWindow) {
                  onPickStart(Math.min(i, 24 - duration));
                }
              }}
            />
          ))}
        </div>
      </div>

      <div className="row chartFoot spread">
        <span className="row chartHint">
          <UiIcon name="target" size={16} tone="cyan" />
          {actual
            ? "Point or use arrow keys to explore."
            : showWindow && interactive
            ? "Select an hour to change the start."
            : "Point or use arrow keys to explore."}
        </span>
        <details className="hourlyDetails">
          <summary>Hourly data</summary>
          <div className="tableWrap">
            <table>
              <caption>Hourly electricity demand (kWh per participating home)</caption>
              <thead>
                <tr>
                  <th scope="col">Hour</th>
                  <th scope="col">Forecast (kWh)</th>
                  {actual && <th scope="col">Actual (kWh)</th>}
                </tr>
              </thead>
              <tbody>
                {hours.map((i) => {
                  const inSelected =
                    hasSelectedWindow && isPeakIncluded(selectedStart!, duration, i);
                  return (
                    <tr key={i} className={inSelected ? "inWindowRow" : undefined}>
                      <th scope="row">
                        {span(i, 1)}
                        {inSelected ? " (Selected)" : ""}
                      </th>
                      <td>{forecast[i].toFixed(3)}</td>
                      {actual && <td>{actual[i].toFixed(3)}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}
