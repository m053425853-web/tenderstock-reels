"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChartNoAxesColumn, LayoutList, MessageCircle, Play, Plus, ShieldCheck, User } from "lucide-react";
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
      <Languages />
    </nav>
  );
}

export function Languages() {
  const { lang, t } = useApp(), rest = usePathname().slice(3);
  return <div className="langs" role="group" aria-label={t.language}>{locales.map((l) => <Link key={l} href={`/${l}${rest}`} lang={l} aria-current={l === lang ? "true" : undefined}>{dictionaries[l].langName}</Link>)}</div>;
}
