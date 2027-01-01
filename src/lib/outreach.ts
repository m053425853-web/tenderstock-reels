"use client";
import { OPERATOR } from "./legal";

export type Lead = {
  id: string; org_name: string; kind: string; category: string | null; city: string | null; address: string | null; about: string | null; contact_name: string | null; contact_role: string | null;
  email: string | null; phone: string | null; website: string | null; source: string; source_ref: string | null; language: "he" | "en"; status: string; subject: string | null; body: string | null; notes: string | null; error: string | null; token: string; sent_at: string | null; visited_at: string | null; created_at: string;
};
const SITE = "https://tenderstock-reels.vercel.app";

// One invitation to agree to further contact, marked as advertising, with its source and a removal link
export function draft(l: Lead, categoryName: string, open: number): { subject: string; body: string } {
  const join = `${SITE}/${l.language}/join?t=${l.token}`, stop = `${SITE}/${l.language}/unsubscribe?t=${l.token}`, field = categoryName || (l.about && l.about.length < 80 ? l.about : ""), edu = l.source.endsWith("education");
  const buyer = l.kind === "institution" || l.kind === "community", sign = OPERATOR || "TenderStock Reels";
  if (l.language === "en") return {
    subject: `Advertisement: an invitation for ${l.org_name}`,
    body: [`Hello ${l.contact_name || `${l.org_name} team`},`, `TenderStock Reels is a site where suppliers post surplus stock and institutions join together to buy. It currently shows ${open} open tenders and listings.`,
      buyer ? "Your institution can add its quantity to a group tender and receive bids from several suppliers, without running a tender alone." : `${field ? `We are writing because you work in ${field}. ` : ""}You can post stock, receive enquiries and bid on group tenders.`,
      `Use of the site is currently free. To join and agree to receive updates from us: ${join}`, `This is a one-time message. We will not write again without your consent.${l.source.startsWith("data.gov.il") ? " We found your organisation in Israel's public open-data registry." : ""}`, `To be removed: ${stop}`, sign].join("\n\n"),
  };
  return {
    subject: `פרסומת: הזמנה ל${/^[א-ת]/.test(l.org_name) ? "" : "-"}${l.org_name}`,
    body: [`שלום ${l.contact_name || `לצוות ${l.org_name}`},`, `TenderStock Reels הוא אתר שבו ספקים מפרסמים עודפי סחורה, ומוסדות מתאגדים כדי לקנות יחד. כרגע מוצגים בו ${open} מכרזים ומודעות פתוחים.`,
      buyer ? `${l.city ? `מוסדות ב${l.city} ובערים אחרות` : "מוסדות"} יכולים לצרף את הכמות שלהם למכרז משותף ולקבל הצעות מכמה ספקים, בלי לנהל מכרז לבד.` : `${field ? `אנחנו פונים אליכם כי אתם פועלים בתחום: ${field}. ` : ""}באתר אפשר להעלות סטוק, לקבל פניות מקונים ולהגיש הצעות למכרזים משותפים.`,
      `השימוש באתר כרגע ללא תשלום. להצטרפות ולאישור קבלת עדכונים מאיתנו: ${join}`, `זו פנייה חד-פעמית, ולא נפנה שוב בלי הסכמתכם.${l.source.startsWith("data.gov.il") ? ` מצאנו אתכם ב${edu ? "רשימת מוסדות החינוך" : "רשם החברות"} שבמאגר המידע הממשלתי הפתוח.` : ""}`, `להסרה: ${stop}`, sign].join("\n\n"),
  };
}

// A leading =, +, - or @ would run as a formula in Excel
const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export function exportCsv(leads: Lead[]) {
  const head = ["org_name", "kind", "category", "city", "address", "contact_name", "contact_role", "email", "phone", "website", "status", "subject", "body", "source"] as const;
  const csv = "\uFEFF" + [head.join(","), ...leads.map((l) => head.map((h) => cell(l[h])).join(","))].join("\r\n");
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: "tenderstock-leads.csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const waLink = (l: Lead) => { const d = (l.phone ?? "").replace(/\D/g, ""); return d && l.body ? `https://wa.me/${d.startsWith("0") ? `972${d.slice(1)}` : d}?text=${encodeURIComponent(`${l.subject}\n\n${l.body}`)}` : null; };
