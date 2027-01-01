import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardSkeleton } from "@/components/card";
import { Feed } from "@/components/feed";
import { hasLocale, type Locale } from "@/lib/i18n";
import { getFeed } from "@/lib/server";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return <Suspense fallback={<main className="feed-wrap"><CardSkeleton /></main>}><Load lang={lang} /></Suspense>;
}
async function Load({ lang }: { lang: Locale }) {
  await connection();
  return <Feed key={lang} initial={await getFeed({ p_lang: lang })} />;
}
