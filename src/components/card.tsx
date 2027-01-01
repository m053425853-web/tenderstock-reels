"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BadgeCheck, Bookmark, BookOpen, Boxes, Building2, Car, CarFront, Clock3, Gem, House, Cpu, Factory, Flag, Hammer, HeartPulse, Ellipsis, Info, Leaf, MapPin, Package, Share2, Shirt, Sofa, Users, UtensilsCrossed, Zap, Briefcase, MonitorSmartphone, type LucideIcon } from "lucide-react";
import { countryName, currencies, date, money, num } from "@/lib/i18n";
import { db } from "@/lib/supabase";
import { isVideo, type Listing } from "@/lib/types";
import { AuctionSheet } from "./auction";
import { useApp } from "./session";
import { Area, Input, must, Select, Sheet, useAction } from "./ui";

export const ART: Record<string, LucideIcon> = { vehicles: CarFront, property: House, special: Gem, antiques: Clock3, surplus: Boxes, electronics: Cpu, textile: Shirt, food: UtensilsCrossed, construction: Hammer, home: Sofa, industrial: Factory, medical: HeartPulse, services: Briefcase, other: Package, it: MonitorSmartphone, energy: Zap, transport: Car, education: BookOpen, environment: Leaf };

function useLeft(until: string | null | undefined) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return until && now ? Math.max(0, new Date(until).getTime() - now) : null;
}

export function Countdown({ until, label }: { until: string; label: string }) {
  const { t, lang } = useApp(), ms = useLeft(until);
  if (ms === null) return <div className="count" aria-hidden />;
  if (!ms) return <div className="count"><strong className="word">{t.ended}</strong></div>;
  const s = Math.floor(ms / 1000), days = Math.floor(s / 86400), two = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="count" role="timer" aria-label={`${days} ${t.days}, ${Math.floor((s % 86400) / 3600)} ${t.hours} ${label}`}>
      {days > 0 && <><strong aria-hidden>{num(days, lang)}</strong><span aria-hidden>{t.days}</span></>}
      <bdi className={days ? "clock" : "clock big"} aria-hidden>{two(Math.floor((s % 86400) / 3600))}:{two(Math.floor((s % 3600) / 60))}:{two(s % 60)}</bdi>
      <span aria-hidden>{label}</span>
    </div>
  );
}

export function CardSkeleton() {
  const { t } = useApp();
  return <div className="card skeleton" role="status" aria-label={t.loading}><div className="card-body" aria-hidden><i className="sk big" /><i className="sk" /><i className="sk" /><i className="sk short" /><i className="sk cta-sk" /></div></div>;
}

function Media({ item, active }: { item: Listing; active: boolean }) {
  const [i, setI] = useState(0), video = useRef<HTMLVideoElement>(null);
  const order = [...item.media].sort((a, b) => Number(isVideo(b)) - Number(isVideo(a))), src = order[i];
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active && !matchMedia("(prefers-reduced-motion: reduce)").matches) v.play().catch(() => {}); else v.pause();
  }, [active, i]);
  return (
    <div className="media">
      {isVideo(src) ? <video ref={video} key={src} src={src} muted loop playsInline preload={active ? "auto" : "metadata"} controls={false} />
        // eslint-disable-next-line @next/next/no-img-element -- user uploads are already compressed in the browser
        : <img key={src} src={src} alt={`${item.title} ${i + 1}`} loading={active ? "eager" : "lazy"} decoding="async" fetchPriority={active ? "high" : "low"} />}
      {order.length > 1 && <div className="dots">{order.map((m, n) => <button key={m} aria-label={`${n + 1}/${order.length}`} aria-current={n === i} onClick={() => setI(n)} />)}</div>}
    </div>
  );
}

export function Card({ item, active = true, full = false, preview = false, onChange }: { item: Listing; active?: boolean; full?: boolean; preview?: boolean; onChange?: () => void }) {
  const { t, lang, cat, saved, interests, profile, company, needLogin, needCompany, toast, reload } = useApp(), router = useRouter();
  const [sheet, setSheet] = useState<null | "bid" | "join" | "report" | "more" | "auction">(null);
  const [city, setCity] = useState(0);
  const [busy, run] = useAction();
  const Art = ART[item.category ?? "other"] ?? Package;
  const title = item.t_title || item.title, desc = item.t_description || item.description, translated = !!item.t_title && item.t_title !== item.title;
  const isSaved = saved.has(item.id), thread = interests.get(item.id), own = !!company && company.id === item.company_id;
  const place = [item.city ?? item.location, item.country_code === "UN" ? "UN" : countryName(item.country_code, lang)].filter(Boolean).join(", ");
  const pct = item.target_quantity ? Math.min(100, Math.round(((item.current_quantity ?? 0) / item.target_quantity) * 100)) : 0;
  const isAuction = item.type === "auction", auctionOver = isAuction && (!!item.closed_at || item.status !== "active");
  const variants = item.variants ?? [], specs = item.specs ?? {}, sizeOf = (v: (typeof variants)[number]) => v.eu ?? v.us ?? v.size ?? "";
  const isGroup = item.type === "group", joining = isGroup && !item.bidding_open;
  const dir = (l: string) => (["he", "ar", "fa", "ur"].includes(l) ? "rtl" : "ltr");
  const unit = item.unit ? ` ${item.unit}` : "";

  useEffect(() => {
    if (!isGroup || !active || !company?.city || preview) return;
    db().rpc("city_joined", { p_listing: item.id }).then(({ data }) => setCity(data ?? 0));
  }, [isGroup, active, company?.city, item.id, preview]);

  const toggleSave = () => !needLogin() && run(async () => {
    if (isSaved) must(await db().from("saves").delete().eq("listing_id", item.id).eq("user_id", profile!.id));
    else must(await db().from("saves").insert({ listing_id: item.id }));
    await reload();
  });
  const interest = () => !needLogin() && run(async () => {
    must(await db().from("interests").insert({ listing_id: item.id }));
    await reload();
    toast("sent");
  });
  const share = async () => {
    const url = `${location.origin}/${lang}/listing/${item.id}`;
    if (navigator.share) await navigator.share({ title, url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); toast("copied"); }
  };
  const open = (s: "bid" | "join" | "auction") => !needLogin() && !needCompany() && setSheet(s);

  const cta = own || preview ? null
    : item.type === "stock" ? (thread ? <button className="cta" onClick={() => router.push(`/${lang}/messages?t=${thread}`)}>{t.openChat}</button> : <button className="cta" disabled={busy} onClick={interest}>{t.interested}</button>)
    : isAuction ? (auctionOver ? null : <button className="cta" onClick={() => open("auction")}>{t.placeBid}</button>)
    : item.source_url ? <a className="cta" href={item.source_url} target="_blank" rel="noopener noreferrer">{t.submitSource} <ArrowUpRight aria-hidden /></a>
    : joining ? <button className="cta" onClick={() => open("join")}>{t.join}</button>
    : <button className="cta" onClick={() => open("bid")}>{t.submitBid}</button>;

  return (
    <article className={`card ${item.type}${item.media.length ? " has-media" : ""}${full ? " full" : ""}`} data-active={active}>
      {isGroup && !item.media.length && <div className="fill" style={{ height: `${pct}%` }} aria-hidden />}
      {item.media.length ? <Media item={item} active={active} /> : <Art className="art" aria-hidden strokeWidth={1} />}
      <div className="card-top">
        <span className="tag">{t[item.type]}</span>
        {item.urgency === "high" && <span className="tag hot">{t.urgent}</span>}
        {isGroup && item.bidding_open && <span className="tag">{t.biddingOpen}</span>}
      </div>
      <div className="card-body">
        {item.type === "tender" && item.deadline && <Countdown until={item.deadline} label={t.toSubmit} />}
        {isAuction && item.ends_at && <Countdown until={item.ends_at} label={t.toClose} />}
        {isGroup && item.join_deadline && <Countdown until={(joining ? item.join_deadline : item.deadline)!} label={joining ? t.toJoin : t.toSubmit} />}
        <h2 data-len={title.length > 130 ? "xl" : title.length > 65 ? "l" : undefined} dir={dir(translated ? lang : item.language)} lang={translated ? lang : item.language}>{full || preview ? title : <Link href={`/${lang}/listing/${item.id}`}>{title}</Link>}</h2>
        {translated && <p className="orig" dir={dir(item.language)} lang={item.language}>{item.title}</p>}
        {item.type === "stock" && <p className="price">{item.price !== null && item.currency ? <bdi>{money(item.price, item.currency, lang)}</bdi> : t.askPrice}</p>}
        {isAuction && item.currency && <p className="price"><small>{item.bids_count ? `${t.topBid} · ${num(item.bids_count, lang)} ${t.bidsN}` : t.startPrice}</small><bdi key={item.current_price}>{money(item.current_price ?? item.start_price ?? item.price ?? 0, item.currency, lang)}</bdi></p>}
        {variants.length > 0 && !full && <p className="sizes">{t.sizes} <bdi>{[...new Set(variants.map(sizeOf).filter(Boolean))].slice(0, 8).join(" · ")}</bdi></p>}
        {isGroup && (
          <div className="progress">
            <div className="bar" role="progressbar" aria-label={t.targetQty} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
            <p><bdi>{num(item.current_quantity ?? 0, lang)} / {num(item.target_quantity ?? 0, lang)}{unit}</bdi> · <Users size={16} aria-hidden /> {num(item.participants_count ?? 0, lang)} {t.institutions}{city > 0 && <b> · {num(city, lang)} {t.inYourCity}</b>}</p>
          </div>
        )}
        <ul className="facts">
          {(item.publisher || item.company_name) && <li><Building2 aria-hidden size={18} /><bdi>{item.publisher ?? item.company_name}</bdi>{item.is_verified && <BadgeCheck size={18} aria-label={t.verified} />}</li>}
          <li><MapPin aria-hidden size={18} />{place}</li>
          {item.type === "stock" && item.quantity !== null && <li><Package aria-hidden size={18} /><bdi>{num(item.quantity, lang)}{unit}</bdi></li>}
          {specs.unit_price && item.currency && <li><bdi>{money(specs.unit_price, item.currency, lang)}</bdi> {t.perUnit}</li>}
          {item.type === "tender" && item.price !== null && item.currency && <li>{t.estValue} <b><bdi>{money(item.price, item.currency, lang)}</bdi></b></li>}
          {(item.stream || item.kashrut) && <li>{[item.stream, item.kashrut].filter(Boolean).join(", ")}</li>}
        </ul>
        {full && (
          <dl className="more-info">
            {desc && <div><dt>{t.description}</dt><dd dir="auto" lang={item.t_description ? lang : item.language}>{desc}</dd></div>}
            {specs.color && <div><dt>{t.color}</dt><dd>{specs.color}</dd></div>}
            {specs.composition && <div><dt>{t.f_comp}</dt><dd dir="auto">{specs.composition}</dd></div>}
            {specs.origin && <div><dt>{t.f_origin}</dt><dd>{specs.origin}</dd></div>}
            {isAuction && !!item.deposit_amount && item.currency && <div><dt>{t.deposit}</dt><dd>{money(item.deposit_amount, item.currency, lang)}. {t.depositHint}</dd></div>}
            {item.seller_terms && <div><dt>{t.sellerTerms}</dt><dd dir="auto">{item.seller_terms}</dd></div>}
            {item.category && <div><dt>{t.category}</dt><dd>{cat(item.category)}</dd></div>}
            {item.deadline && <div><dt>{item.type === "stock" ? t.validUntil : t.deadline}</dt><dd>{date(item.deadline, lang)}</dd></div>}
            {item.urgency_reason && <div><dt>{t.urgencyReason}</dt><dd dir="auto">{item.urgency_reason}</dd></div>}
            {!!item.import_targets.length && <div><dt>{t.targets}</dt><dd>{item.import_targets.map((c) => countryName(c, lang)).join(", ")}</dd></div>}
            {item.source && <div><dt>{t.publisher}</dt><dd>{item.publisher} ({item.source})</dd></div>}
          </dl>
        )}
        {full && variants.length > 0 && <div className="table-wrap" tabIndex={0} role="region" aria-label={t.sizes}><table><thead><tr>{variants.some((v) => v.us) && <th>US</th>}{variants.some((v) => v.eu) && <th>EU</th>}{variants.some((v) => v.size) && <th>{t.f_size}</th>}<th>{t.quantity}</th>{variants.some((v) => v.upc) && <th>{t.f_upc}</th>}</tr></thead>
          <tbody>{variants.map((v, i) => <tr key={i}>{variants.some((x) => x.us) && <td>{v.us}</td>}{variants.some((x) => x.eu) && <td>{v.eu}</td>}{variants.some((x) => x.size) && <td>{v.size}</td>}<td>{num(v.qty, lang)}</td>{variants.some((x) => x.upc) && <td dir="ltr">{v.upc}</td>}</tr>)}</tbody></table></div>}
        {cta}
      </div>
      {!preview && (
        <div className="side">
          {!own && <button onClick={toggleSave} disabled={busy} aria-pressed={isSaved} aria-label={`${item.type === "stock" ? t.save : t.follow}: ${title}`}><Bookmark fill={isSaved ? "currentColor" : "none"} aria-hidden />{item.type === "stock" ? (isSaved ? t.saved : t.save) : isSaved ? t.following : t.follow}</button>}
          <button onClick={() => setSheet("more")} aria-haspopup="dialog" aria-label={`${t.more}: ${title}`}><Ellipsis aria-hidden />{t.more}</button>
        </div>
      )}
      {sheet === "more" && (
        <Sheet title={t.more} onClose={() => setSheet(null)}>
          <ul className="menu">
            {!full && <li><Link href={`/${lang}/listing/${item.id}`}><Info aria-hidden />{t.details}</Link></li>}
            <li><button onClick={() => { setSheet(null); share(); }}><Share2 aria-hidden />{t.share}</button></li>
            {!own && <li><button onClick={() => !needLogin() && setSheet("report")}><Flag aria-hidden />{t.report}</button></li>}
          </ul>
        </Sheet>
      )}
      {sheet === "auction" && <AuctionSheet item={item} onClose={() => { setSheet(null); onChange?.(); }} />}
      {sheet === "bid" && <BidSheet item={item} onClose={() => setSheet(null)} />}
      {sheet === "join" && <JoinSheet item={item} onClose={() => { setSheet(null); onChange?.(); }} />}
      {sheet === "report" && (
        <Sheet title={t.reportWhy} onClose={() => setSheet(null)}>
          <form onSubmit={(e) => { e.preventDefault(); const reason = String(new FormData(e.currentTarget).get("reason")); run(async () => { const { error } = await db().from("reports").insert({ listing_id: item.id, reason }); if (error && error.code !== "23505") throw error; setSheet(null); toast("reported"); }); }}>
            <Area label={t.description} name="reason" required minLength={3} maxLength={1000} />
            <button className="btn" disabled={busy}>{t.send}</button>
          </form>
        </Sheet>
      )}
    </article>
  );
}

function BidSheet({ item, onClose }: { item: Listing; onClose: () => void }) {
  const { t, company, toast, reload } = useApp(), [busy, run] = useAction();
  return (
    <Sheet title={t.submitBid} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), days = f.get("days");
        run(async () => {
          must(await db().rpc("place_bid", { p_listing: item.id, p_company: company!.id, p_amount: Number(f.get("amount")), p_currency: f.get("currency"), p_days: days ? Number(days) : null, p_note: f.get("note") || null }));
          await reload(); toast("bidSent"); onClose();
        });
      }}>
        <div className="row"><Input label={t.amount} name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required /><Select label={t.currency} name="currency" defaultValue={item.currency ?? "ILS"} options={currencies.map((c) => [c, c])} /></div>
        <Input label={t.delivery} name="days" type="number" min="0" max="1000" inputMode="numeric" />
        <Area label={t.note} name="note" maxLength={2000} />
        <p className="hint">{t.sealed}</p>
        <button className="btn" disabled={busy}>{t.submitBid}</button>
      </form>
    </Sheet>
  );
}

function JoinSheet({ item, onClose }: { item: Listing; onClose: () => void }) {
  const { t, company, toast } = useApp(), [busy, run] = useAction();
  return (
    <Sheet title={t.join} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); const q = Number(new FormData(e.currentTarget).get("q")); run(async () => { must(await db().rpc("join_group", { p_listing: item.id, p_company: company!.id, p_quantity: q })); toast("joined"); onClose(); }); }}>
        <Input label={`${t.ownQty}${item.unit ? ` (${item.unit})` : ""}`} name="q" type="number" min="0.01" step="any" inputMode="decimal" required />
        <p className="hint">{t.groupHint}</p>
        <button className="btn" disabled={busy}>{t.join}</button>
      </form>
    </Sheet>
  );
}
