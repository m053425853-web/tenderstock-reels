import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import "@fontsource-variable/rubik";
import { SessionProvider } from "@/components/session";
import { Nav } from "@/components/shell";
import { dictionaries, dirOf, hasLocale, locales } from "@/lib/i18n";
import { getCategories } from "@/lib/server";
import "../globals.css";

export const generateStaticParams = () => locales.map((lang) => ({ lang }));
export const viewport: Viewport = { themeColor: "#121110", viewportFit: "cover" };

async function categories() {
  "use cache";
  cacheLife("hours");
  return getCategories();
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = dictionaries[lang];
  return {
    metadataBase: new URL("https://tenderstock-reels.vercel.app"), title: `TenderStock Reels | ${t.tagline}`, description: t.intro,
    icons: { apple: "/icons/icon-192.png" }, appleWebApp: { capable: true, title: "TenderStock", statusBarStyle: "black-translucent" },
    alternates: { languages: Object.fromEntries(locales.map((l) => [l, `/${l}`])) },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <html lang={lang} dir={dirOf(lang)} data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: 'try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}' }} /></head>
      <body><a className="skip" href="#main">{dictionaries[lang].skip}</a><SessionProvider lang={lang} categories={await categories()}><div className="app"><Suspense fallback={<div className="nav" />}><Nav /></Suspense>{children}</div></SessionProvider></body>
    </html>
  );
}
