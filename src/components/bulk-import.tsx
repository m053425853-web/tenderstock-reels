"use client";
/* eslint-disable @next/next/no-img-element -- previews of local files */
import Link from "next/link";
import { useMemo, useState } from "react";
import { FileSpreadsheet, ImagePlus } from "lucide-react";
import { currencies, money, num } from "@/lib/i18n";
import { assign, FIELDS, findHeader, group, readTable, type Field, type Mapping } from "@/lib/import";
import { compress, upload } from "@/lib/media";
import { makeVideo, pickStyle, supported } from "@/lib/studio";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Input, must, Private, Select, useAction, useCountryOptions } from "./ui";

type Photo = { name: string; blob: Blob; url: string; to: number };
type Table = Awaited<ReturnType<typeof readTable>>;

export function BulkImport() {
  const { t, lang, company, profile, categories } = useApp(), countries = useCountryOptions(), [busy, run] = useAction();
  const [rows, setRows] = useState<Table | null>(null), [header, setHeader] = useState(0), [map, setMap] = useState<Mapping>({}), [bad, setBad] = useState(false), [photos, setPhotos] = useState<Photo[]>([]);
  const [o, setO] = useState({ name: "", category: "textile", currency: "USD", country: "", city: "" }), [video, setVideo] = useState(false), [done, setDone] = useState<{ n: number; live: number; finished: boolean; step: string } | null>(null);
  const { groups, skipped } = useMemo(() => (rows ? group(rows, header, map) : { groups: [], skipped: 0 }), [rows, header, map]);
  const set = (k: keyof typeof o) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setO({ ...o, [k]: e.target.value });
  const title = (i: number) => [o.name.trim(), groups[i]?.title].filter(Boolean).join(" ").slice(0, 200);

  const pick = (f?: File) => f && run(async () => {
    setBad(false); setRows(null); setPhotos([]); setDone(null);
    try { const r = await readTable(f), h = findHeader(r); if (r.length < 2) throw new Error("empty"); setRows(r); setHeader(h.header); setMap(h.mapping); } catch (e) { console.error(e); setBad(true); }
  });
  const add = (list: FileList | null) => list && run(async () => {
    const files = [...list].filter((f) => f.type.startsWith("image/")).slice(0, 300), to = assign(files.map((f) => f.name), groups), next: Photo[] = [];
    for (const [i, f] of files.entries()) { const blob = await compress(f); next.push({ name: f.name, blob, url: URL.createObjectURL(blob), to: to[i] }); }
    setPhotos((p) => [...p, ...next]);
  });
  const publish = () => run(async () => {
    let live = 0;
    const start = done && !done.finished ? done.n : 0; // continue after a failure without posting twice
    for (let i = start; i < groups.length; i++) {
      const g = groups[i], mine = photos.filter((p) => p.to === i).slice(0, 5), total = g.total, media: string[] = [];
      setDone({ n: i, live, finished: false, step: title(i) });
      if (video && mine.length && supported()) {
        const style = pickStyle(o.category, false), facts = `${num(g.quantity, lang)} · ${g.variants.length} ${t.sizes}`;
        const blob = await makeVideo(mine.map((p) => p.url), { title: title(i), price: total ? money(total, o.currency, lang) : "", facts }, style, lang !== "en", () => {});
        db().rpc("log_video", { p_ok: !!blob, p_style: style }).then(() => {});
        if (blob) media.push(await upload(blob, profile!.id));
      }
      media.push(...(await Promise.all(mine.map((p) => upload(p.blob, profile!.id)))));
      const row = must(await db().from("listings").insert({
        type: "stock", status: "active", company_id: company!.id, category: o.category, title: title(i), description: [g.specs.composition, g.specs.origin].filter(Boolean).join(" · ") || null, language: lang,
        country_code: o.country || company!.country_code, city: o.city || company!.city, location: o.city || company!.city, media, price: total, currency: o.currency, quantity: g.quantity, specs: g.specs, variants: g.variants,
      }).select("id").single())!;
      const { data } = await db().from("listings").select("status").eq("id", row.id).single();
      if (data?.status === "active") live++;
      setDone({ n: i + 1, live, finished: i + 1 === groups.length, step: "" });
    }
  });

  return (
    <Private title={t.importFile} wide>
      {!company ? <div className="empty"><p>{t.needCompany}</p><Link className="btn" href={`/${lang}/profile`}>{t.companyProfile}</Link></div> : done?.finished ? (
        <div className="empty"><p role="status">{t.doneOf} {num(done.live, lang)} / {num(done.n, lang)}. {done.live < done.n && t.inReview}</p><Link className="btn" href={`/${lang}/my`}>{t.myListings}</Link></div>
      ) : <>
        <p className="hint">{t.importHint}</p>
        <label className="btn file-btn"><FileSpreadsheet aria-hidden /> {t.chooseFile}<input type="file" accept=".xlsx,.csv,.tsv,.txt" disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {bad && <p className="err" role="alert">{t.badFile}</p>}
        {rows && <>
          <section className="panel"><h2>{t.columns}</h2><div className="row">{FIELDS.map((f: Field) => <Select key={f} label={t[`f_${f}`]} value={map[f] ?? ""} onChange={(e) => setMap({ ...map, [f]: e.target.value === "" ? undefined : Number(e.target.value) })} options={[["", t.noColumn], ...(rows[header] ?? []).map((c, i): [string, string] => [String(i), String(c ?? "").slice(0, 30) || `#${i + 1}`])]} />)}</div></section>
          <section className="panel"><div className="row"><Input label={t.product} value={o.name} onChange={set("name")} maxLength={80} /><Select label={t.category} value={o.category} onChange={set("category")} options={categories.filter((c) => !c.auction).map((c) => [c.slug, c.names[lang]])} /><Select label={t.currency} value={o.currency} onChange={set("currency")} options={currencies.map((c) => [c, c])} /><Select label={t.currentLoc} value={o.country || company.country_code} onChange={set("country")} options={countries} /><Input label={t.city} value={o.city} placeholder={company.city ?? ""} onChange={set("city")} /></div></section>
          <h2><span role="status">{num(groups.length, lang)} {t.listingsReady}</span></h2>{skipped > 0 && <p className="hint">{num(skipped, lang)} {t.rowsSkipped}</p>}
          {groups.length > 0 && <>
            <label className="btn ghost file-btn"><ImagePlus aria-hidden /> {t.addPhotos}<input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ""; }} /></label><p className="hint">{t.photosHint}</p>
            {photos.length > 0 && supported() && <label className="check"><input type="checkbox" checked={video} onChange={(e) => setVideo(e.target.checked)} />{t.autoVideo}</label>}
            <ul className="list">{groups.map((g, i) => <li key={g.key}><div><b dir="auto">{title(i)}</b><p className="meta"><bdi>{num(g.quantity, lang)}</bdi> · {g.variants.length} {t.sizes}{g.total !== null && <> · <bdi>{money(g.total, o.currency, lang)}</bdi></>}{g.specs.composition && ` · ${g.specs.composition}`}</p>
              <p className="sizes"><bdi>{g.variants.slice(0, 14).map((v) => `${v.eu ?? v.us ?? v.size ?? "-"}×${v.qty}`).join("  ")}{g.variants.length > 14 && " …"}</bdi></p>{!photos.some((p) => p.to === i) && <p className="hint">{t.noPhotoYet}</p>}</div>
              <div className="thumbs mini">{photos.map((p, n) => p.to === i && <div key={p.url} className="thumb"><img src={p.url} alt={p.name} /><select aria-label={p.name} value={p.to} onChange={(e) => setPhotos(photos.map((x, k) => (k === n ? { ...x, to: Number(e.target.value) } : x)))}>{groups.map((x, k) => <option key={x.key} value={k}>{x.title}</option>)}<option value={-1}>{t.remove}</option></select></div>)}</div></li>)}</ul>
            {done && <p role="status">{num(done.n, lang)} / {num(groups.length, lang)} {done.step}</p>}
            <div className="row end"><button className="btn" disabled={busy} onClick={publish}>{busy && done ? t.publishing : t.publishAll}</button></div>
          </>}
        </>}
      </>}
    </Private>
  );
}
