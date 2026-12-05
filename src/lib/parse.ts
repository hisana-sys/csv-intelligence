// ─────────────────────────────────────────────────────────────
// FILE → TABLE. CSV/TSV go through PapaParse, Excel through read-excel-file.
// Everything runs in the browser: the file never leaves the user's computer.
// ─────────────────────────────────────────────────────────────
import Papa from "papaparse";
import { readSheet } from "read-excel-file/browser";
import type { Dataset, Row } from "./types";

export const MAX_BYTES = 50 * 1024 * 1024; // 50 MB

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

function uniqueHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((h, i) => {
    const base = h.trim() || `column_${i + 1}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}_${n + 1}`;
  });
}

function fromMatrix(matrix: unknown[][]): { columns: string[]; rows: Row[] } {
  const [head = [], ...body] = matrix;
  const columns = uniqueHeaders(head.map(cellToString));
  const rows = body
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, cellToString(r[i])])) as Row)
    .filter((r) => columns.some((c) => r[c].trim() !== ""));
  return { columns, rows };
}

function parseCsv(file: File): Promise<{ columns: string[]; rows: Row[]; delimiter: string }> {
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      header: false, // we build headers ourselves so duplicates/blank names are safe
      skipEmptyLines: "greedy",
      complete: (res) => {
        if (!res.data.length) return reject(new Error("The file looks empty."));
        const { columns, rows } = fromMatrix(res.data);
        resolve({ columns, rows, delimiter: res.meta.delimiter || "," });
      },
      error: (err: Error) => reject(err),
    });
  });
}

export async function parseFile(file: File): Promise<Dataset> {
  if (file.size > MAX_BYTES) throw new Error("File is larger than 50 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const t0 = performance.now();
  let columns: string[];
  let rows: Row[];
  let delimiter = ",";

  if (ext === "xlsx") {
    const matrix = (await readSheet(file)) as unknown[][];
    ({ columns, rows } = fromMatrix(matrix));
    delimiter = "sheet";
  } else if (ext === "xls") {
    throw new Error("Old .xls files are not supported. Open it in Excel and save as .xlsx or .csv.");
  } else if (["csv", "tsv", "txt"].includes(ext)) {
    ({ columns, rows, delimiter } = await parseCsv(file));
  } else {
    throw new Error("Unsupported file type. Please upload a .csv, .tsv or .xlsx file.");
  }
  if (!columns.length || !rows.length) throw new Error("No data rows were found in this file.");

  return {
    id: newId(),
    name: file.name,
    size: file.size,
    delimiter,
    encoding: "UTF-8",
    columns,
    rows,
    parseMs: Math.max(1, Math.round(performance.now() - t0)),
    parsedAt: Date.now(),
    source: "upload",
  };
}

export function delimiterLabel(d: string): string {
  if (d === "\t") return "tab (\\t)";
  if (d === ",") return "comma (,)";
  if (d === ";") return "semicolon (;)";
  if (d === "|") return "pipe (|)";
  return d === "sheet" ? "Excel sheet" : d;
}
