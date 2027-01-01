"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, ChartNoAxesColumn, LayoutList, MessageCircle, Moon, Play, Plus, ShieldCheck, Sun, User } from "lucide-react";
import { locales, dictionaries } from "@/lib/i18n";
import { useApp } from "./session";

export function Nav() {
  const { lang, t, unread, profile } = useApp(), path = usePathname();
  const items = [
    ["", t.feed, Play], ["/messages", t.chat, MessageCircle], ["/new", t.add, Plus], ["/notifications", t.alerts, Bell], ["/profile", t.profile, User],
    ["/my", t.mine, LayoutList], ["/insights", t.market, ChartNoAxesColumn], ...(profile?.role === "admin" ? [["/admin", t.admin, ShieldCheck] as const] : []),
  ] as const;
  return (
    <nav className="nav" aria-label={t.menu}>
      <Link href={`/${lang}`} className="brand" dir="ltr">TenderStock<span>Reels</span></Link>
      {items.map(([href, label, Icon], i) => (
        <Link key={href} href={`/${lang}${href}`} className={`nav-i${i > 4 ? " more" : ""}${href === "/new" ? " post" : ""}`} aria-current={path === `/${lang}${href}` ? "page" : undefined}>
          <span className="nav-ic"><Icon aria-hidden />{href === "/notifications" && unread > 0 && <b className="dot">{unread > 9 ? "9+" : unread}</b>}</span>{label}
        </Link>
      ))}
      <div className="rail-end"><ThemeSwitch /><Languages /><LegalLinks /></div>
    </nav>
  );
}

export function LegalLinks() {
  const { lang, t } = useApp();
  return <nav className="legal-links" aria-label={t.siteInfo}><Link href={`/${lang}/terms`}>{t.terms}</Link><Link href={`/${lang}/privacy`}>{t.privacy}</Link><Link href={`/${lang}/contact`}>{t.contact}</Link></nav>;
}

export function ThemeSwitch() {
  const { t } = useApp(), [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.dataset.theme === "light"), []);
  const set = (v: boolean) => {
    setLight(v);
    document.documentElement.dataset.theme = v ? "light" : "dark";
    try { localStorage.setItem("theme", v ? "light" : "dark"); } catch { /* private browsing: the choice lasts until the page closes */ }
  };
  return <div className="theme" role="group" aria-label={t.theme}><button type="button" aria-pressed={!light} onClick={() => set(false)}><Moon size={16} aria-hidden />{t.dark}</button><button type="button" aria-pressed={light} onClick={() => set(true)}><Sun size={16} aria-hidden />{t.light}</button></div>;
}

export function Languages() {
  const { lang, t } = useApp(), rest = usePathname().slice(3);
  return <div className="langs" role="group" aria-label={t.language}>{locales.map((l) => <Link key={l} href={`/${l}${rest}`} lang={l} aria-current={l === lang ? "true" : undefined}>{dictionaries[l].langName}</Link>)}</div>;
}
