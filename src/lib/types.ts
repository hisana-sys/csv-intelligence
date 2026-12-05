// ─────────────────────────────────────────────────────────────
// Shared types. Every file in the project imports from here.
// ─────────────────────────────────────────────────────────────

/** One row of the table. Every value is kept as a string so we can inspect the raw text. */
export type Row = Record<string, string>;

/** A file that has been loaded and parsed in the browser. */
export type Dataset = {
  id: string;
  name: string;
  size: number; // bytes
  delimiter: string;
  encoding: string;
  columns: string[];
  rows: Row[];
  parseMs: number; // how long parsing took
  parsedAt: number; // Date.now()
  source: "upload" | "sample";
};

/** The "real" type we detect for a column. */
export type ColumnType =
  | "integer"
  | "float"
  | "percent"
  | "date"
  | "boolean"
  | "email"
  | "id"
  | "categorical"
  | "text";
