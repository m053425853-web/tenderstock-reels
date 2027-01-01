import Link from "next/link";
import { notFound } from "next/navigation";
import { dictionaries, hasLocale } from "@/lib/i18n";
import { LEGAL, OPERATOR, TERMS_VERSION } from "@/lib/legal";
import { LegalLinks } from "./shell";

export function LegalDoc({ lang, doc }: { lang: string; doc: "terms" | "privacy" }) {
  if (!hasLocale(lang)) notFound();
  const t = dictionaries[lang], updated = new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : lang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(TERMS_VERSION));
  return (
    <main id="main" className="page"><h1>{t[doc]}</h1><p className="hint">{t.updated} {updated}</p>
      <div className="doc">{LEGAL[doc][lang].map(([heading, ...lines]) => (
        <section key={heading}><h2>{heading}</h2>{lines.map((l) => Array.isArray(l) ? <ul key={l[0]}>{l.map((x) => <li key={x}>{x}</li>)}</ul> : <p key={l}>{l}</p>)}</section>
      ))}
      <p>{OPERATOR && `${OPERATOR} · `}<Link href={`/${lang}/contact`}>{t.contact}</Link></p></div>
      <footer className="foot"><LegalLinks /></footer>
    </main>
  );
}
