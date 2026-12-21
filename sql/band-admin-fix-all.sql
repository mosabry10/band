-- Band admin fix-all. Run once in Supabase after band-admin-suite.sql.
begin;
alter table public.band_settings add column if not exists maintenance_message_en text not null default 'Band is temporarily under maintenance. Please try again shortly.';

create or replace function public.band_effective_limit(p_user uuid,p_kind text)
returns integer language sql stable security definer set search_path=public,auth as $$
  select case
    when not coalesce((select subscriptions_enabled from public.band_settings where id=true),false)
      and l.accounts_limit_override is null and l.invoices_limit_override is null then null
    when l.subscription_status in ('expired','cancelled','past_due')
      or (l.subscription_ends_at is not null and l.subscription_ends_at<=now()
          and coalesce(l.subscription_status,'free') in ('trial','active'))
    then case when p_kind='accounts'
      then coalesce(l.accounts_limit_override,(select accounts_limit from public.band_plans where code='free'))
      else coalesce(l.invoices_limit_override,(select invoices_limit from public.band_plans where code='free')) end
    when p_kind='accounts' then coalesce(l.accounts_limit_override,pl.accounts_limit)
    else coalesce(l.invoices_limit_override,pl.invoices_limit) end
  from (select 1) x
  left join public.band_user_limits l on l.user_id=p_user
  left join public.band_plans pl on pl.code=coalesce(l.plan_code,'free');
$$;
revoke all on function public.band_effective_limit(uuid,text) from public, anon, authenticated;

create or replace function public.band_enforce_invoice_limit()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare
  v_limit integer := public.band_effective_limit(new.owner_user_id,'invoices');
  v_storage_mb integer;
  v_used bigint;
begin
  if v_limit is not null and (select count(*) from public.invoices where owner_user_id=new.owner_user_id) >= v_limit then
    raise exception 'BAND_INVOICE_LIMIT_REACHED' using errcode='23514';
  end if;
  if coalesce((select subscriptions_enabled from public.band_settings where id=true),false) then
    select coalesce(l.storage_mb_override,pl.storage_mb_limit) into v_storage_mb
    from (select 1) x
    left join public.band_user_limits l on l.user_id=new.owner_user_id
    left join public.band_plans pl on pl.code=coalesce(l.plan_code,'free');
    if v_storage_mb is not null then
      select coalesce(sum(file_size),0) into v_used from public.invoices where owner_user_id=new.owner_user_id;
      if v_used + coalesce(new.file_size,0) > v_storage_mb::bigint*1048576 then
        raise exception 'BAND_STORAGE_LIMIT_REACHED' using errcode='23514';
      end if;
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists band_invoice_limit on public.invoices;
create trigger band_invoice_limit before insert on public.invoices
for each row execute function public.band_enforce_invoice_limit();

create or replace function public.band_admin_delete_feedback(p_id uuid)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('user_manager');
begin
  delete from public.band_feedback where id=p_id;
  if found then
    perform public.band_admin_log(v_admin,'delete_feedback',null,null,jsonb_build_object('id',p_id));
    return true;
  end if;
  return false;
end; $$;
revoke all on function public.band_admin_delete_feedback(uuid) from public, anon, authenticated;
grant execute on function public.band_admin_delete_feedback(uuid) to authenticated;

drop function if exists public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text);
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
    maintenance_starts_at=p_starts_at,maintenance_ends_at=p_ends_at,
    updated_by=v_admin,updated_at=now() where id=true;
  perform public.band_admin_log(v_admin,'set_maintenance',null,null,jsonb_build_object('enabled',p_enabled));
  return true;
end; $$;
revoke all on function public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text) from public, anon, authenticated;
grant execute on function public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text) to authenticated;

create or replace function public.band_admin_set_subscription(
  p_user_id uuid,p_plan_code text,p_status text,p_starts_at timestamptz,p_ends_at timestamptz,
  p_last_payment_at timestamptz,p_payment_note text,p_auto_renew boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('user_manager');
begin
  if not exists(select 1 from auth.users where id=p_user_id and deleted_at is null) then
    raise exception 'BAND_USER_NOT_FOUND' using errcode='P0002'; end if;
  if p_plan_code is not null and not exists(select 1 from public.band_plans where code=p_plan_code) then
    raise exception 'BAND_PLAN_NOT_FOUND' using errcode='P0002'; end if;
  if p_status not in ('free','trial','active','past_due','cancelled','expired') then
    raise exception 'BAND_SUBSCRIPTION_STATUS_INVALID' using errcode='22023'; end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at<=p_starts_at then
    raise exception 'BAND_SUBSCRIPTION_INVALID' using errcode='22023'; end if;
  insert into public.band_user_limits(user_id,plan_code,subscription_status,subscription_starts_at,
    subscription_ends_at,last_payment_at,payment_note,auto_renew,updated_by,updated_at)
  values(p_user_id,p_plan_code,p_status,p_starts_at,p_ends_at,p_last_payment_at,left(p_payment_note,500),coalesce(p_auto_renew,false),v_admin,now())
  on conflict(user_id) do update set plan_code=excluded.plan_code,subscription_status=excluded.subscription_status,
    subscription_starts_at=excluded.subscription_starts_at,subscription_ends_at=excluded.subscription_ends_at,
    last_payment_at=excluded.last_payment_at,payment_note=excluded.payment_note,
    auto_renew=excluded.auto_renew,updated_by=v_admin,updated_at=now();
  perform public.band_admin_log(v_admin,'set_subscription',p_user_id,
    (select email from auth.users where id=p_user_id),
    jsonb_build_object('plan',p_plan_code,'status',p_status,'ends_at',p_ends_at));
  return true;
end; $$;
revoke all on function public.band_admin_set_subscription(uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean) from public, anon, authenticated;
grant execute on function public.band_admin_set_subscription(uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean) to authenticated;

-- Deleted users must not leave a restorable trash copy behind.
create or replace function public.band_admin_delete_user(p_user_id uuid,p_confirm_email text)
returns boolean language plpgsql security definer set search_path=public,auth,storage as $$
declare v_admin uuid:=public.band_assert_admin('user_manager'); v_email text;
begin
  select lower(trim(u.email)) into v_email from auth.users u where u.id=p_user_id and u.deleted_at is null;
  if v_email is null then raise exception 'BAND_USER_NOT_FOUND' using errcode='P0002'; end if;
  if p_user_id=v_admin or exists(select 1 from public.band_admins a where a.user_id=p_user_id) then
    raise exception 'BAND_ADMIN_PROTECTED' using errcode='42501'; end if;
  if lower(trim(coalesce(p_confirm_email,'')))<>v_email then
    raise exception 'BAND_DELETE_CONFIRMATION_MISMATCH' using errcode='22023'; end if;
  if to_regclass('storage.objects') is not null then
    if exists (select 1 from storage.objects where bucket_id='band-invoices' and (storage.foldername(name))[1]=p_user_id::text) then raise exception 'BAND_USER_HAS_STORAGE_FILES'; end if;
  end if;
  delete from public.band_trash where user_id=p_user_id;
  delete from public.band_user_backups where user_id=p_user_id;
  delete from public.invoices where owner_user_id=p_user_id;
  delete from public.person_invite_links where owner_user_id=p_user_id;
  delete from public.person_shares where owner_user_id=p_user_id or viewer_user_id=p_user_id;
  delete from public.transactions where owner_user_id=p_user_id;
  delete from public.scan_drafts where owner_user_id=p_user_id;
  delete from public.categories where owner_user_id=p_user_id;
  delete from public.persons where owner_user_id=p_user_id;
  delete from public.user_settings where owner_user_id=p_user_id;
  delete from public.band_trash where user_id=p_user_id;
  delete from public.band_login_events where user_id=p_user_id;
  delete from public.band_client_errors where user_id=p_user_id;
  delete from public.band_tool_events where user_id=p_user_id;
  delete from public.band_page_events where user_id=p_user_id;
  delete from public.band_feedback where user_id=p_user_id;
  delete from public.band_support_tickets where user_id=p_user_id;
  delete from public.band_beta_users where user_id=p_user_id;
  delete from public.band_user_limits where user_id=p_user_id;
  delete from public.band_user_profiles where user_id=p_user_id;
  delete from public.band_user_controls where user_id=p_user_id;
  update public.band_announcements set created_by=null where created_by=p_user_id;
  perform public.band_admin_log(v_admin,'delete_user',p_user_id,v_email,'{}'::jsonb);
  delete from auth.users where id=p_user_id;
  return true;
end; $$;
revoke all on function public.band_admin_delete_user(uuid,text) from public, anon, authenticated;
grant execute on function public.band_admin_delete_user(uuid,text) to authenticated;

create or replace function public.get_band_admin_suite()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_result jsonb;
begin
  perform public.band_assert_admin('viewer_stats');
  select jsonb_build_object(
    'daily', coalesce((
      select jsonb_agg(row_to_json(d)::jsonb order by d.day)
      from (
        select
          day::date as day,
          (select count(*) from auth.users u
            where u.deleted_at is null and coalesce(u.is_anonymous,false)=false
              and (u.created_at at time zone 'Africa/Cairo')::date = day::date) as registrations,
          (select count(*) from public.band_login_events e where e.login_date = day::date) as logins,
          (select count(*) from auth.users u
            where u.deleted_at is null and coalesce(u.is_anonymous,false)=false
              and (u.last_sign_in_at at time zone 'Africa/Cairo')::date = day::date) as last_sign_in_users
        from generate_series(
          (now() at time zone 'Africa/Cairo')::date - 29,
          (now() at time zone 'Africa/Cairo')::date,
          interval '1 day'
        ) as day
      ) d
    ), '[]'::jsonb),
    'login_events_available', exists (select 1 from public.band_login_events),
    'latest_users', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select u.email, u.created_at, u.last_sign_in_at,
               u.email_confirmed_at is not null as email_confirmed
        from auth.users u
        where u.deleted_at is null and coalesce(u.is_anonymous,false)=false and u.email is not null
        order by u.created_at desc limit 10
      ) x
    ), '[]'::jsonb),
    'errors', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select e.id, u.email as user_email, e.message, e.source, e.stack,
               e.page_path, e.user_agent, e.status, e.created_at, e.resolved_at
        from public.band_client_errors e
        left join auth.users u on u.id = e.user_id
        order by e.created_at desc limit 100
      ) x
    ), '[]'::jsonb),
    'open_errors', (select count(*) from public.band_client_errors where status = 'open'),
    'announcements', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select id, title, body, is_active, starts_at, ends_at, created_at, updated_at
        from public.band_announcements
        order by created_at desc limit 50
      ) x
    ), '[]'::jsonb),
    'alerts', jsonb_build_object(
      'unconfirmed', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
        select email,created_at from auth.users where deleted_at is null and coalesce(is_anonymous,false)=false
        and email_confirmed_at is null order by created_at desc limit 50) x),'[]'::jsonb),
      'inactive_30d', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.last_sign_in_at nulls first) from (
        select email,created_at,last_sign_in_at from auth.users where deleted_at is null and coalesce(is_anonymous,false)=false
        and (last_sign_in_at is null or last_sign_in_at < now()-interval '30 days')
        order by last_sign_in_at nulls first limit 50) x),'[]'::jsonb)
    ),
    'health', jsonb_build_object(
      'database_ok', true,
      'checked_at', now(),
      'storage_bucket_ready', exists(select 1 from storage.buckets where id='band-invoices' and public=false),
      'storage_files', (select count(*) from storage.objects where bucket_id='band-invoices'),
      'storage_bytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects where bucket_id='band-invoices'),0),
      'last_error_at', (select max(created_at) from public.band_client_errors),
      'last_login_event_at', (select max(first_seen_at) from public.band_login_events)
    ),
    'audit_log', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select admin_email,action,target_email,details,created_at from public.band_admin_audit_log
      order by created_at desc limit 100) x),'[]'::jsonb),
    'plans', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.code) from (
      select code,name,accounts_limit,invoices_limit,is_active,price_minor,currency,billing_period_days,storage_mb_limit,is_paid from public.band_plans order by code) x),'[]'::jsonb),
    'signup_sources', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select s.code,s.label,s.is_active,s.created_at,
        (select count(*) from public.band_user_profiles pr where pr.signup_source_code=s.code) as registrations
      from public.band_signup_sources s order by s.created_at desc) x),'[]'::jsonb),
    'tool_stats', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.tool) from (
      select tool,count(*) as total,
        count(*) filter(where created_at>=now()-interval '7 days') as last_7d,
        count(*) filter(where created_at>=now()-interval '30 days') as last_30d,
        count(distinct user_id) as users
      from public.band_tool_events group by tool) x),'[]'::jsonb),
    'governorates', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.users desc) from (
      select governorate,count(*) as users from public.band_user_profiles
      where governorate is not null and trim(governorate)<>'' group by governorate) x),'[]'::jsonb),
    'support', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc) from (
      select t.id,u.email as user_email,t.subject,t.status,t.created_at,t.updated_at,
        coalesce((select jsonb_agg(row_to_json(m)::jsonb order by m.created_at) from (
          select sender_role,body,created_at from public.band_support_messages where ticket_id=t.id order by created_at) m),'[]'::jsonb) as messages
      from public.band_support_tickets t join auth.users u on u.id=t.user_id
      order by t.updated_at desc limit 100) x),'[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select f.id,u.email as user_email,f.rating,f.category,f.body,f.created_at
      from public.band_feedback f left join auth.users u on u.id=f.user_id
      order by f.created_at desc limit 100) x),'[]'::jsonb),
    'feedback_summary', jsonb_build_object(
      'count',(select count(*) from public.band_feedback),
      'average_rating',(select round(avg(rating)::numeric,2) from public.band_feedback where rating is not null)),
    'page_stats', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.total desc) from (
      select page,count(*) as total,count(*) filter(where created_at>=now()-interval '7 days') as last_7d,
        count(distinct user_id) as users from public.band_page_events group by page) x),'[]'::jsonb),
    'settings', (select to_jsonb(s)-'beta_join_code' from public.band_settings s where id=true),
    'beta_join_code_set', exists(select 1 from public.band_settings where id=true and beta_join_code is not null),
    'beta_join_code', case when exists(select 1 from public.band_admins where user_id=auth.uid() and role='owner') then (select beta_join_code from public.band_settings where id=true) else null end,
    'my_role', (select role from public.band_admins where user_id=auth.uid()),
    'assistants', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.email) from (
      select u.email,a.role from public.band_admins a join auth.users u on u.id=a.user_id order by u.email) x),'[]'::jsonb),
    'feature_flags', coalesce((select jsonb_agg(to_jsonb(f)) from public.band_feature_flags f),'[]'::jsonb),
    'beta_users', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.email) from (
      select u.email,b.created_at from public.band_beta_users b join auth.users u on u.id=b.user_id order by u.email) x),'[]'::jsonb),
    'weekly_report', jsonb_build_object(
      'from',now()-interval '7 days','to',now(),
      'new_users',(select count(*) from auth.users where created_at>=now()-interval '7 days' and deleted_at is null),
      'active_users',(select count(distinct user_id) from public.band_login_events where login_date>=(now() at time zone 'Africa/Cairo')::date-6),
      'support_open',(select count(*) from public.band_support_tickets where status<>'closed'),
      'errors_open',(select count(*) from public.band_client_errors where status='open'),
      'feedback_count',(select count(*) from public.band_feedback where created_at>=now()-interval '7 days'),
      'average_rating',(select round(avg(rating)::numeric,2) from public.band_feedback where rating is not null and created_at>=now()-interval '7 days'),
      'tool_events',(select count(*) from public.band_tool_events where created_at>=now()-interval '7 days'),
      'page_events',(select count(*) from public.band_page_events where created_at>=now()-interval '7 days'))
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_band_admin_suite() from public, anon, authenticated;
grant execute on function public.get_band_admin_suite() to authenticated;


commit;
notify pgrst, 'reload schema';
select true as band_admin_fix_all_ready,
  to_regprocedure('public.band_admin_delete_feedback(uuid)') is not null as feedback_delete_ready;
