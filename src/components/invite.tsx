"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { must, Page, useAction } from "./ui";

const token = () => new URLSearchParams(location.search).get("t")?.match(/^[a-f0-9]{32}$/)?.[0] ?? null;

export function Join() {
  const { t, lang } = useApp();
  useEffect(() => {
    const k = token();
    if (!k) return;
    sessionStorage.setItem("invite", k);
    db().rpc("outreach_visit", { p_token: k }).then(() => {});
  }, []);
  return <Page title={t.invited}><p>{t.intro}</p><div className="acts"><Link className="btn" href={`/${lang}/login?join=1`}>{t.signup}</Link><Link className="btn ghost" href={`/${lang}`}>{t.goFeed}</Link></div></Page>;
}

// A button, not an automatic action: mail scanners open links on their own
export function Unsubscribe() {
  const { t } = useApp(), [state, setState] = useState<"ask" | "done" | "bad">("ask"), [busy, run] = useAction();
  return <Page title={t.removeMe}>{state === "ask" ? <><p>{t.removeAsk}</p><div><button className="btn" disabled={busy} onClick={() => { const k = token(); if (!k) setState("bad"); else run(async () => setState(must(await db().rpc("outreach_unsubscribe", { p_token: k })) ? "done" : "bad")); }}>{t.removeMe}</button></div></> : <p role="status">{state === "done" ? t.removed : t.badLink}</p>}</Page>;
}
