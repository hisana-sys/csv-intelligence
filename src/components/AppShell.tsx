"use client";
// The frame around every page: sidebar (desktop), top bar, mobile nav.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BookOpen, ChartColumn, ChevronsUpDown, CloudUpload, FileOutput, Lock, Stethoscope, Zap } from "lucide-react";
import { useDataset } from "@/context/DatasetContext";
import { siteConfig } from "@/config";
import { cx } from "./ui";
import { fmtBytes, fmtNum } from "@/lib/format";

const NAV = [
  { href: "/upload", label: "Upload & Ingest", icon: CloudUpload },
  { href: "/health", label: "Data Health & Quality", icon: Stethoscope },
  { href: "/insights", label: "Insights & Visuals", icon: ChartColumn },
  { href: "/export", label: "Export & Pipeline", icon: FileOutput },
];

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
        <rect width="38" height="38" rx="10" fill="#013E37" />
        <rect x="9" y="19" width="4.5" height="10" rx="1.2" fill="#FFEFB3" />
        <rect x="16.7" y="12" width="4.5" height="17" rx="1.2" fill="#FFEFB3" />
        <rect x="24.5" y="16" width="4.5" height="13" rx="1.2" fill="#2E7D69" />
        <circle cx="29" cy="10" r="2.6" fill="#FFEFB3" />
      </svg>
      <div className="leading-tight">
        <p className="text-[15px] font-semibold text-ink">{siteConfig.appName}</p>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{siteConfig.tagline}</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { dataset, history, open } = useDataset();
  const initials = siteConfig.ownerName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      {/* ── Sidebar (desktop) ── */}
      <aside className="hidden border-r border-line bg-[#E9F3F0] lg:flex lg:flex-col lg:px-4 lg:py-5">
        <Link href="/upload"><Logo /></Link>

        <div className="relative mt-6">
          <p className="absolute left-3 top-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">Active file</p>
          <select
            aria-label="Active file"
            value={dataset?.id ?? ""}
            onChange={(e) => e.target.value && open(e.target.value)}
            className="w-full appearance-none truncate rounded-xl border border-line bg-white px-3 pb-1.5 pt-5 pr-8 text-[13px] font-medium text-ink"
          >
            {!dataset && <option value="">No file loaded</option>}
            {history.map((h) => (
              <option key={h.dataset.id} value={h.dataset.id}>{h.dataset.name}</option>
            ))}
          </select>
          <ChevronsUpDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
        </div>

        <nav className="mt-6 flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active ? "bg-brand text-white" : "text-ink/80 hover:bg-white/70",
                )}
              >
                <Icon size={18} /> {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-4">
          <div className="rounded-xl bg-mint p-3 font-mono text-[11px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-ink">
              <span className="size-1.5 rounded-full bg-gold" /> Engine active
            </p>
            <p className="mt-1">
              PapaParse v5 · {dataset ? `${fmtNum(dataset.rows.length, 0)} rows` : "idle"}
            </p>
          </div>
          <a href="https://www.papaparse.com/docs" target="_blank" rel="noreferrer" className="flex items-center gap-2 px-1 text-xs text-muted hover:text-ink">
            <BookOpen size={15} /> Quick Documentation
          </a>
        </div>
      </aside>

      {/* ── Main column ── */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-cream px-3.5 py-1.5 font-mono text-[11px] text-ink">
              <Zap size={13} /> PapaParse Engine Active{dataset && <> · {fmtNum(dataset.rows.length, 0)} rows</>}
            </span>
            <span className="hidden items-center gap-1.5 font-mono text-[11px] text-muted sm:inline-flex">
              <Lock size={13} /> {dataset ? `Dataset: ${fmtBytes(dataset.size)}` : "Data never leaves your browser"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <a href={siteConfig.githubUrl} target="_blank" rel="noreferrer" className="text-xs text-muted hover:text-ink">GitHub</a>
            <div className="flex items-center gap-2.5 border-l border-line pl-3">
              <span className="grid size-9 place-items-center rounded-full bg-brand text-xs font-semibold text-cream" aria-hidden="true">{initials}</span>
              <div className="hidden leading-tight sm:block">
                <p className="text-xs font-semibold">{siteConfig.ownerName}</p>
                <p className="font-mono text-[10px] text-muted">{siteConfig.ownerRole}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile nav */}
        <nav className="flex gap-1 overflow-x-auto border-y border-line bg-white px-3 py-2 lg:hidden" aria-label="Main (mobile)">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cx("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium", path.startsWith(href) ? "bg-brand text-white" : "text-ink/80")}>
              <Icon size={15} /> {label.split(" ")[0]}
            </Link>
          ))}
        </nav>

        <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
