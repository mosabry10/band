-- Band EXPERIMENT trial ONLY (project xiftdvnqpasdclnvnkmh). NEVER production.
-- Registered devices: list and revoke the caller's own auth sessions.

create or replace function public.band_device_label(p_user_agent text)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'label', case
      when coalesce(p_user_agent,'') ~* 'iphone' then 'آيفون'
      when coalesce(p_user_agent,'') ~* 'ipad' then 'آيباد'
      when coalesce(p_user_agent,'') ~* 'android' then 'هاتف أندرويد'
      when coalesce(p_user_agent,'') ~* 'windows' then 'حاسوب ويندوز'
      when coalesce(p_user_agent,'') ~* 'macintosh|mac os' then 'حاسوب ماك'
      when coalesce(p_user_agent,'') ~* 'linux' then 'حاسوب لينكس'
      else 'جهاز مسجل' end,
    'browser', case
      when coalesce(p_user_agent,'') ~* 'edg/' then 'إيدج'
      when coalesce(p_user_agent,'') ~* 'opr/|opera' then 'أوبرا'
      when coalesce(p_user_agent,'') ~* 'firefox' then 'فايرفوكس'
      when coalesce(p_user_agent,'') ~* 'crios|chrome' then 'كروم'
      when coalesce(p_user_agent,'') ~* 'safari' then 'سفاري'
      else 'متصفح' end,
    'os', case
      when coalesce(p_user_agent,'') ~* 'iphone|ipad|ios' then 'آي أو إس'
      when coalesce(p_user_agent,'') ~* 'android' then 'أندرويد'
      when coalesce(p_user_agent,'') ~* 'windows' then 'ويندوز'
      when coalesce(p_user_agent,'') ~* 'macintosh|mac os' then 'ماك'
      when coalesce(p_user_agent,'') ~* 'linux' then 'لينكس'
      else '' end);
$$;
revoke all on function public.band_device_label(text) from public, anon, authenticated;

create or replace function public.band_my_devices()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_current uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  v_devices jsonb;
begin
  if v_uid is null then
    raise exception 'BAND_AUTH_REQUIRED' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'session_id', s.id,
      'label', public.band_device_label(s.user_agent)->>'label',
      'browser', public.band_device_label(s.user_agent)->>'browser',
      'os', public.band_device_label(s.user_agent)->>'os',
      'created_at', s.created_at,
      'last_seen_at', coalesce(s.updated_at, s.created_at),
      'current', s.id = v_current
    ) order by (s.id = v_current) desc, coalesce(s.updated_at, s.created_at) desc), '[]'::jsonb)
    into v_devices
    from auth.sessions s
   where s.user_id = v_uid;
  return jsonb_build_object(
    'count', jsonb_array_length(v_devices),
    'last_login_at', (select max(coalesce(s.updated_at, s.created_at))
                        from auth.sessions s where s.user_id = v_uid),
    'devices', v_devices);
end;
$$;
revoke all on function public.band_my_devices() from public, anon, authenticated;
grant execute on function public.band_my_devices() to authenticated;

create or replace function public.band_revoke_my_device(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_current uuid := nullif(auth.jwt()->>'session_id','')::uuid;
  v_deleted integer;
begin
  if v_uid is null then
    raise exception 'BAND_AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_session_id is null or p_session_id = v_current then
    raise exception 'BAND_CURRENT_DEVICE' using errcode = '22023';
  end if;
  delete from auth.sessions
   where id = p_session_id and user_id = v_uid;
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;
revoke all on function public.band_revoke_my_device(uuid) from public, anon, authenticated;
grant execute on function public.band_revoke_my_device(uuid) to authenticated;

-- Keep the account profile summary in step with the real sessions.
create or replace function public.band_profile_json(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'user_id', u.id,
    'email', u.email,
    'display_name', coalesce(p.display_name,
      nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name',
                            u.raw_user_meta_data ->> 'name', '')), '')),
    'phone', coalesce(p.phone, nullif(u.phone, '')),
    'login_alerts', coalesce(p.login_alerts, true),
    'devices_count', (select count(*) from auth.sessions s where s.user_id = u.id),
    'last_login_at', coalesce(
      (select max(coalesce(s.updated_at, s.created_at))
         from auth.sessions s where s.user_id = u.id),
      u.last_sign_in_at),
    'deletion_requested_at', p.deletion_requested_at,
    'deletion_request_reason', p.deletion_request_reason,
    'has_employees', exists (select 1 from public.band_employees e
      where e.owner_user_id = p_user and e.status <> 'revoked'),
    'employee_memberships', coalesce((
      select jsonb_agg(jsonb_build_object(
        'employee_id', e.id, 'owner_user_id', e.owner_user_id,
        'status', e.status) order by e.created_at)
      from public.band_employees e
      where e.employee_user_id = p_user and e.status = 'active'), '[]'::jsonb))
  from auth.users u
  left join public.band_user_profiles p on p.user_id = u.id
  where u.id = p_user;
$$;
revoke all on function public.band_profile_json(uuid) from public, anon, authenticated;

select true as band_registered_devices_ready;
