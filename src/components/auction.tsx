"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { countryName, currencies, date, money, num } from "@/lib/i18n";
import { db } from "@/lib/supabase";
import type { Listing } from "@/lib/types";
import { useApp } from "./session";
import { Empty, Input, must, Private, Sheet, useAction } from "./ui";

// Fields that change while an auction runs
export const auctionFields = (r: Record<string, unknown>): Partial<Listing> => ({ current_price: r.current_price as number, bids_count: r.bids_count as number, ends_at: r.ends_at as string, closed_at: r.closed_at as string | null });

type Row = { bidder: number; amount: number; created_at: string; mine: boolean };
function History({ item }: { item: Listing }) {
  const { t, lang } = useApp(), [rows, setRows] = useState<Row[]>([]);
  useEffect(() => { db().rpc("auction_history", { p_listing: item.id }).then(({ data }) => setRows(data ?? [])); }, [item.id, item.bids_count]);
  if (!rows.length) return <p className="hint">{t.noBids}</p>;
  return <ol className="list bids">{rows.map((r, i) => <li key={r.created_at + r.amount} className={r.mine ? "new" : ""}><div><b>{r.mine ? t.you : `${t.bidder} ${r.bidder}`}</b><p className="meta">{date(r.created_at, lang)}{!i && ` · ${t.topBid}`}</p></div><strong><bdi>{money(r.amount, item.currency!, lang)}</bdi></strong></li>)}</ol>;
}
const Safety = () => { const { t } = useApp(); return <div className="safety"><h3>{t.safety}</h3><ul><li>{t.safety1}</li><li>{t.safety2}</li><li>{t.safety3}</li></ul></div>; };

export function AuctionSheet({ item, onClose }: { item: Listing; onClose: () => void }) {
  const { t, lang, toast } = useApp(), [busy, run] = useAction();
  const step = item.min_increment ?? 1, min = item.current_price != null ? item.current_price + step : item.start_price ?? 1, [amount, setAmount] = useState("");
  return (
    <Sheet title={t.placeBid} onClose={onClose}>
      <p role="status">{item.current_price != null ? t.topBid : t.startPrice}: <strong><bdi>{money(item.current_price ?? item.start_price ?? 0, item.currency!, lang)}</bdi></strong></p>
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { must(await db().rpc("place_auction_bid", { p_listing: item.id, p_amount: Number(amount || min) })); toast("bidSent"); onClose(); }); }}>
        <div className="chips">{[0, 2, 5].map((k) => <button type="button" key={k} className="chip" aria-pressed={Number(amount || min) === min + k * step} onClick={() => setAmount(String(min + k * step))}><bdi>{money(min + k * step, item.currency!, lang)}</bdi></button>)}</div>
        <Input label={`${t.yourBid} (${item.currency})`} hint={`${t.atLeast} ${num(min, lang)}`} type="number" min={min} step="0.01" inputMode="decimal" value={amount} placeholder={String(min)} onChange={(e) => setAmount(e.target.value)} />
        <p className="hint">{t.bidCommit}</p>
        <button className="btn" disabled={busy}>{t.placeBid}</button>
      </form>
      <History item={item} /><Safety />
    </Sheet>
  );
}

export function AuctionDetails({ item }: { item: Listing }) {
  const { t, lang, company } = useApp();
  return <section className="auction-more"><h2>{t.bidsN}</h2><History item={item} />{item.status === "awarded" && company && <Link className="btn ghost" href={`/${lang}/contract/${item.id}`}>{t.contractDraft}</Link>}<Safety /></section>;
}

type Party = { name: string; city: string | null; country: string };
type Deal = { title: string; description: string | null; total: number; currency: string; closed_at: string; terms: string | null; deposit: number | null; seller: Party; buyer: Party };
export function Contract({ id }: { id: string }) {
  const { t, lang, profile } = useApp(), [d, setD] = useState<Deal | null | undefined>(undefined), uid = profile?.id;
  const load = useCallback(async () => { const { data } = await db().rpc("auction_contract", { p_listing: id }); setD(data as Deal | null); }, [id]);
  useEffect(() => { if (uid) load(); }, [uid, load]);
  const party = (p: Party) => [p.name, p.city, countryName(p.country, lang)].filter(Boolean).join(", ");
  return (
    <Private title={t.contractDraft}>
      {d === undefined ? <p role="status">{t.loading}</p> : !d || !currencies.length ? <Empty /> : <article className="doc contract">
        <p className="hint">{t.contractNote}</p>
        <dl className="pairs"><div><dt>{t.seller}</dt><dd>{party(d.seller)}</dd></div><div><dt>{t.buyerSide}</dt><dd>{party(d.buyer)}</dd></div><div><dt>{t.item}</dt><dd dir="auto">{d.title}{d.description && `. ${d.description}`}</dd></div><div><dt>{t.agreedPrice}</dt><dd><bdi>{money(d.total, d.currency, lang)}</bdi> · {date(d.closed_at, lang)}</dd></div>{!!d.deposit && <div><dt>{t.deposit}</dt><dd><bdi>{money(d.deposit, d.currency, lang)}</bdi></dd></div>}</dl>
        <ol><li>{t.ct1}</li><li>{t.ct2}</li><li>{t.safety2}</li>{d.terms && <li dir="auto">{d.terms}</li>}</ol>
        <div className="row signs"><p>{t.seller}: {t.signature}</p><p>{t.buyerSide}: {t.signature}</p></div>
        <button className="btn no-print" onClick={() => print()}>{t.print}</button>
      </article>}
    </Private>
  );
}
