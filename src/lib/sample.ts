// ─────────────────────────────────────────────────────────────
// SAMPLE DATA: a deliberately messy e-commerce file so anyone (a recruiter!)
// can try the app with one click. It is generated with a seeded random
// number generator, so it is identical every time.
// ─────────────────────────────────────────────────────────────
import Papa from "papaparse";
import type { Dataset, Row } from "./types";

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Vanguard", "NorthPeak", "Kobe", "Solaria", "Aether", "Zenith", "Nordic", "Apex", "Kestrel", "Lumen", "Orbit", "Harbor"];
const LAST = ["Logistics", "Retail Inc.", "Dynamics", "Systems", "Cloud Services", "Tech", "Labs", "Group", "Partners", "Trading"];
const REGIONS = ["North America", "North America", "North America", "EMEA", "EMEA", "APAC", "LATAM"];
const SEGMENTS = ["Enterprise", "Growth", "Starter"];
const STATUS = ["Delivered", "Delivered", "Delivered", "Delivered", "In Transit", "Pending", "Returned"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n: number) => String(n).padStart(2, "0");

export function makeSample(): Dataset {
  const rand = rng(42);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const columns = [
    "transaction_id", "order_date", "customer_name", "customer_email", "region", "segment",
    "unit_price", "quantity", "discount_pct", "revenue_usd", "profit_margin", "shipping_fee", "shipping_status",
  ];
  const rows: Row[] = [];
  const N = 1200;

  for (let i = 0; i < N; i++) {
    const day = Math.floor(364 * Math.sqrt(rand())); // more orders later in the year
    const dt = new Date(Date.UTC(2024, 0, 1 + day));
    const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    let date = `${y}-${p2(m)}-${p2(d)}`;
    const dr = rand();
    if (dr < 0.05) date = `${p2(m)}/${p2(d)}/${y}`;
    else if (dr < 0.075) date = `${MON[m - 1]} ${d}, ${y}`;

    const segment = pick(SEGMENTS);
    const base = segment === "Enterprise" ? 900 : segment === "Growth" ? 300 : 90;
    const unit = Math.round(base * (0.6 + rand() * 0.9) * 100) / 100;
    const qty = Math.max(1, Math.round(Math.pow(rand(), 2.2) * 85));
    const disc = [0, 0, 0.05, 0.1, 0.15, 0.2][Math.floor(rand() * 6)];
    const revenue = Math.round(unit * qty * (1 - disc) * 100) / 100;
    const margin = Math.max(0.05, Math.min(0.5, 0.42 - disc * 1.4 + (rand() - 0.5) * 0.08));
    const ship = Math.round((8 + qty * 0.9 + rand() * 12) * 100) / 100;
    const company = `${pick(FIRST)} ${pick(LAST)}`;

    let price = unit.toFixed(2);
    if (rand() < 0.04) price = `$${unit.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
    else if (rand() < 0.01) price = "NaN";

    let email = `${company.toLowerCase().replace(/[^a-z]+/g, ".").replace(/\.$/, "")}@example.com`;
    const er = rand();
    if (er < 0.012) email = email.replace("@", "");
    else if (er < 0.02) email = "";

    let discount = String(disc);
    const mr = rand();
    if (mr < 0.03) discount = "";
    else if (mr < 0.045) discount = "NULL";

    rows.push({
      transaction_id: `TXN-${String(90000 + i)}`,
      order_date: date,
      customer_name: rand() < 0.02 ? `  ${company} ` : company,
      customer_email: email,
      region: pick(REGIONS),
      segment,
      unit_price: price,
      quantity: String(qty),
      discount_pct: discount,
      revenue_usd: revenue.toFixed(2),
      profit_margin: margin.toFixed(3),
      shipping_fee: ship.toFixed(2),
      shipping_status: pick(STATUS),
    });
  }

  // Add ~1.5% exact duplicate rows
  for (let k = 0; k < 18; k++) rows.splice(Math.floor(rand() * rows.length), 0, { ...rows[Math.floor(rand() * 200)] });

  const csv = Papa.unparse({ fields: columns, data: rows.map((r) => columns.map((c) => r[c])) });
  return {
    id: `sample-${Date.now().toString(36)}`,
    name: "E-Commerce_Sales_2024_Demo.csv",
    size: csv.length,
    delimiter: ",",
    encoding: "UTF-8",
    columns,
    rows,
    parseMs: 18,
    parsedAt: Date.now(),
    source: "sample",
  };
}
