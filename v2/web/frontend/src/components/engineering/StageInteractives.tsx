import { useState } from "react";

type ExplorerLayer = "raw" | "bronze" | "silver" | "gold";

interface SampleRecord {
  id: string;
  household: string;
  time: string;
  rawKwh: string;
  bronzeFlag: string;
  silverStatus: "valid" | "excluded";
  silverReason: string;
}

const SAMPLE_RECORDS: SampleRecord[] = [
  {
    id: "r1",
    household: "H001",
    time: "10:00",
    rawKwh: "0.20",
    bronzeFlag: "valid_format",
    silverStatus: "valid",
    silverReason: "Retained"
  },
  {
    id: "r2",
    household: "H001",
    time: "10:30",
    rawKwh: "0.30",
    bronzeFlag: "valid_format",
    silverStatus: "valid",
    silverReason: "Retained"
  },
  {
    id: "r3",
    household: "H001",
    time: "10:30",
    rawKwh: "0.30",
    bronzeFlag: "exact_duplicate_candidate",
    silverStatus: "excluded",
    silverReason: "Excluded: exact duplicate (H001, 10:30)"
  },
  {
    id: "r4",
    household: "H002",
    time: "10:00",
    rawKwh: "NULL",
    bronzeFlag: "missing_value",
    silverStatus: "excluded",
    silverReason: "Excluded: NULL reading"
  },
  {
    id: "r5",
    household: "H003",
    time: "10:00",
    rawKwh: "-0.15",
    bronzeFlag: "negative_kwh",
    silverStatus: "excluded",
    silverReason: "Excluded: negative kWh"
  }
];

export function DataTransformationExplorer({ initialLayer = "raw" }: { initialLayer?: ExplorerLayer }) {
  const [layer, setLayer] = useState<ExplorerLayer>(initialLayer);

  return (
    <div className="eng-widget">
      <div className="eng-widget-head">
        <h4 className="eng-widget-title">Data Transformation Explorer</h4>
        <span className="eng-illustrative-tag">
          Illustrative example — not actual household telemetry or live pipeline execution.
        </span>
      </div>

      <div className="eng-layer-tabs" role="group" aria-label="Transformation layer">
        {(
          [
            ["raw", "Raw (5)"],
            ["bronze", "Bronze (5 + flags)"],
            ["silver", "Silver (2 valid / 3 excluded)"],
            ["gold", "Gold (1 complete home)"]
          ] as Array<[ExplorerLayer, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="eng-layer-btn"
            aria-pressed={layer === id}
            onClick={() => setLayer(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {layer !== "gold" ? (
        <div className="table-wrap">
          <table className="eng-mini-table">
            <thead>
              <tr>
                <th>Household</th>
                <th>Time</th>
                <th>kWh</th>
                {layer === "bronze" && <th>Typed + Quality Flag</th>}
                {layer === "silver" && <th>Validation Result</th>}
              </tr>
            </thead>
            <tbody>
              {SAMPLE_RECORDS.map((rec) => (
                <tr
                  key={rec.id}
                  className={
                    layer === "silver"
                      ? rec.silverStatus === "valid"
                        ? "eng-row-valid"
                        : "eng-row-excluded"
                      : undefined
                  }
                >
                  <td className="mono">{rec.household}</td>
                  <td className="mono">{rec.time}</td>
                  <td className="mono">{rec.rawKwh}</td>
                  {layer === "bronze" && <td className="mono">{rec.bronzeFlag}</td>}
                  {layer === "silver" && <td>{rec.silverReason}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="eng-builder-result">
          <strong>Hour 10:00 Canonical Panel Row:</strong> H001 has both valid half-hour readings (0.20 + 0.30 = 0.50
          kWh) → <strong>0.50 kWh / 1 complete household = 0.50 kWh per complete home-hour</strong>. (H002 &amp; H003
          excluded in Silver.)
        </div>
      )}
    </div>
  );
}

const HASH_SAMPLE = [
  { id: "a", file: "block_014.csv", hh: "H042", ts: "18:00", kwh: "0.41", dup: true },
  { id: "b", file: "block_089.csv", hh: "H042", ts: "18:00", kwh: "0.41", dup: true },
  { id: "c", file: "block_089.csv", hh: "H042", ts: "18:30", kwh: "0.39", dup: false },
  { id: "d", file: "block_014.csv", hh: "H119", ts: "18:00", kwh: "0.28", dup: false }
];

export function HashBucketingWidget() {
  const [partitioned, setPartitioned] = useState(false);

  return (
    <div className="eng-widget">
      <div className="eng-widget-head">
        <h4 className="eng-widget-title">Household Hash Bucketing</h4>
        <span className="eng-illustrative-tag">Illustrative example</span>
      </div>

      <div className="cta-row" style={{ marginTop: 0 }}>
        <button
          type="button"
          className={partitioned ? "btn btn-sm" : "btn btn-primary btn-sm"}
          aria-pressed={partitioned}
          onClick={() => setPartitioned((p) => !p)}
        >
          {partitioned ? "Show Source Files" : "Apply Hash Partitioning"}
        </button>
      </div>

      {!partitioned ? (
        <div className="eng-bucket-grid">
          {["block_014.csv", "block_089.csv"].map((file) => (
            <div key={file} className="eng-bucket-box">
              <div className="eng-bucket-title">{file}</div>
              {HASH_SAMPLE.filter((r) => r.file === file).map((r) => (
                <div key={r.id} className="eng-bucket-record">
                  <span>
                    {r.hh} · {r.ts}
                  </span>
                  <span>{r.kwh}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="eng-bucket-grid">
          {[
            { bucket: "hash(H042) → Bucket 07", hh: "H042" },
            { bucket: "hash(H119) → Bucket 12", hh: "H119" }
          ].map((b) => (
            <div key={b.bucket} className="eng-bucket-box">
              <div className="eng-bucket-title">{b.bucket}</div>
              {HASH_SAMPLE.filter((r) => r.hh === b.hh).map((r) => (
                <div
                  key={r.id}
                  className={r.dup ? "eng-bucket-record eng-bucket-record-dup" : "eng-bucket-record"}
                >
                  <span>
                    {r.hh} · {r.ts} ({r.file.slice(6, 9)})
                  </span>
                  <span>{r.dup ? "dup key" : "distinct ts"}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <p className="field-hint" style={{ margin: 0 }}>
        Records belonging to the same household are routed to the same bucket, enabling duplicate-key auditing across
        source files. Repeated household IDs alone are not duplicates—duplicate checks also require matching timestamps.
      </p>
    </div>
  );
}

export function PipelineReliabilityFlow() {
  const steps = ["Processing", "Staging", "Read-back Validation", "Checkpoint", "Published Output"];
  return (
    <div className="eng-widget">
      <h4 className="eng-widget-title">Checkpointed Processing Flow</h4>
      <div className="eng-reliability-flow" aria-label="Pipeline reliability stages">
        {steps.map((step, i) => (
          <span key={step} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <span className="eng-reliability-step">{step}</span>
            {i < steps.length - 1 && (
              <span className="eng-reliability-arrow" aria-hidden="true">
                →
              </span>
            )}
          </span>
        ))}
      </div>
      <p className="field-hint" style={{ margin: 0 }}>
        Documented checkpoint-based staging verifies outputs on read-back before advancing, supporting resumability and
        clean recovery if a long-running batch is interrupted.
      </p>
    </div>
  );
}

export function GoldTargetBuilder() {
  const [homes, setHomes] = useState([
    { id: "H001", r1: 0.2, r2: 0.3, hasSecond: true },
    { id: "H002", r1: 0.24, r2: 0.26, hasSecond: false },
    { id: "H003", r1: 0.35, r2: 0.45, hasSecond: true }
  ]);

  const qualifying = homes.filter((h) => h.hasSecond);
  const numerator = qualifying.reduce((acc, h) => acc + h.r1 + h.r2, 0);
  const denom = qualifying.length;
  const target = denom > 0 ? numerator / denom : null;

  return (
    <div className="eng-widget">
      <div className="eng-widget-head">
        <h4 className="eng-widget-title">Interactive Gold Target Builder</h4>
        <span className="eng-illustrative-tag">Illustrative complete-home rule</span>
      </div>
      <div className="eng-builder-list">
        {homes.map((h, idx) => (
          <div key={h.id} className="eng-builder-row">
            <span className="mono">
              <strong>{h.id}</strong> · 10:00={h.r1.toFixed(2)} kWh · 10:30=
              {h.hasSecond ? `${h.r2.toFixed(2)} kWh` : "missing"}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={h.hasSecond}
              onClick={() =>
                setHomes((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, hasSecond: !item.hasSecond } : item))
                )
              }
            >
              {h.hasSecond ? "Included (2/2) · Remove 10:30" : "Excluded (1/2) · Restore 10:30"}
            </button>
          </div>
        ))}
      </div>
      <div className="eng-builder-result" role="status" aria-live="polite">
        Numerator: <strong>{numerator.toFixed(2)} kWh</strong> · Complete homes: <strong>{denom}</strong> → Target:{" "}
        <strong>{target !== null ? `${target.toFixed(4)} kWh/home-hr` : "NULL (0 qualifying homes)"}</strong>
      </div>
    </div>
  );
}

export function FeatureLeakageVisual() {
  return (
    <div className="eng-widget">
      <div className="eng-widget-head">
        <h4 className="eng-widget-title">Midnight Issue-Time Eligibility (18 Candidate Features)</h4>
        <span className="badge badge-ok">15 Selected · 3 Blocked</span>
      </div>
      <div className="eng-split-bar" role="img" aria-label="15 selected features and 3 blocked weather features">
        <div className="eng-split-selected" />
        <div className="eng-split-blocked" />
      </div>
      <div className="eng-split-cards">
        <div className="eng-split-card">
          <strong style={{ color: "var(--accent-mint)" }}>15 Selected Candidate Features</strong>
          <p className="field-hint" style={{ margin: "0.2rem 0 0" }}>
            Historical consumption lags, rolling stats, calendar terms, and hour interactions verified available at
            midnight (607/607 origins).
          </p>
        </div>
        <div className="eng-split-card">
          <strong style={{ color: "var(--accent-coral)" }}>3 Blocked Weather Features</strong>
          <p className="field-hint" style={{ margin: "0.2rem 0 0" }}>
            Retrospective ERA5 weather lacks verified as-issued availability (0/607 origins) and is retained strictly
            for historical analytics.
          </p>
        </div>
      </div>
    </div>
  );
}
