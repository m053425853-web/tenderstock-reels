create or replace function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  d jsonb := '{}'; i int; c text; r jsonb := coalesce(n, o);
begin
  if tg_op = 'UPDATE' then
    for i in 0 .. tg_nargs - 1 loop
      c := tg_argv[i];
      if o -> c is distinct from n -> c then d := d || jsonb_build_object(c, jsonb_build_array(o -> c, n -> c)); end if;
    end loop;
    if d = '{}' then return null; end if;
  end if;
  d := d || jsonb_strip_nulls(jsonb_build_object('name', coalesce(r ->> 'title', r ->> 'name', r ->> 'org_name', r ->> 'display_name')));
  insert into public.audit_log (actor, action, entity, entity_id, details)
    values ((select id from public.users where id = auth.uid()), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'listing_id'), d);
  return null;
end $$;
