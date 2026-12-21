-- Band experiment only: OWASP Top 10 2025 hardening (step 20).
-- DO NOT run on production. Run after band-five-vulns-hardening.sql
-- on the separate «التجربه» project only. Safe to re-run.
-- A02/A06: the private documents bucket gets the same size/type limits
--   as the invoices bucket (the UI already limits to 10 MB; direct API
--   calls must not bypass it).
-- A06/A07: the beta join code must be at least 12 characters and failed
--   join attempts are capped per user, so the code cannot be guessed
--   by repeated calls.
-- A01: trigger-only functions are not callable by clients.
begin;

-- A02/A06: documents bucket limits (only when storage exists).
do $$
begin
  if to_regclass('storage.buckets') is not null
     and exists (select 1 from information_schema.columns
       where table_schema='storage' and table_name='buckets'
         and column_name='file_size_limit')
     and exists (select 1 from information_schema.columns
       where table_schema='storage' and table_name='buckets'
         and column_name='allowed_mime_types') then
    execute $q$
      update storage.buckets
      set public=false,
          file_size_limit=10485760,
          allowed_mime_types=array[
            'image/jpeg','image/png','image/webp',
            'image/heic','image/heif','application/pdf']
      where id='band-documents'
    $q$;
  end if;
end $$;

-- A01: trigger functions must not be executable through the API.
-- Triggers still fire; they run as the function owner.
do $$
declare v_fn text;
begin
  foreach v_fn in array array[
    'band_capture_trash','band_enforce_invoice_limit',
    'band_enforce_person_limit'] loop
    if exists (select 1 from pg_proc
        where pronamespace='public'::regnamespace and proname=v_fn) then
      execute format(
        'revoke all on function public.%I() from public, anon, authenticated',
        v_fn);
    end if;
  end loop;
end $$;

-- A06/A07: beta join attempts log (failed attempts only).
create table if not exists public.band_beta_join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists band_beta_join_attempts_user_idx
  on public.band_beta_join_attempts(user_id, created_at desc);
alter table public.band_beta_join_attempts enable row level security;
revoke all on table public.band_beta_join_attempts
  from public, anon, authenticated;

-- A06/A07: setting a beta code requires 12+ characters (empty = off).
create or replace function public.band_admin_set_beta_join_code(p_code text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
  v_code text:=nullif(trim(coalesce(p_code,'')),'');
begin
  if v_code is not null and char_length(v_code)<12 then
    raise exception 'BAND_BETA_CODE_TOO_SHORT' using errcode='22023';
  end if;
  update public.band_settings set beta_join_code=v_code,
    updated_by=v_admin,updated_at=now() where id=true;
  perform public.band_admin_log(v_admin,'set_beta_join_code',null,null,'{}'::jsonb);
  return true;
end; $$;
revoke all on function public.band_admin_set_beta_join_code(text)
  from public, anon, authenticated;
grant execute on function public.band_admin_set_beta_join_code(text)
  to authenticated;

-- A06/A07: joining is capped at 10 failed attempts per user per hour.
create or replace function public.join_band_beta(p_code text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then
    return false;
  end if;
  if exists (select 1 from public.band_beta_users where user_id=v_uid) then
    return true;
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-beta-join:'||v_uid::text,0));
  delete from public.band_beta_join_attempts
    where user_id=v_uid and created_at<now()-interval '1 day';
  if (select count(*) from public.band_beta_join_attempts
      where user_id=v_uid and created_at>now()-interval '1 hour')>=10 then
    return false;
  end if;
  if not exists (select 1 from public.band_settings
      where id=true and beta_join_code is not null
        and beta_join_code=trim(coalesce(p_code,''))) then
    insert into public.band_beta_join_attempts(user_id) values(v_uid);
    return false;
  end if;
  insert into public.band_beta_users(user_id) values(v_uid)
    on conflict(user_id) do nothing;
  return true;
end; $$;
revoke all on function public.join_band_beta(text)
  from public, anon, authenticated;
grant execute on function public.join_band_beta(text) to authenticated;

commit;
notify pgrst,'reload schema';
select true as band_owasp2025_hardening_ready;
