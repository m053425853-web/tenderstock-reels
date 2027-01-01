"use client";
import type { Specs, Variant } from "./types";

export const FIELDS = ["style", "color", "size", "us", "eu", "upc", "comp", "origin", "qty", "price"] as const;
export type Field = (typeof FIELDS)[number];
export type Mapping = Partial<Record<Field, number>>;
export type Group = { key: string; title: string; specs: Specs; variants: Variant[]; quantity: number; total: number | null };
type Cell = string | number | boolean | Date | null | undefined;

const NAMES: Record<Field, RegExp> = {
  style: /^(style|model|article|item|דגם|סגנון|מק.?ט|מוצר)/i, color: /^(colou?r|col\b|צבע|קוד צבע)/i, us: /\bus\b/i, eu: /\b(eu|eur)\b/i, size: /^(size|מידה|מידות)/i,
  upc: /(upc|ean|barcode|gtin|ברקוד)/i, comp: /(compos|material|fabric|הרכב|חומר)/i, origin: /(c\.?\s*o\.?\s*o|origin|made in|ארץ|מקור)/i, qty: /(qty|quantity|units|pcs|stock|כמות|יח)/i, price: /(price|cost|מחיר)/i,
};
const text = (c: Cell) => (c == null ? "" : typeof c === "number" ? c.toLocaleString("en", { useGrouping: false, maximumFractionDigits: 6 }) : String(c)).trim();
export const number = (c: Cell) => {
  if (typeof c === "number") return c;
  let s = text(c).replace(/[^\d.,-]/g, "");
  // "1.234,50" and "12,5" use a decimal comma; "1,234.50" and "1,234" do not
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, "");
  return s ? Number(s) : NaN;
};

export async function readTable(file: File): Promise<Cell[][]> {
  if (file.size > 10 * 1024 * 1024) throw new Error("file too large");
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)) as Cell[][];
  }
  if (!/\.(csv|txt|tsv)$/i.test(file.name)) throw new Error("unsupported file");
  const buf = await file.arrayBuffer();
  let s = new TextDecoder("utf-8").decode(buf);
  if (s.includes("\uFFFD")) s = new TextDecoder("windows-1255").decode(buf); // Hebrew CSV files saved by older Excel versions
  const { default: Papa } = await import("papaparse");
  return Papa.parse<string[]>(s.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" }).data;
}

// The header is the row, among the first 15, where most known column names appear
export function findHeader(rows: Cell[][]): { header: number; mapping: Mapping } {
  let best = { header: 0, mapping: {} as Mapping };
  rows.slice(0, 15).forEach((row, i) => {
    const mapping: Mapping = {}, used = new Set<number>();
    for (const f of ["upc", "us", "eu", "color", "size", "style", "comp", "origin", "qty", "price"] as Field[]) {
      const at = row.findIndex((c, n) => !used.has(n) && NAMES[f].test(text(c)) && text(c).length < 40);
      if (at >= 0) { mapping[f] = at; used.add(at); }
    }
    if (Object.keys(mapping).length > Object.keys(best.mapping).length) best = { header: i, mapping };
  });
  return best;
}

// UPC-A has 12 digits, and spreadsheets drop leading zeros
const barcode = (c: Cell) => { const s = text(c).replace(/\D/g, ""); return s.length === 11 || s.length === 10 ? s.padStart(12, "0") : s; };
function splitSize(raw: string): Pick<Variant, "us" | "eu" | "size"> {
  const us = raw.match(/US\s*([\w.]+)/i)?.[1], eu = raw.match(/EU\s*([\w.]+)/i)?.[1];
  if (us || eu) return { us, eu };
  const pair = raw.match(/^(\d{1,2}(?:\.5)?)\s*\/\s*(\d{2}(?:\.5)?)$/); // "8/41"
  return pair && Number(pair[1]) < 20 && Number(pair[2]) >= 20 ? { us: pair[1], eu: pair[2] } : { size: raw };
}

export function group(rows: Cell[][], header: number, m: Mapping): { groups: Group[]; skipped: number } {
  const map = new Map<string, Group & { priced: boolean; prices: Set<number> }>();
  let skipped = 0, last: Partial<Record<Field, string>> = {};
  for (const row of rows.slice(header + 1)) {
    if (!row.some((c) => text(c))) continue;
    const get = (f: Field) => (m[f] === undefined ? "" : text(row[m[f]!]));
    // Merged cells arrive as blanks, so style and colour carry down
    const style = get("style") || last.style || "", color = get("color") || (get("style") && get("style") !== last.style ? "" : last.color) || "";
    const qty = m.qty === undefined ? NaN : number(row[m.qty]);
    if (!(qty > 0) || (!style && !color) || /^(total|סה.?כ)/i.test(get("style") || get("color"))) { skipped++; continue; }
    last = { style, color };
    const key = `${style}|${color}`.toLowerCase(), price = m.price === undefined ? NaN : number(row[m.price]);
    let g = map.get(key);
    if (!g) map.set(key, (g = { key, title: [style, color].filter(Boolean).join(" · "), specs: { style: style || undefined, color: color || undefined, composition: get("comp") || undefined, origin: get("origin") || undefined }, variants: [], quantity: 0, total: 0, priced: true, prices: new Set() }));
    const sized = { ...(get("size") ? splitSize(get("size")) : {}), ...(get("us") ? { us: get("us") } : {}), ...(get("eu") ? { eu: get("eu") } : {}) };
    g.variants.push({ ...sized, qty, upc: m.upc === undefined ? undefined : barcode(row[m.upc]) || undefined });
    g.quantity += qty;
    if (price > 0) { g.total! += price * qty; g.prices.add(price); } else g.priced = false;
  }
  const groups = [...map.values()].map(({ priced, prices, ...g }) => ({ ...g, variants: g.variants.slice(0, 200), total: priced ? Math.round(g.total! * 100) / 100 : null, specs: { ...g.specs, unit_price: priced && prices.size === 1 ? [...prices][0] : undefined } }));
  return { groups, skipped };
}

const plain = (s = "") => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// File name wins: style and colour together, then colour, then style. The rest fill listings without a photo, in order.
export function assign(names: string[], groups: Group[]): number[] {
  const out = names.map((n) => {
    const f = plain(n.replace(/\.\w+$/, "")), has = (v?: string) => plain(v).length > 1 && f.includes(plain(v));
    const both = groups.findIndex((g) => has(g.specs.style) && has(g.specs.color));
    if (both >= 0) return both;
    const color = groups.filter((g) => has(g.specs.color)), style = groups.filter((g) => has(g.specs.style));
    return color.length === 1 ? groups.indexOf(color[0]) : style.length === 1 ? groups.indexOf(style[0]) : -1;
  });
  const empty = groups.map((_, i) => i).filter((i) => !out.includes(i));
  let n = 0;
  return out.map((g) => (g >= 0 ? g : empty.length ? empty[n++ % empty.length] : n++ % Math.max(1, groups.length)));
}
