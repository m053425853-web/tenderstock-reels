"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { date, money, num, type Key } from "@/lib/i18n";
import { Bell } from "lucide-react";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Empty, Input, must, Private, Sheet, useAction } from "./ui";

type L = { id: string; title: string; type: "stock" | "tender" | "group" | "auction"; status: string; deadline: string | null; company_id?: string | null };
type Bid = { id: string; amount: number; currency: string; delivery_days: number | null; note: string | null; status: string; listing: L | null; company: { name: string; is_verified: boolean } | null };
type Deal = { id: string; total: number; reference_total: number | null; currency: string; confirmed: boolean; created_at: string; seller_company_id: string; buyer_company_id: string; listing: { title: string } | null };
const TABS = ["myListings", "received", "mySaved", "myBids", "myAuctions", "myGroups", "myDeals"] as const;
type Got = { id: string; contact_name: string | null; note: string | null; status: string; created_at: string; listing: L | null };
type ABid = { amount: number; created_at: string; listing_id: string };

export function Activity() {
  const { t, lang, company, profile, toast, unread } = useApp(), [tab, setTab] = useState<(typeof TABS)[number]>("myListings"), [rows, setRows] = useState<unknown[] | null>(null);
  const [bids, setBids] = useState<{ listing: L; rows: Bid[] } | null>(null), [confirm, setConfirm] = useState<Deal | null>(null), [drop, setDrop] = useState<L | null>(null), [busy, run] = useAction();
  const cid = company?.id, uid = profile?.id;

  const [bidOn, setBidOn] = useState<string[]>([]), [sum, setSum] = useState<{ live: number; got: number; saved: number; groups: number } | null>(null);
  useEffect(() => {
    if (!uid) return;
    const count = (r: { count: number | null }) => r.count ?? 0, head = { count: "exact", head: true } as const;
    db().from("auction_bids").select("amount,created_at,listing_id").eq("user_id", uid).limit(500).then(({ data }) => setBidOn([...new Set((data as ABid[] | null)?.map((b) => b.listing_id))].slice(0, 50)));
    if (!cid) return;
    Promise.all([db().from("listings").select("id", head).eq("company_id", cid).eq("status", "active"), db().from("interests").select("id,listing:listings!inner(company_id)", head).eq("listing.company_id", cid), db().from("saves").select("listing_id", head).eq("user_id", uid), db().from("group_tender_participants").select("listing_id", head).eq("company_id", cid)])
      .then(([a, b, c, d]) => setSum({ live: count(a), got: count(b), saved: count(c), groups: count(d) }));
  }, [uid, cid]);

  const load = useCallback(async () => {
    setRows(null);
    if (!uid) return;
    const LF = "id,title,type,status,deadline,company_id", none = Promise.resolve({ data: [] as unknown[], error: null });
    const q = tab === "mySaved" ? db().from("saves").select(`listing:listings(${LF})`).eq("user_id", uid).order("created_at", { ascending: false })
      : !cid ? none
      : tab === "myListings" ? db().from("listings").select(LF).eq("company_id", cid).order("created_at", { ascending: false })
      : tab === "received" ? db().from("interests").select(`id,contact_name,note,status,created_at,listing:listings!inner(${LF})`).eq("listing.company_id", cid).order("created_at", { ascending: false }).limit(100)
      : tab === "myAuctions" ? db().from("listings").select(`${LF},currency,auction:auctions(current_price,start_price,bids_count)`).eq("type", "auction").or(`company_id.eq.${cid}${bidOn.length ? `,id.in.(${bidOn.join(",")})` : ""}`).order("deadline", { ascending: false })
      : tab === "myBids" ? db().from("bids").select(`id,amount,currency,delivery_days,note,status,listing:listings(${LF})`).eq("company_id", cid).order("created_at", { ascending: false })
      : tab === "myGroups" ? db().from("group_tender_participants").select(`quantity,group:group_tenders(target_quantity,current_quantity,bidding_open,listing:listings(${LF}))`).eq("company_id", cid)
      : db().from("deals").select("id,total,reference_total,currency,confirmed,created_at,seller_company_id,buyer_company_id,listing:listings(title)").or(`seller_company_id.eq.${cid},buyer_company_id.eq.${cid}`).order("created_at", { ascending: false });
    const { data, error } = await q;
    if (error) { console.error(error); toast("loadError"); }
    setRows(data ?? []);
  }, [tab, cid, uid, toast, bidOn]);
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
    <Private title={t.area}>
      <div className="quick"><Link className="btn ghost" href={`/${lang}/notifications`}><Bell size={18} aria-hidden />{t.alerts}{unread > 0 && ` (${unread})`}</Link><Link className="btn ghost" href={`/${lang}/profile`}>{t.profile}</Link><Link className="btn ghost" href={`/${lang}/insights`}>{t.market}</Link>{profile?.role === "admin" && <Link className="btn ghost" href={`/${lang}/admin`}>{t.admin}</Link>}</div>
      {sum && <dl className="stats">{([[sum.live, t.liveNow], [sum.got, t.received], [sum.saved, t.followed], [sum.groups, t.myGroups]] as const).map(([n, l]) => <div key={l}><dt>{l}</dt><dd>{num(n, lang)}</dd></div>)}</dl>}
      <div className="tabs solid scroll" role="group" aria-label={t.mine}>{TABS.map((k) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t[k]}</button>)}</div>
      {savings.length > 0 && <div className="saving"><p>{t.youSaved}</p>{savings.map(([c, n]) => <strong key={c}><bdi>{money(n, c, lang)}</bdi></strong>)}</div>}
      {rows === null ? <p role="status">{t.loading}</p> : !rows.length ? <Empty /> : (
        <ul className="list">
          {tab === "myListings" && (rows as L[]).map((l) => <li key={l.id}>{head(l, l.status)}<div className="acts">
            {!["stock", "auction"].includes(l.type) && <button className="btn ghost" disabled={busy} onClick={() => showBids(l)}>{t.viewBids}</button>}
            {l.status === "active" && <button className="btn ghost" disabled={busy} onClick={() => setStatus(l, "closed")}>{t.closeListing}</button>}
            {["closed", "draft", "rejected"].includes(l.status) && !["group", "auction"].includes(l.type) && <button className="btn ghost" disabled={busy} onClick={() => setStatus(l, "active")}>{t.reopen}</button>}
            {l.status !== "awarded" && <button className="btn ghost" disabled={busy} onClick={() => setDrop(l)}>{t.del}</button>}
          </div></li>)}
          {tab === "received" && (rows as Got[]).filter((g) => g.listing).map((g) => <li key={g.id}><div><b>{g.contact_name}</b><p className="meta"><span dir="auto">{g.listing!.title}</span> · {date(g.created_at, lang)}</p></div><Link className="btn ghost" href={`/${lang}/messages?t=${g.id}`}>{t.chat}</Link></li>)}
          {tab === "myAuctions" && (rows as (L & { currency: string; auction: { current_price: number | null; start_price: number; bids_count: number } | null })[]).map((l) => <li key={l.id}>{head(l, l.status)}<div>{l.auction && <><strong><bdi>{money(l.auction.current_price ?? l.auction.start_price, l.currency, lang)}</bdi></strong><p className="meta">{num(l.auction.bids_count, lang)} {t.bidsN}</p></>}</div>{l.status === "awarded" && <Link className="btn ghost" href={`/${lang}/contract/${l.id}`}>{t.contractDraft}</Link>}</li>)}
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
