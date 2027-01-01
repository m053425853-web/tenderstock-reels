"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { dictionaries, type Dict, type Key, type Locale } from "@/lib/i18n";
import { db } from "@/lib/supabase";
import type { Category, Company, Prefs, Profile } from "@/lib/types";

type Ctx = {
  lang: Locale; t: Dict; categories: Category[]; cat: (slug: string | null) => string;
  ready: boolean; profile: Profile | null; email: string; company: Company | null; prefs: Prefs | null; recovering: boolean;
  saved: Set<string>; interests: Map<string, string>; unread: number;
  reload: () => Promise<void>; toast: (k: Key | { text: string }) => void; needLogin: () => boolean; needCompany: () => boolean;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => useContext(C)!;

export function SessionProvider({ lang, categories, children }: { lang: Locale; categories: Category[]; children: React.ReactNode }) {
  const t = dictionaries[lang], router = useRouter();
  const [ready, setReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [s, setS] = useState({ profile: null as Profile | null, email: "", company: null as Company | null, prefs: null as Prefs | null, saved: new Set<string>(), interests: new Map<string, string>(), unread: 0 });

  const reload = useCallback(async () => {
    const { data: { session } } = await db().auth.getSession();
    const id = session?.user.id;
    if (!id) {
      setS({ profile: null, email: "", company: null, prefs: null, saved: new Set(), interests: new Map(), unread: 0 });
    } else {
      const [p, c, pr, sv, it, un] = await Promise.all([
        db().from("users").select("id,display_name,phone,role,locale,link_code,telegram_chat_id").eq("id", id).maybeSingle(),
        db().from("companies").select("*").eq("owner_id", id).order("created_at").limit(1).maybeSingle(),
        db().from("user_preferences").select("*").eq("user_id", id).maybeSingle(),
        db().from("saves").select("listing_id").eq("user_id", id),
        db().from("interests").select("id,listing_id").eq("user_id", id),
        db().from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
      ]);
      setS({
        profile: p.data, email: session.user.email ?? "", company: c.data, prefs: pr.data,
        saved: new Set(sv.data?.map((x) => x.listing_id)), interests: new Map(it.data?.map((x) => [x.listing_id, x.id])), unread: un.count ?? 0,
      });
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const { data } = db().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "USER_UPDATED") setRecovering(false);
      if (event !== "TOKEN_REFRESHED") setTimeout(reload, 0); // the client must not be used inside this callback
    });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (key) import("posthog-js").then(({ default: ph }) => ph.init(key, { api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com", persistence: "memory", person_profiles: "never" }));
    return () => data.subscription.unsubscribe();
  }, [reload]);

  const uid = s.profile?.id;
  useEffect(() => {
    if (!uid) return;
    const ch = db().channel("alerts").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, (e) => {
      setS((x) => ({ ...x, unread: x.unread + 1 }));
      setNote(t[`n_${e.new.kind}` as Key] ?? t.alerts);
    }).subscribe();
    return () => { db().removeChannel(ch); };
  }, [uid, t]);

  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(id);
  }, [note]);

  const value = useMemo<Ctx>(() => ({
    ...s, lang, t, categories, ready, recovering, reload,
    cat: (slug) => categories.find((c) => c.slug === slug)?.names[lang] ?? "",
    toast: (k) => setNote(typeof k === "string" ? t[k] : k.text),
    needLogin: () => {
      if (s.profile) return false;
      router.push(`/${lang}/login?next=${encodeURIComponent(location.pathname)}`);
      return true;
    },
    needCompany: () => {
      if (s.company) return false;
      setNote(t.needCompany);
      router.push(`/${lang}/profile`);
      return true;
    },
  }), [s, lang, t, categories, ready, recovering, reload, router]);

  return <C.Provider value={value}>{children}<div className="toast" role="status" data-on={!!note}>{note}</div></C.Provider>;
}
