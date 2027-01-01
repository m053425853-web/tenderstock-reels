"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { countryName, date, money, num, type Key } from "@/lib/i18n";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Empty, Input, must, Private, Sheet, useAction } from "./ui";

type L = { id: string; title: string; type: "stock" | "tender" | "group"; status: string; deadline: string | null; company_id?: string | null };
type Bid = { id: string; amount: number; currency: string; delivery_days: number | null; note: string | null; status: string; listing: L | null; company: { name: string; is_verified: boolean } | null };
type Deal = { id: string; total: number; reference_total: number | null; currency: string; confirmed: boolean; created_at: string; seller_company_id: string; buyer_company_id: string; listing: { title: string } | null };
const TABS = ["myListings", "myBids", "mySaved", "myGroups", "myDeals"] as const;

export function Activity() {
  const { t, lang, company, profile, toast } = useApp(), [tab, setTab] = useState<(typeof TABS)[number]>("myListings"), [rows, setRows] = useState<unknown[] | null>(null);
  const [bids, setBids] = useState<{ listing: L; rows: Bid[] } | null>(null), [confirm, setConfirm] = useState<Deal | null>(null), [drop, setDrop] = useState<L | null>(null), [busy, run] = useAction();
  const cid = company?.id, uid = profile?.id;

  const load = useCallback(async () => {
    setRows(null);
    if (!uid) return;
    const LF = "id,title,type,status,deadline,company_id", none = Promise.resolve({ data: [] as unknown[], error: null });
    const q = tab === "mySaved" ? db().from("saves").select(`listing:listings(${LF})`).eq("user_id", uid).order("created_at", { ascending: false })
      : !cid ? none
      : tab === "myListings" ? db().from("listings").select(LF).eq("company_id", cid).order("created_at", { ascending: false })
      : tab === "myBids" ? db().from("bids").select(`id,amount,currency,delivery_days,note,status,listing:listings(${LF})`).eq("company_id", cid).order("created_at", { ascending: false })
      : tab === "myGroups" ? db().from("group_tender_participants").select(`quantity,group:group_tenders(target_quantity,current_quantity,bidding_open,listing:listings(${LF}))`).eq("company_id", cid)
      : db().from("deals").select("id,total,reference_total,currency,confirmed,created_at,seller_company_id,buyer_company_id,listing:listings(title)").or(`seller_company_id.eq.${cid},buyer_company_id.eq.${cid}`).order("created_at", { ascending: false });
    const { data, error } = await q;
    if (error) { console.error(error); toast("loadError"); }
    setRows(data ?? []);
  }, [tab, cid, uid, toast]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the tab or the owner changes
  useEffect(() => { load(); }, [tab, cid, uid]);

  const setStatus = (l: L, status: string) => run(async () => {
    must(await db().from("listings").update({ status }).eq("id", l.id));
    const { data } = await db().from("listings").select("status").eq("id", l.id).single();
    if (status === "active") toast(data?.status === "active" ? "published" : "inReview");
    await load();
  });
  const showBids = (l: L) => run(async () => setBids({ listing: l, rows: must(await db().from("bids").select("id,amount,currency,delivery_days,note,status,company:companies(name,is_verified)").eq("listing_id", l.id).order("amount")) as unknown as Bid[] }));
  const head = (l: L, status: string) => <div><Link href={`/${lang}/listing/${l.id}`}><b dir="auto">{l.title}</b></Link><p className="meta"><span className={`pill ${status}`}>{t[`s_${status}` as Key]}</span>{t[l.type]}{l.deadline && ` · ${date(l.deadline, lang)}`}</p></div>;

  const deals = tab === "myDeals" ? (rows as Deal[] | null) ?? [] : [];
  const [year, setYear] = useState("");
  useEffect(() => setYear(String(new Date().getFullYear())), []);
  const savings = Object.entries(deals.filter((d) => d.confirmed && d.reference_total && d.buyer_company_id === cid && d.created_at.startsWith(year)).reduce<Record<string, number>>((a, d) => ({ ...a, [d.currency]: (a[d.currency] ?? 0) + d.reference_total! - d.total }), {})).filter(([, n]) => n > 0);

  return (
    <Private title={t.mine}>
      <div className="tabs solid scroll" role="group" aria-label={t.mine}>{TABS.map((k) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t[k]}</button>)}</div>
      {savings.length > 0 && <div className="saving"><p>{t.youSaved}</p>{savings.map(([c, n]) => <strong key={c}><bdi>{money(n, c, lang)}</bdi></strong>)}</div>}
      {rows === null ? <p role="status">{t.loading}</p> : !rows.length ? <Empty /> : (
        <ul className="list">
          {tab === "myListings" && (rows as L[]).map((l) => <li key={l.id}>{head(l, l.status)}<div className="acts">
            {l.type !== "stock" && <button className="btn ghost" disabled={busy} onClick={() => showBids(l)}>{t.viewBids}</button>}
            {l.status === "active" && <button className="btn ghost" disabled={busy} onClick={() => setStatus(l, "closed")}>{t.closeListing}</button>}
            {["closed", "draft", "rejected"].includes(l.status) && l.type !== "group" && <button className="btn ghost" disabled={busy} onClick={() => setStatus(l, "active")}>{t.reopen}</button>}
            {l.status !== "awarded" && <button className="btn ghost" disabled={busy} onClick={() => setDrop(l)}>{t.del}</button>}
          </div></li>)}
          {tab === "myBids" && (rows as Bid[]).map((b) => <li key={b.id}>{b.listing && head(b.listing, b.status)}<strong><bdi>{money(b.amount, b.currency, lang)}</bdi></strong></li>)}
          {tab === "mySaved" && (rows as { listing: L | null }[]).map(({ listing: l }) => l && <li key={l.id}>{head(l, l.status)}</li>)}
          {tab === "myGroups" && (rows as { quantity: number; group: { target_quantity: number; current_quantity: number; bidding_open: boolean; listing: L | null } }[]).map(({ quantity, group: g }) => g?.listing && <li key={g.listing.id}>{head(g.listing, g.listing.status)}<p>{t.ownQty}: {num(quantity, lang)} · <bdi>{num(g.current_quantity, lang)} / {num(g.target_quantity, lang)}</bdi></p>
            {!g.bidding_open && g.listing.company_id !== cid && <button className="btn ghost" disabled={busy} onClick={() => run(async () => { must(await db().from("group_tender_participants").delete().eq("listing_id", g.listing!.id).eq("company_id", cid!)); await load(); })}>{t.leave}</button>}</li>)}
          {tab === "myDeals" && deals.map((d) => <li key={d.id}><div><b dir="auto">{d.listing?.title}</b><p className="meta">{d.seller_company_id === cid ? t.sold : t.bought} · {date(d.created_at, lang)}{!d.confirmed && d.seller_company_id === cid && ` · ${t.waiting}`}</p></div><strong><bdi>{money(d.total, d.currency, lang)}</bdi></strong>{!d.confirmed && d.buyer_company_id === cid && <button className="btn" onClick={() => setConfirm(d)}>{t.confirmDeal}</button>}</li>)}
        </ul>
      )}
      {drop && <Sheet title={t.confirmDel} onClose={() => setDrop(null)}><p dir="auto">{drop.title}</p><div className="row end"><button className="btn ghost" onClick={() => setDrop(null)}>{t.cancel}</button><button className="btn" disabled={busy} onClick={() => run(async () => { must(await db().from("listings").delete().eq("id", drop.id)); setDrop(null); await load(); })}>{t.del}</button></div></Sheet>}
      {bids && <Sheet title={t.viewBids} onClose={() => setBids(null)}>
        {!bids.rows.length ? <p>{bids.listing.status === "active" ? t.bidsSealed : t.empty}</p> : <ul className="list">{bids.rows.map((b) => <li key={b.id}><div><b>{b.company?.name}</b><p className="meta"><span className={`pill ${b.status}`}>{t[`s_${b.status}` as Key]}</span>{b.company?.is_verified ? t.verified : t.notVerified}{b.delivery_days !== null && ` · ${b.delivery_days} ${t.days}`}</p>{b.note && <p dir="auto">{b.note}</p>}</div><strong><bdi>{money(b.amount, b.currency, lang)}</bdi></strong>
          {bids.listing.status !== "awarded" && <button className="btn" disabled={busy} onClick={() => run(async () => { must(await db().rpc("award_bid", { p_bid: b.id })); setBids(null); await load(); })}>{t.award}</button>}</li>)}</ul>}
      </Sheet>}
      {confirm && <Sheet title={t.confirmDeal} onClose={() => setConfirm(null)}><form onSubmit={(e) => { e.preventDefault(); const r = new FormData(e.currentTarget).get("ref"); run(async () => { must(await db().rpc("confirm_deal", { p_deal: confirm.id, p_reference_total: r ? Number(r) : null })); setConfirm(null); await load(); }); }}>
        <p><bdi>{money(confirm.total, confirm.currency, lang)}</bdi></p><Input label={`${t.usualPrice} (${confirm.currency})`} hint={t.refHint} name="ref" type="number" min="0.01" step="0.01" inputMode="decimal" /><button className="btn" disabled={busy}>{t.confirmDeal}</button></form></Sheet>}
    </Private>
  );
}

type Note = { id: string; kind: string; listing_id: string | null; payload: { title?: string; name?: string; text?: string; count?: number; thread?: string }; read_at: string | null; created_at: string };
export function Notifications() {
  const { t, lang, profile, reload, prefs, toast } = useApp(), [rows, setRows] = useState<Note[] | null>(null), [push, setPush] = useState<"?" | "off" | "on" | "no">("?"), [busy, run] = useAction(), uid = profile?.id;
  useEffect(() => {
    if (!uid) return;
    db().from("notifications").select("id,kind,listing_id,payload,read_at,created_at").order("created_at", { ascending: false }).limit(60).then(async ({ data }) => {
      setRows((data as Note[]) ?? []);
      if (data?.some((n) => !n.read_at)) { await db().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null); reload(); }
    });
    (async () => {
      if (!("serviceWorker" in navigator && "PushManager" in window) || Notification.permission === "denied") return setPush("no");
      const reg = await navigator.serviceWorker.getRegistration();
      setPush((await reg?.pushManager.getSubscription()) ? "on" : "off");
    })();
  }, [uid, reload]);
  const enable = () => run(async () => {
    if ((await Notification.requestPermission()) !== "granted") { setPush("no"); return; }
    const key = must(await db().from("app_config").select("value").eq("key", "vapid_public").single())!.value as string;
    const reg = await navigator.serviceWorker.ready, raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) }), j = sub.toJSON();
    const { error } = await db().from("push_subscriptions").insert({ endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
    if (error && error.code !== "23505") throw error;
    if (!prefs?.channels.includes("push")) must(await db().from("user_preferences").update({ channels: [...(prefs?.channels ?? []), "push"] }).eq("user_id", uid!));
    setPush("on"); toast("pushOn"); reload();
  });
  return (
    <Private title={t.alerts}>
      {push === "off" && <button className="btn" disabled={busy} onClick={enable}>{t.enablePush}</button>}{push === "no" && <p className="hint">{t.pushNo}</p>}{push === "on" && <p className="hint">{t.pushOn}</p>}
      {rows === null ? <p role="status">{t.loading}</p> : !rows.length ? <Empty text={t.noAlerts} /> : <ul className="list">{rows.map((n) => <li key={n.id} className={n.read_at ? "" : "new"}>
        <Link href={`/${lang}/${n.payload.thread ? `messages?t=${n.payload.thread}` : n.kind === "deal" ? "my" : n.kind === "contact" ? "admin" : n.listing_id ? `listing/${n.listing_id}` : "my"}`}><b>{t[`n_${n.kind}` as Key] ?? t.alerts}</b><p dir="auto">{[n.payload.name, n.payload.title, n.payload.count && n.payload.count > 1 ? `+${n.payload.count - 1}` : null, n.payload.text].filter(Boolean).join(" · ")}</p><p className="meta">{date(n.created_at, lang)}</p></Link></li>)}</ul>}
    </Private>
  );
}

type Stats = Record<"users" | "companies" | "active" | "pending" | "interests" | "bids" | "deals", number>;
type Pending = L & { description: string | null; moderation_note: string | null; media: string[]; company: { name: string } | null };
type Run = { id: number; agent: string; ok: boolean; stats: Record<string, unknown>; error: string | null; started_at: string };
type Co = { id: string; name: string; kind: string; country_code: string; is_verified: boolean; verification_requested: boolean; website: string | null; owner: { id: string; display_name: string | null; blocked: boolean } | null };
type G = { listing_id: string; target_quantity: number; current_quantity: number; participants_count: number; bidding_open: boolean; listing: L | null };
type Contact = { id: string; name: string; email: string; topic: string; body: string; created_at: string };
export function Admin() {
  const { t, lang, profile, toast } = useApp(), [d, setD] = useState<{ stats: Stats; pending: Pending[]; runs: Run[]; companies: Co[]; groups: G[]; contacts: Contact[] } | null>(null), [busy, run] = useAction(), admin = profile?.role === "admin";
  const load = useCallback(async () => {
    const [s, p, r, c, g, q] = await Promise.all([
      db().rpc("admin_stats"),
      db().from("listings").select("id,title,type,status,deadline,description,moderation_note,media,company:companies(name)").eq("status", "pending").order("created_at"),
      db().from("agent_runs").select("id,agent,ok,stats,error,started_at").order("id", { ascending: false }).limit(12),
      db().from("companies").select("id,name,kind,country_code,is_verified,verification_requested,website,owner:users(id,display_name,blocked)").order("verification_requested", { ascending: false }).order("created_at", { ascending: false }).limit(100),
      db().from("group_tenders").select("listing_id,target_quantity,current_quantity,participants_count,bidding_open,listing:listings(id,title,type,status,deadline)").limit(50),
      db().from("contact_requests").select("id,name,email,topic,body,created_at").eq("handled", false).order("created_at"),
    ]);
    setD({ stats: s.data, pending: p.data as unknown as Pending[], runs: r.data as Run[], companies: c.data as unknown as Co[], groups: g.data as unknown as G[], contacts: q.data as Contact[] });
  }, []);
  useEffect(() => { if (admin) load(); }, [admin, load]);
  const act = (fn: string, args: object) => run(async () => { must(await db().rpc(fn, args)); await load(); });
  if (profile && !admin) return <Private title={t.admin}><Empty text={t.adminOnly} /></Private>;
  return (
    <Private title={t.admin} wide>
      {!d ? <p role="status">{t.loading}</p> : <>
        <dl className="stats">{([["users", t.users], ["companies", t.companies], ["active", t.openNow], ["interests", t.interestsN], ["bids", t.bidsN], ["deals", t.dealsDone]] as const).map(([k, n]) => <div key={k}><dt>{n}</dt><dd>{num(d.stats?.[k] ?? 0, lang)}</dd></div>)}</dl>
        <h2>{t.review} ({d.pending?.length ?? 0})</h2>
        {!d.pending?.length ? <p className="hint">{t.empty}</p> : <ul className="list">{d.pending.map((l) => <li key={l.id}><div><Link href={`/${lang}/listing/${l.id}`}><b dir="auto">{l.title}</b></Link><p className="meta">{t[l.type]} · {l.company?.name} · {l.moderation_note}</p><p dir="auto" className="clamp">{l.description}</p></div><div className="acts"><button className="btn" disabled={busy} onClick={() => act("admin_moderate", { p_listing: l.id, p_approve: true })}>{t.approve}</button><button className="btn ghost" disabled={busy} onClick={() => act("admin_moderate", { p_listing: l.id, p_approve: false })}>{t.reject}</button></div></li>)}</ul>}
        {!!d.contacts?.length && <><h2>{t.requests} ({d.contacts.length})</h2><ul className="list">{d.contacts.map((c) => <li key={c.id}><div><b>{c.name}</b><p className="meta">{t[`t_${c.topic}` as Key]} · <a href={`mailto:${c.email}`} dir="ltr">{c.email}</a> · {date(c.created_at, lang)}</p><p dir="auto">{c.body}</p></div><button className="btn ghost" disabled={busy} onClick={() => run(async () => { must(await db().from("contact_requests").update({ handled: true }).eq("id", c.id)); await load(); })}>{t.handled}</button></li>)}</ul></>}
        <h2>{t.agents}</h2>
        <div className="acts">{(["collect", "translate", "matching", "lifecycle", "notify"] as const).map((j) => <button key={j} className="btn ghost" disabled={busy} onClick={() => { act("admin_run", { p_job: j }); toast("started"); }}>{t[`a_${j}`]}</button>)}</div>
        <ul className="list">{d.runs?.map((r) => <li key={r.id}><div><b>{t[`a_${r.agent}` as Key] ?? r.agent}</b><p className="meta"><span className={`pill ${r.ok ? "active" : "rejected"}`}>{r.ok ? "OK" : "!"}</span>{date(r.started_at, lang)}</p><code dir="ltr">{JSON.stringify(r.stats)}{r.error && ` ${r.error}`}</code></div></li>)}</ul>
        <h2>{t.companies}</h2>
        <ul className="list">{d.companies?.map((c) => <li key={c.id}><div><b>{c.name}</b><p className="meta">{c.verification_requested && <span className="pill pending">{t.askVerify}</span>}{c.is_verified ? t.verified : t.notVerified} · {t[c.kind as Key]} · {countryName(c.country_code, lang)} · {c.owner?.display_name}</p></div><div className="acts"><button className="btn ghost" disabled={busy} onClick={() => act("admin_verify", { p_company: c.id, p_verified: !c.is_verified })}>{c.is_verified ? t.unverify : t.verify}</button>{c.owner && <button className="btn ghost" disabled={busy} onClick={() => act("admin_block", { p_user: c.owner!.id, p_blocked: !c.owner!.blocked })}>{c.owner.blocked ? t.unblock : t.block}</button>}</div></li>)}</ul>
        <h2>{t.myGroups}</h2>
        {!d.groups?.length ? <p className="hint">{t.empty}</p> : <ul className="list">{d.groups.map((g) => g.listing && <li key={g.listing_id}><div><Link href={`/${lang}/listing/${g.listing_id}`}><b dir="auto">{g.listing.title}</b></Link><p className="meta"><span className={`pill ${g.listing.status}`}>{t[`s_${g.listing.status}` as Key]}</span><bdi>{num(g.current_quantity, lang)} / {num(g.target_quantity, lang)}</bdi> · {g.participants_count} {t.institutions}</p></div></li>)}</ul>}
      </>}
    </Private>
  );
}
