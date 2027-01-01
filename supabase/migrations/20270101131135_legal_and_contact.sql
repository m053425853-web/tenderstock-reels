-- Which version of the terms each person accepted at sign-up
alter table public.users add column terms_version text, add column terms_accepted_at timestamptz;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.users (id, display_name, role, locale, terms_version, terms_accepted_at) values (
    new.id, left(m ->> 'display_name', 100),
    case when m ->> 'role' = 'supplier' then 'supplier' else 'buyer' end::public.user_role,
    case when m ->> 'locale' in ('he', 'en', 'ar') then m ->> 'locale' else 'he' end,
    left(m ->> 'terms', 20), case when m ? 'terms' then now() end);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

-- Contact form, also used for privacy requests
create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  topic text not null check (topic in ('general', 'privacy', 'content', 'access')),
  body text not null check (char_length(body) between 5 and 4000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.contact_requests enable row level security;
revoke all on public.contact_requests from anon, authenticated;
grant insert (name, email, topic, body) on public.contact_requests to anon, authenticated;
grant select, update (handled) on public.contact_requests to authenticated;
create policy "anyone can write" on public.contact_requests for insert to anon, authenticated with check (user_id is not distinct from (select auth.uid()));
create policy "admin reads requests" on public.contact_requests for select to authenticated using ((select public.is_admin()));
create policy "admin handles requests" on public.contact_requests for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function private.on_contact() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.contact_requests where created_at > now() - interval '1 hour' and lower(email) = lower(new.email)) >= 3
    or (select count(*) from public.contact_requests where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many requests';
  end if;
  insert into public.notifications (user_id, kind, payload) select id, 'contact', jsonb_build_object('name', new.name) from public.users where role = 'admin';
  return new;
end $$;
create trigger contact_received before insert on public.contact_requests for each row execute function private.on_contact();
revoke execute on function private.on_contact() from public, anon, authenticated;

-- Lets a person erase their own account. Admins must hand over the role first.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then raise exception 'not allowed'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
