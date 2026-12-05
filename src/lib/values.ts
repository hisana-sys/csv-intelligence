// ─────────────────────────────────────────────────────────────
// Value-level helpers: "is this cell empty?", "what kind of value is it?",
// "turn this text into a number / date".
// ─────────────────────────────────────────────────────────────

/** Text values that really mean "nothing here". Compared in lowercase. */
export const MISSING_TOKENS = ["", "null", "nan", "n/a", "#n/a", "none", "undefined", '""'];
const missingSet = new Set(MISSING_TOKENS);

export function isMissing(v: string | undefined | null): boolean {
  return v == null || missingSet.has(v.trim().toLowerCase());
}

export type Kind =
  | "integer"
  | "float"
  | "currency" // numbers written as text: "$1,200.00", "1,200"
  | "percent"
  | "date"
  | "boolean"
  | "email"
  | "string";

const RE_INT = /^[+-]?\d+$/;
const RE_FLOAT = /^[+-]?(\d+\.\d*|\.\d+)([eE][+-]?\d+)?$/;
const RE_THOUSANDS = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
const RE_CURRENCY =
  /^[+-]?\s*[$€£¥₹]\s*[+-]?\s*(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$|^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?\s*[$€£¥₹]$/;
const RE_PERCENT = /^[+-]?\d+(\.\d+)?\s*%$/;
const RE_BOOL = /^(true|false|yes|no)$/i;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Decide what kind of value a (non-empty) piece of text is. */
export function classify(text: string): Kind {
  const t = text.trim();
  if (RE_BOOL.test(t)) return "boolean";
  if (RE_INT.test(t)) return "integer";
  if (RE_FLOAT.test(t)) return "float";
  if (RE_CURRENCY.test(t) || RE_THOUSANDS.test(t)) return "currency";
  if (RE_PERCENT.test(t)) return "percent";
  if (RE_EMAIL.test(t)) return "email";
  if (parseDate(t)) return "date";
  return "string";
}

/** "$1,420.50" → 1420.5. Returns null when the text is not a number. */
export function toNumber(v: string | undefined | null): number | null {
  if (v == null) return null;
  let s = v.trim();
  if (isMissing(s)) return null;
  s = s.replace(/[$€£¥₹]/g, "").trim();
  if (s.includes(",")) {
    if (!RE_THOUSANDS.test(s)) return null;
    s = s.replace(/,/g, "");
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// ── Dates ────────────────────────────────────────────────────

export type DateFormat = "iso" | "slash" | "text";
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const pad = (n: number) => String(n).padStart(2, "0");

function build(y: number, mo: number, d: number, format: DateFormat) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null; // e.g. 31 Feb
  return { iso: `${y}-${pad(mo)}-${pad(d)}`, format };
}

function monthNumber(word: string): number {
  const w = word.toLowerCase();
  if (w.length < 3) return 0;
  const i = MONTHS.findIndex((m) => m.startsWith(w));
  return i + 1; // 0 when not found
}

/**
 * Understands the date styles that show up in messy CSVs and converts them
 * to ISO (YYYY-MM-DD). `format` tells us which style it was written in.
 * Slash dates are read as MM/DD/YYYY unless the first number is > 12.
 */
export function parseDate(s: string): { iso: string; format: DateFormat } | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (m) return build(+m[1], +m[2], +m[3], "iso");

  m = t.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
  if (m) return build(+m[1], +m[2], +m[3], "slash");

  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    const [mo, d] = a > 12 ? [b, a] : [a, b];
    return build(y, mo, d, "slash");
  }

  m = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (m) {
    const mo = monthNumber(m[1]);
    if (mo) return build(+m[3], mo, +m[2], "text");
  }

  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/);
  if (m) {
    const mo = monthNumber(m[2]);
    if (mo) return build(+m[3], mo, +m[1], "text");
  }
  return null;
}
