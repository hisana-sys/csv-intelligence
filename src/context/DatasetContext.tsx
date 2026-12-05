"use client";
// ─────────────────────────────────────────────────────────────
// GLOBAL STATE. One place that holds the uploaded file(s) and every
// number derived from them. All four pages read from here, which is
// why you can click between pages without losing your data.
// ─────────────────────────────────────────────────────────────
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Dataset } from "@/lib/types";
import { parseFile } from "@/lib/parse";
import { makeSample } from "@/lib/sample";
import { profileDataset, type DatasetProfile } from "@/lib/profile";
import { cleanDataset, anyEnabled, OPTIONS_ALL, OPTIONS_OFF, type CleanOptions, type CleanResult } from "@/lib/clean";

type Entry = { dataset: Dataset; profile: DatasetProfile };

type Ctx = {
  dataset: Dataset | null;
  rawProfile: DatasetProfile | null; // health of the file exactly as uploaded
  clean: CleanResult | null; // result of applying the enabled fixes
  cleanProfile: DatasetProfile | null; // health after the enabled fixes
  potential: CleanResult | null; // what "fix everything" would do (for button counts)
  opts: CleanOptions;
  history: Entry[];
  loading: boolean;
  error: string | null;
  loadFile: (file: File) => Promise<boolean>;
  loadSample: () => void;
  open: (id: string) => void;
  remove: (id: string) => void;
  toggle: (key: keyof CleanOptions) => void;
  applyAll: () => void;
  resetFixes: () => void;
};

const DatasetContext = createContext<Ctx | null>(null);

export function DatasetProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<Entry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [opts, setOpts] = useState<CleanOptions>(OPTIONS_OFF);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entry = history.find((e) => e.dataset.id === activeId) ?? null;

  const add = useCallback((dataset: Dataset) => {
    const profile = profileDataset(dataset.columns, dataset.rows);
    setHistory((h) => [{ dataset, profile }, ...h].slice(0, 6));
    setActiveId(dataset.id);
    setOpts(OPTIONS_OFF);
  }, []);

  const loadFile = useCallback(
    async (file: File) => {
      setLoading(true);
      setError(null);
      try {
        add(await parseFile(file));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not read this file.");
        return false;
      } finally {
        setLoading(false);
      }
    },
    [add],
  );

  const loadSample = useCallback(() => {
    setError(null);
    add(makeSample());
  }, [add]);

  const open = useCallback((id: string) => {
    setActiveId(id);
    setOpts(OPTIONS_OFF);
  }, []);

  const remove = useCallback(
    (id: string) => {
      setHistory((h) => h.filter((e) => e.dataset.id !== id));
      if (id === activeId) setActiveId(null);
    },
    [activeId],
  );

  // useMemo = "only recalculate when these inputs change"
  const potential = useMemo(
    () => (entry ? cleanDataset(entry.dataset.columns, entry.dataset.rows, entry.profile, OPTIONS_ALL) : null),
    [entry],
  );
  const clean = useMemo(
    () => (entry ? cleanDataset(entry.dataset.columns, entry.dataset.rows, entry.profile, opts) : null),
    [entry, opts],
  );
  const cleanProfile = useMemo(() => {
    if (!entry || !clean) return null;
    return anyEnabled(opts) ? profileDataset(entry.dataset.columns, clean.rows) : entry.profile;
  }, [entry, clean, opts]);

  const value: Ctx = {
    dataset: entry?.dataset ?? null,
    rawProfile: entry?.profile ?? null,
    clean,
    cleanProfile,
    potential,
    opts,
    history,
    loading,
    error,
    loadFile,
    loadSample,
    open,
    remove,
    toggle: (key) => setOpts((o) => ({ ...o, [key]: !o[key] })),
    applyAll: () => setOpts(OPTIONS_ALL),
    resetFixes: () => setOpts(OPTIONS_OFF),
  };

  return <DatasetContext.Provider value={value}>{children}</DatasetContext.Provider>;
}

export function useDataset(): Ctx {
  const ctx = useContext(DatasetContext);
  if (!ctx) throw new Error("useDataset must be used inside <DatasetProvider>");
  return ctx;
}

/** Same as useDataset(), but guarantees a file is loaded (use inside <Guard>). */
export type LoadedCtx = Ctx & {
  dataset: Dataset;
  rawProfile: DatasetProfile;
  clean: CleanResult;
  cleanProfile: DatasetProfile;
  potential: CleanResult;
};
export function useLoaded(): LoadedCtx {
  const c = useDataset();
  if (!c.dataset || !c.rawProfile || !c.clean || !c.cleanProfile || !c.potential) {
    throw new Error("No dataset loaded");
  }
  return c as LoadedCtx;
}
