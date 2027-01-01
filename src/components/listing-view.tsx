"use client";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/supabase";
import type { Listing } from "@/lib/types";
import { AuctionDetails, auctionFields } from "./auction";
import { Card } from "./card";
import { useApp } from "./session";
import { LegalLinks } from "./shell";
import { Empty, Page } from "./ui";

export function ListingView({ id, initial }: { id: string; initial: Listing | null }) {
  const { lang, t, ready, profile } = useApp(), [item, setItem] = useState(initial), [checked, setChecked] = useState(!!initial);
  const load = useCallback(async () => {
    const { data } = await db().rpc("feed", { p_lang: lang, p_id: id });
    setItem((data as Listing[] | null)?.[0] ?? null);
    setChecked(true);
  }, [lang, id]);
  useEffect(() => { if (ready && (!initial || profile)) load(); }, [ready, profile, initial, load]);
  const live = item?.type === "auction";
  useEffect(() => {
    if (!live) return;
    const ch = db().channel(`a-${id}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "auctions", filter: `listing_id=eq.${id}` }, (e) => setItem((o) => o && { ...o, ...auctionFields(e.new) })).subscribe();
    return () => { db().removeChannel(ch); };
  }, [live, id]);
  if (item) return <main id="main" className="page single"><h1 className="sr">{t.details}</h1><Card item={item} full onChange={load} />{live && <AuctionDetails key={item.bids_count} item={item} />}<footer className="foot"><LegalLinks /></footer></main>;
  return <Page title={t.details}>{checked ? <Empty text={t.ended} /> : <p role="status">{t.loading}</p>}</Page>;
}
