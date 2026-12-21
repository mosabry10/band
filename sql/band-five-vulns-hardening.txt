-- Band production: five-vulnerability hardening.
-- 1) Frontend keys: only the publishable key ships; no secret key here.
-- 2) IDOR: support-ticket reply answers "not found" to non-owners who are
--    not admins, so ticket existence is not leaked; RLS guards the rest.
-- 3) Price: plan pricing is owner-admin only in band_admin_save_plan_pricing;
--    no client-supplied price/discount path exists in production Band.
-- 4) Rate limiting: support tickets/replies, feedback and backups are capped
--    per user in the database (advisory-locked counts, race-safe).
-- 5) .env: gitignored and absent from history (verified); nothing to rotate.
-- Run once in Supabase project Band after band-admin-suite.sql and
-- band-admin-fix-all.sql. Safe to re-run. Changes no user data.
begin;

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
  elsif exists(select 1 from public.band_admins a where a.user_id=v_uid
               and a.role in ('owner','user_manager')) then v_role:='admin';
  else raise exception 'BAND_TICKET_NOT_FOUND' using errcode='P0002'; end if;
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
