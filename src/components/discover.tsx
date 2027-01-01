"use client";
/* eslint-disable @next/next/no-img-element -- user uploads are already compressed in the browser */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Play, SlidersHorizontal, X } from "lucide-react";
import { countryName, date, money, num } from "@/lib/i18n";
import type { DiscoverData } from "@/lib/server";
import { db } from "@/lib/supabase";
import { isVideo, type Listing, type ListingType } from "@/lib/types";
import { ART } from "./card";
import { SearchBox, type Hit } from "./search-box";
import { useApp } from "./session";
import { Input, Page, Select, useCountryOptions } from "./ui";

export function Tile({ item }: { item: Listing }) {
  const { t, lang } = useApp(), Art = ART[item.category ?? "other"] ?? ART.other, img = item.media.find((m) => !isVideo(m)), price = item.type === "auction" ? item.current_price ?? item.start_price : item.price, until = item.ends_at ?? item.deadline;
  return (
    <Link href={`/${lang}/listing/${item.id}`} className={`tile ${item.type}`}>
      <span className="tile-pic">{img ? <img src={img} alt="" loading="lazy" decoding="async" /> : <Art aria-hidden strokeWidth={1.25} />}{item.media.some(isVideo) && <Play className="tile-play" aria-hidden />}<span className="tag">{item.type === "group" ? t.groupTab : t[item.type]}</span></span>
      <b dir="auto">{item.t_title || item.title}</b>
      <span className="meta">{price != null && item.currency && <strong><bdi>{money(price, item.currency, lang)}</bdi></strong>}<span>{item.country_code === "UN" ? "UN" : countryName(item.country_code, lang)}</span>{until && <span>{date(until, lang)}</span>}</span>
    </Link>
  );
}

type F = { q: string; type: "" | ListingType; country: string; category: string; min: string; max: string; urgent: boolean };
const NONE: F = { q: "", type: "", country: "", category: "", min: "", max: "", urgent: false };
const SIZE = 24;
export function Discover({ data, land, box, points }: { data: DiscoverData | null; land: string; box: string; points: Record<string, [number, number]> }) {
  const { t, lang, categories, cat, prefs } = useApp(), router = useRouter(), countries = useCountryOptions();
  const [f, setF] = useState(NONE), [more, setMore] = useState(false), [rows, setRows] = useState<Listing[] | null>(null), [end, setEnd] = useState(false), [busy, setBusy] = useState(false), run = useRef(0), grid = useRef<HTMLHeadingElement>(null), currency = prefs?.currency ?? "ILS";
  const load = useCallback(async (x: F, offset: number) => {
    const mine = ++run.current;
    setBusy(true);
    if (!offset) setRows(null);
    const { data: d, error } = await db().rpc("feed", { p_lang: lang, p_types: x.type ? [x.type] : null, p_country: x.country || null, p_category: x.category || null, p_urgent: x.urgent, p_min: x.min ? Number(x.min) : null, p_max: x.max ? Number(x.max) : null, p_currency: currency, p_q: x.q || null, p_limit: SIZE, p_offset: offset });
    if (mine !== run.current) return;
    setBusy(false);
    if (error) console.error(error);
    setRows((o) => [...(offset ? o ?? [] : []), ...((d as Listing[]) ?? [])]);
    setEnd(!d || d.length < SIZE);
  }, [lang, currency]);
  useEffect(() => { const id = setTimeout(() => load(f, 0), 250); return () => clearTimeout(id); }, [f, load]);
  const go = (n: Partial<F>) => { setF((o) => ({ ...o, ...n })); grid.current?.scrollIntoView({ block: "start" }); };
  const pick = (h: Hit) => h.kind === "listing" ? router.push(`/${lang}/listing/${h.value}`) : go(h.kind === "category" ? { category: h.value, q: "" } : h.kind === "country" ? { country: h.value, q: "" } : { q: h.label });
  const places = data?.map ?? [], top = Math.max(1, ...places.map((p) => p.n)), active = ([["q", f.q], ["type", f.type && t[f.type]], ["category", cat(f.category || null)], ["country", f.country && countryName(f.country, lang)]] as const).filter(([, v]) => v);
  const row = (title: string, items?: Listing[]) => !!items?.length && <section><h2>{title}</h2><ul className="shelf">{items.map((i) => <li key={i.id}><Tile item={i} /></li>)}</ul></section>;
  return (
    <Page title={t.discover} wide>
      <SearchBox value={f.q} onPick={pick} />
      {row(t.hot, data?.hot)}{row(t.closingWeek, data?.closing)}
      <section><h2>{t.onMap}</h2><div className="map"><svg viewBox={box} aria-hidden><path d={land} /></svg>
        {places.filter((p) => points[p.country_code]).sort((a, b) => b.n - a.n).map((p) => <button key={p.country_code} aria-pressed={f.country === p.country_code} aria-label={`${countryName(p.country_code, lang)}: ${p.n}`} title={countryName(p.country_code, lang)} style={{ left: `${points[p.country_code][0]}%`, top: `${points[p.country_code][1]}%`, "--s": `${1.6 + Math.sqrt(p.n / top) * 1.7}rem` } as React.CSSProperties} onClick={() => go({ country: f.country === p.country_code ? "" : p.country_code })}>{num(p.n, lang)}</button>)}</div>
        {places.some((p) => !points[p.country_code]) && <><p className="hint">{t.elsewhere}</p><div className="chips">{places.filter((p) => !points[p.country_code]).map((p) => <button key={p.country_code} className="chip" aria-pressed={f.country === p.country_code} onClick={() => go({ country: p.country_code })}>{countryName(p.country_code, lang)} {p.n}</button>)}</div></>}
      </section>
      <section><h2 ref={grid}>{t.allItems}</h2>
        <div className="filters"><div className="tabs solid scroll" role="group" aria-label={t.kind}>{(["", "stock", "auction", "tender", "group"] as const).map((k) => <button key={k} aria-pressed={f.type === k} onClick={() => setF({ ...f, type: k })}>{k === "group" ? t.groupTab : k ? t[k] : t.all}</button>)}</div><button className="btn ghost" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={18} aria-hidden />{t.filters}</button></div>
        {more && <div className="panel"><div className="row"><Select label={t.category} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} options={[["", t.any], ...categories.map((c): [string, string] => [c.slug, c.names[lang]])]} /><Select label={t.country} value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} options={[["", t.any], ...countries]} /><Input label={`${t.min} (${currency})`} type="number" min="0" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /><Input label={`${t.max} (${currency})`} type="number" min="0" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></div><label className="check"><input type="checkbox" checked={f.urgent} onChange={(e) => setF({ ...f, urgent: e.target.checked })} />{t.urgentOnly}</label></div>}
        {active.length > 0 && <div className="chips">{active.map(([k, v]) => <button key={k} className="chip" aria-pressed aria-label={`${t.remove} ${v}`} onClick={() => setF({ ...f, [k]: "" })}>{v} <X size={14} aria-hidden /></button>)}</div>}
        {rows === null ? <ul className="grid" role="status" aria-label={t.loading}>{Array.from({ length: 8 }, (_, i) => <li key={i}><i className="sk tile-sk" /></li>)}</ul> : rows.length ? <ul className="grid">{rows.map((i) => <li key={i.id}><Tile item={i} /></li>)}</ul> : <p className="empty">{t.noResults}</p>}
        {rows && !end && <div className="row end"><button className="btn ghost" disabled={busy} onClick={() => load(f, rows.length)}>{t.loadMore}</button></div>}
      </section>
    </Page>
  );
}
