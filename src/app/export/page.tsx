"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, FileOutput, GitBranch, Layers, ShieldCheck, Terminal, TriangleAlert, WandSparkles } from "lucide-react";
import { useLoaded } from "@/context/DatasetContext";
import { Badge, Button, Card, CardHeader, Eyebrow, Guard, LinkButton, PageHeader, cx } from "@/components/ui";
import { fmtBytes, fmtNum } from "@/lib/format";
import { downloadText, pandasSnippet, toDelimited, toJson, type ExportFormat } from "@/lib/export";
import { anyEnabled } from "@/lib/clean";

export default function ExportPage() {
  return (
    <Guard>
      <ExportView />
    </Guard>
  );
}

const FORMATS: { id: ExportFormat; title: string; ext: string; note: string }[] = [
  { id: "csv", title: "Clean CSV", ext: ".csv", note: "Works everywhere" },
  { id: "tsv", title: "Tab-separated", ext: ".tsv", note: "Excel / Sheets" },
  { id: "json", title: "JSON records", ext: ".json", note: "APIs & apps" },
];

function ExportView() {
  const router = useRouter();
  const { dataset, rawProfile, clean, cleanProfile, opts, applyAll } = useLoaded();
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [delimiter, setDelimiter] = useState(",");
  const [bom, setBom] = useState(true);
  const [customName, setCustomName] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const baseName = customName ?? `${dataset.name.replace(/\.[^.]+$/, "")}_cleaned`;
  const ext = FORMATS.find((f) => f.id === format)!.ext;
  const fileName = `${baseName}${ext}`;
  const sep = format === "tsv" ? "\t" : delimiter;

  const make = (rows: typeof clean.rows) =>
    format === "json" ? toJson(dataset.columns, rows, cleanProfile) : toDelimited(dataset.columns, rows, sep, bom);

  // Rough size estimate from the first 200 rows (cheap even for huge files)
  const estimate = useMemo(() => {
    const sample = clean.rows.slice(0, 200);
    if (!sample.length) return 0;
    const bytes = new Blob([make(sample)]).size;
    return (bytes / sample.length) * clean.rows.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clean.rows, format, sep, bom]);

  const download = () => {
    const mime = format === "json" ? "application/json" : format === "tsv" ? "text/tab-separated-values" : "text/csv";
    downloadText(fileName, make(clean.rows), mime);
  };

  const snippet = pandasSnippet(`${baseName}.csv`, cleanProfile, clean.rows.length);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard can be blocked – ignore */
    }
  };

  // ── Diff data: show rows that were changed or removed ──
  const diff = useMemo(() => {
    const flagged = [...new Set([...clean.removed, ...clean.changes.keys()])].sort((a, b) => a - b).slice(0, 8);
    const idxs = flagged.length ? flagged : dataset.rows.slice(0, 8).map((_, i) => i);
    const changedCols = new Set<string>();
    for (const i of idxs) for (const c of clean.changes.get(i)?.keys() ?? []) changedCols.add(c);
    const first = dataset.columns[0];
    const picked = new Set([first, ...dataset.columns.filter((c) => changedCols.has(c)), ...dataset.columns]);
    const cols = dataset.columns.filter((c) => [...picked].slice(0, 6).includes(c));
    const cleanedAt = new Map(clean.origIndex.map((o, i) => [o, i]));
    return { idxs, cols, cleanedAt, flagged: flagged.length > 0 };
  }, [clean, dataset]);

  const normalized = clean.counts.currency + clean.counts.dates + clean.counts.trimmed + clean.counts.nulls;
  const nothingApplied = !anyEnabled(opts);

  return (
    <>
      <PageHeader
        eyebrow="Step 4 · Export pipeline"
        title="Cleaned Dataset & Export Hub"
        description="Review what changed between the raw and sanitised data, then download the cleaned file."
        actions={<Button onClick={download}><Download size={15} /> Jump to download</Button>}
      />

      {nothingApplied && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 border-[#EAD684] bg-cream/60">
          <p className="flex items-center gap-2.5 text-sm"><TriangleAlert size={17} /> No fixes are applied yet, so this export is identical to your upload.</p>
          <Button variant="primary" onClick={applyAll}><WandSparkles size={15} /> Apply all fixes</Button>
        </Card>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Deduplication", `${fmtNum(clean.counts.duplicates, 0)} rows dropped`, "Exact copies removed"],
          ["Imputations", `${fmtNum(clean.counts.imputed, 0)} cells filled`, "Median / most common"],
          ["Normalised values", `${fmtNum(normalized, 0)} cells`, "Numbers, dates, spaces, nulls"],
          ["Integrity score", `${cleanProfile.score.toFixed(1)}%`, `${fmtNum(clean.rows.length, 0)} rows ready · was ${rawProfile.score.toFixed(1)}%`],
        ].map(([k, v, sub]) => (
          <Card key={k} className="p-4">
            <Eyebrow>{k}</Eyebrow>
            <p className="mt-2 text-xl font-semibold tabular-nums">{v}</p>
            <p className="mt-1 font-mono text-[11px] text-muted">{sub}</p>
          </Card>
        ))}
      </div>

      {/* Diff inspector */}
      <Card className="mt-5">
        <CardHeader
          icon={<Layers size={17} />}
          title="Side-by-side Data Diff Inspector"
          subtitle={diff.flagged ? "Showing the first rows that were changed or removed" : "No changes yet – showing the first rows"}
          right={
            <div className="flex flex-wrap gap-3 font-mono text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-danger-soft ring-1 ring-danger/30" /> Removed / original</span>
              <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-cream ring-1 ring-[#EAD684]" /> Changed</span>
            </div>
          }
        />
        <div className="grid gap-4 xl:grid-cols-2">
          {(["raw", "clean"] as const).map((side) => (
            <div key={side} className="min-w-0 overflow-hidden rounded-xl border border-line">
              <div className={cx("flex items-center justify-between px-3 py-2 text-xs font-semibold", side === "raw" ? "bg-canvas" : "bg-mint")}>
                <span className="flex items-center gap-1.5">{side === "raw" ? "Raw ingested data" : <><ShieldCheck size={14} /> Sanitised dataset</>}</span>
                <Badge tone={side === "raw" ? "danger" : "green"}>
                  {side === "raw" ? `${fmtNum(dataset.rows.length, 0)} rows` : `${fmtNum(clean.rows.length, 0)} rows`}
                </Badge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left font-mono text-[11.5px]">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="px-2.5 py-2 font-medium">#</th>
                      {diff.cols.map((c) => <th key={c} className="whitespace-nowrap px-2.5 font-medium">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {diff.idxs.map((i) => {
                      const removed = clean.removed.has(i);
                      const ch = clean.changes.get(i);
                      const cleanedRow = clean.rows[diff.cleanedAt.get(i) ?? -1];
                      return (
                        <tr key={i} className={cx("border-b border-line/60 last:border-0", side === "raw" && removed && "bg-danger-soft")}>
                          <td className="px-2.5 py-2 text-muted">{i + 1}</td>
                          {side === "clean" && removed ? (
                            <td colSpan={diff.cols.length} className="px-2.5 py-2 italic text-muted">— duplicate dropped —</td>
                          ) : (
                            diff.cols.map((c) => {
                              const changed = ch?.has(c);
                              const v = side === "raw" ? dataset.rows[i][c] : cleanedRow?.[c] ?? "";
                              return (
                                <td key={c} className={cx("whitespace-nowrap px-2.5 py-2", changed && (side === "raw" ? "bg-danger-soft text-danger" : "bg-cream"))}>
                                  {v === "" ? <span className="text-muted">∅</span> : v}
                                </td>
                              );
                            })
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        {/* Audit trail */}
        <Card>
          <CardHeader icon={<GitBranch size={17} />} title="Transformation Audit Trail" right={<Badge tone="outline">{clean.steps.length} steps committed</Badge>} />
          <ol className="space-y-4 border-l border-line pl-5">
            <li className="relative">
              <i className="absolute -left-[27px] top-1 size-3 rounded-full bg-brand ring-4 ring-white" />
              <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider text-muted"><span>Step 00 · Ingest</span><span>{dataset.parseMs} ms</span></div>
              <p className="mt-1 text-[13px]">Parsed <b>{dataset.name}</b> — {fmtNum(dataset.rows.length, 0)} rows, {dataset.columns.length} columns.</p>
            </li>
            {clean.steps.map((s, i) => (
              <li key={s.id} className="relative">
                <i className="absolute -left-[27px] top-1 size-3 rounded-full bg-brand-2 ring-4 ring-white" />
                <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider text-muted"><span>Step {String(i + 1).padStart(2, "0")} · {s.title}</span><span>{s.ms} ms</span></div>
                <p className="mt-1 text-[13px] text-ink/85">{s.detail}</p>
              </li>
            ))}
            {!clean.steps.length && <li className="text-[13px] text-muted">No transformations yet. Apply fixes on the Data Health page.</li>}
          </ol>
        </Card>

        {/* Export config */}
        <Card>
          <CardHeader icon={<FileOutput size={17} />} title="Export Configuration" right={<Badge tone="outline">≈ {fmtBytes(estimate)}</Badge>} />
          <Eyebrow>Target file format</Eyebrow>
          <div className="mt-2 grid grid-cols-3 gap-2.5">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                aria-pressed={format === f.id}
                onClick={() => setFormat(f.id)}
                className={cx("rounded-xl border p-3 text-left transition", format === f.id ? "border-brand bg-brand text-white" : "border-line bg-white hover:bg-mint")}
              >
                <p className="text-sm font-semibold">{f.title}</p>
                <p className={cx("mt-1 font-mono text-[11px]", format === f.id ? "text-cream/80" : "text-muted")}>{f.ext} · {f.note}</p>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <Eyebrow>File name</Eyebrow>
              <input value={baseName} onChange={(e) => setCustomName(e.target.value.replace(/[^\w.\- ]/g, ""))} className="mt-1.5 w-full rounded-lg border border-line px-3 py-2 font-mono text-xs" />
            </label>
            <label className="block">
              <Eyebrow>Delimiter (CSV)</Eyebrow>
              <select disabled={format !== "csv"} value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 font-mono text-xs disabled:opacity-50">
                <option value=",">Comma ( , )</option>
                <option value=";">Semicolon ( ; )</option>
                <option value="|">Pipe ( | )</option>
              </select>
            </label>
          </div>
          <label className={cx("mt-3 flex items-start gap-2.5 rounded-lg bg-canvas p-3 text-xs", format === "json" && "opacity-50")}>
            <input type="checkbox" checked={bom} disabled={format === "json"} onChange={(e) => setBom(e.target.checked)} className="mt-0.5 accent-[#013E37]" />
            <span><b>Excel-friendly encoding (UTF-8 BOM)</b><br /><span className="text-muted">Keeps accents and symbols correct when double-clicking the file in Excel.</span></span>
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={download} className="px-5 py-3"><Download size={16} /> Download {fileName}</Button>
            <span className="font-mono text-[11px] text-muted">{fmtNum(clean.rows.length, 0)} rows · {dataset.columns.length} columns</span>
          </div>
        </Card>
      </div>

      {/* Code snippet */}
      <section className="mt-5 rounded-2xl bg-brand p-5 text-white">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-semibold"><Terminal size={17} /> Copy Python / pandas loading code</h3>
          <button onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20">
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy code</>}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-xl bg-[#1B2524] p-4 font-mono text-xs leading-relaxed text-cream/95"><code>{snippet}</code></pre>
      </section>

      <div className="mt-5 flex justify-between">
        <LinkButton href="/insights" variant="secondary">← Back to insights</LinkButton>
        <Button variant="secondary" onClick={() => router.push("/upload")}>Analyse another file</Button>
      </div>
    </>
  );
}
