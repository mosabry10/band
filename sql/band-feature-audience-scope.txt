create or replace function public.band_feature_controls_for_user(p_user uuid)
returns jsonb language sql stable security definer set search_path=public,auth as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key',f.key,'name',f.name,'name_en',f.name_en,'group_name',f.group_name,
    'audience',f.audience,
    'enabled',f.is_enabled and (
      public.band_user_audience_match(p_user,f.audience,null)
      or exists(select 1 from public.band_user_feature_grants g
        where g.user_id=p_user and g.feature_key=f.key
          and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now())))
      and case coalesce(f.settings->>'audience_scope','both')
        when 'owner' then not exists(select 1 from public.band_employees e where e.employee_user_id=p_user and e.status='active')
        when 'employees' then exists(select 1 from public.band_employees e where e.employee_user_id=p_user and e.status='active')
        else true end,
    'granted',exists(select 1 from public.band_user_feature_grants g
        where g.user_id=p_user and g.feature_key=f.key
          and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now())),
    'settings',case when f.is_enabled then f.settings else '{}'::jsonb end,
    'sort_order',f.sort_order)
    order by f.sort_order,f.key),'[]'::jsonb)
  from public.band_feature_controls f;
$$;
revoke all on function public.band_feature_controls_for_user(uuid) from public,anon,authenticated;
select true as band_feature_audience_scope_ready;
