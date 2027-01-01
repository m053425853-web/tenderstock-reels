-- TenderStock Reels: stage 0 schema
create type public.listing_type as enum ('stock', 'tender');
create type public.listing_status as enum ('draft', 'active', 'closed');
create type public.urgency_level as enum ('low', 'normal', 'high');
create type public.interest_status as enum ('new', 'contacted', 'closed');
create type public.notification_channel as enum ('in_app', 'email', 'telegram');

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  phone text,
  telegram_chat_id text,
  locale text not null default 'he' check (locale in ('he', 'en', 'ar')),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 200),
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  website text check (website ~* '^https?://'),
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_owner_idx on public.companies (owner_id);

create table public.categories (
  slug text primary key,
  names jsonb not null
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  type public.listing_type not null,
  status public.listing_status not null default 'draft',
  company_id uuid references public.companies (id) on delete cascade,
  category text references public.categories (slug),
  title text not null check (char_length(title) between 3 and 300),
  description text,
  language text not null,
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  location text,
  media text[] not null default '{}',
  price numeric(14, 2) check (price >= 0),
  currency char(3) check (currency ~ '^[A-Z]{3}$'),
  quantity numeric(14, 2) check (quantity > 0),
  unit text,
  urgency public.urgency_level not null default 'normal',
  deadline timestamptz,
  -- tender-only fields
  publisher text,
  source text,
  source_id text,
  source_url text check (source_url ~* '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint price_has_currency check (price is null or currency is not null),
  constraint stock_fields check (type <> 'stock' or (company_id is not null and quantity is not null)),
  constraint tender_fields check (
    type <> 'tender'
    or (publisher is not null and source is not null and source_id is not null and source_url is not null)
  ),
  unique (source, source_id)
);
create index listings_feed_idx on public.listings (created_at desc, id) where status = 'active';
create index listings_filter_idx on public.listings (type, country_code, category) where status = 'active';
create index listings_deadline_idx on public.listings (deadline) where status = 'active';
create index listings_company_idx on public.listings (company_id);

-- Machine translations (DeepL), written by the server only
create table public.listing_translations (
  listing_id uuid not null references public.listings (id) on delete cascade,
  language text not null,
  title text not null,
  description text,
  created_at timestamptz not null default now(),
  primary key (listing_id, language)
);

create table public.user_preferences (
  user_id uuid primary key default auth.uid() references public.users (id) on delete cascade,
  types public.listing_type[] not null default '{stock,tender}',
  categories text[] not null default '{}',
  countries text[] not null default '{}',
  channels public.notification_channel[] not null default '{in_app}',
  updated_at timestamptz not null default now()
);

-- "I'm interested" on a stock, "follow" on a tender
create table public.interests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  contact_name text,
  note text check (char_length(note) <= 2000),
  status public.interest_status not null default 'new',
  created_at timestamptz not null default now(),
  unique (listing_id, user_id)
);
create index interests_user_idx on public.interests (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  interest_id uuid not null references public.interests (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index messages_thread_idx on public.messages (interest_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete cascade,
  channel public.notification_channel not null default 'in_app',
  kind text not null,
  payload jsonb not null default '{}',
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Triggers
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger users_updated before update on public.users for each row execute function public.set_updated_at();
create trigger companies_updated before update on public.companies for each row execute function public.set_updated_at();
create trigger listings_updated before update on public.listings for each row execute function public.set_updated_at();
create trigger preferences_updated before update on public.user_preferences for each row execute function public.set_updated_at();

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, display_name) values (new.id, new.raw_user_meta_data ->> 'display_name');
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Privileges: start from nothing, then grant exactly what clients need.
-- Column grants keep is_verified, tender source fields and read-only data server-side.
revoke all on public.users, public.companies, public.categories, public.listings, public.listing_translations,
  public.user_preferences, public.interests, public.messages, public.notifications from anon, authenticated;

grant select on public.companies, public.categories, public.listings, public.listing_translations to anon, authenticated;
grant select on public.users, public.user_preferences, public.interests, public.messages, public.notifications to authenticated;

grant update (display_name, phone, telegram_chat_id, locale, country_code) on public.users to authenticated;
grant insert (name, country_code, website), update (name, country_code, website), delete on public.companies to authenticated;
grant insert (type, status, company_id, category, title, description, language, country_code, location, media, price, currency, quantity, unit, urgency, deadline),
  update (status, category, title, description, language, country_code, location, media, price, currency, quantity, unit, urgency, deadline),
  delete on public.listings to authenticated;
grant update (types, categories, countries, channels) on public.user_preferences to authenticated;
grant insert (listing_id, contact_name, note), update (status), delete on public.interests to authenticated;
grant insert (interest_id, body) on public.messages to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant all on public.users, public.companies, public.categories, public.listings, public.listing_translations,
  public.user_preferences, public.interests, public.messages, public.notifications to service_role;

-- Row level security
alter table public.users enable row level security;
alter table public.companies enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_translations enable row level security;
alter table public.user_preferences enable row level security;
alter table public.interests enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

create policy "own profile read" on public.users for select to authenticated using (id = (select auth.uid()));
create policy "own profile update" on public.users for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "companies are public" on public.companies for select to anon, authenticated using (true);
create policy "create own company" on public.companies for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "update own company" on public.companies for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own company" on public.companies for delete to authenticated using (owner_id = (select auth.uid()));

create policy "categories are public" on public.categories for select to anon, authenticated using (true);

create policy "active listings are public" on public.listings for select to anon, authenticated
  using (status = 'active' and (deadline is null or deadline > now()));
create policy "read own listings" on public.listings for select to authenticated
  using (company_id in (select id from public.companies where owner_id = (select auth.uid())));
create policy "create own stock" on public.listings for insert to authenticated
  with check (type = 'stock' and company_id in (select id from public.companies where owner_id = (select auth.uid())));
create policy "update own stock" on public.listings for update to authenticated
  using (type = 'stock' and company_id in (select id from public.companies where owner_id = (select auth.uid())))
  with check (type = 'stock' and company_id in (select id from public.companies where owner_id = (select auth.uid())));
create policy "delete own stock" on public.listings for delete to authenticated
  using (type = 'stock' and company_id in (select id from public.companies where owner_id = (select auth.uid())));

-- Visible exactly when the listing itself is visible
create policy "translations follow listing" on public.listing_translations for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));

create policy "own preferences read" on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "own preferences update" on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "buyer or supplier reads interest" on public.interests for select to authenticated using (
  user_id = (select auth.uid())
  or listing_id in (select l.id from public.listings l join public.companies c on c.id = l.company_id where c.owner_id = (select auth.uid()))
);
create policy "express interest" on public.interests for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'active')
);
create policy "supplier updates interest" on public.interests for update to authenticated
  using (listing_id in (select l.id from public.listings l join public.companies c on c.id = l.company_id where c.owner_id = (select auth.uid())))
  with check (listing_id in (select l.id from public.listings l join public.companies c on c.id = l.company_id where c.owner_id = (select auth.uid())));
create policy "withdraw interest" on public.interests for delete to authenticated using (user_id = (select auth.uid()));

-- The interests policy limits the subquery to the two participants
create policy "participants read messages" on public.messages for select to authenticated
  using (exists (select 1 from public.interests i where i.id = interest_id));
create policy "participants send messages" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (select 1 from public.interests i where i.id = interest_id));

create policy "own notifications read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "own notifications mark read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Storage: public reads by URL, uploads only into the user's own folder (<uid>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-media', 'listing-media', true, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']);
create policy "own media read" on storage.objects for select to authenticated
  using (bucket_id = 'listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

insert into public.categories (slug, names) values
  ('electronics', '{"he":"אלקטרוניקה","en":"Electronics","ar":"إلكترونيات"}'),
  ('textile', '{"he":"טקסטיל ואופנה","en":"Textile and fashion","ar":"منسوجات وأزياء"}'),
  ('food', '{"he":"מזון ומשקאות","en":"Food and beverage","ar":"أغذية ومشروبات"}'),
  ('construction', '{"he":"בנייה ותשתיות","en":"Construction","ar":"بناء وبنية تحتية"}'),
  ('home', '{"he":"בית וריהוט","en":"Home and furniture","ar":"منزل وأثاث"}'),
  ('industrial', '{"he":"ציוד תעשייתי","en":"Industrial equipment","ar":"معدات صناعية"}'),
  ('medical', '{"he":"ציוד רפואי","en":"Medical supplies","ar":"مستلزمات طبية"}'),
  ('services', '{"he":"שירותים","en":"Services","ar":"خدمات"}'),
  ('other', '{"he":"אחר","en":"Other","ar":"أخرى"}');
