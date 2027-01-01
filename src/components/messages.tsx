"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Send } from "lucide-react";
import { currencies, date } from "@/lib/i18n";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Empty, Input, must, Private, Select, Sheet, useAction } from "./ui";

type Thread = { id: string; user_id: string; contact_name: string | null; created_at: string; listing: { id: string; title: string; type: string; quantity: number | null; currency: string | null; company_id: string | null; company: { name: string } | null } | null };
type Msg = { id: string; body: string; sender_id: string; created_at: string };

export function Messages() {
  const { t, lang, profile } = useApp(), router = useRouter(), open = useSearchParams().get("t"), uid = profile?.id;
  const [threads, setThreads] = useState<Thread[] | null>(null);
  useEffect(() => {
    if (uid) db().from("interests").select("id,user_id,contact_name,created_at,listing:listings(id,title,type,quantity,currency,company_id,company:companies(name))").order("created_at", { ascending: false }).then(({ data }) => setThreads((data as unknown as Thread[]) ?? []));
  }, [uid, open]);
  const who = (x: Thread) => (x.user_id === uid ? x.listing?.company?.name : x.contact_name) ?? "";
  const cur = threads?.find((x) => x.id === open);
  return (
    <Private title={t.chat} wide>
      {threads === null ? <p role="status">{t.loading}</p> : !threads.length ? <Empty text={t.noThreads} /> : (
        <div className="chat" data-open={!!cur}>
          <ul className="threads">{threads.map((x) => <li key={x.id}><button aria-current={x.id === open} onClick={() => router.push(`/${lang}/messages?t=${x.id}`)}><b>{who(x)}</b><span dir="auto">{x.listing?.title}</span></button></li>)}</ul>
          {cur && <Conversation key={cur.id} thread={cur} name={who(cur)} />}
        </div>
      )}
    </Private>
  );
}

function Conversation({ thread, name }: { thread: Thread; name: string }) {
  const { t, lang, profile, company, toast } = useApp(), router = useRouter(), [msgs, setMsgs] = useState<Msg[]>([]), [text, setText] = useState(""), [deal, setDeal] = useState(false), [busy, run] = useAction(), end = useRef<HTMLDivElement>(null);
  const merge = useCallback((m: Msg[]) => setMsgs((o) => [...o, ...m.filter((x) => !o.some((y) => y.id === x.id))].sort((a, b) => a.created_at.localeCompare(b.created_at))), []);
  useEffect(() => {
    const load = () => db().from("messages").select("id,body,sender_id,created_at").eq("interest_id", thread.id).order("created_at").then(({ data }) => data && merge(data));
    const ch = db().channel(`t-${thread.id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `interest_id=eq.${thread.id}` }, (e) => merge([e.new as Msg])).subscribe((s) => { if (s === "SUBSCRIBED") load(); });
    load();
    return () => { db().removeChannel(ch); };
  }, [thread.id, merge]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);
  const seller = !!company && thread.listing?.company_id === company.id, Back = lang === "en" ? ChevronLeft : ChevronRight;
  return (
    <section className="talk" aria-label={name}>
      <header><button className="icon only-mobile" aria-label={t.back} onClick={() => router.push(`/${lang}/messages`)}><Back /></button><div><b>{name}</b><span dir="auto">{thread.listing?.title}</span></div>{seller && thread.listing?.type === "stock" && <button className="btn ghost" onClick={() => setDeal(true)}>{t.recordDeal}</button>}</header>
      <div className="msgs" role="log">{msgs.map((m) => <div key={m.id} className={m.sender_id === profile?.id ? "me" : ""}><p dir="auto">{m.body}</p><time dateTime={m.created_at}>{date(m.created_at, lang)}</time></div>)}<div ref={end} /></div>
      <form onSubmit={(e) => { e.preventDefault(); const body = text.trim(); if (body) run(async () => { const m = must(await db().from("messages").insert({ interest_id: thread.id, body }).select("id,body,sender_id,created_at").single()); setText(""); merge([m as Msg]); }); }}>
        <input aria-label={t.writeMsg} placeholder={t.writeMsg} value={text} maxLength={4000} dir="auto" onChange={(e) => setText(e.target.value)} /><button className="btn" aria-label={t.send} disabled={busy || !text.trim()}><Send className="flip" /></button>
      </form>
      {deal && <Sheet title={t.recordDeal} onClose={() => setDeal(false)}><form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(async () => { must(await db().rpc("record_deal", { p_interest: thread.id, p_quantity: Number(f.get("q")), p_total: Number(f.get("total")), p_currency: f.get("c") })); setDeal(false); toast("dealSent"); }); }}>
        <Input label={t.quantity} name="q" type="number" min="0.01" step="any" required defaultValue={thread.listing?.quantity ?? ""} /><div className="row"><Input label={t.totalPrice} name="total" type="number" min="0.01" step="0.01" required /><Select label={t.currency} name="c" defaultValue={thread.listing?.currency ?? "ILS"} options={currencies.map((c) => [c, c])} /></div><button className="btn" disabled={busy}>{t.recordDeal}</button></form></Sheet>}
    </section>
  );
}
