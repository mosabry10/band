-- Step 45, trial project only. Do not run on production.
begin;
alter table public.band_subscription_requests add column if not exists receipt_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('band-payment-receipts','band-payment-receipts',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists band_receipt_upload_own on storage.objects;
create policy band_receipt_upload_own on storage.objects for insert to authenticated
with check(bucket_id='band-payment-receipts' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists band_receipt_read_own_or_admin on storage.objects;
create policy band_receipt_read_own_or_admin on storage.objects for select to authenticated
using(bucket_id='band-payment-receipts' and ((storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.band_admins a where a.user_id=auth.uid() and a.role in('owner','user_manager'))));
drop function if exists public.request_my_band_subscription(text,text,text,text,text);
create or replace function public.request_my_band_subscription(p_plan_code text,p_payment_method text default null,p_payment_reference text default null,p_note text default null,p_receipt_path text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 if p_receipt_path is not null and p_receipt_path !~ ('^'||v_uid::text||'/[A-Za-z0-9._-]+$') then raise exception 'BAND_RECEIPT_PATH_INVALID' using errcode='23514'; end if;
 if not exists(select 1 from public.band_plans where code=lower(trim(p_plan_code)) and is_active) then raise exception 'BAND_PLAN_NOT_FOUND' using errcode='23514'; end if;
 if exists(select 1 from public.band_subscription_requests where user_id=v_uid and plan_code=lower(trim(p_plan_code)) and status='pending') then raise exception 'BAND_REQUEST_PENDING' using errcode='23514'; end if;
 insert into public.band_subscription_requests(user_id,plan_code,payment_method,payment_reference,note,receipt_path)
 values(v_uid,lower(trim(p_plan_code)),left(nullif(trim(p_payment_method),''),80),left(nullif(trim(p_payment_reference),''),160),left(nullif(trim(p_note),''),500),p_receipt_path) returning id into v_id;
 return jsonb_build_object('id',v_id,'status','pending','state',public.band_subscription_state(v_uid));
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text,text) to authenticated;
create or replace function public.band_admin_subscription_requests()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
begin
 perform public.band_assert_admin('user_manager');
 return coalesce((select jsonb_agg(x order by x.created_at desc) from (
  select r.id,r.user_id,u.email as user_email,r.plan_code,r.status,r.payment_method,r.payment_reference,r.note,r.receipt_path,r.created_at,r.reviewed_at
  from public.band_subscription_requests r join auth.users u on u.id=r.user_id
  order by case when r.status='pending' then 0 else 1 end,r.created_at desc limit 100) x),'[]'::jsonb);
end; $$;
revoke all on function public.band_admin_subscription_requests() from public,anon,authenticated;
grant execute on function public.band_admin_subscription_requests() to authenticated;
commit;
notify pgrst,'reload schema';
select true as band_admin_receipt_permissions_ready;
