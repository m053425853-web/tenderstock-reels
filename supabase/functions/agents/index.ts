// Background agents. Called by pg_cron and by admins (public.admin_run) with the private x-agent-key header.
// Optional secrets: DEEPL_API_KEY, TELEGRAM_BOT_TOKEN, RESEND_API_KEY, MAIL_FROM
import postgres from "npm:postgres@3.4.5";
import webpush from "npm:web-push@3.6.7";
import { ALPHA2, CPV, HE_KEYWORDS, LANG2, MESSAGES } from "./maps.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3 });
const SITE = "https://tenderstock-reels.vercel.app";
const UA = { "User-Agent": `TenderStockBot/1.0 (+${SITE})` };
const env = (k: string) => Deno.env.get(k) ?? "";

type Row = {
  source: string; source_id: string; source_url: string; title: string; description: string | null; publisher: string;
  language: string; country_code: string; city: string | null; category: string | null; cpv: string | null;
  price: number | null; currency: string | null; deadline: string | null; names?: [string, string, string];
};

// Follows the '*' group of robots.txt. A missing file, or an HTML page in its place, sets no rules.
async function allowed(url: string) {
  const u = new URL(url);
  const r = await fetch(`${u.origin}/robots.txt`, { headers: UA });
  const text = await r.text();
  if (!r.ok || text.trimStart().startsWith("<")) return true;
  let on = false, best = { len: -1, allow: true };
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") on = m[2] === "*";
    else if (on && m[2] && (key === "allow" || key === "disallow")) {
      const re = new RegExp("^" + m[2].replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"));
      if (re.test(u.pathname + u.search) && m[2].length >= best.len) best = { len: m[2].length, allow: key === "allow" };
    }
  }
  return best.allow;
}

const pick = (v: unknown): string | null => {
  if (v == null) return null;
  if (Array.isArray(v)) return pick(v[0]);
  if (typeof v === "object") return pick(Object.values(v as object)[0]);
  return String(v).trim() || null;
};
const clean = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

async function rates() {
  const xml = await (await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", { headers: UA })).text();
  const rows = [...xml.matchAll(/currency='([A-Z]{3})' rate='([\d.]+)'/g)].map((m) => ({ currency: m[1], per_eur: Number(m[2]), updated_at: new Date() }));
  if (rows.length) await sql`insert into public.fx_rates ${sql(rows)} on conflict (currency) do update set per_eur = excluded.per_eur, updated_at = now()`;
  return rows.length;
}

async function ted(): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; page <= 3; page++) {
    const r = await fetch("https://api.ted.europa.eu/v3/notices/search", {
      method: "POST", headers: { ...UA, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "publication-date>=today(-7) AND notice-type IN (cn-standard) SORT BY publication-date DESC",
        fields: ["publication-number", "notice-title", "buyer-name", "buyer-country", "buyer-city", "deadline-receipt-tender-date-lot", "classification-cpv", "estimated-value-proc", "estimated-value-cur-proc", "description-proc"],
        limit: 100, page, scope: "ACTIVE",
      }),
    });
    if (!r.ok) throw new Error(`TED ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const { notices = [] } = await r.json();
    for (const n of notices) {
      const country = ALPHA2[pick(n["buyer-country"]) ?? ""];
      const publisher = pick(n["buyer-name"]);
      // TED titles read "Country – product type – original title"
      const parts = String(n["notice-title"]?.eng ?? "").split(" – ");
      const original = parts.slice(2).join(" – ").trim();
      if (!country || !publisher || original.length < 3) continue;
      const cpv = pick(n["classification-cpv"]);
      const map = CPV[cpv?.slice(0, 2) ?? ""];
      const langs = Object.keys(n["buyer-name"] ?? {});
      const price = Number(pick(n["estimated-value-proc"])), currency = pick(n["estimated-value-cur-proc"]);
      const dates = ((n["deadline-receipt-tender-date-lot"] ?? []) as string[]).map((d) => d.replace(/^(\d{4}-\d\d-\d\d)/, "$1T23:59:00")).sort();
      out.push({
        source: "TED", source_id: n["publication-number"], source_url: `https://ted.europa.eu/en/notice/-/detail/${n["publication-number"]}`,
        title: original, description: pick(n["description-proc"]), publisher, language: LANG2[langs[0]] ?? "en", country_code: country,
        city: pick(n["buyer-city"]), category: map?.[0] ?? "other", cpv,
        price: price > 1 && currency ? price : null, currency: price > 1 ? currency : null, deadline: dates.at(-1) ?? null,
        names: [map?.[1] ?? parts[1], parts[1], map?.[2] ?? parts[1]],
      });
    }
    if (notices.length < 100) break;
  }
  return out;
}

async function mrGov(): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 0; page < 3; page++) {
    const url = `https://mr.gov.il/ilgstorefront/he/search/?q=%3AupdateDate%3Aarchive%3Afalse&s=TENDER&page=${page}`;
    if (!(await allowed(url))) throw new Error("blocked by robots.txt");
    const r = await fetch(url, { headers: UA });
    if (!r.ok) throw new Error(`mr.gov.il ${r.status}`);
    const html = await r.text();
    for (const block of html.split('class="result-container"').slice(1)) {
      const id = block.match(/\/he\/p\/(\d+)/)?.[1];
      const title = clean(block.match(/search-results-content-head">([\s\S]*?)<\/h2>/)?.[1] ?? "");
      const publisher = clean(block.match(/שם המפרסם:[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? "");
      const d = block.match(/מועד אחרון להגשה:[\s\S]*?<span[^>]*>\s*(\d\d)\/(\d\d)\/(\d{4})(?:\s+(\d\d:\d\d))?/);
      if (!id || title.length < 3 || !publisher || !d) continue;
      out.push({
        source: "mr.gov.il", source_id: id, source_url: `https://mr.gov.il/ilgstorefront/he/p/${id}`, title, description: null, publisher,
        language: "he", country_code: "IL", city: null, category: HE_KEYWORDS.find(([re]) => re.test(title))?.[1] ?? "other", cpv: null,
        price: null, currency: null, deadline: `${d[3]}-${d[2]}-${d[1]}T${d[4] ?? "23:59"}:00 Asia/Jerusalem`,
      });
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
  return out;
}

// UNGM answers automated requests with 403, so it is not collected.

async function store(rows: Row[]) {
  let added = 0;
  for (const r of rows) {
    const [x] = await sql`
      insert into public.listings (type, status, source, source_id, source_url, title, description, publisher, language, country_code, city, location, category, cpv, price, currency, deadline)
      select 'tender', 'active', ${r.source}, ${r.source_id}, ${r.source_url}, ${r.title.slice(0, 300)}, ${r.description?.slice(0, 3000) ?? null}, ${r.publisher.slice(0, 300)},
        ${r.language}, ${r.country_code}, ${r.city}, ${r.city}, ${r.category}, ${r.cpv}, ${r.price}, ${r.currency}, ${r.deadline}::text::timestamptz
      where ${r.deadline}::text is null or ${r.deadline}::text::timestamptz > now()
      on conflict (source, source_id) do update set title = excluded.title, deadline = excluded.deadline, source_url = excluded.source_url
      returning id, (xmax = 0) as fresh`;
    if (!x) continue;
    if (x.fresh) added++;
    if (r.names && x.fresh) {
      const t = (["he", "en", "ar"] as const).map((language, i) => ({ listing_id: x.id, language, title: r.names![i].slice(0, 300), method: "rules" })).filter((t) => t.language !== r.language && t.title);
      if (t.length) await sql`insert into public.listing_translations ${sql(t)} on conflict do nothing`;
    }
  }
  return added;
}

async function collect() {
  const stats: Record<string, unknown> = {};
  const errors: string[] = [];
  const sources: [string, () => Promise<number>][] = [
    ["rates", rates],
    ["ted", async () => store(await ted())],
    ["mr_gov_il", async () => store(await mrGov())],
  ];
  for (const [name, run] of sources) {
    try { stats[name] = await run((args ?? {}) as never); } catch (e) { errors.push(`${name}: ${e instanceof Error ? e.message : e}`); }
  }
  return { stats, errors };
}

async function translate() {
  const key = env("DEEPL_API_KEY");
  if (!key) return { stats: { skipped: "DEEPL_API_KEY is not set" }, errors: [] };
  const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
  const stats: Record<string, number> = {}, errors: string[] = [];
  for (const [lang, target] of [["he", "HE"], ["en", "EN-US"], ["ar", "AR"]]) {
    // Collected tenders are translated to Hebrew only, which keeps the free quota; user listings get every language.
    const rows = await sql`select l.id, l.title, left(l.description, 400) description from public.listings l
      left join public.listing_translations t on t.listing_id = l.id and t.language = ${lang}
      where l.status = 'active' and l.language <> ${lang} and (t.listing_id is null or t.method <> 'deepl') and (l.source is null or ${lang} = 'he')
      order by (l.source is null) desc, l.created_at desc limit 20`;
    if (!rows.length) continue;
    const r = await fetch(`https://${host}/v2/translate`, {
      method: "POST", headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: rows.flatMap((x) => [x.title, x.description || "-"]), target_lang: target }),
    });
    if (!r.ok) { errors.push(`${lang}: DeepL ${r.status}`); continue; }
    const { translations } = await r.json();
    const values = rows.map((x, i) => ({ listing_id: x.id, language: lang, title: translations[i * 2].text, description: x.description ? translations[i * 2 + 1].text : null, method: "deepl" }));
    await sql`insert into public.listing_translations ${sql(values)} on conflict (listing_id, language) do update set title = excluded.title, description = excluded.description, method = 'deepl'`;
    stats[lang] = values.length;
  }
  return { stats, errors };
}

const config = async (k: string) => (await sql`select value from private.config where key = ${k}`)[0]?.value as string | undefined;
const setConfig = (k: string, v: string) => sql`insert into private.config values (${k}, ${v}) on conflict (key) do update set value = excluded.value`;
const setPublic = (k: string, v: string) => sql`insert into public.app_config values (${k}, ${v}) on conflict (key) do update set value = excluded.value`;

async function vapid() {
  let pub = await config("vapid_public"), priv = await config("vapid_private");
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    pub = k.publicKey; priv = k.privateKey;
    await setConfig("vapid_private", priv); await setConfig("vapid_public", pub); await setPublic("vapid_public", pub);
  }
  return { subject: SITE, publicKey: pub, privateKey: priv };
}

// Links a Telegram chat to a user who opened t.me/<bot>?start=<link code>
async function linkTelegram(api: string) {
  if (!(await config("telegram_ready"))) {
    const me = await (await fetch(`${api}/getMe`)).json();
    if (!me.ok) throw new Error("Telegram token was refused");
    await setPublic("telegram_bot", me.result.username); await setConfig("telegram_ready", "1");
  }
  const offset = (await config("telegram_offset")) ?? "0";
  const { result = [] } = await (await fetch(`${api}/getUpdates?offset=${offset}`)).json();
  let linked = 0;
  for (const u of result) {
    const code = u.message?.text?.match(/^\/start ([a-f0-9]{32})$/)?.[1];
    if (code) {
      const done = await sql`update public.users set telegram_chat_id = ${String(u.message.chat.id)}, link_code = replace(gen_random_uuid()::text, '-', '') where link_code = ${code} returning id`;
      if (done.length) { linked++; await fetch(`${api}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: u.message.chat.id, text: "TenderStock Reels ✓" }) }); }
    }
    await setConfig("telegram_offset", String(u.update_id + 1));
  }
  return linked;
}

// Organisation lists from the official open-data API of the Israeli government. Runs only when an admin asks, in small batches.
// The results hold names, towns and fields of activity, and no personal contact details.
async function leads(args: { source?: string; q?: string; city?: string; n?: number; category?: string; kind?: string }) {
  const n = Math.min(Math.max(Number(args.n) || 20, 1), 100), edu = args.source === "education";
  const filters: Record<string, string> = edu ? { TEUR_STATUS: "פעיל" } : { "סטטוס חברה": "פעילה" };
  if (args.city) filters[edu ? "ISV_SHEM_ISHUV" : "שם עיר"] = args.city;
  const u = new URL("https://data.gov.il/api/3/action/datastore_search");
  u.search = new URLSearchParams({ resource_id: edu ? "2055063b-93e8-4d6a-b2c5-c253d18c0cf6" : "f004176c-b85f-4542-8901-7b3176f9a054", limit: String(Math.min(n * 4, 400)), filters: JSON.stringify(filters), ...(args.q ? { q: args.q } : {}) }).toString();
  const r = await fetch(u, { headers: UA });
  if (!r.ok) throw new Error(`data.gov.il ${r.status}`);
  const records = ((await r.json()).result?.records ?? []) as Record<string, unknown>[];
  const s = (v: unknown) => String(v ?? "").replace(/~/g, '"').replace(/\s+/g, " ").trim();
  let added = 0;
  for (const x of records) {
    if (added >= n) break;
    if (!edu && (s(x["תת סטטוס"]).includes("מחיקה") || s(x["תת סטטוס"]).includes("פירוק"))) continue;
    const row = edu
      ? { org_name: s(x.SHEM_MOSAD), kind: "institution", city: s(x.ISV_SHEM_ISHUV), address: null, about: [x.TEUR_SHLAV_HINUH, x.TEUR_PIKOH1, x.TEUR_TAT_SUG_MISGERET].map(s).filter(Boolean).join(", "), source: "data.gov.il/education", source_ref: s(x.SEMEL_MOSAD), category: args.category ?? null }
      : { org_name: s(x["שם חברה"]), kind: args.kind ?? "supplier", city: s(x["שם עיר"]), address: [x["שם רחוב"], x["מספר בית"]].map(s).filter((v) => v && v !== "00").join(" ") || null, about: s(x["תאור חברה"]) || null, source: "data.gov.il/companies", source_ref: s(x["מספר חברה"]), category: args.category ?? null };
    if (row.org_name.length < 2) continue;
    const ins = await sql`insert into public.leads ${sql(row)} on conflict (source, source_ref) do nothing returning id`;
    added += ins.length;
  }
  return { stats: { found: records.length, added }, errors: [] };
}

// Sends only messages that an admin approved (status 'ready'): one per organisation, 30 a day at most.
async function outreach() {
  const key = env("RESEND_API_KEY"), from = env("MAIL_FROM");
  if (!key || !from) return { stats: { skipped: "RESEND_API_KEY and MAIL_FROM are not set" }, errors: [] };
  const [{ sent: today }] = await sql`select count(*)::int sent from public.leads where sent_at > now() - interval '24 hours' and channel = 'email'`;
  const rows = await sql`select id, email, subject, body, token, language from public.leads where status = 'ready' and sent_at is null and email is not null order by created_at limit ${Math.max(0, 30 - today)}`;
  const errors: string[] = []; let sent = 0;
  for (const l of rows) {
    const stop = `${SITE}/${l.language}/unsubscribe?t=${l.token}`;
    if (!l.body.includes(stop)) { await sql`update public.leads set status = 'new', error = 'removal link is missing' where id = ${l.id}`; continue; }
    // Marked first, so a crash can never lead to a second message
    await sql`update public.leads set status = 'sent', sent_at = now(), channel = 'email', error = null where id = ${l.id}`;
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: l.email, subject: l.subject, text: l.body, headers: { "List-Unsubscribe": `<${stop}>` } }) });
    if (r.ok) sent++; else { errors.push(`email ${r.status}`); await sql`update public.leads set error = ${`Resend ${r.status}`} where id = ${l.id}`; }
    await new Promise((res) => setTimeout(res, 600));
  }
  return { stats: { sent, waiting: rows.length - sent }, errors };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const OPEN: Record<string, [string, string]> = { he: ["לצפייה באתר", "שינוי הגדרות ההתראות"], en: ["View on the site", "Change alert settings"], ar: ["عرض في الموقع", "تغيير إعدادات التنبيهات"] };
function mail(locale: string, title: string, body: string, url: string) {
  const dir = locale === "en" ? "ltr" : "rtl", [open, settings] = OPEN[locale] ?? OPEN.he, prefs = `${SITE}/${locale}/profile`;
  return {
    text: `${body}\n\n${open}: ${url}\n\n${settings}: ${prefs}`,
    html: `<!doctype html><html lang="${locale}" dir="${dir}"><body style="margin:0;background:#f3f4f6;font-family:Arial,sans-serif;color:#15171c"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td dir="${dir}" style="padding:28px;text-align:${dir === "rtl" ? "right" : "left"}"><p style="margin:0 0 20px;font-weight:bold" dir="ltr">TenderStock <span style="color:#b8410d">Reels</span></p><h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${esc(title)}</h1><p style="margin:0 0 24px;font-size:16px;line-height:1.5">${esc(body)}</p><a href="${esc(url)}" style="display:inline-block;padding:14px 24px;background:#ff6b2c;color:#14100d;font-weight:bold;text-decoration:none;border-radius:10px">${open}</a><p style="margin:28px 0 0;font-size:13px"><a href="${prefs}" style="color:#535965">${settings}</a></p></td></tr></table></td></tr></table></body></html>`,
  };
}

async function notify() {
  const keys = await vapid(), errors: string[] = [], stats = { push: 0, telegram: 0, email: 0, linked: 0 };
  const tg = env("TELEGRAM_BOT_TOKEN"), resend = env("RESEND_API_KEY"), api = `https://api.telegram.org/bot${tg}`;
  if (tg) try { stats.linked = await linkTelegram(api); } catch (e) { errors.push(String(e).replaceAll(tg, "***")); }
  const rows = await sql`
    update public.notifications n set sent_at = now() from public.users u, public.user_preferences p, auth.users a
    where n.id in (select id from public.notifications where sent_at is null order by created_at limit 100 for update skip locked)
      and u.id = n.user_id and p.user_id = n.user_id and a.id = n.user_id
    returning n.id, n.user_id, n.kind, n.listing_id, n.payload, u.locale, u.telegram_chat_id, a.email, p.channels::text[] channels`;
  for (const n of rows) {
    const i = ["he", "en", "ar"].indexOf(n.locale);
    const title = (MESSAGES[n.kind] ?? MESSAGES.match)[i], p = n.payload ?? {};
    const body = [p.name, p.title, p.count > 1 ? `+${p.count - 1}` : null, p.text].filter(Boolean).join(" · ");
    const url = `${SITE}/${n.locale}/${p.thread ? `messages?t=${p.thread}` : n.kind === "contact" ? "admin" : n.listing_id ? `listing/${n.listing_id}` : "notifications"}`;
    if (n.channels.includes("push")) {
      for (const s of await sql`select * from public.push_subscriptions where user_id = ${n.user_id}`) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, url }), { vapidDetails: keys }); stats.push++; }
        catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await sql`delete from public.push_subscriptions where endpoint = ${s.endpoint}`; else errors.push(`push ${code ?? e}`);
        }
      }
    }
    if (tg && n.telegram_chat_id && n.channels.includes("telegram")) {
      const r = await fetch(`${api}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: n.telegram_chat_id, text: `${title}\n${body}\n${url}` }) });
      if (r.ok) stats.telegram++; else errors.push(`telegram ${r.status}`);
    }
    if (resend && n.email && n.channels.includes("email")) {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: env("MAIL_FROM") || "TenderStock Reels <onboarding@resend.dev>", to: n.email, subject: title, ...mail(n.locale, title, body, url) }) });
      if (r.ok) stats.email++; else errors.push(`email ${r.status}`);
    }
  }
  return { stats: { ...stats, processed: rows.length }, errors };
}

Deno.serve(async (req) => {
  const given = req.headers.get("x-agent-key");
  if (!given || given !== (await config("agent_key"))) return new Response("Forbidden", { status: 403 });
  const { job, args } = await req.json().catch(() => ({}));
  const run = ({ collect, translate, notify, outreach, leads } as Record<string, (args: never) => Promise<{ stats: Record<string, unknown>; errors: string[] }>>)[job];
  if (!run) return new Response("Unknown job", { status: 400 });
  const started = new Date();
  let stats: Record<string, unknown> = {}, errors: string[] = [];
  try { ({ stats, errors } = await run()); } catch (e) { errors = [e instanceof Error ? e.message : String(e)]; }
  // notify runs every 5 minutes, so only runs that did something are logged
  if (job !== "notify" || errors.length || stats.processed || stats.linked) {
    await sql`insert into public.agent_runs (agent, ok, stats, error, started_at, finished_at) values (${job}, ${!errors.length}, ${sql.json(stats as never)}, ${errors.slice(0, 5).join("; ").slice(0, 1000) || null}, ${started}, now())`;
  }
  return Response.json({ stats, errors });
});
