import { CSSProperties, FormEvent, Fragment, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiClientError, fetchEngineering, fetchFeatures } from "../api/client";
import { AnimatedCounter } from "../components/AnimatedCounter";
import { EnergyWaveOverlay } from "../components/EnergyWaveOverlay";
import {
  ARCHITECTURE_NODES,
  ArchitectureDiagram,
  ArchitectureNodeId
} from "../components/engineering/ArchitectureDiagram";
import {
  DataTransformationExplorer,
  FeatureLeakageVisual,
  GoldTargetBuilder,
  HashBucketingWidget,
  PipelineReliabilityFlow
} from "../components/engineering/StageInteractives";
import { EmptyState, ErrorBanner, LoadingPanel } from "../components/States";
import { UiIcon } from "../components/UiIcon";
import "../styles/engineering.css";
import { EngineeringData, FeaturesData } from "../types/api";
import { formatFixed, METHOD_LABELS } from "../utils/time";
import { HERO_BACKGROUNDS } from "../utils/uiAssets";

const VALID_NODES = new Set<ArchitectureNodeId>([
  "raw",
  "bronze",
  "silver",
  "excluded",
  "gold",
  "weather_enrich",
  "feature_serving"
]);

function sanitizeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

function formatAvailabilityLabel(status: string): string {
  if (status === "unavailable_private") return "Private upstream data";
  if (status === "verified_in_repo") return "Verified repository artifact";
  if (status === "documented_from_source_audit") return "Documented source audit";
  if (status === "available") return "Available at midnight";
  if (status === "selected") return "Selected";
  if (status === "blocked") return "Blocked";
  return status;
}

function availabilityBadgeClass(status: string): string {
  if (status === "verified_in_repo" || status === "available" || status === "selected") {
    return "badge badge-ok";
  }
  if (status === "unavailable_private" || status === "blocked") {
    return "badge badge-blocked";
  }
  return "badge badge-warn";
}

function parseInitialNode(rawStage: string | null): ArchitectureNodeId {
  if (rawStage && VALID_NODES.has(rawStage as ArchitectureNodeId)) {
    return rawStage as ArchitectureNodeId;
  }
  return "raw";
}

const CHALLENGES = [
  {
    id: "scale",
    title: "Processing at Scale",
    challenge: "Processing 167 million smart-meter readings under limited hardware resources.",
    solution: "PySpark, batched ingestion, partitioned workloads and efficient Parquet storage.",
    icon: <UiIcon name="gear" size={20} />
  },
  {
    id: "dedup",
    title: "Global Deduplication",
    challenge: "Auditing duplicate keys across 168 source files.",
    solution: "Household-based hash bucketing to group related records for global duplicate auditing.",
    icon: <UiIcon name="database" size={20} />
  },
  {
    id: "reliability",
    title: "Pipeline Reliability",
    challenge: "Interrupted long-running data processing.",
    solution: "Staging, read-back validation, checkpoints and resumable execution.",
    icon: <UiIcon name="shield_check" size={20} />
  },
  {
    id: "quality",
    title: "Data Quality & Integrity",
    challenge: "Duplicate, missing, invalid and negative consumption readings.",
    solution: "Explicit validation rules, deduplication, quarantine and row-count reconciliation.",
    icon: <UiIcon name="workflow" size={20} />
  }
] as const;

export function EngineeringPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));

  const urlStage = searchParams.get("stage");
  const urlTargetTs = searchParams.get("target_ts");

  const [selectedNode, setSelectedNode] = useState<ArchitectureNodeId>(() => {
    if (urlTargetTs && !urlStage) return "gold";
    return parseInitialNode(urlStage);
  });
  const [targetTsInput, setTargetTsInput] = useState<string>(urlTargetTs || "2013-02-04T19:00:00");
  const [activeTargetTs, setActiveTargetTs] = useState<string>(urlTargetTs || "2013-02-04T19:00:00");

  // Auto-open relevant deep-linked technical panels when linked from Forecast Lab or XAI
  const deepLinkedGold = Boolean(urlTargetTs);
  const deepLinkedFeatures = urlStage === "feature_serving";

  // Engineering API state
  const [engData, setEngData] = useState<EngineeringData | null>(null);
  const [engLoading, setEngLoading] = useState(true);
  const [engError, setEngError] = useState<ApiClientError | null>(null);
  const [engRetry, setEngRetry] = useState(0);

  // Feature dictionary API state
  const [featGroup, setFeatGroup] = useState<string>("");
  const [featStage, setFeatStage] = useState<string>("");
  const [featSearch, setFeatSearch] = useState<string>("");
  const [featData, setFeatData] = useState<FeaturesData | null>(null);
  const [featLoading, setFeatLoading] = useState(true);
  const [featError, setFeatError] = useState<ApiClientError | null>(null);
  const [featRetry, setFeatRetry] = useState(0);
  const [expandedFeature, setExpandedFeature] = useState<string | null>(null);

  // Sync stage/timestamp if URL query changes externally
  useEffect(() => {
    const nextStage = searchParams.get("stage");
    const nextTs = searchParams.get("target_ts");
    if (nextStage && VALID_NODES.has(nextStage as ArchitectureNodeId)) {
      setSelectedNode(nextStage as ArchitectureNodeId);
    } else if (nextTs) {
      setSelectedNode("gold");
    }
    if (nextTs) {
      setTargetTsInput(nextTs);
      setActiveTargetTs(nextTs);
    }
  }, [searchParams]);

  // Fetch engineering metadata & documented hourly aggregate
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setEngLoading(true);
    setEngError(null);

    fetchEngineering(
      {
        target_ts: activeTargetTs.trim() || undefined
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setEngData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setEngError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setEngLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTargetTs, engRetry]);

  // Fetch complete 18-feature dictionary
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setFeatLoading(true);
    setFeatError(null);

    fetchFeatures(
      {
        group: featGroup || undefined,
        stage: featStage || undefined,
        limit: 50
      },
      controller.signal
    )
      .then((env) => {
        if (!cancelled) setFeatData(env.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setFeatData(null);
        setFeatError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setFeatLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [featGroup, featStage, featRetry]);

  const activeSpec = ARCHITECTURE_NODES[selectedNode];

  const apiStageRecord = useMemo(() => {
    if (!engData?.stages.length) return null;
    const lookupKey = activeSpec.canonicalStage ?? "silver";
    return engData.stages.find((s) => s.stage === lookupKey) ?? null;
  }, [engData, activeSpec.canonicalStage]);

  const filteredFeatures = useMemo(() => {
    if (!featData) return [];
    const q = featSearch.trim().toLowerCase();
    if (!q) return featData.rows;
    return featData.rows.filter(
      (f) =>
        f.feature.toLowerCase().includes(q) ||
        f.group.toLowerCase().includes(q) ||
        f.formula.toLowerCase().includes(q)
    );
  }, [featData, featSearch]);

  const syncUrl = (nodeVal: ArchitectureNodeId, tsVal?: string) => {
    const p = new URLSearchParams();
    p.set("stage", nodeVal);
    if (tsVal) p.set("target_ts", tsVal);
    else if (urlTargetTs && nodeVal === "gold") p.set("target_ts", urlTargetTs);
    if (returnTo) p.set("returnTo", returnTo);
    setSearchParams(p, { replace: true });
  };

  const handleSelectNode = (nodeId: ArchitectureNodeId) => {
    setSelectedNode(nodeId);
    syncUrl(nodeId);
  };

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = targetTsInput.trim();
    setActiveTargetTs(cleaned);
    setSelectedNode("gold");
    syncUrl("gold", cleaned);
  };

  const applyPresetTs = (ts: string) => {
    setTargetTsInput(ts);
    setActiveTargetTs(ts);
    setSelectedNode("gold");
    syncUrl("gold", ts);
  };

  const initialExplorerLayer =
    selectedNode === "raw" || selectedNode === "bronze" || selectedNode === "silver" || selectedNode === "gold"
      ? selectedNode
      : selectedNode === "excluded"
        ? "silver"
        : "raw";

  return (
    <div className="eng-page">
      {returnTo && (
        <div className="eng-return-bar">
          <Link to={returnTo} className="btn btn-sm">
            ← Return to Forecast Lab
          </Link>
        </div>
      )}

      {/* ================================================================= */}
      {/* 1. CINEMATIC ENGINEERING HERO (Cartographic Meridian Plate Asset) */}
      {/* ================================================================= */}
      <section className="eng-hero" aria-labelledby="eng-hero-title">
        <img
          src={HERO_BACKGROUNDS.engineering}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          className="eng-hero-img"
        />
        <div className="eng-hero-scrim" aria-hidden="true" />
        <EnergyWaveOverlay />
        <div className="eng-hero-top">
          <div>
            <div className="eng-eyebrow">DATA ENGINEERING AT SCALE</div>
            <h1 id="eng-hero-title" className="eng-hero-title">
              Data <em style={{ fontStyle: "italic", color: "var(--accent-gold)" }}>Engineering</em>
            </h1>
            <p className="eng-hero-subtitle">167.9M Smart-Meter Readings. Engineered for Prediction.</p>
            <p className="eng-hero-desc">
              A reproducible PySpark and Parquet pipeline built for scale, integrity, and leakage-safe historical
              forecasting.
            </p>
          </div>

          <div className="eng-tech-stack" aria-label="Pipeline technology stack">
            {["Python", "PySpark", "Apache Parquet", "Pandas", "NumPy", "PyArrow"].map((tech) => (
              <span key={tech} className="eng-tech-pill">
                {tech}
              </span>
            ))}
          </div>
        </div>

        <div className="eng-hero-metrics" aria-label="Key pipeline scale metrics">
          <div className="eng-hero-metric" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <UiIcon name="database" size={24} tone="gold" />
            <div>
              <div className="eng-hero-metric-val">
                <AnimatedCounter value={167932474} />
              </div>
              <div className="eng-hero-metric-label">Audited raw readings</div>
            </div>
          </div>
          <div className="eng-hero-metric" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <UiIcon name="layers" size={24} tone="cyan" />
            <div>
              <div className="eng-hero-metric-val">
                <AnimatedCounter value={168} />
              </div>
              <div className="eng-hero-metric-label">Source files</div>
            </div>
          </div>
          <div className="eng-hero-metric" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <UiIcon name="users" size={24} tone="emerald" />
            <div>
              <div className="eng-hero-metric-val">
                <AnimatedCounter value={5561} />
              </div>
              <div className="eng-hero-metric-label">Participating households</div>
            </div>
          </div>
          <div className="eng-hero-metric" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <UiIcon name="shield_check" size={24} tone="emerald" />
            <div>
              <div className="eng-hero-metric-val">
                <AnimatedCounter value={99.928} decimals={3} suffix="%" />
              </div>
              <div className="eng-hero-metric-label">Valid readings retained</div>
            </div>
          </div>
        </div>
      </section>

      {engError && <ErrorBanner error={engError} onRetry={() => setEngRetry((n) => n + 1)} />}

      {/* ================================================================= */}
      {/* 2. INTERACTIVE DATA ARCHITECTURE + STAGE INSPECTOR                */}
      {/* ================================================================= */}
      <section aria-labelledby="eng-arch-heading">
        <div className="eng-section-head">
          <div>
            <h2 id="eng-arch-heading">Interactive Data Architecture</h2>
            <p className="eng-section-sub">
              Explore how raw smart-meter readings become trustworthy forecasting data.
            </p>
          </div>
        </div>

        <div className="eng-arch-workspace">
          {/* Left: Clean Interactive Architecture Diagram */}
          <ArchitectureDiagram selectedId={selectedNode} onSelect={handleSelectNode} />

          {/* Right: Live Stage Inspector */}
          <aside
            className="eng-inspector"
            aria-label="Selected stage inspector"
            style={
              {
                "--node-color": activeSpec.color,
                "--node-ink": activeSpec.inkColor
              } as CSSProperties
            }
          >
            <div className="eng-inspector-top">
              <div>
                <div className="eng-inspector-kicker">{activeSpec.shortTag}</div>
                <h3 className="eng-inspector-title">{activeSpec.title}</h3>
              </div>
              {apiStageRecord && (
                <span className={availabilityBadgeClass(apiStageRecord.availability)}>
                  {formatAvailabilityLabel(apiStageRecord.availability)}
                </span>
              )}
            </div>

            <div className="eng-inspector-metric-bar">
              <span className="eng-inspector-big-num">{activeSpec.keyResult}</span>
              <span className="eng-inspector-metric-note">{activeSpec.keyResultNote}</span>
            </div>

            <p className="eng-inspector-summary">{activeSpec.summary}</p>

            <div>
              <strong style={{ fontSize: "0.82rem", color: "var(--accent-gold)" }}>Key Engineering Transformations</strong>
              <ul className="eng-bullets" style={{ marginTop: "0.35rem" }}>
                {activeSpec.transformations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="eng-tech-row" aria-label="Stage technologies">
              {activeSpec.technologies.map((tech) => (
                <span key={tech} className="eng-tech-chip">
                  {tech}
                </span>
              ))}
            </div>

            {/* Stage-specific compact inline visualizers */}
            {selectedNode === "bronze" && <PipelineReliabilityFlow />}
            {selectedNode === "silver" && <HashBucketingWidget />}
            {selectedNode === "feature_serving" && <FeatureLeakageVisual />}

            {/* Unified Data Transformation Explorer (expandable inside Raw / Bronze / Silver / Excluded / Gold) */}
            {(selectedNode === "raw" ||
              selectedNode === "bronze" ||
              selectedNode === "silver" ||
              selectedNode === "excluded" ||
              selectedNode === "gold") && (
              <details className="eng-details" key={`explorer-${selectedNode}`}>
                <summary>
                  <span>Data Transformation Explorer (Raw → Bronze → Silver → Gold)</span>
                  <span className="eng-details-chevron">Illustrative walkthrough</span>
                </summary>
                <div className="eng-details-body">
                  <DataTransformationExplorer initialLayer={initialExplorerLayer} />
                </div>
              </details>
            )}

            {/* Gold-specific compact interactive builder + Real Hourly Aggregate Inspector */}
            {selectedNode === "gold" && (
              <>
                <details className="eng-details">
                  <summary>
                    <span>Gold Target Builder (Complete-Home Rule)</span>
                    <span className="eng-details-chevron">Interactive rule</span>
                  </summary>
                  <div className="eng-details-body">
                    <GoldTargetBuilder />
                  </div>
                </details>

                <details className="eng-details" open={deepLinkedGold}>
                  <summary>
                    <span>Real Hourly Aggregate Inspector (Live Release BASE/ENRICH)</span>
                    <span className="eng-details-chevron">Verified data</span>
                  </summary>
                  <div className="eng-details-body">
                    <p className="field-hint" style={{ margin: 0 }}>
                      Query any verified hourly aggregate (2011-11-23T09:00:00 to 2014-02-28T00:00:00). Individual
                      household telemetry is not stored in this repository.
                    </p>

                    <form onSubmit={handleLookupSubmit} className="cta-row" style={{ marginTop: 0, gap: "0.45rem" }}>
                      <label className="sr-only" htmlFor="target-ts-input">
                        Recorded timestamp (YYYY-MM-DDTHH:MM:SS)
                      </label>
                      <input
                        id="target-ts-input"
                        type="text"
                        className="text-input mono"
                        value={targetTsInput}
                        onChange={(e) => setTargetTsInput(e.target.value)}
                        placeholder="2013-02-04T19:00:00"
                        style={{ maxWidth: "220px", minHeight: "36px" }}
                      />
                      <button type="submit" className="btn btn-primary btn-sm">
                        Look up hour
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => applyPresetTs("2013-02-04T19:00:00")}
                      >
                        Ref: 2013-02-04 19:00
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => applyPresetTs("2013-02-01T00:00:00")}
                      >
                        2013-02-01 00:00
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => applyPresetTs("2014-02-28T00:00:00")}
                      >
                        Terminal Null: 2014-02-28 00:00
                      </button>
                    </form>

                    {engLoading && !engData && <LoadingPanel label="Loading verified hourly aggregate…" />}

                    {engData?.documented_aggregate && (
                      <div className="eng-widget" style={{ background: "var(--bg-inset)" }}>
                        <div className="eng-widget-head">
                          <strong className="mono" style={{ fontSize: "0.84rem" }}>
                            {engData.documented_aggregate.hour_start} ({engData.documented_aggregate.day_name},{" "}
                            {engData.documented_aggregate.season})
                          </strong>
                          {engData.documented_aggregate.avg_kwh_per_complete_home === null ? (
                            <span className="badge badge-warn">Null Label (0 complete homes)</span>
                          ) : (
                            <span className="badge badge-ok">
                              y = {formatFixed(engData.documented_aggregate.avg_kwh_per_complete_home, 6)} kWh/home-hr
                            </span>
                          )}
                        </div>
                        <dl className="kv-list" style={{ marginTop: 0 }}>
                          <dt>Target (y)</dt>
                          <dd className="mono">
                            {engData.documented_aggregate.avg_kwh_per_complete_home !== null
                              ? `${formatFixed(engData.documented_aggregate.avg_kwh_per_complete_home, 6)} kWh/home-hr`
                              : "null"}
                          </dd>
                          <dt>Complete / Reporting</dt>
                          <dd className="mono">
                            {engData.documented_aggregate.homes_complete.toLocaleString()} /{" "}
                            {engData.documented_aggregate.homes_reporting.toLocaleString()} (
                            {formatFixed(engData.documented_aggregate.coverage_pct_in_span, 2)}% coverage)
                          </dd>
                          <dt>Complete-Home Energy</dt>
                          <dd className="mono">
                            {formatFixed(engData.documented_aggregate.energy_kwh_complete_homes, 2)} kWh (observed:{" "}
                            {formatFixed(engData.documented_aggregate.energy_kwh_observed, 2)} kWh)
                          </dd>
                          <dt>Descriptive Weather</dt>
                          <dd className="mono">
                            {engData.documented_aggregate.wx_temp_c !== null
                              ? `${formatFixed(engData.documented_aggregate.wx_temp_c, 1)}°C`
                              : "—"}{" "}
                            · {engData.documented_aggregate.wx_match_status} ·{" "}
                            {engData.documented_aggregate.clock_status}
                          </dd>
                        </dl>
                        <p className="field-hint" style={{ margin: 0 }}>
                          {engData.documented_aggregate.aggregate_note}
                        </p>
                      </div>
                    )}
                  </div>
                </details>
              </>
            )}

            {/* Feature Dictionary & 5-Fold Screening (expandable inside Modeling Features; auto-open on stage=feature_serving) */}
            {selectedNode === "feature_serving" && (
              <details className="eng-details" open={deepLinkedFeatures}>
                <summary>
                  <span>Feature Dictionary &amp; 5-Fold Screening (18 Candidates)</span>
                  <span className="eng-details-chevron">Filter &amp; inspect</span>
                </summary>
                <div className="eng-details-body">
                  {featError && <ErrorBanner error={featError} onRetry={() => setFeatRetry((n) => n + 1)} />}
                  {featLoading && <LoadingPanel label="Loading feature dictionary…" />}

                  {!featLoading && featData && (
                    <>
                      {/* 607-origin group availability summary */}
                      <div className="chip-row">
                        {featData.group_availability_summary.map((grp) => (
                          <span key={grp.feature_group} className={availabilityBadgeClass(grp.status)}>
                            {grp.feature_group}: {grp.known_at_issue_count}/{grp.total_origins} (
                            {formatAvailabilityLabel(grp.status)})
                          </span>
                        ))}
                      </div>

                      <div className="control-grid">
                        <label className="control-field">
                          <span>Group</span>
                          <select
                            aria-label="Filter features by group"
                            value={featGroup}
                            onChange={(e) => setFeatGroup(e.target.value)}
                          >
                            <option value="">All groups (18)</option>
                            {featData.group_availability_summary.map((g) => (
                              <option key={g.feature_group} value={g.feature_group}>
                                {g.feature_group} ({g.status})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="control-field">
                          <span>Disposition</span>
                          <select
                            aria-label="Filter features by disposition stage"
                            value={featStage}
                            onChange={(e) => setFeatStage(e.target.value)}
                          >
                            <option value="">All (15 selected + 3 blocked)</option>
                            <option value="selected">Selected (15)</option>
                            <option value="blocked">Blocked (3 weather)</option>
                          </select>
                        </label>

                        <label className="control-field">
                          <span>Search</span>
                          <input
                            type="text"
                            className="text-input"
                            value={featSearch}
                            onChange={(e) => setFeatSearch(e.target.value)}
                            placeholder="lag_168, wx_temp…"
                          />
                        </label>
                      </div>

                      {filteredFeatures.length === 0 ? (
                        <EmptyState
                          title="No Features Match Current Filter"
                          reason="Clear search text or reset group and stage filters."
                          resetLabel="Reset Feature Filters"
                          onReset={() => {
                            setFeatGroup("");
                            setFeatStage("");
                            setFeatSearch("");
                          }}
                        />
                      ) : (
                        <div className="table-wrap">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Feature</th>
                                <th>Group</th>
                                <th>Stage</th>
                                <th>Formula</th>
                                <th>Unit</th>
                                <th>Finalists</th>
                                <th>Screening</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredFeatures.map((f) => {
                                const isExpanded = expandedFeature === f.feature;
                                return (
                                  <Fragment key={f.feature}>
                                    <tr>
                                      <td className="mono">
                                        <strong>{f.feature}</strong>
                                      </td>
                                      <td className="mono">{f.group}</td>
                                      <td>
                                        <span className={availabilityBadgeClass(f.stage)}>
                                          {formatAvailabilityLabel(f.stage)}
                                        </span>
                                      </td>
                                      <td className="mono" style={{ whiteSpace: "normal", minWidth: "170px" }}>
                                        {f.formula}
                                      </td>
                                      <td>{f.unit}</td>
                                      <td>
                                        {f.used_in_finalists.length > 0 ? (
                                          <div className="chip-row">
                                            {f.used_in_finalists.map((m) => (
                                              <span key={m} className="badge">
                                                {METHOD_LABELS[m]}
                                              </span>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="field-hint">None</span>
                                        )}
                                      </td>
                                      <td>
                                        <button
                                          type="button"
                                          className="btn btn-sm"
                                          aria-expanded={isExpanded}
                                          onClick={() => setExpandedFeature(isExpanded ? null : f.feature)}
                                        >
                                          {isExpanded ? "Hide" : "Inspect"}
                                        </button>
                                      </td>
                                    </tr>
                                    {isExpanded && (
                                      <tr>
                                        <td colSpan={7} style={{ whiteSpace: "normal", background: "var(--bg-surface-1)" }}>
                                          <div style={{ padding: "0.35rem 0.2rem", fontSize: "0.82rem" }}>
                                            <p style={{ margin: "0 0 0.35rem" }}>
                                              <strong>Latest allowed:</strong>{" "}
                                              <span className="mono">{f.latest_allowed}</span> ·{" "}
                                              <strong>Missing rule:</strong> {f.missing_rule} ·{" "}
                                              <strong>Evidence:</strong> {f.availability.sample_evidence}
                                            </p>
                                            {f.screening_by_fold.length > 0 && (
                                              <div className="chip-row" style={{ marginTop: "0.35rem" }}>
                                                {f.screening_by_fold.map((sf) => (
                                                  <span key={sf.fold_id} className="badge">
                                                    {sf.fold_id}: {sf.proposed_action} (n_fit=
                                                    {sf.n_fit.toLocaleString()}, missing={sf.missing_n}
                                                    {sf.redundant_with ? `, redundant=${sf.redundant_with}` : ""})
                                                  </span>
                                                ))}
                                              </div>
                                            )}
                                            {f.model_dispositions.length > 0 && (
                                              <ul style={{ margin: "0.35rem 0 0", paddingLeft: "1.1rem" }}>
                                                {f.model_dispositions.map((md, idx) => (
                                                  <li key={`${md.method_id}-${md.config_id}-${idx}`}>
                                                    <span className="mono">
                                                      {md.method_id} ({md.config_id})
                                                    </span>{" "}
                                                    — {md.stage}: {md.reason}
                                                  </li>
                                                ))}
                                              </ul>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </details>
            )}

            {/* Expandable Technical Details (Live API Provenance, Grain, Quarantine & Private Disclosures) */}
            <details className="eng-details">
              <summary>
                <span>Expandable Technical Details</span>
                <span className="eng-details-chevron">Grain, rules &amp; provenance</span>
              </summary>
              <div className="eng-details-body">
                {engLoading && !engData && <LoadingPanel label="Loading technical specifications…" />}

                {apiStageRecord && (
                  <>
                    <dl className="kv-list" style={{ marginTop: 0 }}>
                      <dt>Data grain</dt>
                      <dd>{apiStageRecord.grain}</dd>
                      <dt>Inputs</dt>
                      <dd className="mono">{apiStageRecord.inputs.join(" · ")}</dd>
                      <dt>Outputs</dt>
                      <dd className="mono">{apiStageRecord.outputs.join(" · ")}</dd>
                      {apiStageRecord.scripts && apiStageRecord.scripts.length > 0 && (
                        <>
                          <dt>Scripts</dt>
                          <dd className="mono">{apiStageRecord.scripts.join(" · ")}</dd>
                        </>
                      )}
                      <dt>Evidence</dt>
                      <dd className="mono">{apiStageRecord.evidence.join(" · ")}</dd>
                      <dt>Availability</dt>
                      <dd>
                        <span className={availabilityBadgeClass(apiStageRecord.availability)}>
                          {formatAvailabilityLabel(apiStageRecord.availability)}
                        </span>
                      </dd>
                    </dl>

                    {apiStageRecord.rules.length > 0 && (
                      <div>
                        <strong style={{ fontSize: "0.8rem" }}>Transformation &amp; Governance Rules</strong>
                        <ul className="eng-bullets" style={{ marginTop: "0.25rem", fontSize: "0.8rem" }}>
                          {apiStageRecord.rules.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {apiStageRecord.documented_counts &&
                      Object.keys(apiStageRecord.documented_counts).length > 0 && (
                        <div className="chip-row">
                          {Object.entries(apiStageRecord.documented_counts).map(([k, v]) => (
                            <span key={k} className="badge">
                              {k}:{" "}
                              <span className="mono">
                                {typeof v === "number" ? v.toLocaleString() : String(v ?? "null")}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                  </>
                )}

                {/* Quarantine rules & overlap warning on Silver and Excluded branch */}
                {engData && (selectedNode === "silver" || selectedNode === "excluded") && (
                  <>
                    <div className="notice notice-warn" role="note" style={{ marginBottom: 0 }}>
                      <strong>Non-Disjoint Flag Overlap Warning:</strong> {engData.quarantine_overlap_note}
                    </div>
                    <div className="table-wrap">
                      <table className="eng-mini-table">
                        <thead>
                          <tr>
                            <th>Code</th>
                            <th>Flag Column</th>
                            <th>Rule</th>
                          </tr>
                        </thead>
                        <tbody>
                          {engData.silver_quarantine_reasons.map((qr) => (
                            <tr key={qr.code}>
                              <td className="mono">{qr.code}</td>
                              <td className="mono">{qr.flag_column}</td>
                              <td>{qr.description}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {/* Documented quality counts & Private upstream disclosures */}
                {engData && (selectedNode === "raw" || selectedNode === "bronze" || selectedNode === "excluded") && (
                  <>
                    <div>
                      <strong style={{ fontSize: "0.8rem" }}>Documented Pipeline Counts</strong>
                      <div className="table-wrap" style={{ marginTop: "0.35rem" }}>
                        <table className="eng-mini-table">
                          <thead>
                            <tr>
                              <th>Metric</th>
                              <th>Value</th>
                              <th>Source Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {engData.quality.map((q) => (
                              <tr key={q.id}>
                                <td>{q.label}</td>
                                <td className="mono">
                                  {typeof q.value === "number" ? q.value.toLocaleString() : String(q.value ?? "—")}
                                </td>
                                <td>
                                  <span className={availabilityBadgeClass(q.availability)}>
                                    {formatAvailabilityLabel(q.availability)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <strong style={{ fontSize: "0.8rem" }}>Private Upstream Source Disclosures</strong>
                      <div className="table-wrap" style={{ marginTop: "0.35rem" }}>
                        <table className="eng-mini-table">
                          <thead>
                            <tr>
                              <th>Artifact</th>
                              <th>Status</th>
                              <th>Disclosure</th>
                            </tr>
                          </thead>
                          <tbody>
                            {engData.unavailable_private_evidence.map((item) => (
                              <tr key={item.id}>
                                <td className="mono">{item.path}</td>
                                <td>
                                  <span className="badge badge-blocked">
                                    {formatAvailabilityLabel(item.status)}
                                  </span>
                                </td>
                                <td>{item.reason}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </details>
          </aside>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. ENGINEERING CHALLENGES & SOLUTIONS                             */}
      {/* ================================================================= */}
      <section aria-labelledby="eng-challenges-heading">
        <div className="eng-section-head">
          <div>
            <h2 id="eng-challenges-heading">Engineering Challenges &amp; Solutions</h2>
            <p className="eng-section-sub">
              Documented historical pipeline engineering techniques behind the published A4.final dataset.
            </p>
          </div>
        </div>

        <div className="eng-challenges-grid">
          {CHALLENGES.map((item) => (
            <article key={item.id} className="eng-challenge-card">
              <div className="eng-challenge-top">
                <span className="eng-challenge-icon">{item.icon}</span>
                <h3 className="eng-challenge-title">{item.title}</h3>
              </div>
              <div className="eng-challenge-dl">
                <p className="eng-challenge-item">
                  <span className="eng-challenge-label">Challenge:</span> {item.challenge}
                </p>
                <p className="eng-challenge-item">
                  <span className="eng-challenge-label">Solution:</span> {item.solution}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. FINAL SECTION — ENGINEERED FOR PREDICTION                      */}
      {/* ================================================================= */}
      <section className="eng-closing" aria-labelledby="eng-closing-heading">
        <div>
          <h2 id="eng-closing-heading" className="eng-closing-title">
            Engineered for Prediction.
          </h2>
          <p className="eng-closing-desc">
            Validated transformations, reliable forecasting targets and leakage-aware predictive inputs.
          </p>
          <div className="eng-closing-metrics">
            <span className="eng-closing-pill">
              <strong>19,863</strong> valid hourly targets
            </span>
            <span className="eng-closing-pill">
              <strong>15</strong> selected candidate features
            </span>
            <span className="eng-closing-pill">
              <strong>392</strong> eligible forecast origins
            </span>
          </div>
        </div>

        <Link to="/forecast" className="btn btn-primary">
          Explore Forecast Lab →
        </Link>
      </section>
    </div>
  );
}
