"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Calendar, Download, DollarSign, Eraser, Lightbulb, RotateCcw, Scissors, Sigma, TableProperties, TriangleAlert, WandSparkles, Check } from "lucide-react";
import { useLoaded } from "@/context/DatasetContext";
import { Badge, Button, Card, CardHeader, Eyebrow, Guard, PageHeader, ProgressBar, cx } from "@/components/ui";
import { fmtCompact, fmtNum } from "@/lib/format";
import { downloadText } from "@/lib/export";
import { MISSING_TOKENS } from "@/lib/values";
import type { CleanOptions } from "@/lib/clean";
import type { ColumnProfile, ColumnStatus } from "@/lib/profile";

export default function HealthPage() {
  return (
    <Guard>
      <HealthView />
    </Guard>
  );
}

const statusTone: Record<ColumnStatus, "green" | "cream" | "danger"> = { healthy: "green", missing: "cream", format: "cream", invalid: "danger" };

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,239,179,0.18)" strokeWidth="9" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="#FFEFB3" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: "stroke-dashoffset .6s ease" }} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-[28px] font-semibold leading-none text-cream tabular-nums">{score.toFixed(1)}%</p>
        <p className="mt-1 font-mono text-[10px] tracking-widest text-cream/70">GRADE {grade}</p>
      </div>
    </div>
  );
}

const RECIPES: { id: keyof CleanOptions; label: string; icon: typeof Scissors; count: (c: { trimmed: number; nulls: number; currency: number; dates: number; duplicates: number; imputed: number }) => number }[] = [
  { id: "dedupe", label: "Deduplicate", icon: Eraser, count: (c) => c.duplicates },
  { id: "impute", label: "Impute missing", icon: Sigma, count: (c) => c.imputed },
  { id: "trim", label: "Trim whitespace & nulls", icon: Scissors, count: (c) => c.trimmed + c.nulls },
  { id: "currency", label: "Standardise numbers", icon: DollarSign, count: (c) => c.currency },
  { id: "dates", label: "Standardise dates", icon: Calendar, count: (c) => c.dates },
];

function recommendedFix(col: ColumnProfile): keyof CleanOptions | null {
  if (col.type === "date" && col.formatIssues) return "dates";
  if ((col.type === "integer" || col.type === "float") && col.formatIssues) return "currency";
  if (col.missing > 0 && ["integer", "float", "categorical", "boolean"].includes(col.type)) return "impute";
  return null;
}

function HealthView() {
  const router = useRouter();
  const { dataset, rawProfile, cleanProfile, clean, potential, opts, toggle, applyAll, resetFixes } = useLoaded();
  const [selected, setSelected] = useState(() => (rawProfile.columns.find((c) => c.status !== "healthy") ?? rawProfile.columns[0]).name);

  const col = cleanProfile.columns.find((c) => c.name === selected) ?? cleanProfile.columns[0];
  const rawCol = rawProfile.columns.find((c) => c.name === col.name) ?? rawProfile.columns[0];
  const fix = recommendedFix(rawCol);
  const available = RECIPES.filter((r) => r.count(potential.counts) > 0);
  const allOn = available.length > 0 && available.every((r) => opts[r.id]);
  const score = cleanProfile.score;

  const exportReport = () =>
    downloadText(
      `${dataset.name.replace(/\.[^.]+$/, "")}_health_report.json`,
      JSON.stringify(
        {
          file: dataset.name,
          rows: rawProfile.rows,
          score: rawProfile.score,
          grade: rawProfile.grade,
          missingCells: rawProfile.missingCells,
          duplicateRows: rawProfile.duplicateRows,
          typeAlerts: rawProfile.typeAlerts,
          columns: rawProfile.columns.map(({ name, type, completeness, status, missing, formatIssues, invalid, unique }) => ({ name, type, completeness: +completeness.toFixed(2), status, missing, formatIssues, invalid, unique })),
        },
        null,
        2,
      ),
      "application/json",
    );

  return (
    <>
      <PageHeader
        eyebrow={`Step 2 · Active session: ${dataset.name}`}
        title="Data Health & Quality Inspector"
        description="Automated validation, schema mismatch detection and one-click tabular clean-up."
        actions={<Badge tone="outline" className="py-1.5">Scanned {fmtNum(dataset.rows.length, 0)} rows × {dataset.columns.length} columns</Badge>}
      />

      {/* Score banner */}
      <section className="rounded-2xl bg-brand p-6 text-white">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing score={score} grade={cleanProfile.grade} />
          <div className="min-w-[220px] flex-1">
            <Badge tone="cream" className="mb-2">● {score >= 90 ? "Production ready" : score >= 75 ? "Needs light cleaning" : "Needs cleaning"}</Badge>
            <h2 className="text-2xl font-semibold">{score >= 90 ? "High Integrity Score" : score >= 75 ? "Moderate Integrity Score" : "Low Integrity Score"}</h2>
            <p className="mt-1.5 max-w-xs text-sm text-white/70">
              {rawProfile.score !== score
                ? `Improved from ${rawProfile.score.toFixed(1)}% after applying fixes.`
                : "Missing cells, duplicate rows and mismatched values each lower the score. Apply the fixes below to raise it."}
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-3 md:w-auto md:grid-cols-4">
            {[
              ["Total rows", fmtNum(cleanProfile.rows, 0), `${dataset.columns.length} columns`],
              ["Missing cells", fmtNum(cleanProfile.missingCells, 0), `${((cleanProfile.missingCells / Math.max(1, cleanProfile.totalCells)) * 100).toFixed(2)}% of cells`],
              ["Duplicates", fmtNum(cleanProfile.duplicateRows, 0), "Exact row copies"],
              ["Type alerts", fmtNum(cleanProfile.typeAlerts, 0), "Format / invalid cells"],
            ].map(([k, v, sub]) => (
              <div key={k} className="min-w-32 rounded-xl bg-white/[0.07] p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-cream/70">{k}</p>
                <p className="mt-1.5 text-2xl font-semibold tabular-nums">{v}</p>
                <p className="mt-0.5 text-[11px] text-white/55">{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Remediation recipes */}
      <Card className="mt-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-2 flex items-center gap-2.5">
            <WandSparkles size={19} className="text-brand" />
            <div>
              <h3 className="text-[15px] font-semibold leading-tight">Suggested Remediation Recipes</h3>
              <p className="text-xs text-muted">{available.length} available · toggle each one</p>
            </div>
          </div>
          <Button onClick={allOn ? resetFixes : applyAll} disabled={!available.length}>
            {allOn ? <><Check size={15} /> All fixes applied</> : <><WandSparkles size={15} /> Auto-Fix All Recommendations</>}
          </Button>
          {available.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              aria-pressed={opts[id]}
              onClick={() => toggle(id)}
              className={cx("inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-medium transition", opts[id] ? "border-brand bg-cream text-ink" : "border-line bg-white hover:bg-mint")}
            >
              {opts[id] ? <Check size={14} /> : <Icon size={14} />} {label} ({fmtNum(count(potential.counts), 0)})
            </button>
          ))}
          {Object.values(opts).some(Boolean) && (
            <Button variant="ghost" onClick={resetFixes}><RotateCcw size={14} /> Reset</Button>
          )}
        </div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.9fr_1fr]">
        {/* Schema matrix */}
        <Card className="min-w-0">
          <CardHeader icon={<TableProperties size={17} />} title="Column Schema & Type Matrix" right={<Badge tone="outline">{cleanProfile.cols} of {cleanProfile.cols} columns parsed</Badge>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-canvas font-mono text-[10px] uppercase tracking-wider text-muted">
                  <th className="px-3 py-2.5 font-medium">Column</th>
                  <th className="px-3 font-medium">Detected type</th>
                  <th className="px-3 font-medium">Completeness</th>
                  <th className="px-3 font-medium">Health</th>
                </tr>
              </thead>
              <tbody>
                {cleanProfile.columns.map((c) => (
                  <tr
                    key={c.name}
                    onClick={() => setSelected(c.name)}
                    className={cx("cursor-pointer border-b border-line/70 transition last:border-0 hover:bg-canvas", c.name === col.name && "bg-cream/40")}
                  >
                    <td className="px-3 py-3 font-mono text-xs font-medium">
                      <button className="text-left" aria-label={`Inspect ${c.name}`} onClick={() => setSelected(c.name)}>{c.name}</button>
                    </td>
                    <td className="px-3"><Badge className="bg-mint uppercase text-muted">{c.type}</Badge></td>
                    <td className="px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-14"><ProgressBar value={c.completeness} tone={c.completeness < 100 ? "gold" : "brand"} /></div>
                        <span className="font-mono text-xs tabular-nums">{c.completeness.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="px-3"><Badge tone={statusTone[c.status]}>{c.statusLabel}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-canvas px-3 py-2 font-mono text-[11px] text-muted">
            <Lightbulb size={14} className="mt-0.5 shrink-0" /> Click any row to open the diagnostic drawer. Types are inferred from the actual values, not the file extension.
          </p>
        </Card>

        {/* Diagnostic drawer */}
        <Card className="min-w-0">
          <Eyebrow>Diagnostic drawer</Eyebrow>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-lg font-semibold">{col.name}</h3>
            <Badge className="bg-mint uppercase text-muted">{col.type}</Badge>
          </div>

          <div className={cx("mt-4 flex gap-2.5 rounded-xl border p-3.5 text-[13px]", rawCol.status === "healthy" ? "border-line bg-canvas" : rawCol.status === "invalid" ? "border-danger/30 bg-danger-soft" : "border-[#EAD684] bg-cream/50")}>
            <TriangleAlert size={17} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">{rawCol.status === "healthy" ? "No problems found" : rawCol.statusLabel}</p>
              <p className="mt-1 text-xs text-ink/70">
                {rawCol.status === "healthy" && "Every non-empty value matches the detected type."}
                {rawCol.formatIssues > 0 && rawCol.type === "date" && `${rawCol.formatIssues} dates are not written as YYYY-MM-DD. `}
                {rawCol.formatIssues > 0 && rawCol.type !== "date" && `${rawCol.formatIssues} numbers are stored as text with symbols or thousands separators. `}
                {rawCol.invalid > 0 && `${rawCol.invalid} values cannot be read as ${rawCol.type} and need a manual check. `}
                {rawCol.missing > 0 && `${rawCol.missing} cells are empty or null-like.`}
              </p>
            </div>
          </div>

          {rawCol.dateFormats && (
            <div className="mt-5">
              <Eyebrow>Format distribution</Eyebrow>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-mint">
                {(["iso", "slash", "text"] as const).map((k, i) => (
                  <div key={k} style={{ width: `${(rawCol.dateFormats![k] / Math.max(1, rawCol.total - rawCol.missing)) * 100}%` }} className={["bg-brand", "bg-gold", "bg-brand-2"][i]} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
                <span>● ISO ({rawCol.dateFormats.iso})</span>
                <span className="text-gold">● 09/14/2023 style ({rawCol.dateFormats.slash})</span>
                <span className="text-brand-2">● “Sep 14, 2023” ({rawCol.dateFormats.text})</span>
              </div>
              {rawCol.dateRange && <p className="mt-2 font-mono text-[11px] text-muted">Range: {rawCol.dateRange[0]} → {rawCol.dateRange[1]}</p>}
            </div>
          )}

          {rawCol.numeric && (
            <div className="mt-5 grid grid-cols-4 gap-2">
              {[["Min", rawCol.numeric.min], ["Median", rawCol.numeric.median], ["Mean", rawCol.numeric.mean], ["Max", rawCol.numeric.max]].map(([k, v]) => (
                <div key={k as string} className="rounded-lg bg-canvas p-2.5">
                  <Eyebrow className="text-[9px]">{k as string}</Eyebrow>
                  <p className="mt-1 font-mono text-[13px] font-semibold">{fmtCompact(v as number)}</p>
                </div>
              ))}
            </div>
          )}

          {!rawCol.numeric && !rawCol.dateFormats && rawCol.topValues.length > 0 && (
            <div className="mt-5">
              <Eyebrow>Most common values</Eyebrow>
              <ul className="mt-2 space-y-1.5">
                {rawCol.topValues.slice(0, 5).map((t) => (
                  <li key={t.value} className="flex items-center gap-2.5 text-xs">
                    <span className="w-28 truncate font-mono">{t.value}</span>
                    <div className="flex-1"><ProgressBar value={(t.count / rawCol.topValues[0].count) * 100} /></div>
                    <span className="w-10 text-right font-mono text-muted">{t.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rawCol.anomalies.length > 0 && (
            <div className="mt-5">
              <Eyebrow>Target anomaly indices</Eyebrow>
              <table className="mt-2 w-full text-left font-mono text-xs">
                <thead className="bg-canvas text-[10px] uppercase tracking-wider text-muted">
                  <tr><th className="px-2.5 py-1.5 font-medium">Row</th><th className="font-medium">Raw value</th><th className="px-2.5 text-right font-medium">Fixed</th></tr>
                </thead>
                <tbody>
                  {rawCol.anomalies.slice(0, 5).map((a) => (
                    <tr key={a.rowIndex} className="border-b border-line/70 last:border-0">
                      <td className="px-2.5 py-1.5 text-muted">#{a.rowIndex + 1}</td>
                      <td className="max-w-32 truncate text-danger">{a.raw}</td>
                      <td className="px-2.5 text-right">{a.fixed ?? "manual check"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {fix && !opts[fix] && rawCol.status !== "healthy" && (
            <Button variant="accent" className="mt-5 w-full" onClick={() => toggle(fix)}>
              <WandSparkles size={15} /> Apply recommended fix
            </Button>
          )}
        </Card>
      </div>

      {/* Log */}
      <Card className="mt-5">
        <CardHeader title="Automated Ingestion Log" right={<Badge tone="outline">Browser main thread</Badge>} />
        <dl className="grid gap-x-8 gap-y-2 font-mono text-xs sm:grid-cols-2">
          {[
            ["Duplicate rule", "All columns identical (trimmed)"],
            ["Null-like tokens", MISSING_TOKENS.filter(Boolean).join(", ") + ", empty"],
            ["Type detection", "Every non-empty cell, ≥80% match"],
            ["Fixes applied", Object.entries(opts).filter(([, v]) => v).map(([k]) => k).join(", ") || "none yet"],
            ["Rows after fixes", fmtNum(clean.rows.length, 0)],
            ["Original health", `${rawProfile.score.toFixed(1)}% (${rawProfile.grade})`],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line/70 py-1.5">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-cream text-brand"><WandSparkles size={20} /></span>
          <div>
            <h3 className="font-semibold">Ready for insights?</h3>
            <p className="text-xs text-muted">Applying fixes builds a clean copy of your data for charts and export. Your original is never changed.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportReport}><Download size={14} /> Export health report (JSON)</Button>
          <Button onClick={() => { if (!Object.values(opts).some(Boolean)) applyAll(); router.push("/insights"); }}>
            Apply fixes & view insights <ArrowRight size={15} />
          </Button>
        </div>
      </Card>
    </>
  );
}
