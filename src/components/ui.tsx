"use client";
// Small reusable building blocks (cards, buttons, badges…).
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowRight, CloudUpload } from "lucide-react";
import { useDataset } from "@/context/DatasetContext";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(1,62,55,0.05)]", className)}>{children}</section>;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("font-mono text-[11px] uppercase tracking-[0.14em] text-muted", className)}>{children}</p>;
}

export function CardHeader({ icon, title, subtitle, right }: { icon?: ReactNode; title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2.5">
        {icon && <span className="mt-0.5 text-brand">{icon}</span>}
        <div>
          <h3 className="text-[15px] font-semibold leading-tight text-ink">{title}</h3>
          {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

type Tone = "neutral" | "cream" | "danger" | "dark" | "green" | "outline";
const toneClass: Record<Tone, string> = {
  neutral: "bg-mint text-brand",
  cream: "bg-cream text-ink",
  danger: "bg-danger-soft text-danger",
  dark: "bg-brand text-cream",
  green: "bg-brand-2/15 text-brand",
  outline: "border border-line bg-white text-muted",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 font-mono text-[11px] font-medium", toneClass[tone], className)}>
      {children}
    </span>
  );
}

type Variant = "primary" | "secondary" | "accent" | "ghost";
const variantClass: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-2",
  secondary: "border border-line bg-white text-ink hover:bg-mint",
  accent: "border border-[#EAD684] bg-cream text-ink hover:brightness-95",
  ghost: "text-brand hover:bg-mint",
};
const base = "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-2 disabled:cursor-not-allowed disabled:opacity-50";

export function Button({ variant = "primary", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...props} className={cx(base, variantClass[variant], className)} />;
}

export function LinkButton({ href, variant = "primary", children, className, onClick }: { href: string; variant?: Variant; children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <Link href={href} onClick={onClick} className={cx(base, variantClass[variant], className)}>
      {children}
    </Link>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <Badge tone="cream" className="mb-3 uppercase tracking-wider">{eyebrow}</Badge>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[32px]">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Eyebrow>{label}</Eyebrow>
      <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cx("rounded-md px-2.5 py-1 text-xs font-medium transition", value === o.value ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Select({ label, value, onChange, options, allowNone }: { label: string; value: string | null; onChange: (v: string | null) => void; options: string[]; allowNone?: boolean }) {
  return (
    <label className="flex items-center gap-2">
      <Eyebrow>{label}</Eyebrow>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="max-w-44 rounded-lg border border-line bg-white px-2.5 py-1.5 font-mono text-xs text-ink focus:outline-2 focus:outline-brand-2"
      >
        {allowNone && <option value="">— none —</option>}
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

export function ProgressBar({ value, tone = "brand" }: { value: number; tone?: "brand" | "gold" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-mint">
      <div className={cx("h-full rounded-full", tone === "brand" ? "bg-brand" : "bg-gold")} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function EmptyState() {
  const { loadSample } = useDataset();
  return (
    <Card className="mx-auto mt-10 max-w-xl text-center">
      <span className="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-mint text-brand"><CloudUpload size={24} /></span>
      <h2 className="text-lg font-semibold">No dataset loaded yet</h2>
      <p className="mt-1 text-sm text-muted">Upload a CSV or Excel file — or try the built-in demo data — to unlock this page.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <LinkButton href="/upload">Go to Upload <ArrowRight size={15} /></LinkButton>
        <Button variant="accent" onClick={loadSample}>Load demo data</Button>
      </div>
    </Card>
  );
}

/** Wrap a page in <Guard> to show <EmptyState> until a file is loaded. */
export function Guard({ children }: { children: ReactNode }) {
  const { dataset } = useDataset();
  return dataset ? <>{children}</> : <EmptyState />;
}
