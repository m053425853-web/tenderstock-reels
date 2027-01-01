import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { locales } from "@/lib/i18n";
import { getIds } from "@/lib/server";

const SITE = "https://tenderstock-reels.vercel.app";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const pages = ["", "/insights", "/terms", "/privacy", "/contact"].flatMap((p) => locales.map((l) => ({ url: `${SITE}/${l}${p}` })));
  return [...pages, ...(await getIds()).flatMap((x) => locales.map((l) => ({ url: `${SITE}/${l}/listing/${x.id}`, lastModified: x.created_at })))];
}
