// ─────────────────────────────────────────────────────────────
// EXPORT: turn the cleaned table back into a downloadable file.
// ─────────────────────────────────────────────────────────────
import Papa from "papaparse";
import type { Row } from "./types";
import type { DatasetProfile } from "./profile";
import { isNumericType } from "./profile";
import { isMissing, toNumber } from "./values";

export type ExportFormat = "csv" | "tsv" | "json";

export function toDelimited(columns: string[], rows: Row[], delimiter: string, bom: boolean): string {
  const text = Papa.unparse({ fields: columns, data: rows.map((r) => columns.map((c) => r[c] ?? "")) }, { delimiter, newline: "\n" });
  return (bom ? "﻿" : "") + text;
}

export function toJson(columns: string[], rows: Row[], profile: DatasetProfile): string {
  const typeOf = new Map(profile.columns.map((c) => [c.name, c.type]));
  const records = rows.map((r) =>
    Object.fromEntries(
      columns.map((c) => {
        const v = r[c];
        if (isMissing(v)) return [c, null];
        const t = typeOf.get(c);
        if (t && isNumericType(t)) return [c, toNumber(v)];
        if (t === "boolean") return [c, /^(true|yes)$/i.test(v.trim())];
        return [c, v];
      }),
    ),
  );
  return JSON.stringify(records, null, 2);
}

export function downloadText(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pandasSnippet(fileName: string, profile: DatasetProfile, rows: number): string {
  const dates = profile.columns.filter((c) => c.type === "date").map((c) => `"${c.name}"`);
  const floats = profile.columns.filter((c) => c.type === "float").map((c) => `"${c.name}": "float64"`);
  const lines = [
    "import pandas as pd",
    "",
    `df = pd.read_csv(`,
    `    "${fileName}",`,
    ...(dates.length ? [`    parse_dates=[${dates.join(", ")}],`] : []),
    ...(floats.length ? [`    dtype={${floats.join(", ")}},`] : []),
    ")",
    "",
    `assert len(df) == ${rows}, "Row count mismatch"`,
    `print(df.dtypes)`,
    `print(df.isna().sum())`,
  ];
  return lines.join("\n");
}
