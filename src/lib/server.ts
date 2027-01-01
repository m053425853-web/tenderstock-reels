import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Category, Listing } from "./types";

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

// null means the feed could not be loaded, which differs from an empty feed.
export async function getFeed(args: Record<string, unknown>): Promise<Listing[] | null> {
  const { data, error } = await db().rpc("feed", args);
  if (error) console.error("feed failed:", error.message);
  return error ? null : (data as Listing[]);
}
export async function getCategories(): Promise<Category[]> {
  const { data, error } = await db().from("categories").select("slug,names,auction").order("slug");
  if (error) throw error; // the result is cached, so an empty list must not stand in for a failure
  return data;
}
export type DiscoverData = { hot: Listing[]; closing: Listing[]; map: { country_code: string; n: number }[] };
export async function getDiscover(lang: string): Promise<DiscoverData | null> {
  const { data, error } = await db().rpc("discover", { p_lang: lang });
  if (error) console.error("discover failed:", error.message);
  return data;
}
export async function getMarket() {
  const { data, error } = await db().rpc("market_stats");
  if (error) console.error("market_stats failed:", error.message);
  return data as null | {
    total: number; closing_soon: number; by_category: { category: string; n: number }[]; by_country: { country_code: string; n: number }[];
    deals: { category: string; currency: string; n: number; avg_unit: number | null; saving_pct: number | null }[];
  };
}
export async function getIds(): Promise<{ id: string; created_at: string }[]> {
  const { data } = await db().from("listings").select("id,created_at").eq("status", "active").order("created_at", { ascending: false }).limit(1000);
  return data ?? [];
}
