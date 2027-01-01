import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";
import { dictionaries, hasLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await params;
  return hasLocale(lang) ? { title: `${dictionaries[lang].privacy} | TenderStock Reels` } : {};
}

export default async function Page({ params }: PageProps<"/[lang]/privacy">) {
  return <LegalDoc lang={(await params).lang} doc="privacy" />;
}
