// ─────────────────────────────────────────────────────────────
// PROFILING: look at every column and answer
//   • what type is it really?   • how many cells are empty?
//   • which values don't fit?   • are there duplicate rows?
// ─────────────────────────────────────────────────────────────
import type { ColumnType, Row } from "./types";
import { classify, isMissing, parseDate, toNumber, type Kind } from "./values";
import { describe, type NumericStats } from "./stats";

export type ColumnStatus = "healthy" | "missing" | "format" | "invalid";

export type Anomaly = { rowIndex: number; raw: string; fixed: string | null };

export type ColumnProfile = {
  name: string;
  type: ColumnType;
  total: number;
  missing: number;
  completeness: number; // 0–100
  unique: number;
  formatIssues: number; // valid values written the wrong way (e.g. "$12", 09/14/2023)
  invalid: number; // values that do not belong in this column at all
  status: ColumnStatus;
  statusLabel: string;
  anomalies: Anomaly[]; // first few examples
  topValues: { value: string; count: number }[];
  numeric: NumericStats | null;
  dateFormats: { iso: number; slash: number; text: number } | null;
  dateRange: [string, string] | null;
};

export type DatasetProfile = {
  rows: number;
  cols: number;
  columns: ColumnProfile[];
  totalCells: number;
  missingCells: number;
  duplicateRows: number;
  duplicateIndices: number[];
  typeAlerts: number; // cells with a format or invalid problem
  score: number; // 0–100
  grade: string;
};

export const isNumericType = (t: ColumnType) => t === "integer" || t === "float";

const ID_NAME = /(^|[_\s-])id$|^id$|uuid$/i;

export function profileColumn(name: string, rows: Row[]): ColumnProfile {
  const total = rows.length;
  const kinds: Record<Kind, number> = {
    integer: 0, float: 0, currency: 0, percent: 0, date: 0, boolean: 0, email: 0, string: 0,
  };
  const freq = new Map<string, number>();
  const kindAt: (Kind | null)[] = new Array(total);
  let missing = 0;

  // Pass 1 – classify every cell
  for (let i = 0; i < total; i++) {
    const v = rows[i][name];
    if (isMissing(v)) {
      missing++;
      kindAt[i] = null;
      continue;
    }
    const t = v.trim();
    const k = classify(t);
    kinds[k]++;
    kindAt[i] = k;
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }

  const n = total - missing;
  const unique = freq.size;
  const numericCount = kinds.integer + kinds.float + kinds.currency;

  // Decide the column's real type
  let type: ColumnType;
  if (n === 0) type = "text";
  else if (ID_NAME.test(name.trim())) type = "id";
  else if (numericCount / n >= 0.8) type = "integer"; // may become "float" below
  else if (kinds.percent / n >= 0.8) type = "percent";
  else if (kinds.date / n >= 0.8) type = "date";
  else if (kinds.boolean / n >= 0.8) type = "boolean";
  else if (kinds.email / n >= 0.6 || (/e-?mail/i.test(name) && kinds.email / n >= 0.3)) type = "email";
  else if (unique <= 20 && unique <= n * 0.5) type = "categorical";
  else type = "text";

  // Pass 2 – count problems for the detected type
  let formatIssues = 0;
  let invalid = 0;
  const anomalies: Anomaly[] = [];
  const addAnomaly = (a: Anomaly) => {
    if (anomalies.length < 8) anomalies.push(a);
  };
  const nums: number[] = [];
  const dateFormats = { iso: 0, slash: 0, text: 0 };
  let minDate = "";
  let maxDate = "";

  for (let i = 0; i < total; i++) {
    const k = kindAt[i];
    if (!k) continue;
    const v = rows[i][name].trim();

    if (type === "integer" || type === "float") {
      if (k === "integer" || k === "float" || k === "currency") {
        const num = toNumber(v);
        if (num === null) continue;
        nums.push(num);
        if (k === "float" || (k === "currency" && v.includes("."))) type = "float";
        if (k === "currency") {
          formatIssues++;
          addAnomaly({ rowIndex: i, raw: v, fixed: String(num) });
        }
      } else {
        invalid++;
        addAnomaly({ rowIndex: i, raw: v, fixed: null });
      }
    } else if (type === "date") {
      const pd = k === "date" ? parseDate(v) : null;
      if (pd) {
        dateFormats[pd.format]++;
        if (!minDate || pd.iso < minDate) minDate = pd.iso;
        if (!maxDate || pd.iso > maxDate) maxDate = pd.iso;
        if (pd.format !== "iso") {
          formatIssues++;
          addAnomaly({ rowIndex: i, raw: v, fixed: pd.iso });
        }
      } else {
        invalid++;
        addAnomaly({ rowIndex: i, raw: v, fixed: null });
      }
    } else if (type === "percent" && k !== "percent") {
      invalid++;
      addAnomaly({ rowIndex: i, raw: v, fixed: null });
    } else if (type === "boolean" && k !== "boolean") {
      invalid++;
      addAnomaly({ rowIndex: i, raw: v, fixed: null });
    } else if (type === "email" && k !== "email") {
      invalid++;
      addAnomaly({ rowIndex: i, raw: v, fixed: null });
    }
  }

  // Overall status for the badge
  let status: ColumnStatus = "healthy";
  let statusLabel = "Valid";
  if (invalid > 0) {
    status = "invalid";
    statusLabel = type === "email" ? `${invalid} Malformed` : `${invalid} Invalid Values`;
  } else if (formatIssues > 0) {
    status = "format";
    statusLabel = type === "date" ? `${formatIssues} Format Mismatches` : `${formatIssues} Symbol Strings`;
  } else if (missing > 0) {
    status = "missing";
    statusLabel = `${missing} Missing Values`;
  }

  const topValues = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([value, count]) => ({ value, count }));

  return {
    name,
    type,
    total,
    missing,
    completeness: total ? ((total - missing) / total) * 100 : 100,
    unique,
    formatIssues,
    invalid,
    status,
    statusLabel,
    anomalies,
    topValues,
    numeric: type === "integer" || type === "float" ? describe(nums) : null,
    dateFormats: type === "date" ? dateFormats : null,
    dateRange: type === "date" && minDate ? [minDate, maxDate] : null,
  };
}

/** Row numbers (0-based) that are exact copies of an earlier row. */
export function findDuplicates(columns: string[], rows: Row[]): number[] {
  const seen = new Set<string>();
  const dups: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const key = columns.map((c) => (rows[i][c] ?? "").trim()).join("␟");
    if (seen.has(key)) dups.push(i);
    else seen.add(key);
  }
  return dups;
}

export function gradeFor(score: number): string {
  if (score >= 97) return "A+";
  if (score >= 93) return "A";
  if (score >= 90) return "A-";
  if (score >= 87) return "B+";
  if (score >= 83) return "B";
  if (score >= 80) return "B-";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export function profileDataset(columns: string[], rows: Row[]): DatasetProfile {
  const cols = columns.map((c) => profileColumn(c, rows));
  const totalCells = rows.length * columns.length;
  const missingCells = cols.reduce((s, c) => s + c.missing, 0);
  const typeAlerts = cols.reduce((s, c) => s + c.formatIssues + c.invalid, 0);
  const duplicateIndices = findDuplicates(columns, rows);

  // Simple, explainable score: each kind of problem subtracts points.
  const pct = (x: number, of: number) => (of ? (x / of) * 100 : 0);
  const penalty =
    pct(missingCells, totalCells) * 1.2 +
    pct(duplicateIndices.length, rows.length) * 2 +
    pct(typeAlerts, totalCells) * 2.5;
  const score = Math.round(Math.min(100, Math.max(0, 100 - penalty)) * 10) / 10;

  return {
    rows: rows.length,
    cols: columns.length,
    columns: cols,
    totalCells,
    missingCells,
    duplicateRows: duplicateIndices.length,
    duplicateIndices,
    typeAlerts,
    score,
    grade: gradeFor(score),
  };
}
