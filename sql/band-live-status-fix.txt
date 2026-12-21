-- Band live maintenance + announcements status. Run once after band-admin-suite.sql.
begin;
create or replace function public.get_band_live_status()
returns table (maintenance jsonb, announcements jsonb)
language sql stable security definer set search_path=public,auth as $$
  select
    (select jsonb_build_object(
      'enabled', public.band_maintenance_active() and not public.band_is_admin(auth.uid()),
      'message', maintenance_message,
      'message_en', maintenance_message_en,
      'starts_at', maintenance_starts_at,
      'ends_at', maintenance_ends_at)
     from public.band_settings where id=true),
    coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at desc)
      from (select id,title,body,title_en,body_en,starts_at,ends_at from public.band_announcements
        where is_active and starts_at<=now() and (ends_at is null or ends_at>now())
        order by starts_at desc limit 5) x),'[]'::jsonb)
  where auth.uid() is not null;
$$;
revoke all on function public.get_band_live_status() from public, anon, authenticated;
grant execute on function public.get_band_live_status() to authenticated;
commit;
notify pgrst, 'reload schema';
select has_function_privilege('authenticated','public.get_band_live_status()','execute') as band_live_status_ready,
  (select maintenance_enabled from public.band_settings where id=true) as maintenance_enabled,
  (select maintenance_starts_at from public.band_settings where id=true) as maintenance_starts_at,
  (select maintenance_ends_at from public.band_settings where id=true) as maintenance_ends_at,
  (select count(*) from public.band_announcements where is_active and starts_at<=now() and (ends_at is null or ends_at>now())) as live_announcements;
