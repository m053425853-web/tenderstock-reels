"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { domAnimation, LazyMotion, m, MotionConfig } from "motion/react";
import { Search, SlidersHorizontal } from "lucide-react";
import { db } from "@/lib/supabase";
import type { Listing, ListingType } from "@/lib/types";
import { auctionFields } from "./auction";
import { Card, CardSkeleton } from "./card";
import { useApp } from "./session";
import { LegalLinks } from "./shell";
import { Input, Select, Sheet, useCountryOptions } from "./ui";

type Filters = { q: string; type: "" | ListingType; country: string; category: string; urgent: boolean; min: string; max: string; city: string; stream: string; kashrut: string };
const NONE: Filters = { q: "", type: "", country: "", category: "", urgent: false, min: "", max: "", city: "", stream: "", kashrut: "" };
const PAGE = 10;

export function Feed({ initial }: { initial: Listing[] | null }) {
  const { t, lang, profile, ready, prefs, categories } = useApp(), countries = useCountryOptions();
  const [items, setItems] = useState<Listing[]>(initial ?? []);
  const [state, setState] = useState<"ok" | "loading" | "error" | "end">(initial === null ? "error" : initial.length < PAGE ? "end" : "ok");
  const [f, setF] = useState(NONE), [draft, setDraft] = useState(NONE), [open, setOpen] = useState(false), [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null), run = useRef(0), busy = useRef(false);

  const load = useCallback(async (filters: Filters, offset: number) => {
    if (offset && busy.current) return;
    const mine = ++run.current;
    busy.current = true;
    setState("loading");
    if (!offset) setItems([]);
    const { data, error } = await db().rpc("feed", {
      p_lang: lang, p_types: filters.type ? [filters.type] : null, p_country: filters.country || null, p_category: filters.category || null, p_urgent: filters.urgent,
      p_min: filters.min ? Number(filters.min) : null, p_max: filters.max ? Number(filters.max) : null, p_currency: prefs?.currency ?? "ILS",
      p_q: filters.q.trim() || null, p_city: filters.city.trim() || null, p_stream: filters.stream.trim() || null, p_kashrut: filters.kashrut.trim() || null, p_limit: PAGE, p_offset: offset,
    });
    if (mine !== run.current) return; // a newer search replaced this one
    busy.current = false;
    if (error) { setState("error"); return; }
    const rows = data as Listing[];
    setItems((old) => offset ? [...old, ...rows.filter((r) => !old.some((o) => o.id === r.id))] : rows);
    setState(rows.length < PAGE ? "end" : "ok");
    if (!offset) { setActive(0); box.current?.scrollTo({ top: 0 }); }
  }, [lang, prefs?.currency]);

  const apply = (next: Filters) => { setF(next); setDraft(next); setOpen(false); load(next, 0); };

  // Personal order once the visitor is known, and filters passed in the address
  const uid = profile?.id, first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    const u = new URLSearchParams(location.search), linked = { ...NONE, category: u.get("category") ?? "", country: u.get("country") ?? "" };
    if (first.current && (linked.category || linked.country)) { setF(linked); setDraft(linked); load(linked, 0); } else if (uid) load(NONE, 0);
    first.current = false;
  }, [ready, uid, load]);

  useEffect(() => {
    const root = box.current!;
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))), { root, threshold: 0.6 });
    root.querySelectorAll("[data-i]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  useEffect(() => { if (state === "ok" && items.length && active >= items.length - 4) load(f, items.length); }, [active, items.length, state, f, load]);

  // Live progress on group tenders
  useEffect(() => {
    const ch = db().channel("feed-live").on("postgres_changes", { event: "UPDATE", schema: "public", table: "auctions" }, (e) => setItems((old) => old.map((o) => (o.id === e.new.listing_id ? { ...o, ...auctionFields(e.new) } : o)))).on("postgres_changes", { event: "UPDATE", schema: "public", table: "group_tenders" }, (e) =>
      setItems((old) => old.map((o) => o.id === e.new.listing_id ? { ...o, current_quantity: e.new.current_quantity, participants_count: e.new.participants_count, bidding_open: e.new.bidding_open } : o))).subscribe();
    return () => { db().removeChannel(ch); };
  }, []);

  const step = (d: number) => box.current?.scrollBy({ top: d * box.current.clientHeight, behavior: "smooth" });
  const count = Object.entries(f).filter(([k, v]) => v && k !== "type").length;
  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <LazyMotion features={domAnimation}><MotionConfig reducedMotion="user"><div className="feed-wrap">
      <header className="feed-bar">
        <div className="tabs" role="group" aria-label={t.kind}>
          {(["", "stock", "tender", "group", "auction"] as const).map((k) => <button key={k} aria-pressed={f.type === k} onClick={() => apply({ ...f, type: k })}>{k === "group" ? t.groupTab : k === "auction" ? t.auctionTab : k ? t[k] : t.all}</button>)}
        </div>
        <button className="icon" aria-label={`${t.filters}${count ? ` (${count})` : ""}`} onClick={() => { setDraft(f); setOpen(true); }}><SlidersHorizontal />{count > 0 && <b className="dot">{count}</b>}</button>
      </header>
      <main id="main" className="feed" ref={box} tabIndex={0} aria-label={t.feed} aria-busy={state === "loading"}
        onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === "ArrowDown") { e.preventDefault(); step(1); } if (e.key === "ArrowUp") { e.preventDefault(); step(-1); } }}>
        <h1 className="sr">{t.tagline}</h1>
        {items.map((it, i) => <div className="slot" data-i={i} key={it.id}>{Math.abs(i - active) < 3 && (
          <m.div className="stage" initial={false} animate={{ scale: i === active ? 1 : 0.94, borderRadius: i === active ? 0 : 28 }} transition={{ type: "spring", stiffness: 260, damping: 30 }}>
            <Card item={it} active={i === active} onChange={() => it.type !== "auction" && load(f, 0)} />
          </m.div>
        )}</div>)}
        {state === "loading" && <div className="slot"><CardSkeleton /></div>}
        {(state === "error" || state === "end") && (
          <div className="slot end"><p role="status">{state === "error" ? t.loadError : items.length ? t.feedEnd : t.noResults}</p>
            {state === "error" && <button className="btn" onClick={() => load(f, items.length)}>{t.retry}</button>}
            {state === "end" && (items.length ? <button className="btn" onClick={() => box.current?.scrollTo({ top: 0 })}>{t.backTop}</button> : <button className="btn" onClick={() => apply(NONE)}>{t.clear}</button>)}
            <LegalLinks />
          </div>
        )}
      </main>
      {open && (
        <Sheet title={t.filters} onClose={() => setOpen(false)}>
          <form onSubmit={(e) => { e.preventDefault(); apply(draft); }}>
            <div className="search"><Search aria-hidden /><input type="search" aria-label={t.search} placeholder={t.search} value={draft.q} onChange={set("q")} /></div>
            <div className="row"><Select label={t.category} value={draft.category} onChange={set("category")} options={[["", t.any], ...categories.map((c): [string, string] => [c.slug, c.names[lang]])]} /><Select label={t.country} value={draft.country} onChange={set("country")} options={[["", t.any], ...countries]} /></div>
            <div className="row"><Input label={`${t.min} (${prefs?.currency ?? "ILS"})`} type="number" min="0" inputMode="numeric" value={draft.min} onChange={set("min")} /><Input label={`${t.max} (${prefs?.currency ?? "ILS"})`} type="number" min="0" inputMode="numeric" value={draft.max} onChange={set("max")} /></div>
            <label className="check"><input type="checkbox" checked={draft.urgent} onChange={(e) => setDraft({ ...draft, urgent: e.target.checked })} />{t.urgentOnly}</label>
            {draft.type === "group" && <div className="row"><Input label={t.city} value={draft.city} onChange={set("city")} /><Input label={t.stream} value={draft.stream} onChange={set("stream")} /><Input label={t.kashrut} value={draft.kashrut} onChange={set("kashrut")} /></div>}
            <div className="row end"><button type="button" className="btn ghost" onClick={() => apply({ ...NONE, type: f.type })}>{t.clear}</button><button className="btn">{t.show}</button></div>
          </form>
        </Sheet>
      )}
    </div></MotionConfig></LazyMotion>
  );
}
