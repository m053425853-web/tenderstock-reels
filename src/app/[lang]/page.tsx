import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Feed } from "@/components/feed";
import { dictionaries, hasLocale, type Locale } from "@/lib/i18n";
import { getFeed } from "@/lib/server";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return <Suspense fallback={<main className="feed-wrap boot"><p role="status">{dictionaries[lang].loading}</p></main>}><Load lang={lang} /></Suspense>;
}
async function Load({ lang }: { lang: Locale }) {
  await connection();
  return <Feed key={lang} initial={await getFeed({ p_lang: lang })} />;
}
