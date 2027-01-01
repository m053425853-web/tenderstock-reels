-- ---------- Stock variants (bulk import) ----------
alter table public.listings
  add column specs jsonb not null default '{}' check (jsonb_typeof(specs) = 'object' and pg_column_size(specs) < 8000),
  add column variants jsonb not null default '[]' check (jsonb_typeof(variants) = 'array' and jsonb_array_length(variants) <= 200 and pg_column_size(variants) < 40000);
grant insert (specs, variants), update (specs, variants) on public.listings to authenticated;

-- ---------- Audit log ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid default auth.uid() references public.users (id) on delete set null,
  action text not null,
  entity text,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_recent_idx on public.audit_log (created_at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select, insert (action, details) on public.audit_log to authenticated;
create policy "admin reads audit" on public.audit_log for select to authenticated using ((select public.is_admin()));
create policy "admin writes audit" on public.audit_log for insert to authenticated with check ((select public.is_admin()) and actor = (select auth.uid()));

-- Arguments: the columns whose changes are worth recording
create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  d jsonb := '{}'; c text; r jsonb := coalesce(n, o);
begin
  foreach c in array tg_argv loop
    if tg_op = 'UPDATE' and o -> c is distinct from n -> c then d := d || jsonb_build_object(c, jsonb_build_array(o -> c, n -> c)); end if;
  end loop;
  if tg_op = 'UPDATE' and d = '{}' then return null; end if;
  d := d || jsonb_strip_nulls(jsonb_build_object('name', coalesce(r ->> 'title', r ->> 'name', r ->> 'org_name', r ->> 'display_name')));
  insert into public.audit_log (actor, action, entity, entity_id, details)
    values ((select id from public.users where id = auth.uid()), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'listing_id'), d);
  return null;
end $$;

-- ---------- Auctions ----------
alter table public.categories add column auction boolean not null default false;
insert into public.categories (slug, names, auction) values
  ('vehicles', '{"he":"רכבים","en":"Vehicles","ar":"مركبات"}', true),
  ('property', '{"he":"נכסים","en":"Property","ar":"عقارات"}', true),
  ('special', '{"he":"פריטים מיוחדים","en":"Special items","ar":"قطع مميزة"}', true),
  ('antiques', '{"he":"אנטיקות","en":"Antiques","ar":"تحف"}', true),
  ('surplus', '{"he":"עודפים","en":"Surplus","ar":"فوائض"}', true);

-- Starting limits in ILS. No row means the seller must be verified first.
create table public.auction_limits (category text references public.categories (slug), verified boolean, max_amount numeric not null, primary key (category, verified));
insert into public.auction_limits values
  ('vehicles', true, 250000), ('property', true, 5000000), ('special', false, 5000), ('special', true, 100000),
  ('antiques', false, 5000), ('antiques', true, 100000), ('surplus', false, 10000), ('surplus', true, 250000);

create table public.auctions (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  start_price numeric(14, 2) not null check (start_price > 0),
  min_increment numeric(14, 2) not null check (min_increment > 0),
  current_price numeric(14, 2),
  bids_count int not null default 0,
  high_bidder uuid references public.users (id) on delete set null,
  ends_at timestamptz not null,
  deposit_amount numeric(14, 2) check (deposit_amount >= 0),
  seller_terms text check (char_length(seller_terms) <= 3000),
  seller_committed_at timestamptz not null default now(),
  closed_at timestamptz
);
create index auctions_open_idx on public.auctions (ends_at) where closed_at is null;
create table public.auction_bids (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.auctions (listing_id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  amount numeric(14, 2) not null,
  created_at timestamptz not null default now()
);
create index auction_bids_listing_idx on public.auction_bids (listing_id, amount desc);
create index auction_bids_user_idx on public.auction_bids (user_id);

alter table public.auctions enable row level security;
alter table public.auction_bids enable row level security;
alter table public.auction_limits enable row level security;
revoke all on public.auctions, public.auction_bids, public.auction_limits from anon, authenticated;
grant select (listing_id, start_price, min_increment, current_price, bids_count, ends_at, deposit_amount, seller_terms, seller_committed_at, closed_at) on public.auctions to anon, authenticated;
grant select on public.auction_bids to authenticated;
grant select on public.auction_limits to anon, authenticated;
create policy "auction follows listing" on public.auctions for select to anon, authenticated using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "own auction bids" on public.auction_bids for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "limits are public" on public.auction_limits for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.auctions;

create function private.to_ils(p_amount numeric, p_currency text) returns numeric language sql stable security definer set search_path = '' as $$
  select p_amount / (select per_eur from public.fx_rates where currency = p_currency) * (select per_eur from public.fx_rates where currency = 'ILS')
$$;

create function public.create_auction(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.companies; lid uuid; e timestamptz := (p ->> 'ends_at')::timestamptz; s numeric := (p ->> 'start_price')::numeric; cap numeric;
begin
  select * into c from public.companies where id = (p ->> 'company_id')::uuid and owner_id = auth.uid();
  if c.id is null or public.is_blocked() then raise exception 'not allowed'; end if;
  if coalesce((p ->> 'commit')::boolean, false) is not true then raise exception 'commitment required'; end if;
  if e < now() + interval '1 hour' or e > now() + interval '30 days' then raise exception 'end time out of range'; end if;
  if jsonb_array_length(coalesce(p -> 'media', '[]')) = 0 then raise exception 'photo required'; end if;
  if not c.is_verified and (select count(*) from public.listings where company_id = c.id and type = 'auction' and status in ('active', 'pending')) >= 3 then raise exception 'too many auctions'; end if;
  select max_amount into cap from public.auction_limits where category = p ->> 'category' and verified = c.is_verified;
  if cap is null then raise exception 'verification required'; end if;
  if private.to_ils(s, p ->> 'currency') > cap or private.to_ils(s, p ->> 'currency') is null then raise exception 'over limit'; end if;
  insert into public.listings (type, status, company_id, category, title, description, language, country_code, city, location, media, price, currency, deadline)
  values ('auction', 'active', c.id, p ->> 'category', p ->> 'title', p ->> 'description', p ->> 'language', p ->> 'country_code', p ->> 'city', p ->> 'city',
    array(select jsonb_array_elements_text(p -> 'media')), s, p ->> 'currency', e) returning id into lid;
  insert into public.auctions (listing_id, start_price, min_increment, ends_at, deposit_amount, seller_terms)
  values (lid, s, coalesce((p ->> 'min_increment')::numeric, greatest(1, round(s * 0.02))), e, (p ->> 'deposit_amount')::numeric, p ->> 'seller_terms');
  return lid;
end $$;

create function public.place_auction_bid(p_listing uuid, p_amount numeric) returns void language plpgsql security definer set search_path = '' as $$
declare a public.auctions; l public.listings; me public.companies; seller_ok boolean; cap numeric; prev uuid;
begin
  select * into me from public.companies where owner_id = auth.uid() order by created_at limit 1;
  if me.id is null or public.is_blocked() then raise exception 'not allowed'; end if;
  select * into a from public.auctions where listing_id = p_listing for update;
  select * into l from public.listings where id = p_listing;
  if a.listing_id is null or l.status <> 'active' or a.closed_at is not null or a.ends_at <= now() then raise exception 'auction closed'; end if;
  if l.company_id in (select public.my_company_ids()) then raise exception 'own auction'; end if;
  if a.high_bidder = auth.uid() then raise exception 'already highest'; end if;
  if p_amount < coalesce(a.current_price + a.min_increment, a.start_price) then raise exception 'bid too low'; end if;
  select is_verified into seller_ok from public.companies where id = l.company_id;
  select max_amount into cap from public.auction_limits where category = l.category and verified = seller_ok;
  if not me.is_verified then cap := least(cap, 20000); end if;
  if private.to_ils(p_amount, l.currency) > cap then raise exception 'over limit'; end if;
  prev := a.high_bidder;
  insert into public.auction_bids (listing_id, user_id, amount) values (p_listing, auth.uid(), p_amount);
  -- A bid in the last two minutes extends the auction, so nobody wins by waiting for the final second
  update public.auctions set current_price = p_amount, bids_count = bids_count + 1, high_bidder = auth.uid(), ends_at = greatest(ends_at, now() + interval '2 minutes')
    where listing_id = p_listing returning * into a;
  perform set_config('app.internal', '1', true);
  update public.listings set price = p_amount, deadline = a.ends_at where id = p_listing;
  perform set_config('app.internal', '', true);
  if prev is not null then perform private.notify(prev, 'outbid', p_listing, jsonb_build_object('title', l.title)); end if;
end $$;

-- Bidders appear as numbers, never by name
create function public.auction_history(p_listing uuid) returns table (bidder int, amount numeric, created_at timestamptz, mine boolean) language sql stable security definer set search_path = '' as $$
  with f as (select user_id, row_number() over (order by min(id))::int n from public.auction_bids where listing_id = p_listing group by 1)
  select f.n, b.amount, b.created_at, b.user_id = auth.uid() from public.auction_bids b join f using (user_id) where b.listing_id = p_listing order by b.amount desc limit 20
$$;

create function private.close_auctions() returns void language plpgsql security definer set search_path = '' as $$
declare r record; buyer public.companies;
begin
  for r in select a.*, l.title, l.company_id, l.category, l.currency, l.status, c.owner_id from public.auctions a join public.listings l on l.id = a.listing_id join public.companies c on c.id = l.company_id
    where a.closed_at is null and a.ends_at <= now() for update of a skip locked loop
    update public.auctions set closed_at = now() where listing_id = r.listing_id;
    select * into buyer from public.companies where owner_id = r.high_bidder order by created_at limit 1;
    if r.status = 'active' and buyer.id is not null then
      insert into public.interests (listing_id, user_id) values (r.listing_id, r.high_bidder) on conflict do nothing;
      update public.listings set status = 'awarded' where id = r.listing_id;
      insert into public.deals (listing_id, seller_company_id, buyer_company_id, category, quantity, total, currency) values (r.listing_id, r.company_id, buyer.id, r.category, 1, r.current_price, r.currency);
      perform private.notify(r.high_bidder, 'auction_won', r.listing_id, jsonb_build_object('title', r.title));
      perform private.notify(r.owner_id, 'auction_sold', r.listing_id, jsonb_build_object('title', r.title));
    else
      update public.listings set status = 'closed' where id = r.listing_id and status in ('active', 'pending');
      perform private.notify(r.owner_id, 'closed', r.listing_id, jsonb_build_object('title', r.title));
    end if;
  end loop;
end $$;
select cron.schedule('close-auctions', '* * * * *', $$select private.close_auctions()$$);

-- Facts for the draft agreement, for the two sides only
create function public.auction_contract(p_listing uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', l.title, 'description', l.description, 'category', l.category, 'total', d.total, 'currency', d.currency, 'closed_at', a.closed_at, 'terms', a.seller_terms, 'deposit', a.deposit_amount,
    'seller', jsonb_build_object('name', s.name, 'city', s.city, 'country', s.country_code), 'buyer', jsonb_build_object('name', b.name, 'city', b.city, 'country', b.country_code))
  from public.deals d join public.auctions a on a.listing_id = d.listing_id join public.listings l on l.id = d.listing_id
    join public.companies s on s.id = d.seller_company_id join public.companies b on b.id = d.buyer_company_id
  where d.listing_id = p_listing and auth.uid() in (s.owner_id, b.owner_id)
$$;

create function private.guard_auction_delete() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.type = 'auction' and auth.uid() is not null and not public.is_admin() and exists (select 1 from public.auctions where listing_id = old.id and bids_count > 0 and closed_at is null) then
    raise exception 'auction has bids';
  end if;
  return old;
end $$;
create trigger listings_guard_auction before delete on public.listings for each row execute function private.guard_auction_delete();

create or replace function private.moderate() returns trigger language plpgsql security definer set search_path = '' as $$
declare txt text := lower(concat_ws(' ', new.title, new.description, new.urgency_reason));
begin
  if auth.uid() is null or public.is_admin() or current_setting('app.internal', true) = '1' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'awarded' then raise exception 'awarded listings cannot change'; end if;
  -- A seller is bound by a running auction: terms are fixed, and nothing changes after the first bid
  if tg_op = 'UPDATE' and old.type = 'auction' then
    if (new.price, new.deadline, new.currency, new.category) is distinct from (old.price, old.deadline, old.currency, old.category)
      or exists (select 1 from public.auctions where listing_id = old.id and bids_count > 0 and closed_at is null)
      or (new.status = 'active' and old.status <> 'active') then raise exception 'auction is locked'; end if;
  end if;
  if new.status not in ('draft', 'active', 'closed') and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'status not allowed';
  end if;
  if new.status = 'active' then
    new.moderation_note := case
      when tg_op = 'UPDATE' and old.status in ('rejected', 'pending') then coalesce(old.moderation_note, 'review')
      when txt ~ '(https?://|www\.|@[a-z0-9]+\.|\+?\d[\d\- ]{8,}\d)' then 'contact details in text'
      when txt ~ '(viagra|casino|crypto|weapon|cocaine|קזינו|קריפטו|נשק|סמים|הימורים|كازينو|مخدرات|أسلحة)' then 'restricted words'
      when new.type in ('stock', 'auction') and cardinality(new.media) = 0 then 'no photo'
      when new.type = 'auction' and new.category in ('vehicles', 'property') then 'high value auction'
      else null end;
    if new.moderation_note is not null then new.status := 'pending'; end if;
  end if;
  return new;
end $$;

create or replace function private.run_lifecycle() returns void language plpgsql security definer set search_path = '' as $$
declare r record; closed int; opened int := 0; reminded int;
begin
  for r in select g.listing_id from public.group_tenders g join public.listings l on l.id = g.listing_id
    where l.status = 'active' and not g.bidding_open and g.join_deadline <= now() loop
    perform private.open_bidding(r.listing_id); opened := opened + 1;
  end loop;
  -- Auctions close on their own schedule, every minute
  with c as (update public.listings set status = 'closed' where status = 'active' and type <> 'auction' and deadline <= now() returning id, company_id, title),
  n as (insert into public.notifications (user_id, kind, listing_id, payload)
    select co.owner_id, 'closed', c.id, jsonb_build_object('title', c.title) from c join public.companies co on co.id = c.company_id)
  select count(*) into closed from c;
  with s as (update public.saves s set reminded_at = now() from public.listings l
    where l.id = s.listing_id and s.reminded_at is null and l.status = 'active' and l.deadline between now() and now() + interval '48 hours' returning s.user_id, l.id, l.title),
  n as (insert into public.notifications (user_id, kind, listing_id, payload) select user_id, 'deadline', id, jsonb_build_object('title', title) from s)
  select count(*) into reminded from s;
  insert into public.agent_runs (agent, ok, stats, finished_at) values ('lifecycle', true, jsonb_build_object('closed', closed, 'bidding_opened', opened, 'reminders', reminded), now());
end $$;

alter table public.user_preferences alter column types set default '{stock,tender,group,auction}';
update public.user_preferences set types = types || '{auction}'::public.listing_type[] where not 'auction' = any (types);

create or replace function public.feed(
  p_lang text default 'he', p_types text[] default null, p_country text default null, p_category text default null,
  p_urgent boolean default false, p_min numeric default null, p_max numeric default null, p_currency text default 'ILS',
  p_q text default null, p_city text default null, p_stream text default null, p_kashrut text default null,
  p_id uuid default null, p_limit int default 10, p_offset int default 0
) returns setof jsonb language sql stable security invoker set search_path = '' as $$
  with me as (select * from public.user_preferences where user_id = auth.uid()),
  base as (
    select l.*, t.title t_title, t.description t_description, g.target_quantity, g.current_quantity, g.participants_count, g.join_deadline, g.bidding_open,
      g.stream, g.kashrut, g.reference_unit_price, c.name company_name, c.is_verified, c.logo_url,
      a.start_price, a.min_increment, a.current_price, a.bids_count, a.ends_at, a.deposit_amount, a.seller_terms, a.closed_at,
      coalesce((select (case when l.category = any (me.categories) then 4 else 0 end) + (case when l.country_code = any (me.countries) then 2 else 0 end)
        + (case when l.type = any (me.types) then 1 else 0 end) from me), 0)
        + (case when l.language = p_lang then 1 else 0 end) + (case when l.urgency = 'high' then 1 else 0 end) + (case when l.type = 'auction' then 1 else 0 end) score
    from public.listings l
    left join public.listing_translations t on t.listing_id = l.id and t.language = p_lang and l.language <> p_lang
    left join public.group_tenders g on g.listing_id = l.id
    left join public.auctions a on a.listing_id = l.id
    left join public.companies c on c.id = l.company_id
    left join public.fx_rates fl on fl.currency = l.currency
    left join public.fx_rates fp on fp.currency = p_currency
    where case when p_id is not null then l.id = p_id else
      l.status = 'active' and (l.deadline is null or l.deadline > now())
      and (p_types is null or l.type::text = any (p_types))
      and (p_country is null or l.country_code = p_country or p_country = any (l.import_targets))
      and (p_category is null or l.category = p_category)
      and (not p_urgent or l.urgency = 'high' or l.deadline < now() + interval '7 days')
      and ((p_min is null and p_max is null) or l.price / fl.per_eur * fp.per_eur between coalesce(p_min, 0) and coalesce(p_max, 'infinity'))
      and (p_q is null or concat_ws(' ', l.title, l.description, l.publisher, t.title, c.name, l.specs ->> 'style') ilike '%' || replace(replace(p_q, '%', ''), '_', '\_') || '%')
      and (p_city is null or l.city ilike p_city) and (p_stream is null or g.stream = p_stream) and (p_kashrut is null or g.kashrut = p_kashrut)
    end
  ), ranked as (select *, row_number() over (partition by type, country_code, category order by created_at desc, id) rn from base)
  select to_jsonb(r) - 'rn' - 'moderation_note' - 'matched_at' - 'cpv' from ranked r
  order by score desc, rn, (type = 'tender'), created_at desc, id limit least(p_limit, 50) offset p_offset
$$;

-- ---------- Outreach ----------
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_name text not null check (char_length(org_name) between 2 and 300),
  kind text not null default 'company' check (kind in ('supplier', 'importer', 'institution', 'community', 'company')),
  category text references public.categories (slug),
  city text, country_code char(2) not null default 'IL', address text, about text,
  contact_name text, contact_role text, email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), phone text, website text,
  source text not null, source_ref text,
  language text not null default 'he' check (language in ('he', 'en')),
  status text not null default 'new' check (status in ('new', 'ready', 'sent', 'visited', 'replied', 'registered', 'opted_out', 'skipped')),
  subject text, body text, notes text, error text,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  sent_at timestamptz, channel text, visited_at timestamptz, replied_at timestamptz,
  registered_user uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (source, source_ref)
);
create unique index leads_email_idx on public.leads (lower(email));
create index leads_status_idx on public.leads (status, created_at desc);
-- Only a fingerprint is kept of an address that opted out
create table public.outreach_suppressions (email_hash text primary key, created_at timestamptz not null default now());
alter table public.leads enable row level security;
alter table public.outreach_suppressions enable row level security;
revoke all on public.leads, public.outreach_suppressions from anon, authenticated;
grant select, insert, update, delete on public.leads to authenticated;
create policy "admin leads" on public.leads for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "no direct access" on public.outreach_suppressions for select to authenticated using (false);

create function private.email_hash(p text) returns text language sql immutable set search_path = '' as $$ select encode(extensions.digest(lower(trim(p)), 'sha256'), 'hex') $$;

-- One message per organisation, ever, and never to someone who opted out
create function private.guard_lead() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.email := nullif(lower(trim(new.email)), '');
  if new.email is not null and exists (select 1 from public.outreach_suppressions where email_hash = private.email_hash(new.email)) then
    new.email := null; new.phone := null; new.contact_name := null; new.status := 'opted_out';
  end if;
  if tg_op = 'UPDATE' and old.status = 'opted_out' then new.status := 'opted_out'; end if;
  if new.status = 'ready' and (tg_op = 'INSERT' or old.status <> 'ready') then
    if tg_op = 'UPDATE' and old.sent_at is not null then raise exception 'already contacted'; end if;
    if new.email is null or coalesce(new.subject, '') = '' or coalesce(new.body, '') = '' then raise exception 'email and text required'; end if;
  end if;
  return new;
end $$;
create trigger leads_guard before insert or update on public.leads for each row execute function private.guard_lead();

create function public.outreach_visit(p_token text) returns void language sql security definer set search_path = '' as $$
  update public.leads set visited_at = coalesce(visited_at, now()), status = case when status = 'sent' then 'visited' else status end where token = p_token and sent_at is not null
$$;
create function public.outreach_unsubscribe(p_token text) returns boolean language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  select email into e from public.leads where token = p_token;
  if not found then return false; end if;
  if e is not null then
    insert into public.outreach_suppressions (email_hash) values (private.email_hash(e)) on conflict do nothing;
  end if;
  update public.leads set status = 'opted_out', email = null, phone = null, contact_name = null, contact_role = null where token = p_token;
  return true;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.users (id, display_name, role, locale, terms_version, terms_accepted_at) values (
    new.id, left(m ->> 'display_name', 100),
    case when m ->> 'role' = 'supplier' then 'supplier' else 'buyer' end::public.user_role,
    case when m ->> 'locale' in ('he', 'en', 'ar') then m ->> 'locale' else 'he' end,
    left(m ->> 'terms', 20), case when m ? 'terms' then now() end);
  insert into public.user_preferences (user_id) values (new.id);
  if m ? 'invite' then
    update public.leads set status = 'registered', registered_user = new.id where token = m ->> 'invite' and status <> 'opted_out' and registered_user is null;
  end if;
  return new;
end $$;

-- ---------- Admin command center ----------
create function private.call_agent(p_job text, p_args jsonb) returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://wwpvfqnagfcoyggnobjz.supabase.co/functions/v1/agents',
    body := p_args || jsonb_build_object('job', p_job),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-agent-key', (select value from private.config where key = 'agent_key')),
    timeout_milliseconds := 140000)
$$;
create function public.admin_find_leads(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  insert into public.audit_log (actor, action, details) values (auth.uid(), 'find_leads', p);
  perform private.call_agent('leads', jsonb_build_object('args', p));
end $$;
create or replace function public.admin_run(p_job text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  insert into public.audit_log (actor, action, details) values (auth.uid(), 'run_agent', jsonb_build_object('name', p_job));
  if p_job = 'matching' then perform private.run_matching();
  elsif p_job = 'lifecycle' then perform private.run_lifecycle();
  elsif p_job in ('collect', 'translate', 'notify', 'outreach') then perform private.call_agent(p_job);
  else raise exception 'unknown job'; end if;
end $$;

-- Videos are made in the browser; the page reports each result here
create function public.log_video(p_ok boolean, p_style text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or (select count(*) from public.agent_runs where agent = 'video' and stats ->> 'user' = auth.uid()::text and started_at > now() - interval '1 hour') >= 60 then return; end if;
  insert into public.agent_runs (agent, ok, stats, error, finished_at) values ('video', p_ok, jsonb_build_object('videos', p_ok::int, 'style', left(p_style, 20), 'user', auth.uid()), case when not p_ok then 'quality check failed' end, now());
end $$;

create function private.savings(p_since timestamptz default '-infinity') returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(currency, s), '{}') from (select currency, sum(reference_total - total) s from public.deals where confirmed and reference_total > total and created_at >= p_since group by 1) x
$$;

create function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'users', (select count(*) from public.users), 'companies', (select count(*) from public.companies),
    'stock', (select count(*) from public.listings where status = 'active' and type = 'stock'), 'tenders', (select count(*) from public.listings where status = 'active' and type = 'tender'),
    'groups', (select count(*) from public.listings where status = 'active' and type = 'group'), 'auctions', (select count(*) from public.listings where status = 'active' and type = 'auction'),
    'interests', (select count(*) from public.interests), 'bids', (select count(*) from public.bids) + (select count(*) from public.auction_bids),
    'deals', (select count(*) from public.deals where confirmed), 'savings', private.savings(),
    'leads', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.leads group by 1) x),
    'agents', (select coalesce(jsonb_object_agg(agent, to_jsonb(x) - 'agent'), '{}') from (
      select distinct on (agent) agent, ok, stats - 'user' stats, error, started_at,
        (select count(*) from public.agent_runs r2 where r2.agent = r.agent and not r2.ok and r2.started_at > now() - interval '24 hours') errors_24h,
        (select count(*) from public.agent_runs r2 where r2.agent = r.agent and r2.started_at > now() - interval '24 hours') runs_24h
      from public.agent_runs r order by agent, id desc) x));
end $$;

create function public.admin_report(p_days int default 7) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s timestamptz := now() - make_interval(days => greatest(1, least(p_days, 366)));
begin
  perform private.require_admin();
  return jsonb_build_object('days', p_days, 'users', (select count(*) from public.users where created_at >= s), 'companies', (select count(*) from public.companies where created_at >= s),
    'listings', (select coalesce(jsonb_object_agg(type, n), '{}') from (select type, count(*) n from public.listings where created_at >= s group by 1) x),
    'interests', (select count(*) from public.interests where created_at >= s), 'bids', (select count(*) from public.bids where created_at >= s) + (select count(*) from public.auction_bids where created_at >= s),
    'deals', (select count(*) from public.deals where confirmed and created_at >= s), 'savings', private.savings(s),
    'leads_added', (select count(*) from public.leads where created_at >= s), 'leads_sent', (select count(*) from public.leads where sent_at >= s), 'leads_registered', (select count(*) from public.leads where status = 'registered' and created_at >= s),
    'top', (select coalesce(jsonb_agg(x), '[]') from (select category, count(*) n from public.listings where created_at >= s and category is not null group by 1 order by 2 desc limit 5) x),
    'errors', (select count(*) from public.agent_runs where not ok and started_at >= s));
end $$;

-- ---------- Discover ----------
create function public.hot_ids() returns table (id uuid, points bigint) language sql stable security definer set search_path = '' as $$
  select l.id, count(*) from (
    select listing_id from public.saves where created_at > now() - interval '7 days'
    union all select listing_id from public.interests where created_at > now() - interval '7 days'
    union all select listing_id from public.bids where created_at > now() - interval '7 days'
    union all select listing_id from public.auction_bids where created_at > now() - interval '7 days') x
  join public.listings l on l.id = x.listing_id and l.status = 'active' and (l.deadline is null or l.deadline > now()) group by 1 order by 2 desc limit 8
$$;
create function public.discover(p_lang text default 'he') returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'hot', (select coalesce(jsonb_agg(f order by h.points desc), '[]') from public.hot_ids() h, lateral public.feed(p_lang => p_lang, p_id => h.id) f),
    'closing', (select coalesce(jsonb_agg(f order by s.deadline), '[]') from (select id, deadline from public.listings where status = 'active' and deadline between now() and now() + interval '7 days' order by deadline limit 8) s, lateral public.feed(p_lang => p_lang, p_id => s.id) f),
    'map', (select coalesce(jsonb_agg(x), '[]') from (select country_code, count(*) n from public.listings where status = 'active' and (deadline is null or deadline > now()) group by 1) x))
$$;
create function public.suggest(p_q text, p_lang text default 'he') returns table (kind text, value text, label text) language sql stable security invoker set search_path = '' as $$
  with q as (select replace(replace(trim(p_q), '%', ''), '_', '\_') s)
  select * from (
    (select 'category', slug, names ->> p_lang from public.categories, q where names ->> p_lang ilike '%' || s || '%' limit 4)
    union all (select 'supplier', name, name from public.companies, q where name ilike '%' || s || '%' limit 4)
    union all (select distinct 'publisher', publisher, publisher from public.listings, q where status = 'active' and publisher ilike '%' || s || '%' limit 4)
    union all (select 'listing', l.id::text, coalesce(t.title, l.title) from q, public.listings l left join public.listing_translations t on t.listing_id = l.id and t.language = p_lang and t.method = 'deepl'
      where l.status = 'active' and (l.title ilike '%' || s || '%' or t.title ilike '%' || s || '%') limit 5)) x
  where char_length(trim(p_q)) >= 2
$$;

-- ---------- Audit triggers ----------
create trigger audit_listings_ins after insert on public.listings for each row when (new.source is null) execute function private.audit();
create trigger audit_listings_upd after update on public.listings for each row when (new.company_id is not null) execute function private.audit('status', 'moderation_note');
create trigger audit_listings_del after delete on public.listings for each row when (old.source is null) execute function private.audit();
create trigger audit_companies after insert or update or delete on public.companies for each row execute function private.audit('is_verified', 'verification_requested', 'plan');
create trigger audit_users after insert or update on public.users for each row execute function private.audit('role', 'blocked');
create trigger audit_bids after insert or update on public.bids for each row execute function private.audit('status', 'amount');
create trigger audit_deals after insert or update on public.deals for each row execute function private.audit('confirmed');
create trigger audit_leads after update or delete on public.leads for each row execute function private.audit('status');
create trigger audit_contacts after update on public.contact_requests for each row execute function private.audit('handled');
create trigger audit_reports after insert on public.reports for each row execute function private.audit();
select cron.schedule('audit-retention', '55 2 * * *', $$delete from public.audit_log where created_at < now() - interval '24 months'$$);

-- ---------- Function access ----------
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.create_auction, public.place_auction_bid, public.auction_history, public.auction_contract, public.outreach_visit, public.outreach_unsubscribe,
  public.admin_find_leads, public.log_video, public.admin_overview, public.admin_report, public.hot_ids, public.discover, public.suggest from public, anon, authenticated;
grant execute on function public.auction_history, public.outreach_visit, public.outreach_unsubscribe, public.hot_ids, public.discover, public.suggest to anon, authenticated;
grant execute on function public.create_auction, public.place_auction_bid, public.auction_contract, public.admin_find_leads, public.log_video, public.admin_overview, public.admin_report to authenticated;
