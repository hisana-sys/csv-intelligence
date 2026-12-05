// ─────────────────────────────────────────────────────────────
// CLEANING PIPELINE. Each switch in `CleanOptions` is one step.
// Raw data is never modified – we always build a new, cleaned copy,
// and remember every change so the Export page can show a diff.
// ─────────────────────────────────────────────────────────────
import type { Row } from "./types";
import type { DatasetProfile } from "./profile";
import { isNumericType } from "./profile";
import { classify, isMissing, parseDate, toNumber } from "./values";
import { quantile } from "./stats";

export type CleanOptions = {
  trim: boolean; // trim whitespace + turn NULL/NaN/N/A into empty
  currency: boolean; // "$1,200.00" → 1200
  dates: boolean; // 09/14/2023 → 2023-09-14
  dedupe: boolean; // drop exact duplicate rows
  impute: boolean; // fill empty cells (median / most common value)
};

export const OPTIONS_OFF: CleanOptions = { trim: false, currency: false, dates: false, dedupe: false, impute: false };
export const OPTIONS_ALL: CleanOptions = { trim: true, currency: true, dates: true, dedupe: true, impute: true };
export const anyEnabled = (o: CleanOptions) => Object.values(o).some(Boolean);

export type ChangeKind = "trim" | "null" | "currency" | "date" | "impute";
export type CellChange = { from: string; to: string; kind: ChangeKind };

export type AuditStep = {
  id: keyof CleanOptions;
  title: string;
  detail: string;
  count: number;
  ms: number;
};

export type CleanResult = {
  rows: Row[];
  origIndex: number[]; // cleaned row i came from raw row origIndex[i]
  removed: Set<number>; // raw rows dropped as duplicates
  changes: Map<number, Map<string, CellChange>>; // raw row → column → change
  counts: { trimmed: number; nulls: number; currency: number; dates: number; duplicates: number; imputed: number };
  imputedValues: Record<string, { value: string; count: number }>;
  steps: AuditStep[];
};

export function cleanDataset(
  columns: string[],
  rows: Row[],
  profile: DatasetProfile,
  opts: CleanOptions,
): CleanResult {
  const typeOf = new Map(profile.columns.map((c) => [c.name, c.type]));
  const work: Row[] = rows.map((r) => ({ ...r }));
  const changes = new Map<number, Map<string, CellChange>>();
  const counts = { trimmed: 0, nulls: 0, currency: 0, dates: 0, duplicates: 0, imputed: 0 };
  const imputedValues: CleanResult["imputedValues"] = {};
  const steps: AuditStep[] = [];

  const note = (i: number, col: string, from: string, to: string, kind: ChangeKind) => {
    let m = changes.get(i);
    if (!m) changes.set(i, (m = new Map()));
    const prev = m.get(col);
    m.set(col, { from: prev ? prev.from : from, to, kind });
  };
  const timed = (fn: () => void) => {
    const t0 = performance.now();
    fn();
    return Math.round((performance.now() - t0) * 10) / 10;
  };

  // 1) Trim whitespace + normalise "null-like" text
  if (opts.trim) {
    const ms = timed(() => {
      for (let i = 0; i < work.length; i++) {
        for (const c of columns) {
          const v = work[i][c] ?? "";
          const t = v.trim();
          if (isMissing(t)) {
            if (v !== "") {
              work[i][c] = "";
              note(i, c, v, "", "null");
              counts.nulls++;
            }
          } else if (t !== v) {
            work[i][c] = t;
            note(i, c, v, t, "trim");
            counts.trimmed++;
          }
        }
      }
    });
    steps.push({
      id: "trim",
      title: "Trim & normalise nulls",
      detail: `Trimmed ${counts.trimmed} cells and turned ${counts.nulls} null-like values (NULL, NaN, N/A …) into empty cells.`,
      count: counts.trimmed + counts.nulls,
      ms,
    });
  }

  // 2) Currency strings → plain numbers
  if (opts.currency) {
    const ms = timed(() => {
      for (let i = 0; i < work.length; i++) {
        for (const c of columns) {
          if (!isNumericType(typeOf.get(c)!)) continue;
          const v = work[i][c];
          if (isMissing(v) || classify(v) !== "currency") continue;
          const n = toNumber(v);
          if (n === null) continue;
          work[i][c] = String(n);
          note(i, c, v, String(n), "currency");
          counts.currency++;
        }
      }
    });
    steps.push({
      id: "currency",
      title: "Standardise numbers",
      detail: `Stripped currency symbols and thousands separators from ${counts.currency} values and converted them to numbers.`,
      count: counts.currency,
      ms,
    });
  }

  // 3) Dates → ISO 8601
  if (opts.dates) {
    const ms = timed(() => {
      for (let i = 0; i < work.length; i++) {
        for (const c of columns) {
          if (typeOf.get(c) !== "date") continue;
          const v = work[i][c];
          if (isMissing(v)) continue;
          const pd = parseDate(v);
          if (pd && pd.format !== "iso") {
            work[i][c] = pd.iso;
            note(i, c, v, pd.iso, "date");
            counts.dates++;
          }
        }
      }
    });
    steps.push({
      id: "dates",
      title: "Standardise dates",
      detail: `Converted ${counts.dates} dates written in other styles to ISO-8601 (YYYY-MM-DD).`,
      count: counts.dates,
      ms,
    });
  }

  // 4) Remove duplicate rows
  const removed = new Set<number>();
  let alive: number[] = work.map((_, i) => i);
  if (opts.dedupe) {
    const ms = timed(() => {
      const seen = new Set<string>();
      alive = [];
      for (let i = 0; i < work.length; i++) {
        const key = columns.map((c) => (work[i][c] ?? "").trim()).join("␟");
        if (seen.has(key)) {
          removed.add(i);
          counts.duplicates++;
        } else {
          seen.add(key);
          alive.push(i);
        }
      }
    });
    steps.push({
      id: "dedupe",
      title: "Remove duplicates",
      detail: `Dropped ${counts.duplicates} rows that are exact copies of an earlier row (all columns match).`,
      count: counts.duplicates,
      ms,
    });
  }

  // 5) Fill empty cells
  if (opts.impute) {
    const ms = timed(() => {
      for (const c of columns) {
        const type = typeOf.get(c)!;
        const isNum = isNumericType(type);
        if (!isNum && type !== "categorical" && type !== "boolean") continue;
        const empties = alive.filter((i) => isMissing(work[i][c]));
        if (!empties.length) continue;

        let fill: string | null = null;
        if (isNum) {
          const nums = alive
            .map((i) => toNumber(work[i][c]))
            .filter((x): x is number => x !== null)
            .sort((a, b) => a - b);
          if (nums.length) {
            const med = quantile(nums, 0.5);
            fill = type === "integer" ? String(Math.round(med)) : String(Number(med.toFixed(4)));
          }
        } else {
          const freq = new Map<string, number>();
          for (const i of alive) {
            const v = work[i][c];
            if (!isMissing(v)) freq.set(v, (freq.get(v) ?? 0) + 1);
          }
          fill = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
        }
        if (fill === null) continue;
        for (const i of empties) {
          note(i, c, work[i][c], fill, "impute");
          work[i][c] = fill;
        }
        counts.imputed += empties.length;
        imputedValues[c] = { value: fill, count: empties.length };
      }
    });
    steps.push({
      id: "impute",
      title: "Fill missing values",
      detail: `Filled ${counts.imputed} empty cells — the median for number columns, the most common value for category columns.`,
      count: counts.imputed,
      ms,
    });
  }

  return {
    rows: alive.map((i) => work[i]),
    origIndex: alive,
    removed,
    changes,
    counts,
    imputedValues,
    steps,
  };
}
