// ─────────────────────────────────────────────────────────────
// INSIGHTS: turn the cleaned table into chart-ready data.
// ─────────────────────────────────────────────────────────────
import type { Row } from "./types";
import type { ColumnProfile, DatasetProfile } from "./profile";
import { isNumericType } from "./profile";
import { isMissing, parseDate, toNumber } from "./values";
import { aggregate, describe, histogram, mean, pearson, sum, type Agg } from "./stats";
import { fmtCompact, fmtNum } from "./format";

export type Interval = "daily" | "weekly" | "monthly" | "quarterly";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const numericColumns = (p: DatasetProfile): ColumnProfile[] => p.columns.filter((c) => isNumericType(c.type));
export const categoricalColumns = (p: DatasetProfile): ColumnProfile[] => p.columns.filter((c) => c.type === "categorical");
export const dateColumns = (p: DatasetProfile): ColumnProfile[] => p.columns.filter((c) => c.type === "date");

export const columnNumbers = (rows: Row[], col: string): number[] =>
  rows.map((r) => toNumber(r[col])).filter((x): x is number => x !== null);

// ── Time series ──────────────────────────────────────────────
function bucketKey(iso: string, interval: Interval): string {
  const y = +iso.slice(0, 4);
  const m = +iso.slice(5, 7);
  const d = +iso.slice(8, 10);
  switch (interval) {
    case "daily": return iso;
    case "monthly": return iso.slice(0, 7);
    case "quarterly": return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
    case "weekly": {
      const dt = new Date(Date.UTC(y, m - 1, d));
      dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7)); // back to Monday
      return dt.toISOString().slice(0, 10);
    }
  }
}

function bucketLabel(key: string, interval: Interval): string {
  const yy = `’${key.slice(2, 4)}`;
  if (interval === "monthly") return `${MON[+key.slice(5, 7) - 1]} ${yy}`;
  if (interval === "quarterly") return `${key.slice(5)} ${yy}`;
  return `${MON[+key.slice(5, 7) - 1]} ${+key.slice(8, 10)}`;
}

export type SeriesPoint = { key: string; label: string; a: number; b: number | null };

export function timeSeries(
  rows: Row[], dateCol: string | null, metricA: string, metricB: string | null, interval: Interval, agg: Agg,
): SeriesPoint[] {
  const groups = new Map<string, { a: number[]; b: number[] }>();
  const push = (key: string, r: Row) => {
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { a: [], b: [] }));
    const a = toNumber(r[metricA]);
    if (a !== null) g.a.push(a);
    if (metricB) {
      const b = toNumber(r[metricB]);
      if (b !== null) g.b.push(b);
    }
  };

  if (dateCol) {
    for (const r of rows) {
      const pd = isMissing(r[dateCol]) ? null : parseDate(r[dateCol]);
      if (pd) push(bucketKey(pd.iso, interval), r);
    }
    return [...groups.entries()]
      .sort((x, y) => (x[0] < y[0] ? -1 : 1))
      .map(([key, g]) => ({
        key,
        label: bucketLabel(key, interval),
        a: aggregate(g.a, agg),
        b: metricB ? aggregate(g.b, agg) : null,
      }));
  }

  // No date column → group by row order (24 equal chunks)
  const chunks = Math.min(24, rows.length);
  const size = Math.ceil(rows.length / chunks);
  rows.forEach((r, i) => push(String(Math.floor(i / size)).padStart(3, "0"), r));
  return [...groups.entries()].map(([key, g], idx) => ({
    key,
    label: `${idx * size + 1}–${Math.min(rows.length, (idx + 1) * size)}`,
    a: aggregate(g.a, agg),
    b: metricB ? aggregate(g.b, agg) : null,
  }));
}

// ── Category breakdowns ──────────────────────────────────────
export function categoryAgg(rows: Row[], cat: string, metric: string, agg: Agg, top = 6) {
  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const n = toNumber(r[metric]);
    if (n === null || isMissing(r[cat])) continue;
    const k = r[cat].trim();
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(n);
  }
  const all = [...groups.entries()].map(([name, v]) => ({ name, value: aggregate(v, agg), count: v.length }));
  const total = sum(all.map((x) => x.value));
  return all
    .sort((a, b) => b.value - a.value)
    .slice(0, top)
    .map((x) => ({ ...x, share: agg === "sum" && total ? (x.value / total) * 100 : null }));
}

export function categoryCounts(rows: Row[], cat: string, top = 5) {
  const freq = new Map<string, number>();
  for (const r of rows) {
    if (isMissing(r[cat])) continue;
    const k = r[cat].trim();
    freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const head = sorted.slice(0, top).map(([name, value]) => ({ name, value }));
  const rest = sorted.slice(top).reduce((s, [, v]) => s + v, 0);
  if (rest) head.push({ name: "Other", value: rest });
  return head;
}

// ── Correlation ──────────────────────────────────────────────
export function correlationMatrix(rows: Row[], cols: string[]) {
  const data = cols.map((c) => rows.map((r) => toNumber(r[c])));
  const matrix: (number | null)[][] = cols.map((_, i) =>
    cols.map((__, j) => {
      if (i === j) return 1;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let k = 0; k < rows.length; k++) {
        const a = data[i][k];
        const b = data[j][k];
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }
      return pearson(xs, ys);
    }),
  );
  return { cols, matrix };
}

export const strength = (r: number) => {
  const a = Math.abs(r);
  return a >= 0.7 ? "Strong" : a >= 0.4 ? "Moderate" : a >= 0.2 ? "Weak" : "None";
};

export { histogram, describe };

// ── Plain-English insights ───────────────────────────────────
export function buildInsights(args: {
  rows: Row[];
  profile: DatasetProfile;
  metric: string | null;
  dateCol: string | null;
  catCol: string | null;
  corr: { cols: string[]; matrix: (number | null)[][] } | null;
}): string[] {
  const { rows, profile, metric, dateCol, catCol, corr } = args;
  const out: string[] = [];

  if (corr) {
    let best: { a: string; b: string; r: number } | null = null;
    for (let i = 0; i < corr.cols.length; i++)
      for (let j = i + 1; j < corr.cols.length; j++) {
        const r = corr.matrix[i][j];
        if (r !== null && (!best || Math.abs(r) > Math.abs(best.r))) best = { a: corr.cols[i], b: corr.cols[j], r };
      }
    if (best && Math.abs(best.r) >= 0.5)
      out.push(
        `${best.a} and ${best.b} ${best.r > 0 ? "rise together" : "move in opposite directions"} (r = ${best.r.toFixed(2)}, ${strength(best.r).toLowerCase()} relationship).`,
      );
  }

  if (metric) {
    const s = describe(columnNumbers(rows, metric));
    if (s && s.outliers > 0)
      out.push(`${s.outliers} outlier value${s.outliers > 1 ? "s" : ""} in ${metric} fall outside ${fmtCompact(s.lowFence)} – ${fmtCompact(s.highFence)} (1.5 × IQR rule).`);

    if (dateCol) {
      const wk: number[] = [];
      const we: number[] = [];
      for (const r of rows) {
        const pd = isMissing(r[dateCol]) ? null : parseDate(r[dateCol]);
        const n = toNumber(r[metric]);
        if (!pd || n === null) continue;
        const dow = new Date(pd.iso + "T00:00:00Z").getUTCDay();
        (dow === 0 || dow === 6 ? we : wk).push(n);
      }
      if (we.length >= 20 && wk.length >= 20) {
        const diff = (mean(we) / mean(wk) - 1) * 100;
        if (Math.abs(diff) >= 5)
          out.push(`Weekend rows have a ${Math.abs(diff).toFixed(0)}% ${diff > 0 ? "higher" : "lower"} average ${metric} than weekdays.`);
      }
    }

    if (catCol) {
      const top = categoryAgg(rows, catCol, metric, "sum", 1)[0];
      if (top?.share) out.push(`“${top.name}” contributes ${top.share.toFixed(0)}% of total ${metric} (largest ${catCol} group).`);
    }
  }

  const worst = [...profile.columns].sort((a, b) => a.completeness - b.completeness)[0];
  if (worst && worst.completeness < 99.5) out.push(`${worst.name} is the least complete column (${fmtNum(worst.completeness, 1)}% filled).`);

  return out.slice(0, 4);
}
