import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";
import { dictionaries, hasLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const { lang } = await params;
  return hasLocale(lang) ? { title: `${dictionaries[lang].terms} | TenderStock Reels` } : {};
}

export default async function Page({ params }: PageProps<"/[lang]/terms">) {
  return <LegalDoc lang={(await params).lang} doc="terms" />;
}
