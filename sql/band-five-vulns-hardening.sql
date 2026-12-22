-- Band experiment only: five-vulnerability hardening (step 19).
-- 1) Frontend keys: only the publishable key ships; no secret key exists here.
-- 2) IDOR: journal lookup helpers answer only members with accounting access.
-- 3) Price: subscription request snapshots the server-side plan price/currency;
--    the client never sends an amount or discount.
-- 4) Rate limiting: support tickets/replies, feedback, backups, subscription
--    requests are capped per user in the database (advisory-locked counts).
-- 5) .env: ignored by git and absent from history (verified); nothing to rotate.
-- DO NOT run on production. Run after band-system-design-hardening.sql
-- on the separate «التجربه» project only. Safe to re-run.
begin;

-- Prerequisite guard: journal_entries and band_has_permission come from
-- step 16 (band-phases2-10), band_subscription_requests from step 17, and
-- the support/feedback/backup tables from step 10 (band-admin-suite).
-- If any is missing, an earlier step did not run (or this is the wrong
-- project): stop with a clear message instead of a cryptic relation
-- error, and apply nothing. Never skip the IDOR fix silently.
do $$
declare v_missing text := '';
begin
  if to_regclass('public.journal_entries') is null then
    v_missing := v_missing || ' journal_entries(step16)'; end if;
  if to_regprocedure('public.band_has_permission(uuid,text)') is null then
    v_missing := v_missing || ' band_has_permission(step16)'; end if;
  if to_regclass('public.band_subscription_requests') is null then
    v_missing := v_missing || ' band_subscription_requests(step17)'; end if;
  if to_regclass('public.band_plans') is null
     or to_regclass('public.band_support_tickets') is null
     or to_regclass('public.band_feedback') is null
     or to_regclass('public.band_user_backups') is null then
    v_missing := v_missing || ' admin-suite tables(step10)'; end if;
  if v_missing <> '' then
    raise exception 'BAND_STEP19_PREREQUISITE_MISSING:% — run the missing earlier step on «التجربه» first (check the project ref in the URL), then re-run step 19', v_missing
      using errcode='42P01';
  end if;
end $$;

-- 2) IDOR: these helpers are callable by authenticated users because the
-- journal_lines RLS policies use them. Return a value only when the caller
-- holds an accounting permission in the entry's workspace; otherwise null,
-- exactly as if the entry did not exist.
create or replace function public.band_journal_entry_org(p_entry uuid)
returns uuid language sql stable security definer set search_path=public as $$
  select e.organization_id from public.journal_entries e
  where e.id=p_entry
    and (public.band_has_permission(e.organization_id,'accounting.view')
      or public.band_has_permission(e.organization_id,'accounting.create')
      or public.band_has_permission(e.organization_id,'accounting.edit')
      or public.band_has_permission(e.organization_id,'accounting.delete'));
$$;
create or replace function public.band_journal_entry_status(p_entry uuid)
returns text language sql stable security definer set search_path=public as $$
  select e.status from public.journal_entries e
  where e.id=p_entry
    and (public.band_has_permission(e.organization_id,'accounting.view')
      or public.band_has_permission(e.organization_id,'accounting.create')
      or public.band_has_permission(e.organization_id,'accounting.edit')
      or public.band_has_permission(e.organization_id,'accounting.delete'));
$$;
revoke all on function public.band_journal_entry_org(uuid),
  public.band_journal_entry_status(uuid) from public,anon;
grant execute on function public.band_journal_entry_org(uuid),
  public.band_journal_entry_status(uuid) to authenticated;

-- 3) Server-side price snapshot on subscription requests.
alter table public.band_subscription_requests
  add column if not exists price_minor_snapshot integer
    check(price_minor_snapshot is null or price_minor_snapshot>=0);
alter table public.band_subscription_requests
  add column if not exists currency_snapshot text;
update public.band_subscription_requests r
set price_minor_snapshot=p.price_minor, currency_snapshot=p.currency
from public.band_plans p
where p.code=r.plan_code and r.price_minor_snapshot is null;

-- 3+4) Subscription request: price read from band_plans on the server,
-- snapshotted at request time, capped at 10 requests per user per day.
create or replace function public.request_my_band_subscription(p_plan_code text,p_payment_method text default null,p_payment_reference text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
  v_plan text:=lower(trim(coalesce(p_plan_code,'')));
  v_reference text:=nullif(trim(coalesce(p_payment_reference,'')),'');
  v_price integer; v_currency text;
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then
   raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 select price_minor,currency into v_price,v_currency
   from public.band_plans where code=v_plan and is_active;
 if not found then
   raise exception 'BAND_PLAN_NOT_FOUND' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(
   hashtextextended('band-subscription-request:'||v_uid::text,0));
 if (select count(*) from public.band_subscription_requests
     where user_id=v_uid and created_at>now()-interval '24 hours')>=10 then
   raise exception 'BAND_RATE_LIMITED' using errcode='42501'; end if;
 if exists(select 1 from public.band_subscription_requests
    where user_id=v_uid and status='pending'
      and (plan_code=v_plan
        or (v_reference is not null
            and trim(coalesce(payment_reference,''))=v_reference))) then
   raise exception 'BAND_REQUEST_PENDING' using errcode='23514'; end if;
 begin
  insert into public.band_subscription_requests(
    user_id,plan_code,payment_method,payment_reference,note,
    price_minor_snapshot,currency_snapshot)
  values(v_uid,v_plan,left(nullif(trim(p_payment_method),''),80),
    left(v_reference,160),left(nullif(trim(p_note),''),500),
    v_price,v_currency)
  returning id into v_id;
 exception when unique_violation then
  raise exception 'BAND_REQUEST_PENDING' using errcode='23514';
 end;
 return jsonb_build_object('id',v_id,'status','pending',
   'price_minor',v_price,'currency',v_currency,
   'state',public.band_subscription_state(v_uid));
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text)
  to authenticated;

-- 4) Rate limits on user-writable RPCs (per user, advisory-locked counts so
-- parallel calls cannot race past the cap).
create or replace function public.create_band_support_ticket(p_subject text,p_body text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_subject,''))) not between 1 and 160
     or char_length(trim(coalesce(p_body,''))) not between 1 and 4000 then
    raise exception 'BAND_SUPPORT_INVALID' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('band-support-ticket:'||v_uid::text,0));
  if (select count(*) from public.band_support_tickets
      where user_id=v_uid and created_at>now()-interval '1 hour')>=5 then
    raise exception 'BAND_RATE_LIMITED' using errcode='42501'; end if;
  insert into public.band_support_tickets(user_id,subject) values(v_uid,trim(p_subject)) returning id into v_id;
  insert into public.band_support_messages(ticket_id,sender_id,sender_role,body) values(v_id,v_uid,'user',trim(p_body));
  return v_id;
end; $$;
revoke all on function public.create_band_support_ticket(text,text) from public, anon, authenticated;
grant execute on function public.create_band_support_ticket(text,text) to authenticated;

create or replace function public.reply_band_support_ticket(p_ticket_id uuid,p_body text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_owner uuid; v_role text;
begin
  select user_id into v_owner from public.band_support_tickets where id=p_ticket_id;
  if v_owner is null then raise exception 'BAND_TICKET_NOT_FOUND' using errcode='P0002'; end if;
  if v_uid=v_owner then v_role:='user';
  else perform public.band_assert_admin('user_manager'); v_role:='admin'; end if;
  if char_length(trim(coalesce(p_body,''))) not between 1 and 4000 then
    raise exception 'BAND_SUPPORT_INVALID' using errcode='22023'; end if;
  if v_role='user' then
    perform pg_advisory_xact_lock(hashtextextended('band-support-reply:'||v_uid::text,0));
    if (select count(*) from public.band_support_messages
        where sender_id=v_uid and sender_role='user'
          and created_at>now()-interval '1 hour')>=30 then
      raise exception 'BAND_RATE_LIMITED' using errcode='42501'; end if;
  end if;
  insert into public.band_support_messages(ticket_id,sender_id,sender_role,body)
  values(p_ticket_id,v_uid,v_role,trim(p_body));
  update public.band_support_tickets
  set status=case when v_role='admin' and status='open' then 'in_progress' else status end,updated_at=now()
  where id=p_ticket_id;
  if v_role='admin' then
    perform public.band_admin_log(v_uid,'reply_support',v_owner,(select email from auth.users where id=v_owner),jsonb_build_object('ticket_id',p_ticket_id));
  end if;
  return true;
end; $$;
revoke all on function public.reply_band_support_ticket(uuid,text) from public, anon, authenticated;
grant execute on function public.reply_band_support_ticket(uuid,text) to authenticated;

create or replace function public.submit_band_feedback(p_rating integer,p_category text,p_body text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then return false; end if;
  if p_category not in ('rating','suggestion','problem','other')
     or (p_rating is not null and p_rating not between 1 and 5)
     or char_length(coalesce(p_body,''))>2000 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('band-feedback:'||v_uid::text,0));
  if (select count(*) from public.band_feedback
      where user_id=v_uid and created_at>now()-interval '1 hour')>=10 then
    return false; end if;
  insert into public.band_feedback(user_id,rating,category,body)
  values(v_uid,p_rating,p_category,nullif(trim(coalesce(p_body,'')),''));
  return true;
end; $$;
revoke all on function public.submit_band_feedback(integer,text,text) from public, anon, authenticated;
grant execute on function public.submit_band_feedback(integer,text,text) to authenticated;

create or replace function public.save_my_band_backup(p_label text,p_data jsonb)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid; v_size integer:=octet_length(p_data::text);
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if p_data is null or v_size>5242880 or coalesce(p_data->'meta'->>'app','')<>'band' then
    raise exception 'BAND_BACKUP_INVALID' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('band-backup:'||v_uid::text,0));
  -- Only the newest 5 backups are kept, so a count cap cannot work here;
  -- a 60-second cooldown between saves bounds the 5 MB write rate instead.
  if exists(select 1 from public.band_user_backups
      where user_id=v_uid and created_at>now()-interval '60 seconds') then
    raise exception 'BAND_RATE_LIMITED' using errcode='42501'; end if;
  insert into public.band_user_backups(user_id,label,data,size_bytes)
  values(v_uid,left(coalesce(nullif(trim(p_label),''),'نسخة احتياطية'),80),p_data,v_size) returning id into v_id;
  delete from public.band_user_backups where user_id=v_uid and id not in (
    select id from public.band_user_backups where user_id=v_uid order by created_at desc limit 5);
  return v_id;
end; $$;
revoke all on function public.save_my_band_backup(text,jsonb) from public, anon, authenticated;
grant execute on function public.save_my_band_backup(text,jsonb) to authenticated;

commit;
notify pgrst,'reload schema';
select true as band_five_vulns_hardening_ready;
