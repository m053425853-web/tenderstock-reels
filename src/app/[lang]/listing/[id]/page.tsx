import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListingView } from "@/components/listing-view";
import { dictionaries, hasLocale } from "@/lib/i18n";
import { getFeed } from "@/lib/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Props = PageProps<"/[lang]/listing/[id]">;
const load = async (params: Props["params"]) => {
  const { lang, id } = await params;
  await connection();
  if (!hasLocale(lang) || !UUID.test(id)) notFound();
  return { lang, id, item: (await getFeed({ p_lang: lang, p_id: id }))?.[0] ?? null };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { item, lang } = await load(params), t = dictionaries[lang];
  if (!item) return { title: "TenderStock Reels", robots: { index: false } };
  const title = `${item.t_title || item.title} | TenderStock Reels`, description = (item.t_description || item.description || t.intro).slice(0, 160), image = item.media.find((m) => !/\.(mp4|webm)$/.test(m));
  return { title, description, openGraph: { title, description, images: image ? [image] : undefined } };
}

async function View({ params }: Pick<Props, "params">) {
  const { id, item } = await load(params);
  return <ListingView id={id} initial={item} />; // the owner may see a listing that the public cannot
}
export default function Page({ params }: Props) {
  return <Suspense><View params={params} /></Suspense>;
}
