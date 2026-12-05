"use client";
import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleCheck, CloudUpload, Database, FileText, Lightbulb, RotateCcw, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { useDataset } from "@/context/DatasetContext";
import { Badge, Button, Card, CardHeader, Eyebrow, PageHeader, ProgressBar, cx } from "@/components/ui";
import { fmtAgo, fmtBytes, fmtNum } from "@/lib/format";
import { delimiterLabel } from "@/lib/parse";

export default function UploadPage() {
  const { dataset, rawProfile, history, loading, error, loadFile, loadSample, open, remove } = useDataset();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) loadFile(f);
  };

  const filled = rawProfile ? rawProfile.totalCells - rawProfile.missingCells : 0;
  const confidence = rawProfile && filled ? Math.max(0, 100 - (rawProfile.typeAlerts / filled) * 100) : 100;

  return (
    <>
      <PageHeader
        eyebrow="Step 1 · Ingestion pipeline"
        title="Upload & Ingest Datasets"
        description="Drop a CSV, TSV or Excel file to parse it instantly in your browser, detect the schema and score its readiness for analysis."
        actions={
          <Button variant="secondary" onClick={loadSample}>
            <Database size={15} /> Load E-Commerce Sales 2024 demo
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        {/* Drop zone */}
        <Card
          className={cx("flex min-h-[300px] flex-col items-center justify-center text-center transition", dragging && "border-brand-2 bg-mint")}
        >
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className="flex w-full flex-1 flex-col items-center justify-center"
          >
            <span className="mb-5 grid size-16 place-items-center rounded-2xl bg-mint text-brand"><CloudUpload size={30} /></span>
            <h2 className="text-xl font-semibold">{loading ? "Parsing…" : "Drag and drop your files here"}</h2>
            <p className="mt-1.5 text-sm text-muted">
              or{" "}
              <button onClick={() => inputRef.current?.click()} className="font-medium text-ink underline underline-offset-2 hover:text-brand-2">
                Browse files
              </button>{" "}
              from your computer
            </p>
            <input
              ref={inputRef}
              type="file"
              hidden
              accept=".csv,.tsv,.txt,.xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(f);
                e.target.value = ""; // allow re-uploading the same file
              }}
            />
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {[".CSV", ".TSV", ".XLSX", "Max 50MB"].map((t) => <Badge key={t} className="bg-mint text-muted">{t}</Badge>)}
            </div>
            <p className="mt-5 inline-flex items-center gap-2 rounded-lg bg-canvas px-3 py-1.5 font-mono text-[11px] text-muted">
              <ShieldCheck size={14} /> Zero-server transmission: data is parsed and kept in your browser
            </p>
            {error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          </div>
        </Card>

        {/* Telemetry */}
        <Card>
          <CardHeader
            icon={<Sparkles size={17} />}
            title="Pre-flight Dataset Telemetry"
            right={<Badge tone="outline">{dataset ? "Schema ready" : "Waiting for file"}</Badge>}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-canvas p-4">
              <Eyebrow>Type confidence</Eyebrow>
              <p className="mt-2 text-3xl font-semibold tabular-nums">{dataset ? `${confidence.toFixed(1)}%` : "—"}</p>
              <div className="mt-3"><ProgressBar value={dataset ? confidence : 0} /></div>
            </div>
            <div className="rounded-xl bg-canvas p-4">
              <Eyebrow>Completeness</Eyebrow>
              <p className="mt-2 text-3xl font-semibold tabular-nums">
                {rawProfile ? `${(100 - (rawProfile.missingCells / Math.max(1, rawProfile.totalCells)) * 100).toFixed(1)}%` : "—"}
              </p>
              <div className="mt-3"><ProgressBar tone="gold" value={rawProfile ? 100 - (rawProfile.missingCells / Math.max(1, rawProfile.totalCells)) * 100 : 0} /></div>
            </div>
          </div>
          <div className="mt-3 flex gap-3 rounded-xl bg-canvas p-4 text-sm">
            <CircleCheck size={18} className="mt-0.5 shrink-0 text-brand-2" />
            <div>
              <p className="font-semibold">
                {!rawProfile ? "No file analysed yet" : rawProfile.typeAlerts === 0 ? "Zero schema conflicts found" : `${fmtNum(rawProfile.typeAlerts, 0)} cells don't match their column type`}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {rawProfile ? `${rawProfile.duplicateRows} duplicate rows and ${fmtNum(rawProfile.missingCells, 0)} empty cells detected.` : "Upload a file or load the demo to see live results."}
              </p>
            </div>
          </div>
          <button
            disabled={!dataset}
            onClick={() => router.push("/health")}
            className="mt-3 flex w-full items-center justify-between rounded-xl bg-brand px-4 py-3.5 text-left text-sm font-semibold text-white transition hover:bg-brand-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex items-center gap-2.5"><ArrowRight size={17} /> Proceed to Data Health Inspector</span>
            <Badge tone="cream" className="font-semibold">AUTO-SCAN READY</Badge>
          </button>
          <div className="mt-3 flex gap-3 rounded-xl bg-mint p-4 text-xs text-muted">
            <Lightbulb size={16} className="mt-0.5 shrink-0 text-brand" />
            <p><b className="text-ink">Pro tip:</b> text fields containing commas or line breaks are handled automatically by PapaParse&apos;s quote-aware parser.</p>
          </div>
        </Card>
      </div>

      {dataset && rawProfile && (
        <>
          <Card className="mt-5">
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid size-11 place-items-center rounded-xl bg-mint text-brand"><FileText size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{dataset.name}</p>
                <p className="font-mono text-[11px] text-muted">
                  {fmtBytes(dataset.size)} · Delimiter: {delimiterLabel(dataset.delimiter)} · Encoding: {dataset.encoding}
                </p>
              </div>
              <Badge tone="green">100% PARSED</Badge>
            </div>
            <div className="mt-4"><ProgressBar value={100} /></div>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ["Rows indexed", fmtNum(dataset.rows.length, 0)],
                ["Parse latency", `${dataset.parseMs} ms`],
                ["Total columns", `${dataset.columns.length} detected`],
                ["Missing cells", fmtNum(rawProfile.missingCells, 0)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-canvas p-3.5">
                  <Eyebrow>{k}</Eyebrow>
                  <p className="mt-1.5 text-lg font-semibold tabular-nums">{v}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="mt-5">
            <CardHeader
              icon={<Database size={17} />}
              title="Initial Preview · First 5 Rows"
              right={<Badge tone="outline">Showing {dataset.columns.length} inferred columns</Badge>}
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line">
                    {rawProfile.columns.map((c) => (
                      <th key={c.name} className="whitespace-nowrap px-3 py-2.5 align-bottom">
                        <Badge className="mb-1 bg-mint uppercase text-muted">{c.type}</Badge>
                        <div className="font-medium text-ink">{c.name}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataset.rows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-b border-line/70 last:border-0">
                      {dataset.columns.map((c) => (
                        <td key={c} className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">
                          {r[c] === "" ? <span className="text-danger">empty</span> : r[c]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 font-mono text-[11px] text-muted">
              Displaying rows 1–5 ({fmtNum(Math.max(0, dataset.rows.length - 5), 0)} more rows held in memory)
            </p>
          </Card>
        </>
      )}

      {history.length > 0 && (
        <Card className="mt-5">
          <CardHeader icon={<RotateCcw size={17} />} title="Recent Uploads · Cached Datasets" right={<Badge tone="outline">Session cache: {history.length} items</Badge>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">Dataset file</th>
                  <th className="px-3 font-medium">Size</th>
                  <th className="px-3 font-medium">Rows</th>
                  <th className="px-3 font-medium">Health</th>
                  <th className="px-3 font-medium">Parsed</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {history.map(({ dataset: d, profile: p }) => (
                  <tr key={d.id} className={cx("border-b border-line/70 last:border-0", d.id === dataset?.id && "bg-canvas")}>
                    <td className="py-3 pr-3"><span className="font-medium">{d.name}</span></td>
                    <td className="px-3 font-mono text-xs">{fmtBytes(d.size)}</td>
                    <td className="px-3 font-mono text-xs">{fmtNum(d.rows.length, 0)}</td>
                    <td className="px-3">
                      <Badge tone={p.score >= 90 ? "green" : p.score >= 75 ? "cream" : "danger"}>{p.score.toFixed(1)} · {p.grade}</Badge>
                    </td>
                    <td className="px-3 font-mono text-xs text-muted">{fmtAgo(d.parsedAt)}</td>
                    <td className="space-x-1 whitespace-nowrap py-2 text-right">
                      <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => { open(d.id); router.push("/health"); }}>Open inspector</Button>
                      <button aria-label={`Remove ${d.name}`} onClick={() => remove(d.id)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
