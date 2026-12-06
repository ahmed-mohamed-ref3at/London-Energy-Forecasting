import { KeyboardEvent, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CoverageTab } from "../components/eda/CoverageTab";
import { DiagnosticsTab } from "../components/eda/DiagnosticsTab";
import { EDA_TABS, EdaTabId } from "../components/eda/edaConstants";
import { PatternsTab } from "../components/eda/PatternsTab";
import { TrendsTab } from "../components/eda/TrendsTab";
import { WeatherTab } from "../components/eda/WeatherTab";
import "../styles/eda.css";

function resolveActiveTab(searchParams: URLSearchParams): EdaTabId {
  const rawTab = searchParams.get("tab");
  if (rawTab && EDA_TABS.some((t) => t.id === rawTab)) {
    return rawTab as EdaTabId;
  }
  // Backward-compatible mapping for deep-links from OverviewPage (?view=profile&season=DJF, etc.)
  const legacyView = searchParams.get("view");
  if (legacyView === "days") return "trends";
  if (legacyView === "profile") return "patterns";
  if (legacyView === "weather" || legacyView === "assoc") return "weather";
  if (legacyView === "coverage") return "coverage";
  if (legacyView === "recurrence") return "diagnostics";
  return "trends";
}

export function AnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeTab = resolveActiveTab(searchParams);
  const period = searchParams.get("period") ?? "all";
  const season = searchParams.get("season") ?? "all";
  const dayType = searchParams.get("day_type") ?? "all";
  const timeBand = searchParams.get("time_band") ?? "all";
  const hourBin = searchParams.get("hour_bin") ?? "all";
  const field = searchParams.get("field") ?? "wx_temp_c";
  const adjustment = searchParams.get("adjustment") ?? "calendar_residual";
  const countBand = searchParams.get("count_band") ?? "all";

  const updateParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    next.delete("view"); // Normalize legacy param once user interacts
    next.set("tab", activeTab);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    setSearchParams(next, { replace: true });
  };

  const selectTab = (nextTab: EdaTabId) => {
    const next = new URLSearchParams();
    next.set("tab", nextTab);
    // Preserve compatible shared context when switching tabs
    if (["all", "train", "cv", "validation", "test"].includes(period)) {
      next.set("period", period);
    } else if (nextTab === "trends" || nextTab === "coverage") {
      next.set("period", period);
    } else {
      next.set("period", "all");
    }
    if (nextTab === "patterns" || nextTab === "diagnostics") {
      if (season !== "all") next.set("season", season);
      if (dayType !== "all") next.set("day_type", dayType);
    } else if (nextTab === "trends") {
      if (dayType !== "all") next.set("day_type", dayType);
    } else if (nextTab === "weather") {
      next.set("field", field);
      next.set("adjustment", adjustment);
      if (season !== "all") {
        next.set("season", season);
      } else if (dayType !== "all") {
        next.set("day_type", dayType);
      }
      if (timeBand !== "all") next.set("time_band", timeBand);
    } else if (nextTab === "coverage") {
      if (countBand !== "all") next.set("count_band", countBand);
    }
    setSearchParams(next, { replace: true });
  };

  const resetCurrentTabFilters = () => {
    const next = new URLSearchParams();
    next.set("tab", activeTab);
    setSearchParams(next, { replace: true });
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % EDA_TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + EDA_TABS.length) % EDA_TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = EDA_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = EDA_TABS[nextIdx];
      selectTab(targetTab.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="eda-root">
      {/* Research-Grade Header Banner */}
      <header className="eda-hero">
        <div className="eda-hero-top">
          <div>
            <div className="eda-hero-eyebrow">Track A Historical EDA &amp; Youssef Y4 Analytical Suite</div>
            <h1>Energy Analytics</h1>
            <p className="eda-hero-sub">
              Interactive scientific exploration of participating London smart-meter households (Nov 2011–Feb 2014).
              Every chart, quantile, and diagnostic traces directly to verified <span className="mono">ENRICH</span>{" "}
              and <span className="mono">Y4</span> records in{" "}
              <strong>kWh per complete home-hour</strong> (<span className="mono">avg_kwh_per_complete_home</span>).
            </p>
          </div>

          <div className="eda-meta-pills" aria-label="Dataset scope summary">
            <span className="eda-meta-pill eda-meta-pill-ok">19,864 grid hrs · 19,863 valid y</span>
            <span className="eda-meta-pill">827 complete 24h days</span>
            <span className="eda-meta-pill eda-meta-pill-warn">
              ERA5 weather: observational only · <Link to="/methods">Methods →</Link>
            </span>
          </div>
        </div>
      </header>

      {/* Accessible 5-Tab Navigation (Left/Right/Home/End keyboard navigation supported) */}
      <div className="eda-tablist" role="tablist" aria-label="Energy Analytics sections">
        {EDA_TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`eda-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`eda-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              className="eda-tab"
              onClick={() => selectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              <span className="eda-tab-top">
                <span className="eda-tab-index">{tab.indexLabel}</span>
                <span className="eda-tab-title">{tab.title}</span>
              </span>
              <span className="eda-tab-sub">{tab.subtitle}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Panel */}
      <div
        id={`eda-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`eda-tab-${activeTab}`}
      >
        {activeTab === "trends" && (
          <TrendsTab
            period={period}
            dayType={dayType}
            onUpdateParams={updateParams}
            onResetFilters={resetCurrentTabFilters}
          />
        )}

        {activeTab === "patterns" && (
          <PatternsTab
            period={period}
            season={season}
            dayType={dayType}
            onUpdateParams={updateParams}
            onResetFilters={resetCurrentTabFilters}
          />
        )}

        {activeTab === "weather" && (
          <WeatherTab
            period={period}
            season={season}
            dayType={dayType}
            timeBand={timeBand}
            hourBin={hourBin}
            field={field}
            adjustment={adjustment}
            onUpdateParams={updateParams}
            onResetFilters={resetCurrentTabFilters}
          />
        )}

        {activeTab === "coverage" && (
          <CoverageTab
            period={period}
            countBand={countBand}
            onUpdateParams={updateParams}
            onResetFilters={resetCurrentTabFilters}
          />
        )}

        {activeTab === "diagnostics" && (
          <DiagnosticsTab
            period={period}
            season={season}
            dayType={dayType}
            onUpdateParams={updateParams}
            onResetFilters={resetCurrentTabFilters}
          />
        )}
      </div>
    </div>
  );
}
