-- Band bilingual maintenance + announcements. Run once after band-admin-suite.sql.
begin;
alter table public.band_settings add column if not exists maintenance_message_en text not null default 'Band is temporarily under maintenance. Please try again shortly.';
alter table public.band_announcements add column if not exists title_en text;
alter table public.band_announcements add column if not exists body_en text;
update public.band_settings set maintenance_message_en='Band is temporarily under maintenance. Please try again shortly.' where id=true and trim(coalesce(maintenance_message_en,''))='';

drop function if exists public.band_admin_save_announcement(uuid,text,text,boolean,timestamptz,timestamptz);
create or replace function public.band_admin_save_announcement(
  p_id uuid,p_title text,p_body text,p_is_active boolean default true,
  p_ends_at timestamptz default null,p_starts_at timestamptz default null,
  p_title_en text default null,p_body_en text default null)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin(); v_id uuid;
begin
  if char_length(trim(coalesce(p_title,''))) not between 1 and 120
     or char_length(trim(coalesce(p_body,''))) not between 1 and 2000
     or (p_title_en is not null and char_length(trim(p_title_en)) not between 1 and 120)
     or (p_body_en is not null and char_length(trim(p_body_en)) not between 1 and 2000) then
    raise exception 'BAND_ANNOUNCEMENT_INVALID' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.band_announcements(title,body,title_en,body_en,is_active,starts_at,ends_at,created_by)
    values(trim(p_title),trim(p_body),nullif(trim(coalesce(p_title_en,'')),''),nullif(trim(coalesce(p_body_en,'')),''),coalesce(p_is_active,true),coalesce(p_starts_at,now()),p_ends_at,v_admin)
    returning id into v_id;
  else
    update public.band_announcements set title=trim(p_title),body=trim(p_body),
      title_en=nullif(trim(coalesce(p_title_en,'')),''),body_en=nullif(trim(coalesce(p_body_en,'')),'' ),
      is_active=coalesce(p_is_active,true),starts_at=coalesce(p_starts_at,starts_at),ends_at=p_ends_at,updated_at=now()
    where id=p_id returning id into v_id;
    if v_id is null then raise exception 'BAND_ANNOUNCEMENT_NOT_FOUND' using errcode='P0002'; end if;
  end if;
  perform public.band_admin_log(v_admin,'save_announcement',null,null,jsonb_build_object('id',v_id,'active',coalesce(p_is_active,true)));
  return v_id;
end; $$;
revoke all on function public.band_admin_save_announcement(uuid,text,text,boolean,timestamptz,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.band_admin_save_announcement(uuid,text,text,boolean,timestamptz,timestamptz,text,text) to authenticated;

drop function if exists public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz);
create or replace function public.band_admin_set_maintenance(
  p_enabled boolean,p_message text,p_starts_at timestamptz,p_ends_at timestamptz,p_message_en text default null)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
begin
  if p_starts_at is not null and p_ends_at is not null and p_ends_at<=p_starts_at then
    raise exception 'BAND_MAINTENANCE_INVALID' using errcode='22023';
  end if;
  if coalesce(p_enabled,false) and p_starts_at is null and p_ends_at is not null and p_ends_at<=now() then
    raise exception 'BAND_MAINTENANCE_INVALID' using errcode='22023';
  end if;
  update public.band_settings set maintenance_enabled=coalesce(p_enabled,false),
    maintenance_message=left(coalesce(nullif(trim(p_message),''),'بند في صيانة مؤقتة، حاول بعد قليل.'),500),
    maintenance_message_en=left(coalesce(nullif(trim(p_message_en),''),'Band is temporarily under maintenance. Please try again shortly.'),500),
    maintenance_starts_at=p_starts_at,maintenance_ends_at=p_ends_at,updated_by=v_admin,updated_at=now() where id=true;
  perform public.band_admin_log(v_admin,'set_maintenance',null,null,jsonb_build_object('enabled',p_enabled));
  return true;
end; $$;
revoke all on function public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text) to authenticated;

create or replace function public.get_my_band_access()
returns table (is_disabled boolean, announcements jsonb, governorate text, maintenance jsonb, beta jsonb, subscription jsonb)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode = '42501';
  end if;
  return query select
    public.band_user_is_disabled(v_uid),
    coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at desc)
      from (
        select id, title, body, title_en, body_en, starts_at, ends_at
        from public.band_announcements
        where is_active and starts_at <= now()
          and (ends_at is null or ends_at > now())
        order by starts_at desc limit 5
      ) x
    ), '[]'::jsonb),
    (select governorate from public.band_user_profiles where user_id=v_uid),
    (select jsonb_build_object('enabled',public.band_maintenance_active() and not public.band_is_admin(v_uid),
      'message',maintenance_message,'message_en',maintenance_message_en,'starts_at',maintenance_starts_at,'ends_at',maintenance_ends_at)
     from public.band_settings where id=true),
    jsonb_build_object(
      'is_beta',exists(select 1 from public.band_beta_users where user_id=v_uid),
      'flags',coalesce((select jsonb_object_agg(f.key,
        f.is_enabled and ((not f.beta_only and (
          f.rollout_percent>=100 or
          (abs(hashtext(v_uid::text||f.key))%100)<f.rollout_percent))
          or exists(select 1 from public.band_beta_users b where b.user_id=v_uid)))
        from public.band_feature_flags f),'{}'::jsonb)),
    (select jsonb_build_object('enabled',(select subscriptions_enabled from public.band_settings where id=true),
      'plan_code',coalesce(l.plan_code,'free'),'status',coalesce(l.subscription_status,'free'),
      'ends_at',l.subscription_ends_at,'auto_renew',coalesce(l.auto_renew,false))
     from (select 1) x left join public.band_user_limits l on l.user_id=v_uid);
end;
$$;
revoke all on function public.get_my_band_access() from public, anon, authenticated;
grant execute on function public.get_my_band_access() to authenticated;


create or replace function public.get_band_live_status()
returns table (maintenance jsonb, announcements jsonb)
language sql stable security definer set search_path=public,auth as $$
  select
    (select jsonb_build_object('enabled',public.band_maintenance_active() and not public.band_is_admin(auth.uid()),
      'message',maintenance_message,'message_en',maintenance_message_en,
      'starts_at',maintenance_starts_at,'ends_at',maintenance_ends_at)
     from public.band_settings where id=true),
    coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at desc)
      from (select id,title,body,title_en,body_en,starts_at,ends_at from public.band_announcements
        where is_active and starts_at<=now() and (ends_at is null or ends_at>now())
        order by starts_at desc limit 5) x),'[]'::jsonb)
  where auth.uid() is not null;
$$;
revoke all on function public.get_band_live_status() from public,anon,authenticated;
grant execute on function public.get_band_live_status() to authenticated;
commit;
notify pgrst, 'reload schema';
select true as band_bilingual_ready,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='band_settings' and column_name='maintenance_message_en') as maintenance_en_ready,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='band_announcements' and column_name='title_en') as announcement_en_ready;
