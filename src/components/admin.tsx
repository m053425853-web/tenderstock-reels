"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { understand } from "@/lib/assistant";
import { countryName, date, money, num, type Key, type Locale } from "@/lib/i18n";
import { readTable } from "@/lib/import";
import { OPERATOR } from "@/lib/legal";
import { draft, exportCsv, waLink, type Lead } from "@/lib/outreach";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Area, Empty, Input, must, Private, Select, Sheet, useAction } from "./ui";

// Admin wording in Hebrew and English. Arabic readers see English here.
const W = {
  overview: ["מבט על", "Overview"], approvals: ["אישורים", "Approvals"], outreach: ["גיוס", "Outreach"], agents: ["סוכנים", "Agents"], people: ["חברות", "Companies"], log: ["יומן", "Log"],
  stocks: ["סטוקים", "Stock lots"], tenders: ["מכרזים", "Tenders"], groups: ["שיתופיים", "Group tenders"], auctions: ["מכרזים חיים", "Auctions"], savings: ["חיסכון מצטבר", "Total savings"],
  waiting: ["מודעות ממתינות", "Listings waiting"], verifyQ: ["בקשות אימות", "Verification requests"], reportsQ: ["דיווחי תוכן", "Content reports"], keep: ["התוכן תקין", "Content is fine"], takeDown: ["הסרת המודעה", "Remove listing"], clean: ["אין מה לאשר כרגע", "Nothing to approve right now"],
  never: ["עוד לא רץ", "Has not run yet"], lastRun: ["ריצה אחרונה", "Last run"], today: ["ריצות ב-24 שעות", "runs in 24 hours"], errs: ["שגיאות", "errors"], needsKey: ["מחכה למפתח", "Waiting for a key"], recent: ["ריצות אחרונות", "Recent runs"],
  a_video: ["וידאו", "Video"], a_leads: ["איתור ארגונים", "Find organisations"], a_outreach: ["שליחת פניות", "Send outreach"], system: ["המערכת", "System"],
  rules: ["פנייה אחת לכל ארגון, עם סימון פרסומת וקישור הסרה. שום מייל לא יוצא בלי אישור שלך, ולכל היותר 30 ביום.", "One message per organisation, marked as advertising, with a removal link. No email goes out without your approval, at most 30 a day."],
  noOperator: ["חסר שם משפטי של מפעיל האתר. החוק דורש לזהות את השולח, אז השלימו אותו לפני שפונים.", "The operator's legal name is missing. The law requires the sender to be identified, so add it before you contact anyone."],
  find: ["איתור ארגונים", "Find organisations"], from: ["מקור", "Source"], registry: ["רשם החברות", "Company registry"], schools: ["מוסדות חינוך", "Schools"], word: ["מילת חיפוש", "Search word"], many: ["כמה", "How many"], searching: ["מחפש במאגר הממשלתי", "Searching the government data"], foundN: ["ארגונים נוספו", "organisations added"], noneNew: ["לא נמצאו ארגונים חדשים", "No new organisations found"],
  noContacts: ["במאגר אין מיילים או טלפונים. השלימו אותם מאתר הארגון, או ייבאו רשימה שאספתם כחוק.", "The registry has no emails or phones. Add them from the organisation's site, or import a list you collected lawfully."],
  importCsv: ["יבוא רשימת קשר", "Import contacts"], exportCsv: ["יצוא ל-CSV", "Export to CSV"], draftAll: ["ניסוח הודעות", "Write messages"], drafted: ["הודעות נוסחו", "messages written"], edit: ["עריכה", "Edit"], subject: ["נושא", "Subject"], message: ["הודעה", "Message"], approveSend: ["אישור לשליחה", "Approve to send"], markSent: ["נשלח ידנית", "Sent by hand"], markReplied: ["ענו", "Replied"], copy: ["העתקה", "Copy"],
  contact: ["איש קשר", "Contact person"], role: ["תפקיד", "Role"], all: ["הכול", "All"], l_new: ["חדש", "New"], l_ready: ["מאושר לשליחה", "Approved"], l_sent: ["נשלח", "Sent"], l_visited: ["נכנס לקישור", "Opened the link"], l_replied: ["ענה", "Replied"], l_registered: ["נרשם", "Signed up"], l_opted_out: ["הוסר", "Opted out"], l_skipped: ["דולג", "Skipped"],
  assistant: ["עוזר אישי", "Assistant"], ask: ["מה לעשות?", "What should I do?"], hello: ["אפשר לבקש ממני: למצוא ארגונים, לנסח פניות, להכין דוח, להפעיל סוכן או להראות מה ממתין.", "You can ask me to find organisations, write messages, prepare a report, run an agent or show what is waiting."],
  ex1: ["תמצא 20 חברות לריהוט", "Find 20 furniture companies"], ex2: ["תכין דוח שבועי", "Prepare a weekly report"], ex3: ["תנסח מייל למוסדות בבני ברק", "Write an email to schools in Bnei Brak"], noMatch: ["אין ארגונים מתאימים ברשימה. לחפש אותם קודם?", "No matching organisations in the list. Search for them first?"], yesFind: ["כן, לחפש", "Yes, search"],
  campaignAsk: ["פניות מוכנות עם מייל. לאשר את כולן לשליחה?", "messages are ready and have an email. Approve them all to be sent?"], campaignNone: ["אין פניות מוכנות עם כתובת מייל", "No written messages have an email address"], approvedN: ["פניות אושרו. הן יישלחו כש-Resend יהיה מחובר, עד 30 ביום.", "messages approved. They will be sent once Resend is connected, up to 30 a day."], openList: ["לרשימה", "Open the list"],
  report: ["דוח", "Report"], dayN: ["ימים אחרונים", "last days"], newUsers: ["משתמשים חדשים", "New users"], newCos: ["חברות חדשות", "New companies"], newL: ["מודעות חדשות", "New listings"], leadsIn: ["ארגונים שנוספו", "Organisations added"], leadsOut: ["פניות שנשלחו", "Messages sent"], leadsReg: ["נרשמו מפנייה", "Signed up from outreach"], topC: ["התחומים הגדולים", "Largest categories"],
} satisfies Record<string, [string, string]>;
type WK = keyof typeof W;
const words = (l: Locale) => (k: WK) => W[k][l === "he" ? 0 : 1];
const useW = () => { const a = useApp(); return { ...a, w: words(a.lang) }; };

type Run = { ok: boolean; stats: Record<string, unknown>; error: string | null; started_at: string; errors_24h: number; runs_24h: number };
type Overview = Record<"users" | "companies" | "stock" | "tenders" | "groups" | "auctions" | "interests" | "bids" | "deals", number> & { savings: Record<string, number>; leads: Record<string, number>; agents: Record<string, Run> };
const AGENTS = ["collect", "translate", "video", "matching", "notify", "lifecycle", "leads", "outreach"] as const;
const TABS = ["overview", "approvals", "outreach", "agents", "people", "log"] as const;

export function Admin() {
  const { t, lang, w, profile } = useW(), [tab, setTab] = useState<(typeof TABS)[number]>("overview"), [o, setO] = useState<Overview | null>(null), admin = profile?.role === "admin";
  const load = useCallback(async () => { const { data, error } = await db().rpc("admin_overview"); if (error) console.error(error); setO(data); }, []);
  useEffect(() => { if (admin) load(); }, [admin, load, tab]);
  if (profile && !admin) return <Private title={t.admin}><Empty text={t.adminOnly} /></Private>;
  return (
    <Private title={t.admin} wide>
      <div className="tabs solid scroll" role="group" aria-label={t.admin}>{TABS.map((k) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{w(k)}</button>)}</div>
      {!o ? <p role="status">{t.loading}</p> : tab === "overview" ? <>
        <dl className="stats">{([[o.users, t.users], [o.stock, w("stocks")], [o.tenders, w("tenders")], [o.groups, w("groups")], [o.auctions, w("auctions")], [o.interests, t.interestsN], [o.bids, t.bidsN], [o.deals, t.dealsDone]] as const).map(([n, l]) => <div key={l}><dt>{l}</dt><dd>{num(n, lang)}</dd></div>)}</dl>
        {Object.keys(o.savings).length > 0 && <div className="saving"><p>{w("savings")}</p>{Object.entries(o.savings).map(([c, n]) => <strong key={c}><bdi>{money(n, c, lang)}</bdi></strong>)}</div>}
        <Assistant o={o} openOutreach={() => setTab("outreach")} openApprovals={() => setTab("approvals")} />
      </> : tab === "approvals" ? <Approvals /> : tab === "outreach" ? <Outreach o={o} reload={load} /> : tab === "agents" ? <Agents o={o} reload={load} /> : tab === "people" ? <People /> : <Log />}
    </Private>
  );
}

type Item = { id: string; title: string; type: "stock" | "tender" | "group" | "auction"; description: string | null; moderation_note: string | null; company: { name: string; is_verified: boolean } | null };
type Co = { id: string; name: string; kind: string; country_code: string; is_verified: boolean; verification_requested: boolean; website: string | null; capabilities: string | null; owner: { id: string; display_name: string | null; blocked: boolean } | null };
type Rep = { id: string; reason: string; created_at: string; listing: { id: string; title: string; status: string } | null };
type Req = { id: string; name: string; email: string; topic: string; body: string; created_at: string };
const CO = "id,name,kind,country_code,is_verified,verification_requested,website,capabilities,owner:users(id,display_name,blocked)";

function Approvals() {
  const { t, lang, w } = useW(), [d, setD] = useState<{ items: Item[]; cos: Co[]; reps: Rep[]; reqs: Req[] } | null>(null), [busy, run] = useAction();
  const load = useCallback(async () => {
    const [a, b, c, e] = await Promise.all([
      db().from("listings").select("id,title,type,description,moderation_note,company:companies(name,is_verified)").eq("status", "pending").order("created_at"), db().from("companies").select(CO).eq("verification_requested", true),
      db().from("reports").select("id,reason,created_at,listing:listings(id,title,status)").order("created_at", { ascending: false }), db().from("contact_requests").select("id,name,email,topic,body,created_at").eq("handled", false).order("created_at"),
    ]);
    setD({ items: a.data as unknown as Item[] ?? [], cos: b.data as unknown as Co[] ?? [], reps: c.data as unknown as Rep[] ?? [], reqs: e.data ?? [] });
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = (fn: string, args: object) => run(async () => { must(await db().rpc(fn, args)); await load(); });
  const two = (yes: string, no: string, fn: string, a: object, b: object) => <div className="acts"><button className="btn" disabled={busy} onClick={() => act(fn, a)}>{yes}</button><button className="btn ghost" disabled={busy} onClick={() => act(fn, b)}>{no}</button></div>;
  if (!d) return <p role="status">{t.loading}</p>;
  if (!d.items.length && !d.cos.length && !d.reps.length && !d.reqs.length) return <p className="empty">{w("clean")}</p>;
  return <>
    {!!d.items.length && <section><h2>{w("waiting")} ({d.items.length})</h2><ul className="list">{d.items.map((l) => <li key={l.id}><div><Link href={`/${lang}/listing/${l.id}`}><b dir="auto">{l.title}</b></Link><p className="meta">{t[l.type]} · {l.company?.name} · {l.company?.is_verified ? t.verified : t.notVerified} · <bdi>{l.moderation_note}</bdi></p><p dir="auto" className="clamp">{l.description}</p></div>{two(t.approve, t.reject, "admin_moderate", { p_listing: l.id, p_approve: true }, { p_listing: l.id, p_approve: false })}</li>)}</ul></section>}
    {!!d.cos.length && <section><h2>{w("verifyQ")} ({d.cos.length})</h2><ul className="list">{d.cos.map((c) => <li key={c.id}><div><b>{c.name}</b><p className="meta">{t[c.kind as Key]} · {countryName(c.country_code, lang)} · {c.owner?.display_name}{c.website && <> · <a href={c.website} target="_blank" rel="noopener noreferrer" dir="ltr">{c.website}</a></>}</p><p dir="auto" className="clamp">{c.capabilities}</p></div>{two(t.verify, t.reject, "admin_verify", { p_company: c.id, p_verified: true }, { p_company: c.id, p_verified: false })}</li>)}</ul></section>}
    {!!d.reps.length && <section><h2>{w("reportsQ")} ({d.reps.length})</h2><ul className="list">{d.reps.map((r) => r.listing && <li key={r.id}><div><Link href={`/${lang}/listing/${r.listing.id}`}><b dir="auto">{r.listing.title}</b></Link><p dir="auto">{r.reason}</p><p className="meta">{date(r.created_at, lang)}</p></div>{two(w("keep"), w("takeDown"), "admin_moderate", { p_listing: r.listing.id, p_approve: true }, { p_listing: r.listing.id, p_approve: false })}</li>)}</ul></section>}
    {!!d.reqs.length && <section><h2>{t.requests} ({d.reqs.length})</h2><ul className="list">{d.reqs.map((c) => <li key={c.id}><div><b>{c.name}</b><p className="meta">{t[`t_${c.topic}` as Key]} · <a href={`mailto:${c.email}`} dir="ltr">{c.email}</a> · {date(c.created_at, lang)}</p><p dir="auto">{c.body}</p></div><button className="btn ghost" disabled={busy} onClick={() => run(async () => { must(await db().from("contact_requests").update({ handled: true }).eq("id", c.id)); await load(); })}>{t.handled}</button></li>)}</ul></section>}
  </>;
}

const agentName = (t: Record<Key, string>, w: (k: WK) => string, a: string) => t[`a_${a}` as Key] ?? (`a_${a}` in W ? w(`a_${a}` as WK) : a);
function Agents({ o, reload }: { o: Overview; reload: () => Promise<void> }) {
  const { t, lang, w, toast } = useW(), [busy, run] = useAction(), [runs, setRuns] = useState<(Run & { id: number; agent: string })[]>([]);
  const load = useCallback(async () => { const { data } = await db().from("agent_runs").select("id,agent,ok,stats,error,started_at").order("id", { ascending: false }).limit(25); setRuns((data as typeof runs) ?? []); }, []);
  useEffect(() => { load(); }, [load]);
  const stats = (s: Record<string, unknown>) => Object.entries(s).filter(([k]) => k !== "user").map(([k, v]) => `${k}: ${v}`).join(", ");
  return <>
    <ul className="agents">{AGENTS.map((a) => { const r = o.agents[a], wait = !!r?.stats?.skipped; return <li key={a} className="panel"><h2>{agentName(t, w, a)}</h2>
      <p><span className={`pill ${!r ? "" : wait ? "pending" : r.ok ? "active" : "rejected"}`}>{!r ? w("never") : wait ? w("needsKey") : r.ok ? "OK" : w("errs")}</span></p>
      {r && <><p className="meta">{w("lastRun")}: {date(r.started_at, lang)}</p><p className="meta">{r.runs_24h} {w("today")}, {r.errors_24h} {w("errs")}</p><p className="meta" dir="ltr">{stats(r.stats)}</p>{r.error && <p className="err" dir="ltr">{r.error}</p>}</>}
      {!["video", "leads"].includes(a) && <button className="btn ghost" disabled={busy} onClick={() => run(async () => { must(await db().rpc("admin_run", { p_job: a })); toast("started"); setTimeout(() => { reload(); load(); }, 6000); })}>{t.runNow}</button>}</li>; })}</ul>
    <section><h2>{w("recent")}</h2><ul className="list">{runs.map((r) => <li key={r.id}><div><b>{agentName(t, w, r.agent)}</b><p className="meta"><span className={`pill ${r.ok ? "active" : "rejected"}`}>{r.ok ? "OK" : w("errs")}</span>{date(r.started_at, lang)} · <bdi dir="ltr">{stats(r.stats)}</bdi></p>{r.error && <code dir="ltr">{r.error}</code>}</div></li>)}</ul></section>
  </>;
}

function People() {
  const { t, lang } = useW(), [rows, setRows] = useState<Co[] | null>(null), [busy, run] = useAction();
  const load = useCallback(async () => { const { data } = await db().from("companies").select(CO).order("created_at", { ascending: false }).limit(200); setRows((data as unknown as Co[]) ?? []); }, []);
  useEffect(() => { load(); }, [load]);
  const act = (fn: string, args: object) => run(async () => { must(await db().rpc(fn, args)); await load(); });
  if (!rows) return <p role="status">{t.loading}</p>;
  return rows.length ? <ul className="list">{rows.map((c) => <li key={c.id}><div><b>{c.name}</b><p className="meta">{c.is_verified ? t.verified : t.notVerified} · {t[c.kind as Key]} · {countryName(c.country_code, lang)} · {c.owner?.display_name}</p></div><div className="acts"><button className="btn ghost" disabled={busy} onClick={() => act("admin_verify", { p_company: c.id, p_verified: !c.is_verified })}>{c.is_verified ? t.unverify : t.verify}</button>{c.owner && <button className="btn ghost" disabled={busy} onClick={() => act("admin_block", { p_user: c.owner!.id, p_blocked: !c.owner!.blocked })}>{c.owner.blocked ? t.unblock : t.block}</button>}</div></li>)}</ul> : <p className="empty">{t.empty}</p>;
}

type Entry = { id: number; action: string; entity: string | null; details: Record<string, unknown>; created_at: string; who: { display_name: string | null } | null };
const ACT: Record<string, [string, string]> = { insert: ["נוצר", "created"], update: ["עודכן", "updated"], delete: ["נמחק", "deleted"], run_agent: ["הפעלת סוכן", "ran an agent"], find_leads: ["איתור ארגונים", "searched for organisations"], listings: ["מודעה", "Listing"], companies: ["חברה", "Company"], users: ["משתמש", "User"], bids: ["הצעה", "Bid"], deals: ["עסקה", "Deal"], leads: ["פנייה", "Lead"], contact_requests: ["פניית קשר", "Contact request"], reports: ["דיווח", "Report"] };
function Log() {
  const { t, lang, w } = useW(), [rows, setRows] = useState<Entry[]>([]), [end, setEnd] = useState(false), [busy, run] = useAction(), a = (k: string) => ACT[k]?.[lang === "he" ? 0 : 1] ?? k;
  const load = (from: number) => run(async () => { const d = must(await db().from("audit_log").select("id,action,entity,details,created_at,who:users(display_name)").order("id", { ascending: false }).range(from, from + 49)) as unknown as Entry[]; setRows((o) => [...(from ? o : []), ...d]); setEnd(d.length < 50); });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- first page only
  useEffect(() => { load(0); }, []);
  const change = (d: Entry["details"]) => Object.entries(d).filter(([k]) => k !== "name").map(([k, v]) => (Array.isArray(v) && v.length === 2 ? `${k}: ${v[0] ?? "-"} → ${v[1] ?? "-"}` : `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)).join(", ");
  return <>{!rows.length && !busy ? <p className="empty">{t.empty}</p> : <ol className="list">{rows.map((r) => <li key={r.id}><div><b>{r.entity ? `${a(r.entity)} ${a(r.action)}` : a(r.action)}{!!r.details.name && <>: <bdi>{String(r.details.name)}</bdi></>}</b><p className="meta">{r.who?.display_name ?? w("system")} · {date(r.created_at, lang)}</p><code dir="ltr">{change(r.details)}</code></div></li>)}</ol>}{!end && <button className="btn ghost" disabled={busy} onClick={() => load(rows.length)}>{t.loadMore}</button>}</>;
}

// Starts a registry search and waits for its result
async function findLeads(args: object): Promise<number> {
  const last = must(await db().from("agent_runs").select("id").eq("agent", "leads").order("id", { ascending: false }).limit(1))?.[0]?.id ?? 0;
  must(await db().rpc("admin_find_leads", { p: args }));
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1600));
    const { data } = await db().from("agent_runs").select("ok,stats,error").eq("agent", "leads").gt("id", last).limit(1);
    if (data?.[0]) { if (!data[0].ok) throw new Error(data[0].error ?? "search failed"); return Number(data[0].stats.added ?? 0); }
  }
  throw new Error("search timed out");
}
async function draftLeads(cat: (s: string | null) => string, open: number, kind?: string | null, city?: string): Promise<Lead[]> {
  let q = db().from("leads").select("*").eq("status", "new").is("body", null).limit(200);
  if (kind) q = q.eq("kind", kind);
  if (city) q = q.eq("city", city);
  const rows = must(await q) as Lead[];
  for (let i = 0; i < rows.length; i += 20) await Promise.all(rows.slice(i, i + 20).map(async (l) => { Object.assign(l, draft(l, cat(l.category), open)); must(await db().from("leads").update({ subject: l.subject, body: l.body }).eq("id", l.id)); }));
  return rows;
}
const openCount = (o: Overview) => o.stock + o.tenders + o.groups + o.auctions;
const STATUS = ["new", "ready", "sent", "visited", "replied", "registered", "opted_out", "skipped"] as const;

function Outreach({ o, reload }: { o: Overview; reload: () => Promise<void> }) {
  const { t, lang, w, cat, categories, toast } = useW(), [busy, run] = useAction(), [rows, setRows] = useState<Lead[] | null>(null), [st, setSt] = useState(""), [edit, setEdit] = useState<Lead | null>(null), [src, setSrc] = useState("companies"), [looking, setLooking] = useState(false);
  const load = useCallback(async () => { let q = db().from("leads").select("*").order("created_at", { ascending: false }).limit(300); if (st) q = q.eq("status", st); const { data } = await q; setRows((data as Lead[]) ?? []); }, [st]);
  useEffect(() => { load(); }, [load]);
  const refresh = async () => { await Promise.all([load(), reload()]); };
  const set = (l: Lead, x: Partial<Lead> & Record<string, unknown>) => run(async () => { must(await db().from("leads").update(x).eq("id", l.id)); await refresh(); });
  const importList = (f?: File) => f && run(async () => {
    const r = await readTable(f), find = (re: RegExp) => r[0].findIndex((c) => re.test(String(c ?? "")));
    const at = { org_name: find(/org|company|חברה|ארגון|מוסד|שם עסק|^name$|^שם$/i), email: find(/mail|מייל|דוא/i), phone: find(/phone|mobile|טלפון|נייד/i), contact_name: find(/contact|איש קשר/i), contact_role: find(/role|title|תפקיד/i), city: find(/city|עיר|ישוב/i), website: find(/web|site|אתר/i) };
    if (at.org_name < 0) { toast("badFile"); return; }
    let n = 0;
    for (const row of r.slice(1, 1001)) {
      const x = Object.fromEntries(Object.entries(at).filter(([, i]) => i >= 0).map(([k, i]) => [k, String(row[i] ?? "").trim() || null]));
      if (!x.org_name) continue;
      const { error } = await db().from("leads").insert({ ...x, source: "csv", source_ref: `${x.org_name}|${x.email ?? x.phone ?? ""}`.toLowerCase() });
      if (!error) n++; else if (error.code !== "23505" && error.code !== "23514") throw error; // duplicates and invalid addresses are skipped
    }
    toast({ text: `${n} ${w("foundN")}` }); await refresh();
  });
  return <>
    <p className="hint">{w("rules")}</p>{!OPERATOR && <p className="warn">{w("noOperator")}</p>}
    <dl className="stats">{(["sent", "visited", "replied", "registered", "opted_out"] as const).map((k) => <div key={k}><dt>{w(`l_${k}`)}</dt><dd>{num(o.leads[k] ?? 0, lang)}</dd></div>)}</dl>
    <form className="panel" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), g = (k: string) => String(f.get(k) ?? "").trim(); run(async () => { setLooking(true); try { const n = await findLeads({ source: src, q: g("q"), city: g("city"), n: Number(g("n")), category: g("category") || (src === "education" ? "education" : null), kind: "supplier" }); toast({ text: n ? `${n} ${w("foundN")}` : w("noneNew") }); await refresh(); } finally { setLooking(false); } }); }}>
      <h2>{w("find")}</h2><div className="row"><Select label={w("from")} value={src} onChange={(e) => setSrc(e.target.value)} options={[["companies", w("registry")], ["education", w("schools")]]} /><Input label={w("word")} name="q" required={src === "companies"} /><Input label={t.city} name="city" /><Select label={t.category} name="category" options={[["", "-"], ...categories.filter((c) => !c.auction).map((c): [string, string] => [c.slug, c.names[lang]])]} /><Input label={w("many")} name="n" type="number" min="1" max="100" defaultValue="20" /></div>
      <p className="hint">{w("noContacts")}</p><div className="row end">{looking && <p role="status">{w("searching")}</p>}<button className="btn" disabled={busy}>{t.search}</button></div>
    </form>
    <div className="acts"><button className="btn ghost" disabled={busy} onClick={() => run(async () => { const n = (await draftLeads(cat, openCount(o))).length; toast({ text: `${n} ${w("drafted")}` }); await refresh(); })}>{w("draftAll")}</button><label className="btn ghost file-btn">{w("importCsv")}<input type="file" accept=".csv,.xlsx" onChange={(e) => { importList(e.target.files?.[0]); e.target.value = ""; }} /></label><button className="btn ghost" disabled={!rows?.length} onClick={() => exportCsv(rows!)}>{w("exportCsv")}</button></div>
    <div className="tabs solid scroll" role="group" aria-label={w("outreach")}><button aria-pressed={!st} onClick={() => setSt("")}>{w("all")}</button>{STATUS.map((s) => <button key={s} aria-pressed={st === s} onClick={() => setSt(s)}>{w(`l_${s}`)} {o.leads[s] ?? ""}</button>)}</div>
    {!rows ? <p role="status">{t.loading}</p> : !rows.length ? <p className="empty">{t.empty}</p> : <ul className="list">{rows.map((l) => <li key={l.id}><div><b dir="auto">{l.org_name}</b><p className="meta"><span className={`pill ${{ registered: "active", replied: "active", ready: "pending", opted_out: "rejected" }[l.status] ?? ""}`}>{w(`l_${l.status}` as WK)}</span>{[l.city, cat(l.category), l.contact_name, l.contact_role].filter(Boolean).join(" · ")} {[l.email, l.phone].filter(Boolean).map((x) => <bdi key={x}> · {x}</bdi>)}</p>{l.about && <p className="meta clamp" dir="auto">{l.about}</p>}{l.error && <p className="err">{l.error}</p>}</div>
      {l.status !== "opted_out" && <div className="acts"><button className="btn ghost" onClick={() => setEdit(l)}>{w("edit")}</button>{l.status === "new" && l.email && l.body && <button className="btn" disabled={busy} onClick={() => set(l, { status: "ready" })}>{w("approveSend")}</button>}{["sent", "visited"].includes(l.status) && <button className="btn ghost" disabled={busy} onClick={() => set(l, { status: "replied", replied_at: new Date().toISOString() })}>{w("markReplied")}</button>}</div>}</li>)}</ul>}
    {edit && <Sheet title={edit.org_name} onClose={() => setEdit(null)}><LeadForm lead={edit} auto={(x) => draft({ ...edit, ...x }, cat(edit.category), openCount(o))} done={() => { setEdit(null); refresh(); }} /></Sheet>}
  </>;
}

function LeadForm({ lead: l, auto, done }: { lead: Lead; auto: (x: Pick<Lead, "language" | "contact_name">) => { subject: string; body: string }; done: () => void }) {
  const { t, w, toast } = useW(), [busy, run] = useAction(), [x, setX] = useState({ contact_name: l.contact_name ?? "", contact_role: l.contact_role ?? "", email: l.email ?? "", phone: l.phone ?? "", subject: l.subject ?? "", body: l.body ?? "", language: l.language });
  const on = (k: keyof typeof x) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setX({ ...x, [k]: e.target.value });
  const save = (extra: object = {}) => run(async () => { must(await db().from("leads").update({ ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.trim() || null])), ...extra }).eq("id", l.id)); toast("savedOk"); done(); });
  const sent = !!l.sent_at, wa = waLink({ ...l, ...x });
  return <form onSubmit={(e) => { e.preventDefault(); save(); }}>
    <div className="row"><Input label={w("contact")} value={x.contact_name} onChange={on("contact_name")} /><Input label={w("role")} value={x.contact_role} onChange={on("contact_role")} /></div>
    <div className="row"><Input label={t.email} type="email" dir="ltr" value={x.email} onChange={on("email")} /><Input label={t.phone} type="tel" dir="ltr" value={x.phone} onChange={on("phone")} /></div>
    {!sent && <div className="row end"><Select label={t.language} value={x.language} onChange={on("language")} options={[["he", "עברית"], ["en", "English"]]} /><button type="button" className="btn ghost" onClick={() => setX({ ...x, ...auto(x) })}>{w("draftAll")}</button></div>}
    <Input label={w("subject")} value={x.subject} onChange={on("subject")} readOnly={sent} /><Area label={w("message")} rows={10} value={x.body} onChange={on("body")} readOnly={sent} dir="auto" />
    <div className="acts">{x.body && <button type="button" className="btn ghost" onClick={async () => { await navigator.clipboard.writeText(`${x.subject}\n\n${x.body}`); toast({ text: w("copy") }); }}>{w("copy")}</button>}{wa && !sent && <a className="btn ghost" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}{!sent && x.body && <button type="button" className="btn ghost" disabled={busy} onClick={() => save({ status: "sent", sent_at: new Date().toISOString(), channel: "manual" })}>{w("markSent")}</button>}<button className="btn" disabled={busy}>{t.saveBtn}</button></div>
  </form>;
}

type Msg = { me?: boolean; text?: string; view?: React.ReactNode };
type Report = { days: number; users: number; companies: number; listings: Record<string, number>; interests: number; bids: number; deals: number; savings: Record<string, number>; leads_added: number; leads_sent: number; leads_registered: number; top: { category: string; n: number }[]; errors: number };
function Assistant({ o, openOutreach, openApprovals }: { o: Overview; openOutreach: () => void; openApprovals: () => void }) {
  const { t, lang, w, cat, toast } = useW(), [msgs, setMsgs] = useState<Msg[]>([]), [text, setText] = useState(""), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [msgs, busy]);
  const say = (m: Msg) => setMsgs((x) => [...x, m]), list = <button className="btn ghost" onClick={openOutreach}>{w("openList")}</button>;
  const names = (l: { org_name: string; city: string | null }[]) => <ul>{l.slice(0, 8).map((x, i) => <li key={i} dir="auto">{x.org_name}{x.city && `, ${x.city}`}</li>)}</ul>;

  const ask = async (s: string) => {
    if (!s.trim() || busy) return;
    say({ me: true, text: s }); setText(""); setBusy(true);
    try {
      const i = understand(s);
      if (i.do === "find") {
        const from = new Date().toISOString(), n = await findLeads({ source: i.source, q: i.q, city: i.city, n: i.n, category: i.category, kind: "supplier" });
        const { data } = await db().from("leads").select("org_name,city").gte("created_at", from).limit(8);
        say(n ? { view: <><p>{n} {w("foundN")}</p>{names(data ?? [])}<p className="hint">{w("noContacts")}</p>{list}</> } : { text: w("noneNew") });
      } else if (i.do === "draft") {
        const d = await draftLeads(cat, openCount(o), i.kind, i.city);
        say(d.length ? { view: <><p>{d.length} {w("drafted")}</p><blockquote dir="auto" tabIndex={0}><b>{d[0].subject}</b>{"\n\n"}{d[0].body}</blockquote>{list}</> } : { view: <><p>{w("noMatch")}</p><button className="btn" onClick={() => ask(lang === "he" ? `תמצא 20 ${i.kind === "institution" ? "מוסדות חינוך" : "חברות יבוא"} ${i.city ? `ב${i.city}` : ""}` : `Find 20 ${i.kind === "institution" ? "schools" : "importer companies"} ${i.city}`)}>{w("yesFind")}</button></> });
      } else if (i.do === "report") {
        const r = must(await db().rpc("admin_report", { p_days: i.days })) as Report, line = (k: WK | null, l: string, n: number | string) => <div key={l}><dt>{k ? w(k) : l}</dt><dd>{typeof n === "number" ? num(n, lang) : n}</dd></div>;
        say({ view: <><h2>{w("report")}: {r.days} {w("dayN")}</h2><dl className="pairs">{[line("newUsers", "u", r.users), line("newCos", "c", r.companies), line("newL", "l", Object.entries(r.listings).map(([k, n]) => `${t[k as Key]} ${n}`).join(", ") || 0), line(null, t.interestsN, r.interests), line(null, t.bidsN, r.bids), line(null, t.dealsDone, r.deals), line("savings", "s", Object.entries(r.savings).map(([c, n]) => money(n, c, lang)).join(", ") || 0), line("leadsIn", "li", r.leads_added), line("leadsOut", "lo", r.leads_sent), line("leadsReg", "lr", r.leads_registered), line("topC", "t", r.top.map((x) => `${cat(x.category)} ${x.n}`).join(", ") || 0), line("errs", "e", r.errors)]}</dl></> });
      } else if (i.do === "campaign") {
        const { data } = await db().from("leads").select("id").eq("status", "new").not("email", "is", null).not("body", "is", null), ids = data?.map((x) => x.id) ?? [];
        say(ids.length ? { view: <Confirm text={`${ids.length} ${w("campaignAsk")}`} yes={w("approveSend")} run={async () => { must(await db().from("leads").update({ status: "ready" }).in("id", ids).eq("status", "new")); say({ text: `${ids.length} ${w("approvedN")}` }); }} /> } : { view: <><p>{w("campaignNone")}</p>{list}</> });
      } else if (i.do === "run") { must(await db().rpc("admin_run", { p_job: i.job })); say({ text: `${agentName(t, w, i.job)}: ${t.started}` }); }
      else if (i.do === "export") { const d = must(await db().from("leads").select("*").neq("status", "opted_out").limit(5000)) as Lead[]; if (d.length) exportCsv(d); say({ text: d.length ? `${w("exportCsv")}: ${d.length}` : t.empty }); }
      else if (i.do === "pending") { const { count } = await db().from("listings").select("id", { count: "exact", head: true }).eq("status", "pending"); say({ view: <><p>{w("waiting")}: {count ?? 0}</p><button className="btn ghost" onClick={openApprovals}>{w("approvals")}</button></> }); }
      else if (i.do === "status") say({ text: `${t.users} ${o.users} · ${w("stocks")} ${o.stock} · ${w("tenders")} ${o.tenders} · ${w("auctions")} ${o.auctions} · ${t.interestsN} ${o.interests} · ${t.dealsDone} ${o.deals}` });
      else say({ text: w("hello") });
    } catch (e) { console.error(e); say({ text: t.failed }); toast("failed"); } finally { setBusy(false); }
  };
  return (
    <section className="talk assistant" aria-label={w("assistant")}><header><div><b>{w("assistant")}</b></div></header>
      <div className="msgs" role="log" ref={box}><div><p>{w("hello")}</p></div>{!msgs.length && <div className="chips">{(["ex1", "ex2", "ex3"] as const).map((k) => <button key={k} className="chip" onClick={() => ask(w(k))}>{w(k)}</button>)}</div>}{msgs.map((m, i) => <div key={i} className={m.me ? "me" : ""}>{m.text ? <p dir="auto">{m.text}</p> : <div className="reply">{m.view}</div>}</div>)}{busy && <div><p role="status">{t.loading}</p></div>}<i /></div>
      <form onSubmit={(e) => { e.preventDefault(); ask(text); }}><input aria-label={w("ask")} placeholder={w("ask")} value={text} onChange={(e) => setText(e.target.value)} dir="auto" /><button className="btn" aria-label={t.send} disabled={busy || !text.trim()}><Send className="flip" /></button></form>
    </section>
  );
}
function Confirm({ text, yes, run }: { text: string; yes: string; run: () => Promise<void> }) {
  const [used, setUsed] = useState(false);
  return <><p>{text}</p><button className="btn" disabled={used} onClick={() => { setUsed(true); run().catch((e) => { console.error(e); setUsed(false); }); }}>{yes}</button></>;
}
