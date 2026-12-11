import { CSSProperties } from "react";

export type ArchitectureNodeId =
  | "raw"
  | "bronze"
  | "silver"
  | "excluded"
  | "gold"
  | "weather_enrich"
  | "feature_serving";

export interface ArchitectureNodeSpec {
  id: ArchitectureNodeId;
  canonicalStage: string | null;
  title: string;
  shortTag: string;
  keyResult: string;
  keyResultNote: string;
  subline: string;
  summary: string;
  transformations: string[];
  technologies: string[];
  color: string;
  inkColor: string;
  bgTint: string;
}

export const ARCHITECTURE_NODES: Record<ArchitectureNodeId, ArchitectureNodeSpec> = {
  raw: {
    id: "raw",
    canonicalStage: "raw",
    title: "Raw Data",
    shortTag: "Stage 1",
    keyResult: "167,932,474 readings",
    keyResultNote: "168 source CSV files · half-hourly meter grain",
    subline: "168 source CSV files · schema & anomaly audit",
    summary:
      "Unmodified smart-meter CSV blocks inventoried and audited for schema conformity, missing values, duplicates, and household coverage before ingestion.",
    transformations: [
      "Complete 168-file source inventory across London smart-meter blocks",
      "Batched raw data auditing of 167,932,474 half-hourly readings",
      "Schema consistency and anomaly inspection prior to type casting",
      "Immutable source boundary preserving original values"
    ],
    technologies: ["Python", "Pandas", "CSV Audit"],
    color: "#94A9C2",
    inkColor: "#D5E0EC",
    bgTint: "#152338"
  },
  bronze: {
    id: "bronze",
    canonicalStage: "bronze",
    title: "Bronze Parquet",
    shortTag: "Stage 2",
    keyResult: "167,932,474 retained readings",
    keyResultNote: "100% raw row preservation · typed columnar Parquet",
    subline: "PySpark typed ingestion · quality flags & checkpoints",
    summary:
      "Typed columnar Parquet layer retaining every raw reading while attaching explicit quality flags through staged, checkpoint-backed PySpark ingestion.",
    transformations: [
      "PySpark typed ingestion into compressed Apache Parquet",
      "Full original value preservation (zero destructive drops in Bronze)",
      "Explicit quality-flag tagging for downstream validation",
      "Staging, read-back validation, and checkpoint-based processing"
    ],
    technologies: ["PySpark", "Apache Parquet", "PyArrow"],
    color: "#D69C6C",
    inkColor: "#F4D3B6",
    bgTint: "#1C2434"
  },
  silver: {
    id: "silver",
    canonicalStage: "silver",
    title: "Silver Valid",
    shortTag: "Stage 3",
    keyResult: "167,811,461 valid readings",
    keyResultNote: "99.928% retained across 5,561 participating households",
    subline: "Hash-partitioned dedup · validated & reconciled",
    summary:
      "Validated, deduplicated household-level half-hourly dataset audited globally across all 168 source blocks via household hash partitioning and reconciled row counts.",
    transformations: [
      "Global duplicate-key auditing across 168 source files",
      "Household-based hash partitioning for scalable key grouping",
      "Strict data quality validation (null, parse, and sign checks)",
      "Exact row-count reconciliation against Bronze totals"
    ],
    technologies: ["PySpark", "Apache Parquet", "Hash Partitioning"],
    color: "#79C9F2",
    inkColor: "#D6F0FD",
    bgTint: "#13263E"
  },
  excluded: {
    id: "excluded",
    canonicalStage: null,
    title: "Excluded Records",
    shortTag: "Audit Branch",
    keyResult: "121,013 excluded readings",
    keyResultNote: "Derived Raw − Silver difference (not a disjoint quarantine flag total)",
    subline: "115,453 exact duplicates · missing, invalid & negative",
    summary:
      "Audit branch capturing readings removed during validation and deduplication before Silver output. The 121,013 figure is the derived Raw–Silver difference, distinct from overlapping per-rule anomaly flags.",
    transformations: [
      "115,453 exact intra-file duplicates removed (0 conflicting keys)",
      "Missing (NULL) and unparseable consumption readings quarantined",
      "Negative consumption values flagged and excluded from valid Silver",
      "Non-disjoint quarantine flags tracked separately from net Raw–Silver delta"
    ],
    technologies: ["PySpark", "Quarantine Rules", "Reconciliation"],
    color: "#EB8580",
    inkColor: "#FFD1CE",
    bgTint: "#251B2B"
  },
  gold: {
    id: "gold",
    canonicalStage: "gold",
    title: "Gold Canonical Panel",
    shortTag: "Stage 4",
    keyResult: "19,864 hourly rows · 19,863 valid targets",
    keyResultNote: "1 preserved terminal null (2014-02-28T00:00:00) · contiguous grid",
    subline: "Complete-home aggregation · contiguous time grid",
    summary:
      "Canonical hourly panel series constructed strictly from complete participating households (both half-hourly readings valid), enforcing a contiguous hourly grid without synthetic imputation.",
    transformations: [
      "Complete-home aggregation: energy_kwh_complete_homes / homes_complete",
      "Contiguous 19,864-hour time grid across Nov 2011–Feb 2014",
      "19,863 valid hourly targets with 1 terminal null preserved honestly",
      "Temporal integrity locked on recorded meter clock (assumed_gmt)"
    ],
    technologies: ["Python", "Pandas", "Apache Parquet", "PyArrow"],
    color: "#EDBE70",
    inkColor: "#FAF0DC",
    bgTint: "#1E2634"
  },
  weather_enrich: {
    id: "weather_enrich",
    canonicalStage: "weather_enrich",
    title: "Weather Enrichment",
    shortTag: "Stage 5 · Analytics Only",
    keyResult: "BASE 19,864×18 → ENRICH 19,864×26",
    keyResultNote: "Historical analytics only · blocked as predictive input",
    subline: "Historical Analytics · ERA5 alignment (not predictive)",
    summary:
      "Historical analytical branch joining Open-Meteo ERA5 weather columns to the canonical hourly grid while preserving exact row count. Retrospective weather is strictly blocked from predictive models.",
    transformations: [
      "BASE (19,864 × 18) enriched to ENRICH (19,864 × 26) with 0 row loss",
      "Timestamp alignment across instantaneous fields and hourly precipitation",
      "Preserved contiguous hourly row count and clock-status provenance",
      "Blocked from predictive training due to unverified issue-time availability"
    ],
    technologies: ["Python", "Pandas", "Open-Meteo ERA5", "Parquet"],
    color: "#B6A0E1",
    inkColor: "#ECE4FA",
    bgTint: "#1D213B"
  },
  feature_serving: {
    id: "feature_serving",
    canonicalStage: "feature_serving",
    title: "Modeling Features",
    shortTag: "Stage 6 · Predictive",
    keyResult: "15 selected · 3 blocked (18 candidates)",
    keyResultNote: "607/607 issue-time verified origins · zero weather leakage",
    subline: "Predictive Inputs · issue-time leakage checks",
    summary:
      "Leakage-aware feature pipeline screening 18 candidate features across 607 midnight origins and 5 CV folds, retaining 15 issue-time-verified predictors and blocking 3 retrospective weather fields.",
    transformations: [
      "18 candidate features audited at midnight issue cutoff across 607 origins",
      "15 selected calendar, hour-interaction, lag, and rolling consumption inputs",
      "3 retrospective weather features blocked (0/607 verified as-issued)",
      "5-fold CV screening before model training and frozen selection"
    ],
    technologies: ["Python", "Pandas", "NumPy", "PyArrow"],
    color: "#64D8AD",
    inkColor: "#C8F5E4",
    bgTint: "#122933"
  }
};

interface ArchitectureDiagramProps {
  selectedId: ArchitectureNodeId;
  onSelect: (id: ArchitectureNodeId) => void;
}

function NodeButton({
  spec,
  selected,
  onSelect
}: {
  spec: ArchitectureNodeSpec;
  selected: boolean;
  onSelect: (id: ArchitectureNodeId) => void;
}) {
  return (
    <button
      type="button"
      className="eng-node"
      aria-pressed={selected}
      style={
        {
          "--node-color": spec.color,
          "--node-ink": spec.inkColor,
          "--node-bg": spec.bgTint
        } as CSSProperties
      }
      onClick={() => onSelect(spec.id)}
    >
      <div className="eng-node-head">
        <span className="eng-node-title">{spec.title}</span>
        <span className="eng-node-tag">{spec.shortTag}</span>
      </div>
      <div className="eng-node-metric">{spec.keyResult}</div>
      <div className="eng-node-sub">{spec.subline}</div>
    </button>
  );
}

function DownConnector({ label }: { label: string }) {
  return (
    <div className="eng-edge-vertical" aria-hidden="true">
      <svg className="eng-edge-svg" viewBox="0 0 100 28" preserveAspectRatio="none">
        <line x1="50" y1="0" x2="50" y2="21" stroke="#7D93AE" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <polygon points="46,19 54,19 50,27" fill="#7D93AE" />
      </svg>
      <span className="eng-edge-label" style={{ marginTop: "-22px", marginBottom: "6px" }}>
        {label}
      </span>
    </div>
  );
}

function SplitConnector({ label, leftStroke = "#7D93AE", rightStroke = "#7D93AE" }: { label?: string; leftStroke?: string; rightStroke?: string }) {
  return (
    <div className="eng-edge-vertical" aria-hidden="true">
      {label && <span className="eng-edge-label" style={{ marginTop: "4px", marginBottom: "2px" }}>{label}</span>}
      <svg className="eng-branch-svg" viewBox="0 0 400 36" preserveAspectRatio="none">
        {/* Vertical trunk from parent center */}
        <line x1="200" y1="0" x2="200" y2="14" stroke="#7D93AE" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {/* Horizontal split bar */}
        <line x1="100" y1="14" x2="200" y2="14" stroke={leftStroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <line x1="200" y1="14" x2="300" y2="14" stroke={rightStroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {/* Left arrow */}
        <line x1="100" y1="14" x2="100" y2="29" stroke={leftStroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <polygon points="95,27 105,27 100,35" fill={leftStroke} />
        {/* Right arrow */}
        <line x1="300" y1="14" x2="300" y2="29" stroke={rightStroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <polygon points="295,27 305,27 300,35" fill={rightStroke} />
      </svg>
      <div className="eng-mobile-branch-connector">
        <svg className="eng-edge-svg" viewBox="0 0 100 24" preserveAspectRatio="none">
          <line x1="50" y1="0" x2="50" y2="17" stroke="#7D93AE" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <polygon points="46,15 54,15 50,23" fill="#7D93AE" />
        </svg>
      </div>
    </div>
  );
}

function LeftToCenterConnector({ label }: { label: string }) {
  return (
    <div className="eng-edge-vertical" aria-hidden="true">
      <svg className="eng-branch-svg" viewBox="0 0 400 38" preserveAspectRatio="none">
        {/* Originates strictly from Silver Valid (left column x=100), routes to Gold center (x=200) */}
        <line x1="100" y1="0" x2="100" y2="16" stroke="#79C9F2" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <line x1="100" y1="16" x2="200" y2="16" stroke="#79C9F2" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <line x1="200" y1="16" x2="200" y2="31" stroke="#EDBE70" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <polygon points="195,29 205,29 200,37" fill="#EDBE70" />
      </svg>
      <div className="eng-mobile-branch-connector">
        <svg className="eng-edge-svg" viewBox="0 0 100 24" preserveAspectRatio="none">
          <line x1="50" y1="0" x2="50" y2="17" stroke="#EDBE70" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <polygon points="46,15 54,15 50,23" fill="#EDBE70" />
        </svg>
      </div>
      <span className="eng-edge-label" style={{ marginTop: "-22px", marginBottom: "6px" }}>
        {label}
      </span>
    </div>
  );
}

export function ArchitectureDiagram({ selectedId, onSelect }: ArchitectureDiagramProps) {
  return (
    <div className="eng-diagram-card" aria-label="Interactive pipeline architecture diagram">
      <div className="eng-diagram-legend">
        <strong>Pipeline Topology (6 Canonical Stages + Audit Branch)</strong>
        <span>Click any node to inspect</span>
      </div>

      <div className="eng-diagram-flow" role="group" aria-label="Pipeline architecture nodes">
        {/* Raw CSV Files */}
        <div className="eng-row-single">
          <NodeButton spec={ARCHITECTURE_NODES.raw} selected={selectedId === "raw"} onSelect={onSelect} />
        </div>

        <DownConnector label="Typed Ingestion" />

        {/* Bronze Parquet */}
        <div className="eng-row-single">
          <NodeButton spec={ARCHITECTURE_NODES.bronze} selected={selectedId === "bronze"} onSelect={onSelect} />
        </div>

        {/* Validation & Deduplication splits into Silver Valid and Excluded Records */}
        <SplitConnector label="Validation & Deduplication" leftStroke="#79C9F2" rightStroke="#EB8580" />

        <div className="eng-row-branch">
          <NodeButton spec={ARCHITECTURE_NODES.silver} selected={selectedId === "silver"} onSelect={onSelect} />
          <NodeButton spec={ARCHITECTURE_NODES.excluded} selected={selectedId === "excluded"} onSelect={onSelect} />
        </div>

        {/* Hourly Aggregation strictly continues from Silver Valid -> Gold */}
        <LeftToCenterConnector label="Hourly Aggregation" />

        {/* Gold Canonical Panel */}
        <div className="eng-row-single">
          <NodeButton spec={ARCHITECTURE_NODES.gold} selected={selectedId === "gold"} onSelect={onSelect} />
        </div>

        {/* Gold branches into Historical Weather Enrichment vs Predictive Modeling Features */}
        <SplitConnector leftStroke="#B6A0E1" rightStroke="#64D8AD" />

        <div className="eng-row-branch">
          <NodeButton
            spec={ARCHITECTURE_NODES.weather_enrich}
            selected={selectedId === "weather_enrich"}
            onSelect={onSelect}
          />
          <NodeButton
            spec={ARCHITECTURE_NODES.feature_serving}
            selected={selectedId === "feature_serving"}
            onSelect={onSelect}
          />
        </div>
      </div>
    </div>
  );
}
