-- Erasing an account also erases its contact requests; the rest are kept for 12 months
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.contact_requests where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;
select cron.schedule('contact-retention', '50 2 * * *', $$delete from public.contact_requests where created_at < now() - interval '12 months'$$);
