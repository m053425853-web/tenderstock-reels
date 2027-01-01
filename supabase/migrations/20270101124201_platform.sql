create extension if not exists pg_net;
create extension if not exists pg_cron;
create extension if not exists pg_trgm with schema extensions;
create schema if not exists private;

-- ---------- Tables ----------
alter table public.users
  add column role public.user_role not null default 'buyer',
  add column blocked boolean not null default false,
  add column link_code text not null default replace(gen_random_uuid()::text, '-', '');

alter table public.companies
  add column kind public.company_kind not null default 'company',
  add column city text,
  add column categories text[] not null default '{}',
  add column countries text[] not null default '{}',
  add column capabilities text check (char_length(capabilities) <= 2000),
  add column certifications text[] not null default '{}',
  add column logo_url text check (logo_url ~* '^https://'),
  add column plan public.company_plan not null default 'free',
  add column verification_requested boolean not null default false;

-- Extra facts for companies of kind 'institution'
create table public.institutions (
  company_id uuid primary key references public.companies (id) on delete cascade,
  stream text,
  kashrut text,
  headcount int check (headcount > 0)
);

alter table public.user_preferences
  add column price_min numeric(14, 2) check (price_min >= 0),
  add column price_max numeric(14, 2) check (price_max >= 0),
  add column currency char(3) not null default 'ILS';
alter table public.user_preferences alter column types set default '{stock,tender,group}';

alter table public.listings
  add column city text,
  add column import_targets text[] not null default '{}',
  add column urgency_reason text check (char_length(urgency_reason) <= 300),
  add column cpv text,
  add column moderation_note text,
  add column matched_at timestamptz,
  drop constraint tender_fields,
  add constraint tender_fields check (
    type <> 'tender' or company_id is not null
    or (publisher is not null and source is not null and source_id is not null and source_url is not null)
  ),
  add constraint group_fields check (type::text <> 'group' or company_id is not null),
  add constraint media_limit check (cardinality(media) <= 6);
create index listings_title_trgm on public.listings using gin (title extensions.gin_trgm_ops);

create table public.group_tenders (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  target_quantity numeric(14, 2) not null check (target_quantity > 0),
  current_quantity numeric(14, 2) not null default 0,
  participants_count int not null default 0,
  reference_unit_price numeric(14, 2) check (reference_unit_price > 0),
  join_deadline timestamptz not null,
  bidding_open boolean not null default false,
  stream text,
  kashrut text
);

create table public.group_tender_participants (
  listing_id uuid not null references public.group_tenders (listing_id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  quantity numeric(14, 2) not null check (quantity > 0),
  created_at timestamptz not null default now(),
  primary key (listing_id, company_id)
);
create index participants_company_idx on public.group_tender_participants (company_id);

create table public.bids (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  delivery_days int check (delivery_days between 0 and 1000),
  note text check (char_length(note) <= 2000),
  status public.bid_status not null default 'submitted',
  created_at timestamptz not null default now(),
  unique (listing_id, company_id)
);
create index bids_company_idx on public.bids (company_id);

create table public.saves (
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index saves_listing_idx on public.saves (listing_id);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings (id) on delete set null,
  seller_company_id uuid references public.companies (id) on delete set null,
  buyer_company_id uuid references public.companies (id) on delete set null,
  category text references public.categories (slug),
  quantity numeric(14, 2),
  total numeric(14, 2) not null check (total > 0),
  reference_total numeric(14, 2) check (reference_total > 0),
  currency char(3) not null,
  confirmed boolean not null default false,
  created_at timestamptz not null default now()
);
create index deals_seller_idx on public.deals (seller_company_id);
create index deals_buyer_idx on public.deals (buyer_company_id);
create index deals_listing_idx on public.deals (listing_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 1000),
  created_at timestamptz not null default now(),
  unique (listing_id, user_id)
);

create table public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://'),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_user_idx on public.push_subscriptions (user_id);

create table public.fx_rates (currency char(3) primary key, per_eur numeric not null check (per_eur > 0), updated_at timestamptz not null default now());
insert into public.fx_rates (currency, per_eur) values ('EUR', 1);

create table public.agent_runs (
  id bigint generated always as identity primary key,
  agent text not null,
  ok boolean,
  stats jsonb not null default '{}',
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Values the browser may read (push public key, Telegram bot name)
create table public.app_config (key text primary key, value text not null);

-- Server-only values. The private schema is not exposed by the API.
create table private.config (key text primary key, value text not null);
insert into private.config values ('agent_key', encode(extensions.gen_random_bytes(32), 'hex'));
revoke all on schema private from public, anon, authenticated;

create unique index notifications_neighbor_once on public.notifications (user_id, listing_id) where kind = 'neighbor';
create index notifications_unsent_idx on public.notifications (created_at) where sent_at is null;

-- ---------- Helpers ----------
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users where id = auth.uid() and role = 'admin' and not blocked) $$;

create function public.is_blocked() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select blocked from public.users where id = auth.uid()), true) $$;

create function public.my_company_ids() returns setof uuid language sql stable security definer set search_path = '' as
$$ select id from public.companies where owner_id = auth.uid() $$;

create function public.is_involved(p_listing uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.saves where listing_id = p_listing and user_id = auth.uid())
      or exists (select 1 from public.interests where listing_id = p_listing and user_id = auth.uid())
      or exists (select 1 from public.bids b join public.companies c on c.id = b.company_id where b.listing_id = p_listing and c.owner_id = auth.uid())
      or exists (select 1 from public.group_tender_participants p join public.companies c on c.id = p.company_id where p.listing_id = p_listing and c.owner_id = auth.uid())
$$;

create function private.notify(p_user uuid, p_kind text, p_listing uuid, p_payload jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, listing_id, payload) values (p_user, p_kind, p_listing, p_payload)
  on conflict do nothing
$$;

-- Users whose saved preferences fit a listing
create function private.matching_users(l public.listings) returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.user_id from public.user_preferences p
  join public.users u on u.id = p.user_id and not u.blocked
  left join public.fx_rates fl on fl.currency = l.currency
  left join public.fx_rates fp on fp.currency = p.currency
  where l.type = any (p.types)
    and l.category = any (p.categories)
    and (p.countries = '{}' or l.country_code = any (p.countries) or p.countries && l.import_targets)
    and (l.price is null or fl.per_eur is null or fp.per_eur is null
      or l.price / fl.per_eur * fp.per_eur between coalesce(p.price_min, 0) and coalesce(p.price_max, 'infinity'))
    and not exists (select 1 from public.companies c where c.id = l.company_id and c.owner_id = p.user_id)
$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.users (id, display_name, role, locale) values (
    new.id, left(m ->> 'display_name', 100),
    case when m ->> 'role' = 'supplier' then 'supplier' else 'buyer' end::public.user_role,
    case when m ->> 'locale' in ('he', 'en', 'ar') then m ->> 'locale' else 'he' end);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

-- ---------- Moderation agent: clean listings go live, doubtful ones wait for an admin ----------
create function private.moderate() returns trigger language plpgsql security definer set search_path = '' as $$
declare txt text := lower(concat_ws(' ', new.title, new.description, new.urgency_reason));
begin
  if auth.uid() is null or public.is_admin() or current_setting('app.internal', true) = '1' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'awarded' then raise exception 'awarded listings cannot change'; end if;
  if new.status not in ('draft', 'active', 'closed') and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'status not allowed';
  end if;
  if new.status = 'active' then
    new.moderation_note := case
      when tg_op = 'UPDATE' and old.status in ('rejected', 'pending') then coalesce(old.moderation_note, 'review')
      when txt ~ '(https?://|www\.|@[a-z0-9]+\.|\+?\d[\d\- ]{8,}\d)' then 'contact details in text'
      when txt ~ '(viagra|casino|crypto|weapon|cocaine|קזינו|קריפטו|נשק|סמים|הימורים|كازينو|مخدرات|أسلحة)' then 'restricted words'
      when new.type = 'stock' and cardinality(new.media) = 0 then 'no photo'
      else null end;
    if new.moderation_note is not null then new.status := 'pending'; end if;
  end if;
  return new;
end $$;
create trigger listings_moderate before insert or update on public.listings for each row execute function private.moderate();

-- Matching agent, instant part: stock lots and group tenders
create function private.on_listing_live() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and new.source is null and new.matched_at is null then
    insert into public.notifications (user_id, kind, listing_id, payload)
      select u, 'match', new.id, jsonb_build_object('title', new.title) from private.matching_users(new) u;
    update public.listings set matched_at = now() where id = new.id;
  end if;
  return null;
end $$;
create trigger listings_live after insert or update of status on public.listings for each row execute function private.on_listing_live();

create function private.on_report() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports where listing_id = new.listing_id) >= 3 then
    perform set_config('app.internal', '1', true);
    update public.listings set status = 'pending', moderation_note = 'reported' where id = new.listing_id and status = 'active';
    perform set_config('app.internal', '', true);
  end if;
  return null;
end $$;
create trigger reports_threshold after insert on public.reports for each row execute function private.on_report();

-- ---------- Interests and chat ----------
create function private.before_interest() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.contact_name := coalesce((select name from public.companies where owner_id = new.user_id order by created_at limit 1),
    (select display_name from public.users where id = new.user_id));
  return new;
end $$;
create trigger interests_name before insert on public.interests for each row execute function private.before_interest();

create function private.after_interest() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select c.owner_id, l.title into r from public.listings l join public.companies c on c.id = l.company_id where l.id = new.listing_id;
  if r.owner_id is not null then
    perform private.notify(r.owner_id, 'interest', new.listing_id, jsonb_build_object('title', r.title, 'name', new.contact_name, 'thread', new.id));
  end if;
  return null;
end $$;
create trigger interests_notify after insert on public.interests for each row execute function private.after_interest();

create function private.after_message() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select i.user_id buyer, c.owner_id seller, l.title, i.listing_id into r from public.interests i
    join public.listings l on l.id = i.listing_id left join public.companies c on c.id = l.company_id where i.id = new.interest_id;
  perform private.notify(case when new.sender_id = r.buyer then r.seller else r.buyer end, 'message', r.listing_id,
    jsonb_build_object('title', r.title, 'text', left(new.body, 140), 'thread', new.interest_id));
  return null;
end $$;
create trigger messages_notify after insert on public.messages for each row execute function private.after_message();

-- ---------- Group buying ----------
create function private.open_bidding(p_listing uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.listings;
begin
  update public.group_tenders set bidding_open = true where listing_id = p_listing and not bidding_open;
  if not found then return; end if;
  perform set_config('app.internal', '1', true);
  update public.listings set deadline = (select join_deadline from public.group_tenders where listing_id = p_listing) + interval '7 days' where id = p_listing returning * into l;
  perform set_config('app.internal', '', true);
  insert into public.notifications (user_id, kind, listing_id, payload)
    select distinct c.owner_id, 'group_bidding', p_listing, jsonb_build_object('title', l.title)
    from public.companies c where c.kind = 'supplier' and l.category = any (c.categories) and c.id <> l.company_id;
  insert into public.notifications (user_id, kind, listing_id, payload)
    select distinct c.owner_id, 'group_open', p_listing, jsonb_build_object('title', l.title)
    from public.group_tender_participants p join public.companies c on c.id = p.company_id where p.listing_id = p_listing;
end $$;

create function private.on_participant() returns trigger language plpgsql security definer set search_path = '' as $$
declare lid uuid := coalesce(new.listing_id, old.listing_id); g public.group_tenders;
begin
  update public.group_tenders set
    current_quantity = (select coalesce(sum(quantity), 0) from public.group_tender_participants where listing_id = lid),
    participants_count = (select count(*) from public.group_tender_participants where listing_id = lid)
  where listing_id = lid returning * into g;
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, kind, listing_id, payload)
      select distinct c.owner_id, 'neighbor', lid, jsonb_build_object('title', l.title, 'city', me.city)
      from public.companies me join public.listings l on l.id = lid and l.status = 'active'
      join public.companies c on lower(c.city) = lower(me.city) and c.kind = 'institution' and c.id <> me.id
      where me.id = new.company_id and not exists (select 1 from public.group_tender_participants p where p.listing_id = lid and p.company_id = c.id)
      on conflict do nothing;
  end if;
  if g.current_quantity >= g.target_quantity then perform private.open_bidding(lid); end if;
  return null;
end $$;
create trigger participants_changed after insert or update or delete on public.group_tender_participants for each row execute function private.on_participant();

create function public.join_group(p_listing uuid, p_company uuid, p_quantity numeric) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.is_blocked() or p_company not in (select public.my_company_ids()) then raise exception 'not allowed'; end if;
  perform 1 from public.group_tenders g join public.listings l on l.id = g.listing_id
    where g.listing_id = p_listing and l.status = 'active' and g.join_deadline > now() for update of g;
  if not found then raise exception 'joining is closed'; end if;
  insert into public.group_tender_participants (listing_id, company_id, quantity) values (p_listing, p_company, p_quantity)
    on conflict (listing_id, company_id) do update set quantity = excluded.quantity;
end $$;

create function public.create_group_tender(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare cid uuid := (p ->> 'company_id')::uuid; lid uuid; jd timestamptz := (p ->> 'join_deadline')::timestamptz;
begin
  if public.is_blocked() or cid not in (select public.my_company_ids()) then raise exception 'not allowed'; end if;
  if jd <= now() then raise exception 'deadline must be in the future'; end if;
  insert into public.listings (type, status, company_id, category, title, description, language, country_code, city, location, currency, quantity, unit, deadline, media)
  values ('group', 'active', cid, p ->> 'category', p ->> 'title', p ->> 'description', p ->> 'language', p ->> 'country_code', p ->> 'city', p ->> 'city',
    p ->> 'currency', (p ->> 'target_quantity')::numeric, p ->> 'unit', jd, array(select jsonb_array_elements_text(coalesce(p -> 'media', '[]'))))
  returning id into lid;
  insert into public.group_tenders (listing_id, target_quantity, reference_unit_price, join_deadline, stream, kashrut)
  values (lid, (p ->> 'target_quantity')::numeric, (p ->> 'reference_unit_price')::numeric, jd, nullif(p ->> 'stream', ''), nullif(p ->> 'kashrut', ''));
  insert into public.group_tender_participants (listing_id, company_id, quantity) values (lid, cid, (p ->> 'own_quantity')::numeric);
  return lid;
end $$;

-- How many institutions from the caller's city already joined
create function public.city_joined(p_listing uuid) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.group_tender_participants p join public.companies c on c.id = p.company_id
  where p.listing_id = p_listing and lower(c.city) in (select lower(city) from public.companies where owner_id = auth.uid())
$$;

-- ---------- Bids and deals ----------
create function public.place_bid(p_listing uuid, p_company uuid, p_amount numeric, p_currency text, p_days int, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.listings;
begin
  if public.is_blocked() or p_company not in (select public.my_company_ids()) then raise exception 'not allowed'; end if;
  select * into l from public.listings where id = p_listing and status = 'active' and type <> 'stock' and company_id is not null and (deadline is null or deadline > now());
  if not found or l.company_id in (select public.my_company_ids()) then raise exception 'bidding is closed'; end if;
  if l.type = 'group' and not exists (select 1 from public.group_tenders where listing_id = p_listing and bidding_open) then raise exception 'bidding is not open yet'; end if;
  insert into public.bids (listing_id, company_id, amount, currency, delivery_days, note) values (p_listing, p_company, p_amount, p_currency, p_days, p_note)
    on conflict (listing_id, company_id) do update set amount = excluded.amount, currency = excluded.currency, delivery_days = excluded.delivery_days, note = excluded.note;
  insert into public.interests (listing_id, user_id) values (p_listing, auth.uid()) on conflict do nothing;
end $$;

create function public.award_bid(p_bid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare b public.bids; l public.listings; g public.group_tenders;
begin
  select * into b from public.bids where id = p_bid;
  select * into l from public.listings where id = b.listing_id for update;
  if l.company_id is null or l.company_id not in (select public.my_company_ids()) then raise exception 'not allowed'; end if;
  if l.status = 'awarded' or (l.status = 'active' and (l.deadline is null or l.deadline > now())) then raise exception 'close the tender first'; end if;
  update public.bids set status = case when id = p_bid then 'accepted' else 'rejected' end::public.bid_status where listing_id = l.id;
  perform set_config('app.internal', '1', true);
  update public.listings set status = 'awarded' where id = l.id;
  perform set_config('app.internal', '', true);
  if l.type = 'group' then
    select * into g from public.group_tenders where listing_id = l.id;
    insert into public.deals (listing_id, seller_company_id, buyer_company_id, category, quantity, total, reference_total, currency, confirmed)
      select l.id, b.company_id, p.company_id, l.category, p.quantity, greatest(round(b.amount * p.quantity / g.current_quantity, 2), 0.01),
        case when b.currency = l.currency then g.reference_unit_price * p.quantity end, b.currency, true
      from public.group_tender_participants p where p.listing_id = l.id;
  else
    insert into public.deals (listing_id, seller_company_id, buyer_company_id, category, quantity, total, reference_total, currency, confirmed)
      values (l.id, b.company_id, l.company_id, l.category, l.quantity, b.amount, case when b.currency = l.currency then nullif(l.price, 0) end, b.currency, true);
  end if;
  insert into public.notifications (user_id, kind, listing_id, payload)
    select c.owner_id, case when x.id = p_bid then 'bid_won' else 'bid_lost' end, l.id, jsonb_build_object('title', l.title)
    from public.bids x join public.companies c on c.id = x.company_id where x.listing_id = l.id;
end $$;

-- A supplier records a stock sale from a chat; the buyer confirms it before it counts.
create function public.record_deal(p_interest uuid, p_quantity numeric, p_total numeric, p_currency text) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select i.user_id, l.id lid, l.title, l.category, l.company_id,
    (select id from public.companies where owner_id = i.user_id order by created_at limit 1) buyer into r
  from public.interests i join public.listings l on l.id = i.listing_id where i.id = p_interest and l.type = 'stock';
  if r.company_id is null or r.company_id not in (select public.my_company_ids()) then raise exception 'not allowed'; end if;
  if r.buyer is null then raise exception 'buyer has no company'; end if;
  insert into public.deals (listing_id, seller_company_id, buyer_company_id, category, quantity, total, currency) values (r.lid, r.company_id, r.buyer, r.category, p_quantity, p_total, p_currency);
  update public.interests set status = 'closed' where id = p_interest;
  perform private.notify(r.user_id, 'deal', r.lid, jsonb_build_object('title', r.title));
end $$;

create function public.confirm_deal(p_deal uuid, p_reference_total numeric) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.deals set confirmed = true, reference_total = p_reference_total
    where id = p_deal and not confirmed and buyer_company_id in (select public.my_company_ids());
  if not found then raise exception 'not allowed'; end if;
end $$;

create function public.company_deals(p_company uuid) returns int language sql stable security definer set search_path = '' as
$$ select count(*)::int from public.deals where confirmed and p_company in (seller_company_id, buyer_company_id) $$;

-- Averages need at least 3 deals, so no single deal is exposed.
create function public.market_stats() returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (select * from public.listings where status = 'active' and (deadline is null or deadline > now()))
  select jsonb_build_object(
    'by_category', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (select category, count(*) n from a where category is not null group by 1) x),
    'by_country', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (select country_code, count(*) n from a group by 1 order by 2 desc limit 12) x),
    'closing_soon', (select count(*) from a where deadline < now() + interval '7 days'),
    'total', (select count(*) from a),
    'deals', (select coalesce(jsonb_agg(x), '[]') from (select category, currency, count(*) n, round(avg(total / nullif(quantity, 0)), 2) avg_unit,
        round(avg(1 - total / reference_total) * 100) saving_pct from public.deals where confirmed group by 1, 2 having count(*) >= 3) x))
$$;

-- ---------- Feed ----------
create function public.feed(
  p_lang text default 'he', p_types text[] default null, p_country text default null, p_category text default null,
  p_urgent boolean default false, p_min numeric default null, p_max numeric default null, p_currency text default 'ILS',
  p_q text default null, p_city text default null, p_stream text default null, p_kashrut text default null,
  p_id uuid default null, p_limit int default 10, p_offset int default 0
) returns setof jsonb language sql stable security invoker set search_path = '' as $$
  with me as (select * from public.user_preferences where user_id = auth.uid()),
  base as (
    select l.*, t.title t_title, t.description t_description, g.target_quantity, g.current_quantity, g.participants_count, g.join_deadline, g.bidding_open,
      g.stream, g.kashrut, g.reference_unit_price, c.name company_name, c.is_verified, c.logo_url,
      coalesce((select (case when l.category = any (me.categories) then 4 else 0 end) + (case when l.country_code = any (me.countries) then 2 else 0 end)
        + (case when l.type = any (me.types) then 1 else 0 end) from me), 0)
        + (case when l.language = p_lang then 1 else 0 end) + (case when l.urgency = 'high' then 1 else 0 end) score
    from public.listings l
    left join public.listing_translations t on t.listing_id = l.id and t.language = p_lang and l.language <> p_lang
    left join public.group_tenders g on g.listing_id = l.id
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
      and (p_q is null or concat_ws(' ', l.title, l.description, l.publisher, t.title, c.name) ilike '%' || replace(replace(p_q, '%', ''), '_', '\_') || '%')
      and (p_city is null or l.city ilike p_city) and (p_stream is null or g.stream = p_stream) and (p_kashrut is null or g.kashrut = p_kashrut)
    end
  ), ranked as (select *, row_number() over (partition by type, country_code, category order by created_at desc, id) rn from base)
  select to_jsonb(r) - 'rn' - 'moderation_note' - 'matched_at' - 'cpv' from ranked r
  order by score desc, rn, (type = 'tender'), created_at desc, id limit least(p_limit, 50) offset p_offset
$$;

-- ---------- Agents ----------
create function private.call_agent(p_job text) returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://wwpvfqnagfcoyggnobjz.supabase.co/functions/v1/agents',
    body := jsonb_build_object('job', p_job),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-agent-key', (select value from private.config where key = 'agent_key')),
    timeout_milliseconds := 140000)
$$;

-- Hourly housekeeping: close what is due, open group bidding, send reminders
create function private.run_lifecycle() returns void language plpgsql security definer set search_path = '' as $$
declare r record; closed int; opened int := 0; reminded int;
begin
  for r in select g.listing_id from public.group_tenders g join public.listings l on l.id = g.listing_id
    where l.status = 'active' and not g.bidding_open and g.join_deadline <= now() loop
    perform private.open_bidding(r.listing_id); opened := opened + 1;
  end loop;
  with c as (update public.listings set status = 'closed' where status = 'active' and deadline <= now() returning id, company_id, title, type),
  n as (insert into public.notifications (user_id, kind, listing_id, payload)
    select co.owner_id, 'closed', c.id, jsonb_build_object('title', c.title) from c join public.companies co on co.id = c.company_id)
  select count(*) into closed from c;
  with s as (update public.saves s set reminded_at = now() from public.listings l
    where l.id = s.listing_id and s.reminded_at is null and l.status = 'active' and l.deadline between now() and now() + interval '48 hours' returning s.user_id, l.id, l.title),
  n as (insert into public.notifications (user_id, kind, listing_id, payload) select user_id, 'deadline', id, jsonb_build_object('title', title) from s)
  select count(*) into reminded from s;
  insert into public.agent_runs (agent, ok, stats, finished_at) values ('lifecycle', true, jsonb_build_object('closed', closed, 'bidding_opened', opened, 'reminders', reminded), now());
end $$;

-- Daily digest: one notification per user for all new matching tenders
create function private.run_matching() returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with new_l as (select l from public.listings l where l.source is not null and l.matched_at is null and l.status = 'active'),
  m as (select u user_id, count(*) cnt, (array_agg((l).id))[1] lid, (array_agg((l).title))[1] title from new_l, lateral private.matching_users(l) u group by 1),
  i as (insert into public.notifications (user_id, kind, listing_id, payload) select user_id, 'digest', lid, jsonb_build_object('count', cnt, 'title', title) from m)
  select count(*) into n from m;
  update public.listings set matched_at = now() where source is not null and matched_at is null;
  insert into public.agent_runs (agent, ok, stats, finished_at) values ('matching', true, jsonb_build_object('users', n), now());
end $$;

create function public.set_role(p_role text) returns void language sql security definer set search_path = '' as $$
  update public.users set role = p_role::public.user_role where id = auth.uid() and role <> 'admin' and p_role in ('supplier', 'buyer')
$$;

-- ---------- Admin ----------
create function private.require_admin() returns void language plpgsql security definer set search_path = '' as
$$ begin if not public.is_admin() then raise exception 'admin only'; end if; end $$;

create function public.admin_moderate(p_listing uuid, p_approve boolean, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform private.require_admin();
  update public.listings set status = case when p_approve then 'active' else 'rejected' end::public.listing_status, moderation_note = p_note where id = p_listing;
  delete from public.reports where listing_id = p_listing;
  select c.owner_id, l.title into r from public.listings l join public.companies c on c.id = l.company_id where l.id = p_listing;
  if r.owner_id is not null then perform private.notify(r.owner_id, case when p_approve then 'approved' else 'rejected' end, p_listing, jsonb_build_object('title', r.title, 'text', p_note)); end if;
end $$;
create function public.admin_verify(p_company uuid, p_verified boolean) returns void language plpgsql security definer set search_path = '' as
$$ begin perform private.require_admin(); update public.companies set is_verified = p_verified, verification_requested = false where id = p_company; end $$;
create function public.admin_block(p_user uuid, p_blocked boolean) returns void language plpgsql security definer set search_path = '' as
$$ begin perform private.require_admin(); update public.users set blocked = p_blocked where id = p_user and role <> 'admin'; end $$;
create function public.admin_run(p_job text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_job = 'matching' then perform private.run_matching();
  elsif p_job = 'lifecycle' then perform private.run_lifecycle();
  elsif p_job in ('collect', 'translate', 'notify') then perform private.call_agent(p_job);
  else raise exception 'unknown job'; end if;
end $$;
create function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('users', (select count(*) from public.users), 'companies', (select count(*) from public.companies),
    'active', (select count(*) from public.listings where status = 'active'), 'pending', (select count(*) from public.listings where status = 'pending'),
    'interests', (select count(*) from public.interests), 'bids', (select count(*) from public.bids), 'deals', (select count(*) from public.deals where confirmed));
end $$;

-- ---------- Privileges ----------
revoke all on all tables in schema public from anon, authenticated;
grant select on public.companies, public.institutions, public.categories, public.listings, public.listing_translations, public.group_tenders, public.fx_rates, public.app_config to anon, authenticated;
grant select on public.user_preferences to anon;
grant select on public.users, public.user_preferences, public.interests, public.messages, public.notifications, public.group_tender_participants, public.bids, public.saves,
  public.deals, public.reports, public.push_subscriptions, public.agent_runs to authenticated;
grant update (display_name, phone, locale, country_code) on public.users to authenticated;
grant insert (name, country_code, website, kind, city, categories, countries, capabilities, certifications, logo_url, verification_requested),
  update (name, country_code, website, kind, city, categories, countries, capabilities, certifications, logo_url, verification_requested), delete on public.companies to authenticated;
grant insert, update on public.institutions to authenticated;
grant insert (type, status, company_id, category, title, description, language, country_code, location, city, media, price, currency, quantity, unit, urgency, urgency_reason, import_targets, deadline),
  update (status, category, title, description, language, country_code, location, city, media, price, currency, quantity, unit, urgency, urgency_reason, import_targets, deadline), delete on public.listings to authenticated;
grant update (types, categories, countries, channels, price_min, price_max, currency) on public.user_preferences to authenticated;
grant insert (listing_id, note), update (status), delete on public.interests to authenticated;
grant insert (interest_id, body) on public.messages to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (listing_id), delete on public.saves to authenticated;
grant insert (listing_id, reason) on public.reports to authenticated;
grant insert (endpoint, p256dh, auth), delete on public.push_subscriptions to authenticated;
grant delete on public.group_tender_participants to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_blocked(), public.my_company_ids(), public.is_involved(uuid), public.feed, public.company_deals(uuid), public.market_stats(), public.city_joined(uuid) to anon, authenticated;
grant execute on function public.join_group, public.create_group_tender, public.place_bid, public.award_bid, public.record_deal, public.confirm_deal, public.set_role,
  public.admin_moderate, public.admin_verify, public.admin_block, public.admin_run, public.admin_stats to authenticated;

-- ---------- Row level security ----------
alter table public.institutions enable row level security;
alter table public.group_tenders enable row level security;
alter table public.group_tender_participants enable row level security;
alter table public.bids enable row level security;
alter table public.saves enable row level security;
alter table public.deals enable row level security;
alter table public.reports enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.fx_rates enable row level security;
alter table public.agent_runs enable row level security;
alter table public.app_config enable row level security;
alter table private.config enable row level security;

drop policy "create own stock" on public.listings;
drop policy "update own stock" on public.listings;
drop policy "delete own stock" on public.listings;
drop policy "read own listings" on public.listings;
create policy "read own, involved or admin" on public.listings for select to authenticated
  using (company_id in (select public.my_company_ids()) or public.is_involved(id) or (select public.is_admin()));
create policy "create own listing" on public.listings for insert to authenticated
  with check (type in ('stock', 'tender') and company_id in (select public.my_company_ids()) and not (select public.is_blocked()));
create policy "update own listing" on public.listings for update to authenticated
  using (company_id in (select public.my_company_ids()) and not (select public.is_blocked())) with check (company_id in (select public.my_company_ids()));
create policy "delete own listing" on public.listings for delete to authenticated
  using (company_id in (select public.my_company_ids()) and status <> 'awarded');

create policy "admin reads profiles" on public.users for select to authenticated using ((select public.is_admin()));
create policy "institutions are public" on public.institutions for select to anon, authenticated using (true);
create policy "own institution insert" on public.institutions for insert to authenticated with check (company_id in (select public.my_company_ids()));
create policy "own institution update" on public.institutions for update to authenticated
  using (company_id in (select public.my_company_ids())) with check (company_id in (select public.my_company_ids()));
create policy "group follows listing" on public.group_tenders for select to anon, authenticated using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "own participation" on public.group_tender_participants for select to authenticated
  using (company_id in (select public.my_company_ids()) or listing_id in (select id from public.listings where company_id in (select public.my_company_ids())) or (select public.is_admin()));
create policy "leave before bidding" on public.group_tender_participants for delete to authenticated
  using (company_id in (select public.my_company_ids()) and exists (select 1 from public.group_tenders g where g.listing_id = group_tender_participants.listing_id and not g.bidding_open));
-- Sealed bids: the publisher sees them only after the deadline or once the tender is closed
create policy "bidder or publisher after close" on public.bids for select to authenticated using (
  company_id in (select public.my_company_ids())
  or exists (select 1 from public.listings l where l.id = listing_id and l.company_id in (select public.my_company_ids()) and (l.status in ('closed', 'awarded') or l.deadline <= now())));
create policy "own saves" on public.saves for select to authenticated using (user_id = (select auth.uid()));
create policy "save" on public.saves for insert to authenticated with check (user_id = (select auth.uid()));
create policy "unsave" on public.saves for delete to authenticated using (user_id = (select auth.uid()));
create policy "deal parties" on public.deals for select to authenticated
  using (seller_company_id in (select public.my_company_ids()) or buyer_company_id in (select public.my_company_ids()) or (select public.is_admin()));
create policy "own or admin reports" on public.reports for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "report" on public.reports for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own push read" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "own push add" on public.push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own push delete" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
create policy "rates are public" on public.fx_rates for select to anon, authenticated using (true);
create policy "config is public" on public.app_config for select to anon, authenticated using (true);
create policy "admin reads runs" on public.agent_runs for select to authenticated using ((select public.is_admin()));

drop policy "express interest" on public.interests;
create policy "express interest" on public.interests for insert to authenticated with check (
  user_id = (select auth.uid()) and not (select public.is_blocked())
  and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'active' and l.company_id is not null and l.company_id not in (select public.my_company_ids())));

alter publication supabase_realtime add table public.messages, public.notifications, public.group_tenders;

-- ---------- Schedules (UTC) ----------
select cron.schedule('collect', '10 */6 * * *', $$select private.call_agent('collect')$$);
select cron.schedule('translate', '25 * * * *', $$select private.call_agent('translate')$$);
select cron.schedule('lifecycle', '5 * * * *', $$select private.run_lifecycle()$$);
select cron.schedule('matching', '0 5 * * *', $$select private.run_matching()$$);
select cron.schedule('notify', '*/5 * * * *', $$select private.call_agent('notify')$$);
select cron.schedule('cleanup', '40 2 * * *', $$delete from public.agent_runs where started_at < now() - interval '30 days'$$);

insert into public.categories (slug, names) values
  ('it', '{"he":"מחשוב ותקשורת","en":"IT and telecom","ar":"تقنية واتصالات"}'),
  ('energy', '{"he":"אנרגיה ודלק","en":"Energy and fuel","ar":"طاقة ووقود"}'),
  ('transport', '{"he":"תחבורה ורכב","en":"Transport and vehicles","ar":"نقل ومركبات"}'),
  ('education', '{"he":"חינוך והדרכה","en":"Education and training","ar":"تعليم وتدريب"}'),
  ('environment', '{"he":"סביבה וניקיון","en":"Environment and cleaning","ar":"بيئة ونظافة"}');
