"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { currencies, num } from "@/lib/i18n";
import { compress, upload } from "@/lib/media";
import { db } from "@/lib/supabase";
import type { Company, Prefs } from "@/lib/types";
import { useApp } from "./session";
import { Languages, ThemeSwitch } from "./shell";
import { Area, Chips, CountryPicker, Input, must, Private, Select, Sheet, useAction, useCountryOptions } from "./ui";

export function ProfilePage() {
  const { t, lang, profile, prefs, company, email } = useApp();
  return (
    <Private title={t.profile}>
      <div className="who"><div><b>{company?.name ?? profile?.display_name}</b><span dir="ltr">{email}</span></div><button className="btn ghost" onClick={() => db().auth.signOut()}>{t.logout}</button></div>
      <div className="quick"><Link className="btn ghost" href={`/${lang}/my`}>{t.area}</Link><Link className="btn ghost" href={`/${lang}/insights`}>{t.market}</Link>{profile?.role === "admin" && <Link className="btn ghost" href={`/${lang}/admin`}>{t.admin}</Link>}</div>
      <div className="only-mobile prefs-row"><Languages /><ThemeSwitch /></div>
      {profile && <CompanyForm key={company?.id ?? "new"} company={company} />}
      {prefs && <PrefsForm key={JSON.stringify(prefs)} prefs={prefs} />}
      {profile && profile.role !== "admin" && <DeleteAccount uid={profile.id} />}
    </Private>
  );
}

function DeleteAccount({ uid }: { uid: string }) {
  const { t } = useApp(), [open, setOpen] = useState(false), [busy, run] = useAction();
  const erase = () => run(async () => {
    const files = db().storage.from("listing-media");
    for (;;) {
      const list = must(await files.list(uid, { limit: 100 })) ?? [];
      if (!list.length) break;
      must(await files.remove(list.map((f) => `${uid}/${f.name}`)));
    }
    must(await db().rpc("delete_my_account"));
    await db().auth.signOut({ scope: "local" });
    setOpen(false);
  });
  return <><button className="link danger" onClick={() => setOpen(true)}>{t.deleteAccount}</button>
    {open && <Sheet title={t.deleteAccount} onClose={() => setOpen(false)}><p>{t.deleteWarn}</p><div className="row end"><button className="btn ghost" onClick={() => setOpen(false)}>{t.cancel}</button><button className="btn" disabled={busy} onClick={erase}>{t.deleteAccount}</button></div></Sheet>}</>;
}

const nil = (v: FormDataEntryValue | null) => String(v ?? "").trim() || null;

function CompanyForm({ company: c }: { company: Company | null }) {
  const { t, lang, profile, categories, reload, toast } = useApp(), countries = useCountryOptions(), [busy, run] = useAction();
  const [kind, setKind] = useState<string>(c?.kind ?? (profile?.role === "supplier" ? "supplier" : "institution"));
  const [cats, setCats] = useState(c?.categories ?? []), [cts, setCts] = useState(c?.countries ?? []), [deals, setDeals] = useState(0);
  const [inst, setInst] = useState<{ stream: string | null; kashrut: string | null; headcount: number | null } | null>(null);
  useEffect(() => {
    if (!c) return;
    db().rpc("company_deals", { p_company: c.id }).then(({ data }) => setDeals(data ?? 0));
    db().from("institutions").select("stream,kashrut,headcount").eq("company_id", c.id).maybeSingle().then(({ data }) => setInst(data));
  }, [c]);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), logo = f.get("logo") as File;
    run(async () => {
      const site = nil(f.get("website"));
      const row = {
        name: nil(f.get("name")), kind, country_code: f.get("country"), city: nil(f.get("city")), website: site && !/^https?:/i.test(site) ? `https://${site}` : site, categories: cats, countries: cts,
        capabilities: nil(f.get("capabilities")), certifications: String(f.get("certs")).split(",").map((s) => s.trim()).filter(Boolean),
        ...(logo?.size ? { logo_url: await upload(await compress(logo, 400), profile!.id) } : {}),
      };
      const id = c?.id ?? must(await db().from("companies").insert(row).select("id").single())!.id;
      if (c) must(await db().from("companies").update(row).eq("id", c.id));
      must(await db().from("users").update({ phone: nil(f.get("phone")) }).eq("id", profile!.id));
      if (kind === "institution") must(await db().from("institutions").upsert({ company_id: id, stream: nil(f.get("stream")), kashrut: nil(f.get("kashrut")), headcount: Number(f.get("headcount")) || null }));
      if (profile!.role !== "admin") must(await db().rpc("set_role", { p_role: kind === "supplier" ? "supplier" : "buyer" }));
      // A first company also sets what the feed looks for
      if (!c && cats.length) must(await db().from("user_preferences").update({ categories: cats, countries: cts }).eq("user_id", profile!.id));
      await reload();
      toast("savedOk");
    });
  };
  return (
    <form className="panel" onSubmit={submit}>
      <h2>{t.companyProfile}</h2>
      {c ? <p className="trust">{c.is_verified ? <><BadgeCheck aria-hidden /> {t.verified}</> : t.notVerified} · {num(deals, lang)} {t.dealsDone}</p> : <p className="hint">{t.needCompany}</p>}
      <Input label={t.companyName} name="name" defaultValue={c?.name} required minLength={2} maxLength={200} autoComplete="organization" />
      <div className="row"><Select label={t.kind} value={kind} onChange={(e) => setKind(e.target.value)} options={[["supplier", t.supplier], ["institution", t.institution], ["company", t.company], ["private", t.private]]} /><Select label={t.country} name="country" defaultValue={c?.country_code ?? "IL"} options={countries} /><Input label={t.city} name="city" defaultValue={c?.city ?? ""} required={kind === "institution"} /></div>
      {kind === "institution" && <div className="row" key={inst ? "loaded" : "blank"}><Input label={t.stream} name="stream" defaultValue={inst?.stream ?? ""} /><Input label={t.kashrut} name="kashrut" defaultValue={inst?.kashrut ?? ""} /><Input label={t.headcount} name="headcount" type="number" min="1" defaultValue={inst?.headcount ?? ""} /></div>}
      <Chips label={t.categories} options={categories.filter((x) => !x.auction).map((x) => [x.slug, x.names[lang]])} value={cats} onChange={setCats} />
      <CountryPicker label={t.countries} value={cts} onChange={setCts} />
      <Area label={t.capabilities} name="capabilities" defaultValue={c?.capabilities ?? ""} maxLength={2000} />
      <Input label={t.certs} name="certs" defaultValue={c?.certifications.join(", ")} />
      <div className="row"><Input label={t.website} name="website" dir="ltr" defaultValue={c?.website ?? ""} /><Input label={t.phone} name="phone" type="tel" dir="ltr" defaultValue={profile?.phone ?? ""} autoComplete="tel" /></div>
      <Input label={t.logo} name="logo" type="file" accept="image/*" />
      <div className="row end">
        {c && !c.is_verified && (c.verification_requested ? <p className="hint">{t.verifyAsked}</p> : <button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => { must(await db().from("companies").update({ verification_requested: true }).eq("id", c.id)); await reload(); })}>{t.askVerify}</button>)}
        <button className="btn" disabled={busy}>{t.saveBtn}</button>
      </div>
    </form>
  );
}

function PrefsForm({ prefs: p }: { prefs: Prefs }) {
  const { t, lang, profile, categories, reload, toast } = useApp(), [busy, run] = useAction();
  const [types, setTypes] = useState(p.types), [cats, setCats] = useState(p.categories), [cts, setCts] = useState(p.countries), [chs, setChs] = useState(p.channels), [bot, setBot] = useState("");
  useEffect(() => { db().from("app_config").select("value").eq("key", "telegram_bot").maybeSingle().then(({ data }) => setBot(data?.value ?? "")); }, []);
  return (
    <form className="panel" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), n = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
      run(async () => { must(await db().from("user_preferences").update({ types, categories: cats, countries: cts, channels: chs, price_min: n("min"), price_max: n("max"), currency: f.get("currency") }).eq("user_id", profile!.id)); await reload(); toast("savedOk"); });
    }}>
      <h2>{t.matchPrefs}</h2><p className="hint">{t.matchHint}</p>
      <Chips label={t.kind} options={[["stock", t.stock], ["tender", t.tender], ["group", t.group], ["auction", t.auction]]} value={types} onChange={setTypes} />
      <Chips label={t.categories} options={categories.map((c) => [c.slug, c.names[lang]])} value={cats} onChange={setCats} />
      <CountryPicker label={t.country} value={cts} onChange={setCts} />
      <div className="row"><Input label={t.min} name="min" type="number" min="0" defaultValue={p.price_min ?? ""} /><Input label={t.max} name="max" type="number" min="0" defaultValue={p.price_max ?? ""} /><Select label={t.currency} name="currency" defaultValue={p.currency} options={currencies.map((c) => [c, c])} /></div>
      <Chips label={t.alertChannels} options={[["in_app", t.inApp], ["push", t.push], ["email", t.email], ...(bot ? [["telegram", "Telegram"] as [string, string]] : [])]} value={chs} onChange={setChs} />
      {bot && !profile?.telegram_chat_id && <a className="btn ghost" href={`https://t.me/${bot}?start=${profile?.link_code}`} target="_blank" rel="noopener noreferrer">{t.linkTelegram}</a>}
      <div className="row end"><button className="btn" disabled={busy}>{t.saveBtn}</button></div>
    </form>
  );
}
