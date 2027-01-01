"use client";
/* eslint-disable @next/next/no-img-element -- previews of local files */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Clapperboard, FileSpreadsheet, ImagePlus, X } from "lucide-react";
import { currencies, money, num } from "@/lib/i18n";
import { compress, MAX_BYTES, upload } from "@/lib/media";
import { makeVideo, pickStyle, supported, type Style } from "@/lib/studio";
import { db } from "@/lib/supabase";
import type { Listing, ListingType } from "@/lib/types";
import { Card } from "./card";
import { useApp } from "./session";
import { Area, CountryPicker, Input, must, Private, Select, useAction, useCountryOptions } from "./ui";

type Draft = { blob: Blob; url: string; video: boolean; made?: boolean };

export function Composer() {
  const { t, lang, company, profile, categories, toast } = useApp(), countries = useCountryOptions();
  const [pledge, setPledge] = useState(false), [type, setType] = useState<ListingType | null>(null), [files, setFiles] = useState<Draft[]>([]), [v, setV] = useState<Record<string, string>>({}), [targets, setTargets] = useState<string[]>([]);
  const [urgent, setUrgent] = useState(false), [view, setView] = useState<"form" | "preview" | { id: string; live: boolean }>("form"), [busy, run] = useAction();
  const [style, setStyle] = useState<Style | "auto">("auto"), [progress, setProgress] = useState<number | null>(null), [videoNote, setVideoNote] = useState("");
  const kind = type ?? (company?.kind === "institution" ? "group" : "stock"), isStock = kind === "stock", isGroup = kind === "group", isAuction = kind === "auction", cats = categories.filter((c) => c.auction === isAuction || (isAuction && c.slug === "surplus"));
  const [minDate, setMinDate] = useState("");
  useEffect(() => { const d = new Date(Date.now() + 36e5); setMinDate(new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16)); }, []);

  const bind = (k: string, d = "") => ({ value: v[k] ?? d, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value })) });
  const val = (k: string, d = "") => (v[k] ?? d).trim() || null, n = (k: string) => (v[k] ? Number(v[k]) : null);
  const photos = files.filter((f) => !f.video);

  const add = (list: FileList | null) => list && run(async () => {
    const next: Draft[] = [];
    for (const f of [...list].slice(0, 5 - files.filter((x) => !x.made).length)) {
      const video = f.type.startsWith("video/");
      if (video && f.size > MAX_BYTES) { toast("tooBig"); continue; }
      const blob = video ? f : await compress(f);
      next.push({ blob, url: URL.createObjectURL(blob), video });
    }
    setFiles((o) => [...o, ...next]);
  });

  const category = cats.some((c) => c.slug === v.category) ? v.category : isAuction ? "special" : "other", currency = val("currency", "ILS")!, country = val("country", company?.country_code ?? "IL")!, city = val("city", company?.city ?? "");
  const deadline = v.deadline ? new Date(v.deadline).toISOString() : null, quantity = isGroup ? n("target") : n("quantity");
  const row = { type: kind, category, title: val("title") ?? "", description: val("description"), language: lang, country_code: country, city, location: city, price: isAuction ? n("start") : n("price"), currency, quantity, unit: val("unit"), urgency: isStock && urgent ? "high" : "normal", urgency_reason: isStock && urgent ? val("reason") : null, import_targets: isStock ? targets : [], deadline };
  const sample: Listing = { ...row, id: "preview", status: "draft", company_id: company?.id ?? null, media: files.map((f) => f.url + (f.video ? "#.mp4" : "")) /* the suffix marks local videos */, publisher: null, source: null, source_url: null, created_at: "", company_name: company?.name, is_verified: company?.is_verified, target_quantity: n("target"), current_quantity: n("own"), participants_count: 1, join_deadline: deadline, bidding_open: false, stream: val("stream"), kashrut: val("kashrut"), start_price: n("start"), current_price: null, bids_count: 0, ends_at: isAuction ? deadline : null, deposit_amount: n("deposit"), seller_terms: val("terms") };

  const film = () => run(async () => {
    setVideoNote(""); setProgress(0);
    try {
      const facts = [quantity ? `${num(quantity, lang)} ${row.unit ?? ""}`.trim() : "", city ?? ""].filter(Boolean).join(" · ");
      const blob = await makeVideo(photos.map((p) => p.url), { title: row.title, price: row.price ? money(row.price, currency, lang) : "", facts }, style === "auto" ? pickStyle(category, urgent) : style, lang !== "en", setProgress);
      db().rpc("log_video", { p_ok: !!blob, p_style: style }).then(() => {});
      if (blob) { setFiles((o) => [{ blob, url: URL.createObjectURL(blob), video: true, made: true }, ...o.filter((f) => !f.made)]); setVideoNote(t.videoOk); } else setVideoNote(t.videoBad);
    } finally { setProgress(null); }
  });

  const publish = () => run(async () => {
    const media = await Promise.all(files.map((f) => upload(f.blob, profile!.id)));
    let id: string;
    if (isGroup) id = must(await db().rpc("create_group_tender", { p: { ...row, media, company_id: company!.id, target_quantity: n("target"), own_quantity: n("own"), reference_unit_price: n("ref"), join_deadline: deadline, stream: val("stream"), kashrut: val("kashrut") } }));
    else if (isAuction) id = must(await db().rpc("create_auction", { p: { ...row, media, company_id: company!.id, start_price: n("start"), min_increment: n("step"), ends_at: deadline, deposit_amount: n("deposit"), seller_terms: val("terms"), commit: pledge } }));
    else id = must(await db().from("listings").insert({ ...row, media, company_id: company!.id, status: "active" }).select("id").single())!.id;
    const { data } = await db().from("listings").select("status").eq("id", id).single();
    setView({ id, live: data?.status === "active" });
  });

  return (
    <Private title={typeof view === "object" ? t.add : view === "preview" ? t.preview : t.postTitle}>
      {!company ? <div className="empty"><p>{t.needCompany}</p><Link className="btn" href={`/${lang}/profile`}>{t.companyProfile}</Link></div>
        : typeof view === "object" ? <div className="empty"><p role="status">{view.live ? t.published : t.inReview}</p><Link className="btn" href={`/${lang}/listing/${view.id}`}>{t.details}</Link><Link className="btn ghost" href={`/${lang}/my`}>{t.myListings}</Link></div>
        : view === "preview" ? <><div className="phone"><Card item={sample} preview /></div><div className="row end"><button className="btn ghost" disabled={busy} onClick={() => setView("form")}>{t.backEdit}</button><button className="btn" disabled={busy} onClick={publish}>{busy ? t.publishing : t.publish}</button></div></>
        : (
          <form className="panel" onSubmit={(e) => { e.preventDefault(); if ((isStock || isAuction) && !files.length) toast("needPhoto"); else { setView("preview"); scrollTo(0, 0); } }}>
            <div className="tabs solid" role="group" aria-label={t.kind}>{(["stock", "auction", "tender", "group"] as const).map((k) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setType(k)}>{k === "group" ? t.groupTab : t[k]}</button>)}</div>
            {isStock && <Link className="btn ghost" href={`/${lang}/import`}><FileSpreadsheet aria-hidden /> {t.importFile}</Link>}
            {isAuction && <p className="hint">{t.limitNote}</p>}
            {isGroup && <p className="hint">{t.groupHint}</p>}
            <div className="field"><span>{t.media}</span><small>{t.mediaHint}</small><div className="thumbs">
              {files.map((f) => <div key={f.url} className="thumb">{f.video ? <video src={f.url} muted playsInline controls /> : <img src={f.url} alt="" />}<button type="button" className="icon" aria-label={t.remove} onClick={() => setFiles((o) => o.filter((x) => x !== f))}><X size={18} /></button></div>)}
              {files.filter((f) => !f.made).length < 5 && <label className="thumb add"><ImagePlus aria-hidden />{t.addMedia}<input type="file" accept="image/*,video/mp4,video/webm" multiple onChange={(e) => { add(e.target.files); e.target.value = ""; }} /></label>}
            </div></div>
            <Input label={isStock ? t.product : t.title} required minLength={3} maxLength={120} {...bind("title")} />
            <Area label={t.description} maxLength={3000} {...bind("description")} />
            <Select label={t.category} options={cats.map((c) => [c.slug, c.names[lang]])} {...bind("category")} value={category} />
            {!isAuction && <div className="row">
              <Input label={isGroup ? t.targetQty : t.quantity} type="number" min="0.01" step="any" inputMode="decimal" required={kind !== "tender"} {...bind(isGroup ? "target" : "quantity")} />
              {isGroup && <Input label={t.ownQty} type="number" min="0.01" step="any" inputMode="decimal" required {...bind("own")} />}
              <Input label={t.unit} placeholder={t.unitEx} maxLength={30} {...bind("unit")} />
            </div>}
            <div className="row">
              {isAuction ? <Input label={t.startPrice} type="number" min="1" step="1" inputMode="numeric" required {...bind("start")} /> : isGroup ? <Input label={t.refPrice} hint={t.refHint} type="number" min="0.01" step="0.01" inputMode="decimal" {...bind("ref")} /> : <Input label={isStock ? t.totalPrice : t.budget} type="number" min="0" step="0.01" inputMode="decimal" {...bind("price")} />}
              <Select label={t.currency} options={currencies.map((c) => [c, c])} {...bind("currency", "ILS")} />
            </div>
            <div className="row"><Select label={isStock ? t.currentLoc : t.country} options={countries} {...bind("country", company.country_code)} /><Input label={t.city} {...bind("city", company.city ?? "")} /></div>
            {isAuction && <><div className="row"><Input label={t.increment} type="number" min="1" step="1" inputMode="numeric" {...bind("step")} /><Input label={t.deposit} hint={t.depositHint} type="number" min="0" step="1" inputMode="numeric" {...bind("deposit")} /></div><Area label={t.sellerTerms} maxLength={3000} {...bind("terms")} /></>}
            {isGroup && <div className="row"><Input label={t.stream} {...bind("stream")} /><Input label={t.kashrut} {...bind("kashrut")} /></div>}
            {isStock && <><CountryPicker label={t.importTargets} value={targets} onChange={setTargets} /><label className="check"><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />{t.isUrgent}</label>{urgent && <Input label={t.urgencyReason} maxLength={300} {...bind("reason")} />}</>}
            <Input label={isStock ? t.validUntil : isGroup ? t.joinUntil : isAuction ? t.endsAt : t.deadline} type="datetime-local" min={minDate} required={!isStock} {...bind("deadline")} />
            {photos.length > 0 && <div className="studio">
              <h3><Clapperboard aria-hidden /> {t.studio}</h3><p className="hint">{supported() ? t.studioHint : t.videoUnsupported}</p>
              {supported() && <><Select label={t.style} value={style} onChange={(e) => setStyle(e.target.value as Style)} options={[["auto", t.auto], ["bold", t.bold], ["calm", t.calm], ["flash", t.flash]]} />
                {progress !== null ? <div><p role="status">{t.making}</p><div className="bar"><i style={{ width: `${progress * 100}%` }} /></div></div> : <button type="button" className="btn ghost" disabled={busy || row.title.length < 3} onClick={film}>{t.make}</button>}
                {videoNote && <p role="status">{videoNote}</p>}</>}
            </div>}
            {isAuction && <label className="check agree"><input type="checkbox" required checked={pledge} onChange={(e) => setPledge(e.target.checked)} /><span>{t.commit}</span></label>}
            <div className="row end"><button className="btn" disabled={busy}>{t.preview}</button></div>
          </form>
        )}
    </Private>
  );
}
