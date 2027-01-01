"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TERMS_VERSION } from "@/lib/legal";
import { db } from "@/lib/supabase";
import { useApp } from "./session";
import { Input, Page, useAction } from "./ui";

export function Login() {
  const { t, lang, profile, recovering, reload } = useApp(), router = useRouter();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login"), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [busy, run] = useAction();

  useEffect(() => { if (new URLSearchParams(location.search).has("join")) setMode("signup"); }, []);
  useEffect(() => {
    if (!profile || recovering) return;
    const next = new URLSearchParams(location.search).get("next") ?? "";
    router.replace(/^\/(he|en|ar)(\/|$)/.test(next) ? next : `/${lang}`); // only paths inside this site
  }, [profile, recovering, router, lang]);

  const explain = (code?: string, status?: number) => code === "invalid_credentials" ? t.badLogin : code === "email_not_confirmed" ? t.notConfirmed : status === 429 ? t.rateLimit : t.failed;
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), email = String(f.get("email")), password = String(f.get("password"));
    setMsg(null);
    run(async () => {
      const auth = db().auth;
      if (mode === "login") {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) setMsg({ ok: false, text: explain(error.code, error.status) });
      } else if (mode === "signup") {
        const invite = sessionStorage.getItem("invite");
        const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/${lang}/profile`, data: { display_name: f.get("name"), role: f.get("role"), locale: lang, terms: TERMS_VERSION, ...(invite ? { invite } : {}) } } });
        if (error) setMsg({ ok: false, text: explain(error.code, error.status) }); else if (!data.session) setMsg({ ok: true, text: t.checkMail });
      } else {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/${lang}/login` });
        setMsg(error ? { ok: false, text: explain(error.code, error.status) } : { ok: true, text: t.checkMail });
      }
    });
  };

  if (recovering) return (
    <Page title={t.newPass}><form className="panel" onSubmit={(e) => { e.preventDefault(); const password = String(new FormData(e.currentTarget).get("password")); run(async () => { const { error } = await db().auth.updateUser({ password }); if (error) throw error; await reload(); }); }}>
      <Input label={t.password} hint={t.passHint} name="password" type="password" minLength={8} required autoComplete="new-password" /><button className="btn" disabled={busy}>{t.saveBtn}</button>
    </form></Page>
  );
  return (
    <Page title={mode === "signup" ? t.signup : mode === "forgot" ? t.forgot : t.login}>
      <form className="panel" onSubmit={submit}>
        {mode === "signup" && <>
          <fieldset className="field"><legend>{t.iAm}</legend><div className="choices">
            {(["supplier", "buyer"] as const).map((r, i) => <label key={r} className="choice"><input type="radio" name="role" value={r} defaultChecked={!i} /><b>{t[r]}</b><span>{r === "supplier" ? t.supplierSub : t.buyerSub}</span></label>)}
          </div></fieldset>
          <Input label={t.fullName} name="name" required maxLength={100} autoComplete="name" />
        </>}
        <Input label={t.email} name="email" type="email" required dir="ltr" autoComplete="email" />
        {mode !== "forgot" && <Input label={t.password} hint={mode === "signup" ? t.passHint : undefined} name="password" type="password" required dir="ltr" minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} />}
        {mode === "signup" && <label className="check agree"><input type="checkbox" required /><span>{t.agreeStart}<Link href={`/${lang}/terms`} target="_blank">{t.terms}</Link>{t.and}<Link href={`/${lang}/privacy`} target="_blank">{t.privacy}</Link></span></label>}
        {msg && <p className={msg.ok ? "ok" : "err"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
        <button className="btn" disabled={busy}>{mode === "signup" ? t.signup : mode === "forgot" ? t.send : t.login}</button>
        {mode === "login" && <button type="button" className="link" onClick={() => { setMode("forgot"); setMsg(null); }}>{t.forgot}</button>}
        <p>{mode === "login" ? t.noAccount : t.haveAccount} <button type="button" className="link" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>{mode === "login" ? t.signup : t.login}</button></p>
      </form>
    </Page>
  );
}
