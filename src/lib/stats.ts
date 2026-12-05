// ─────────────────────────────────────────────────────────────
// Statistics helpers (no libraries needed).
// ─────────────────────────────────────────────────────────────

export type Agg = "sum" | "mean" | "median" | "max" | "min";

export const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : NaN);

/** q between 0 and 1. `sorted` must already be sorted ascending. */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function aggregate(values: number[], agg: Agg): number {
  if (!values.length) return 0;
  switch (agg) {
    case "sum": return sum(values);
    case "mean": return mean(values);
    case "max": return Math.max(...values);
    case "min": return Math.min(...values);
    case "median": return quantile([...values].sort((a, b) => a - b), 0.5);
  }
}

export type NumericStats = {
  count: number;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  std: number;
  q1: number;
  q3: number;
  p95: number;
  skew: number;
  kurtosis: number; // "excess" kurtosis: 0 = bell-curve-like
  outliers: number; // values outside 1.5 × IQR
  lowFence: number;
  highFence: number;
};

export function describe(values: number[]): NumericStats | null {
  const n = values.length;
  if (!n) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const m = mean(values);
  let m2 = 0, m3 = 0, m4 = 0;
  for (const x of values) {
    const d = x - m;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  const variance = m2 / n;
  const std = n > 1 ? Math.sqrt(m2 / (n - 1)) : 0;
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  return {
    count: n,
    sum: sum(values),
    mean: m,
    median: quantile(sorted, 0.5),
    min: sorted[0],
    max: sorted[n - 1],
    std,
    q1,
    q3,
    p95: quantile(sorted, 0.95),
    skew: variance > 0 ? m3 / n / Math.pow(variance, 1.5) : 0,
    kurtosis: variance > 0 ? m4 / n / (variance * variance) - 3 : 0,
    outliers: values.filter((x) => x < lowFence || x > highFence).length,
    lowFence,
    highFence,
  };
}

/** Pearson correlation coefficient (−1 … +1). */
export function pearson(x: number[], y: number[]): number | null {
  const n = x.length;
  if (n < 3) return null;
  const mx = mean(x);
  const my = mean(y);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = x[i] - mx;
    const b = y[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? null : num / den;
}

export type Bin = { label: string; mid: number; count: number; expected: number };

/** Histogram + the bell curve a normal distribution would give (for comparison). */
export function histogram(values: number[], bins = 14): Bin[] {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const s = describe(values)!;
  if (min === max) return [{ label: String(min), mid: min, count: values.length, expected: values.length }];
  const width = (max - min) / bins;
  const out: Bin[] = Array.from({ length: bins }, (_, i) => {
    const lo = min + i * width;
    const mid = lo + width / 2;
    const pdf = s.std > 0 ? Math.exp(-0.5 * ((mid - s.mean) / s.std) ** 2) / (s.std * Math.sqrt(2 * Math.PI)) : 0;
    return { label: shortNum(lo), mid, count: 0, expected: +(pdf * width * values.length).toFixed(2) };
  });
  for (const v of values) out[Math.min(bins - 1, Math.floor((v - min) / width))].count++;
  return out;
}

function shortNum(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (a >= 1e4) return (n / 1e3).toFixed(0) + "k";
  if (a >= 100) return n.toFixed(0);
  return n.toFixed(a < 1 ? 2 : 1);
}
