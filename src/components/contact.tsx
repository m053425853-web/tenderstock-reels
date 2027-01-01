"use client";
import { useState } from "react";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Area, Input, must, Page, Select, useAction } from "./ui";

export function Contact() {
  const { t, profile, email } = useApp(), [sent, setSent] = useState(false), [busy, run] = useAction();
  return (
    <Page title={t.contact}>
      {sent ? <p className="ok" role="status">{t.contactSent}</p> : (
        <form className="panel" key={email} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(async () => { must(await db().from("contact_requests").insert({ name: f.get("name"), email: f.get("email"), topic: f.get("topic"), body: f.get("body") })); setSent(true); }); }}>
          <Input label={t.fullName} name="name" required minLength={2} maxLength={100} defaultValue={profile?.display_name ?? ""} autoComplete="name" />
          <Input label={t.email} hint={t.contactHint} name="email" type="email" required dir="ltr" defaultValue={email} autoComplete="email" />
          <Select label={t.topic} name="topic" options={[["general", t.t_general], ["privacy", t.t_privacy], ["content", t.t_content], ["access", t.t_access]]} />
          <Area label={t.writeMsg} name="body" required minLength={5} maxLength={4000} />
          <button className="btn" disabled={busy}>{t.send}</button>
        </form>
      )}
    </Page>
  );
}
