import { ScoreRow } from "./types.js";

export const SCO_COLUMNS: ReadonlyArray<keyof ScoreRow> = [
  "phase",
  "fold_id",
  "method_id",
  "config_id",
  "role",
  "ref_id",
  "slice",
  "slice_value",
  "metric",
  "value",
  "n_days",
  "n_hours",
  "interval_low",
  "interval_high",
  "unit"
] as const;

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeScoresToCsv(rows: ReadonlyArray<ScoreRow>): string {
  const header = SCO_COLUMNS.join(",");
  if (rows.length === 0) {
    return `${header}\n`;
  }
  const lines = rows.map((row) =>
    SCO_COLUMNS.map((col) => escapeCsvCell(row[col])).join(",")
  );
  return `${header}\n${lines.join("\n")}\n`;
}
