-- Newer Supabase projects no longer grant table privileges to the API roles
-- automatically. Grant exactly what the app uses; RLS still restricts rows.
grant usage on schema public to authenticated, service_role;

grant select, insert, update on public.businesses to authenticated;
grant select, update         on public.leads      to authenticated;
grant select                 on public.messages   to authenticated;
grant select                 on public.follow_ups to authenticated;

grant select, insert, update, delete
  on public.businesses, public.leads, public.messages, public.follow_ups
  to service_role;
