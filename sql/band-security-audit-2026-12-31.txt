begin;
create or replace function public.band_admin_mfa_ok(p_min_role text default 'user_manager')
returns boolean language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_session uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
begin
 return v_uid is not null
  and exists(select 1 from public.band_admins a where a.user_id=v_uid
    and (case a.role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
        >= (case p_min_role when 'owner' then 3 when 'user_manager' then 2 else 1 end))
  and not exists(select 1 from public.band_admin_login_guards where guard_key='mfa:'||v_uid::text and locked_until>now())
  and coalesce(auth.jwt()->>'aal','aal1')='aal2' and v_session is not null
  and exists(select 1 from public.band_admin_approved_sessions s
    join public.band_admin_trusted_factors t on t.user_id=s.user_id and t.factor_id=s.factor_id
    where s.session_id=v_session and s.user_id=v_uid and s.expires_at>now());
end $$;
revoke all on function public.band_admin_mfa_ok(text) from public,anon;
grant execute on function public.band_admin_mfa_ok(text) to authenticated;
drop policy if exists band_receipt_read_own_or_admin on storage.objects;
create policy band_receipt_read_own_or_admin on storage.objects for select to authenticated
using(bucket_id='band-payment-receipts' and ((storage.foldername(name))[1]=auth.uid()::text or public.band_admin_mfa_ok('user_manager')));
drop policy if exists band_receipt_delete_own on storage.objects;
create policy band_receipt_delete_own on storage.objects for delete to authenticated
using(bucket_id='band-payment-receipts' and (storage.foldername(name))[1]=auth.uid()::text);
alter table public.categories drop constraint if exists categories_color_hex_check;
alter table public.categories add constraint categories_color_hex_check check(color is null or color ~ '^#[0-9a-fA-F]{6}$') not valid;
create or replace function public.band_push_endpoint_guard() returns trigger
language plpgsql set search_path=public as $$
begin
 if new.endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[^/]+\.notify\.windows\.com|[^/]+\.push\.apple\.com)(:[0-9]+)?(/|$)' then
  raise exception 'BAND_PUSH_ENDPOINT_NOT_ALLOWED' using errcode='22023';
 end if;
 if (select count(*) from public.band_push_subscriptions where user_id=new.user_id and enabled and endpoint<>new.endpoint)>=10 then
  raise exception 'BAND_PUSH_LIMIT' using errcode='23514';
 end if;
 return new;
end $$;
drop trigger if exists band_push_endpoint_guard_trg on public.band_push_subscriptions;
create trigger band_push_endpoint_guard_trg before insert or update of endpoint on public.band_push_subscriptions
for each row execute function public.band_push_endpoint_guard();
create or replace function public.band_invite_url_guard() returns trigger
language plpgsql set search_path=public as $$
begin
 if new.template='invite' and coalesce(new.payload->>'invite_url','') !~ '^https://(raw\.githack\.com/mosabry10/band/|mosabry10\.github\.io/band/)' then
  raise exception 'BAND_INVITE_URL_INVALID' using errcode='22023';
 end if;
 return new;
end $$;
drop trigger if exists band_invite_url_guard_trg on public.band_email_outbox;
create trigger band_invite_url_guard_trg before insert or update on public.band_email_outbox
for each row execute function public.band_invite_url_guard();
create unique index if not exists band_subscription_requests_approved_ref_uidx
on public.band_subscription_requests(lower(regexp_replace(coalesce(payment_reference,''),'[^0-9A-Za-z]','','g')))
where status='approved' and coalesce(payment_reference,'')<>'';
commit;
notify pgrst,'reload schema';
select true as band_security_audit_2026_12_31_ready;
