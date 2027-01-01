import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Discover } from "@/components/discover";
import { dictionaries, hasLocale } from "@/lib/i18n";
import { landPath, mapBox, points } from "@/lib/geo";
import { getDiscover } from "@/lib/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/discover">): Promise<Metadata> {
  const { lang } = await params;
  return hasLocale(lang) ? { title: `${dictionaries[lang].discover} | TenderStock Reels` } : {};
}
export default async function Page({ params }: PageProps<"/[lang]/discover">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return <Suspense fallback={<main className="page wide"><h1>{dictionaries[lang].discover}</h1><p role="status">{dictionaries[lang].loading}</p></main>}><Load lang={lang} /></Suspense>;
}
async function Load({ lang }: { lang: string }) {
  await connection();
  return <Discover data={await getDiscover(lang)} land={landPath} box={mapBox} points={points} />;
}
