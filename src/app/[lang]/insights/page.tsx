import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LegalLinks } from "@/components/shell";
import { countryName, dictionaries, hasLocale, money, num, type Locale } from "@/lib/i18n";
import { getCategories, getMarket } from "@/lib/server";

export default async function Page({ params }: PageProps<"/[lang]/insights">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = dictionaries[lang];
  return <main id="main" className="page wide"><h1>{t.market}</h1><Suspense fallback={<p role="status">{t.loading}</p>}><Market lang={lang} /></Suspense><footer className="foot"><LegalLinks /></footer></main>;
}

async function Market({ lang }: { lang: Locale }) {
  await connection();
  const t = dictionaries[lang], [m, cats] = await Promise.all([getMarket(), getCategories()]);
  if (!m) return <p role="alert">{t.loadError}</p>;
  const cat = (s: string) => cats.find((c) => c.slug === s)?.names[lang] ?? s;
  const bars = (rows: { key: string; label: string; n: number }[], param: string) => {
    const top = Math.max(1, ...rows.map((r) => r.n));
    return <ul className="bars">{rows.map((r) => <li key={r.key}><Link href={`/${lang}?${param}=${r.key}`}><span>{r.label}</span><b>{num(r.n, lang)}</b><i aria-hidden><i style={{ inlineSize: `${(r.n / top) * 100}%` }} /></i></Link></li>)}</ul>;
  };
  return <>
    <dl className="stats"><div><dt>{t.openNow}</dt><dd>{num(m.total, lang)}</dd></div><div><dt>{t.closingSoon}</dt><dd>{num(m.closing_soon, lang)}</dd></div></dl>
    <div className="two"><section><h2>{t.byCategory}</h2>{bars(m.by_category.map((c) => ({ key: c.category, label: cat(c.category), n: c.n })), "category")}</section>
      <section><h2>{t.byCountry}</h2>{bars(m.by_country.map((c) => ({ key: c.country_code, label: countryName(c.country_code, lang), n: c.n })), "country")}</section></div>
    <h2>{t.closingPrices}</h2>
    {m.deals.length ? <ul className="list">{m.deals.map((d) => <li key={d.category + d.currency}><div><b>{cat(d.category)}</b><p className="meta">{num(d.n, lang)} {t.dealsDone}{d.saving_pct !== null && d.saving_pct > 0 && ` · ${d.saving_pct}% ${t.saving}`}</p></div>{d.avg_unit !== null && <p>{t.avgUnit}: <strong><bdi>{money(d.avg_unit, d.currency, lang)}</bdi></strong></p>}</li>)}</ul> : <p className="hint">{t.closingHint}</p>}
  </>;
}
