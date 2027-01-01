"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { countries, countryName } from "@/lib/i18n";
import { db } from "@/lib/supabase";
import { useApp } from "./session";

export type Hit = { kind: "category" | "country" | "supplier" | "publisher" | "listing" | "text"; value: string; label: string };
// Combobox with suggestions from categories, countries, suppliers, publishers and listings
export function SearchBox({ value, onPick }: { value: string; onPick: (h: Hit) => void }) {
  const { t, lang } = useApp(), id = useId(), [q, setQ] = useState(value), [hits, setHits] = useState<Hit[]>([]), [at, setAt] = useState(-1), [open, setOpen] = useState(false), seq = useRef(0);
  useEffect(() => setQ(value), [value]);
  useEffect(() => {
    const s = q.trim(), mine = ++seq.current;
    if (s.length < 2 || !open) { setHits([]); return; }
    const timer = setTimeout(async () => {
      const { data } = await db().rpc("suggest", { p_q: s, p_lang: lang });
      if (mine !== seq.current) return;
      const local = countries.map((c): Hit => ({ kind: "country", value: c, label: countryName(c, lang) })).filter((c) => c.label.toLowerCase().includes(s.toLowerCase())).slice(0, 3);
      const all = (data as Hit[]) ?? [];
      setHits([...all.filter((h) => h.kind === "category"), ...local, ...all.filter((h) => h.kind !== "category")]);
      setAt(-1);
    }, 180);
    return () => clearTimeout(timer);
  }, [q, open, lang]);
  const pick = (h: Hit) => { setOpen(false); setQ(h.kind === "supplier" || h.kind === "publisher" || h.kind === "text" ? h.label : ""); onPick(h); };
  const shown = open && hits.length > 0;
  return (
    <form role="search" className="search combo" onSubmit={(e) => { e.preventDefault(); pick(at >= 0 && shown ? hits[at] : { kind: "text", value: q.trim(), label: q.trim() }); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search aria-hidden />
      <input type="search" role="combobox" aria-label={t.search} placeholder={t.searchHint} aria-expanded={shown} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} autoComplete="off" value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (!shown || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
          e.preventDefault(); setAt((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + hits.length + (i < 0 && e.key === "ArrowUp" ? 1 : 0)) % hits.length);
        }} />
      <ul id={`${id}-l`} role="listbox" aria-label={t.suggestions} hidden={!shown}>{hits.map((h, i) => <li key={h.kind + h.value} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); pick(h); }}><span dir="auto">{h.label}</span><small>{h.kind !== "text" && t[`g_${h.kind}`]}</small></li>)}</ul>
      <span className="sr" role="status">{shown ? `${hits.length} ${t.suggestions}` : ""}</span>
    </form>
  );
}
