"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Sparkles } from "lucide-react";
import { useLoaded } from "@/context/DatasetContext";
import { Badge, Button, Card, CardHeader, Eyebrow, Guard, PageHeader, Segmented, Select } from "@/components/ui";
import { fmtCompact, fmtNum } from "@/lib/format";
import { anyEnabled } from "@/lib/clean";
import type { Agg } from "@/lib/stats";
import {
  buildInsights, categoricalColumns, categoryAgg, categoryCounts, columnNumbers, correlationMatrix,
  dateColumns, describe, histogram, numericColumns, strength, timeSeries, type Interval,
} from "@/lib/insights";

export default function InsightsPage() {
  return (
    <Guard>
      <InsightsView />
    </Guard>
  );
}

// Chart colours – all derived from the brand palette
const GREEN = "#013E37";
const MID = "#2E7D69";
const GOLD = "#B8941F";
const PALETTE = ["#013E37", "#2E7D69", "#D9B93F", "#8CC2B3", "#1B2524", "#C9D8D3"];
const AXIS = { fontSize: 11, fill: "#5B6F6B" };
const TIP = { borderRadius: 10, border: "1px solid #DBE7E3", fontSize: 12, boxShadow: "0 6px 20px rgba(1,62,55,.12)" };

function pickMetric(names: string[]) {
  for (const re of [/revenue|sales|amount|total/i, /profit|value|income/i, /price|cost/i]) {
    const hit = names.find((n) => re.test(n));
    if (hit) return hit;
  }
  return names[0] ?? null;
}

function InsightsView() {
  const router = useRouter();
  const { clean, cleanProfile, opts } = useLoaded();
  const rows = clean.rows;

  const nums = useMemo(() => numericColumns(cleanProfile).map((c) => c.name), [cleanProfile]);
  const cats = useMemo(() => categoricalColumns(cleanProfile).map((c) => c.name), [cleanProfile]);
  const dates = useMemo(() => dateColumns(cleanProfile).map((c) => c.name), [cleanProfile]);

  const [metric, setMetric] = useState<string | null>(() => pickMetric(nums));
  const [compare, setCompare] = useState<string | null>(() => nums.find((n) => n !== pickMetric(nums) && /profit|cost|margin/i.test(n)) ?? null);
  const [dateCol, setDateCol] = useState<string | null>(dates[0] ?? null);
  const [catCol, setCatCol] = useState<string | null>(() => cats.find((c) => /region|category|segment|type/i.test(c)) ?? cats[0] ?? null);
  const [interval, setIntervalValue] = useState<Interval>("monthly");
  const [agg, setAgg] = useState<Agg>("sum");

  // If the user switches file, make sure the selections still exist
  const m = metric && nums.includes(metric) ? metric : pickMetric(nums);
  const cmp = compare && nums.includes(compare) && compare !== m ? compare : null;
  const dc = dateCol && dates.includes(dateCol) ? dateCol : dates[0] ?? null;
  const cc = catCol && cats.includes(catCol) ? catCol : cats[0] ?? null;

  const stats = useMemo(() => (m ? describe(columnNumbers(rows, m)) : null), [rows, m]);
  const series = useMemo(() => (m ? timeSeries(rows, dc, m, cmp, interval, agg) : []), [rows, dc, m, cmp, interval, agg]);
  const byCat = useMemo(() => (m && cc ? categoryAgg(rows, cc, m, agg, 6) : []), [rows, cc, m, agg]);
  const counts = useMemo(() => (cc ? categoryCounts(rows, cc, 5) : []), [rows, cc]);
  const hist = useMemo(() => (m ? histogram(columnNumbers(rows, m), 14) : []), [rows, m]);
  const corr = useMemo(() => (nums.length >= 2 ? correlationMatrix(rows, nums.slice(0, 8)) : null), [rows, nums]);
  const insights = useMemo(() => buildInsights({ rows, profile: cleanProfile, metric: m, dateCol: dc, catCol: cc, corr }), [rows, cleanProfile, m, dc, cc, corr]);

  if (!m || !stats) {
    return (
      <Card className="mt-6 text-center">
        <h2 className="text-lg font-semibold">No numeric columns detected</h2>
        <p className="mt-1 text-sm text-muted">Charts need at least one column of numbers. Check the Data Health page to see how each column was detected.</p>
      </Card>
    );
  }

  const aggLabel = { sum: "Total", mean: "Average", median: "Median", max: "Max", min: "Min" }[agg];
  const donutTotal = counts.reduce((s, x) => s + x.value, 0);

  return (
    <>
      <PageHeader
        eyebrow="Step 3 · Aggregation pipeline"
        title="Automated Analytics & Insights Studio"
        description="Statistical aggregations, auto-generated charts and a correlation explorer — all computed from your data in the browser."
        actions={
          <Button onClick={() => router.push("/export")}>
            Proceed to export <ArrowRight size={15} />
          </Button>
        }
      />

      {/* Controls */}
      <Card className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
        <Select label="Metric" value={m} onChange={setMetric} options={nums} />
        <Select label="Compare" value={cmp} onChange={setCompare} options={nums.filter((n) => n !== m)} allowNone />
        {dates.length > 0 && <Select label="Date" value={dc} onChange={setDateCol} options={dates} allowNone />}
        {cats.length > 0 && <Select label="Group by" value={cc} onChange={setCatCol} options={cats} />}
        {dc && (
          <Segmented label="Interval" value={interval} onChange={setIntervalValue} options={[
            { value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }, { value: "quarterly", label: "Quarterly" },
          ]} />
        )}
        <Segmented label="Aggregation" value={agg} onChange={setAgg} options={[
          { value: "sum", label: "Sum" }, { value: "mean", label: "Mean" }, { value: "median", label: "Median" }, { value: "max", label: "Max" },
        ]} />
      </Card>

      {/* KPI cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          ["Total", stats.sum, `${fmtNum(stats.count, 0)} values`],
          ["Average", stats.mean, `Std dev ${fmtCompact(stats.std)}`],
          ["Median", stats.median, `Q1 ${fmtCompact(stats.q1)} · Q3 ${fmtCompact(stats.q3)}`],
          ["Maximum", stats.max, `P95 ${fmtCompact(stats.p95)}`],
          ["Minimum", stats.min, `Range ${fmtCompact(stats.max - stats.min)}`],
        ].map(([k, v, sub]) => (
          <Card key={k as string} className="p-4">
            <Eyebrow>{k as string} · {m}</Eyebrow>
            <p className="mt-2 truncate text-[26px] font-semibold tabular-nums" title={fmtNum(v as number)}>{fmtCompact(v as number)}</p>
            <p className="mt-1 font-mono text-[11px] text-muted">{sub as string}</p>
          </Card>
        ))}
      </div>

      {/* Insight banner */}
      <section className="mt-5 flex gap-4 rounded-2xl border border-[#EAD684] bg-cream/60 p-4 sm:p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cream text-brand"><Sparkles size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs font-semibold">Auto-generated insights</p>
            <Badge tone="outline" className="bg-white">{anyEnabled(opts) ? "using cleaned data" : "using raw data — apply fixes on the Health page"}</Badge>
          </div>
          {insights.length ? (
            <ul className="space-y-1 text-sm text-ink/90">
              {insights.map((t) => <li key={t}>• {t}</li>)}
            </ul>
          ) : (
            <p className="text-sm text-ink/80">No notable patterns found yet — try another metric.</p>
          )}
        </div>
      </section>

      {/* Main trend */}
      <Card className="mt-5">
        <CardHeader
          title={`${aggLabel} ${m}${dc ? ` by ${interval === "daily" ? "day" : interval.replace("ly", "")}` : " by row order"}`}
          subtitle={cmp ? `Left axis: ${m} · Right axis: ${cmp}` : dc ? `Grouped by ${dc}` : "No date column found, so rows are grouped in order."}
        />
        <div className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={MID} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={MID} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#E6EFEC" />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis yAxisId="l" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => fmtCompact(Number(v))} width={52} />
              {cmp && <YAxis yAxisId="r" orientation="right" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => fmtCompact(Number(v))} width={52} />}
              <Tooltip contentStyle={TIP} formatter={(v, name) => [fmtNum(Number(v)), String(name)]} />
              <Area yAxisId="l" type="monotone" dataKey="a" name={m} stroke={GREEN} strokeWidth={2.2} fill="url(#gArea)" />
              {cmp && <Line yAxisId="r" type="monotone" dataKey="b" name={cmp} stroke={GOLD} strokeWidth={2.2} dot={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex gap-5 font-mono text-[11px] text-muted">
          <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-4 bg-brand" /> {m}</span>
          {cmp && <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-4 bg-gold" /> {cmp}</span>}
        </div>
      </Card>

      {/* Breakdown row */}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader title={cc ? `${aggLabel} ${m} by ${cc}` : "Category breakdown"} subtitle={cc ? "Top 6 groups" : "No category column detected"} />
          <div className="h-[250px]">
            {byCat.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCat} layout="vertical" margin={{ left: 4, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="#E6EFEC" />
                  <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => fmtCompact(Number(v))} />
                  <YAxis type="category" dataKey="name" tick={AXIS} tickLine={false} axisLine={false} width={86} />
                  <Tooltip contentStyle={TIP} cursor={{ fill: "#E4F0EC" }} formatter={(v) => [fmtNum(Number(v)), aggLabel]} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={18}>
                    {byCat.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title={cc ? `Share of rows by ${cc}` : "Distribution"} subtitle={`Breakdown of ${fmtNum(donutTotal, 0)} rows`} />
          <div className="relative h-[250px]">
            {counts.length > 0 && (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={counts} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="#fff" strokeWidth={2}>
                      {counts.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={TIP} formatter={(v) => [fmtNum(Number(v), 0), "rows"]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
                  <p className="text-2xl font-semibold tabular-nums">{Math.round((counts[0].value / donutTotal) * 100)}%</p>
                  <p className="max-w-20 truncate font-mono text-[10px] uppercase text-muted">{counts[0].name}</p>
                </div>
              </>
            )}
          </div>
          <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
            {counts.map((c, i) => (
              <li key={c.name} className="flex items-center gap-1.5"><i className="size-2 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />{c.name} ({fmtNum(c.value, 0)})</li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title={`${m} distribution`} subtitle="Histogram with normal curve overlay" right={<Badge tone="outline">{hist.length} bins</Badge>} />
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={hist} margin={{ left: -14, right: 6 }}>
                <CartesianGrid vertical={false} stroke="#E6EFEC" />
                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={TIP} />
                <Bar dataKey="count" name="Rows" fill={MID} radius={[4, 4, 0, 0]} />
                <Line dataKey="expected" name="Normal curve" type="monotone" stroke={GOLD} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px]">
            <div><dt className="text-muted">Skewness</dt><dd className="font-semibold">{stats.skew.toFixed(2)}</dd></div>
            <div><dt className="text-muted">Kurtosis</dt><dd className="font-semibold">{stats.kurtosis.toFixed(2)}</dd></div>
            <div><dt className="text-muted">P95</dt><dd className="font-semibold">{fmtCompact(stats.p95)}</dd></div>
          </dl>
        </Card>
      </div>

      {/* Correlation */}
      {corr && (
        <Card className="mt-5">
          <CardHeader title="Automated Column Correlation Matrix" subtitle="Pearson r between numeric columns (−1 = opposite, 0 = unrelated, +1 = move together)" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-separate border-spacing-1 text-center font-mono text-xs">
              <thead>
                <tr>
                  <th className="px-2 py-1.5 text-left font-medium text-muted">Field</th>
                  {corr.cols.map((c) => <th key={c} className="px-2 py-1.5 font-medium text-muted">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {corr.cols.map((rowName, i) => (
                  <tr key={rowName}>
                    <th className="whitespace-nowrap px-2 py-2 text-left font-medium">{rowName}</th>
                    {corr.cols.map((_, j) => {
                      const r = corr.matrix[i][j];
                      const diag = i === j;
                      const bg = diag ? GREEN : r === null ? "#F1F7F5" : r >= 0 ? `rgba(46,125,105,${Math.min(0.85, Math.abs(r) * 0.85)})` : `rgba(180,35,24,${Math.min(0.6, Math.abs(r) * 0.6)})`;
                      const light = diag || (r !== null && r > 0.6);
                      return (
                        <td key={j} title={r === null ? "not enough data" : `${rowName} vs ${corr.cols[j]}: ${strength(r)}`} className="rounded-md px-2 py-2.5 font-medium tabular-nums" style={{ background: bg, color: light ? "#fff" : "#1B2524" }}>
                          {r === null ? "—" : (r > 0 && !diag ? "+" : "") + r.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] text-muted">Green = positive · Red = negative · Showing up to 8 numeric columns.</p>
            <Button onClick={() => router.push("/export")}>Proceed to export hub <ArrowRight size={15} /></Button>
          </div>
        </Card>
      )}
    </>
  );
}
