-- Band production: OWASP Top 10 2025 hardening (2026-12-22).
-- A06/A07: the beta join code was guessable with unlimited attempts and
--   no minimum length; invite-link creation was uncapped. Both are now
--   rate-limited in the database (advisory-locked counts, race-safe),
--   and failed beta attempts are logged (A09) in a table with no API
--   access. Disabled users can no longer use these security-definer
--   paths. Invite tokens themselves stay 256-bit random, SHA-256 hashed
--   at rest, single-use, 7-day expiry (unchanged).
-- Run once in Supabase project Band AFTER band-admin-suite.sql (and
-- band-admin-fix-all.sql / band-five-vulns-hardening.sql). Safe to
-- re-run. Changes no user data; existing beta code keeps working until
-- the owner replaces it (new codes must be at least 8 characters).
begin;

create table if not exists public.band_beta_join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  success boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists band_beta_join_attempts_user_time_idx
  on public.band_beta_join_attempts (user_id, created_at desc);
alter table public.band_beta_join_attempts enable row level security;
revoke all on table public.band_beta_join_attempts from public, anon, authenticated;

create or replace function public.join_band_beta(p_code text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_ok boolean;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('band-beta-join:'||v_uid::text,0));
  delete from public.band_beta_join_attempts
   where user_id=v_uid and created_at<now()-interval '7 days';
  if (select count(*) from public.band_beta_join_attempts
      where user_id=v_uid and not success
        and created_at>now()-interval '1 hour')>=10 then
    return false;
  end if;
  v_ok:=exists(select 1 from public.band_settings
               where id=true and beta_join_code is not null
                 and beta_join_code=trim(coalesce(p_code,'')));
  insert into public.band_beta_join_attempts(user_id,success) values(v_uid,v_ok);
  if not v_ok then return false; end if;
  insert into public.band_beta_users(user_id) values(v_uid)
  on conflict(user_id) do nothing;
  return true;
end; $$;
revoke all on function public.join_band_beta(text) from public, anon, authenticated;
grant execute on function public.join_band_beta(text) to authenticated;

create or replace function public.band_admin_set_beta_join_code(p_code text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_code text:=trim(coalesce(p_code,''));
begin
  if v_code<>'' and char_length(v_code)<8 then
    raise exception 'BAND_BETA_CODE_TOO_SHORT' using errcode='22023';
  end if;
  update public.band_settings
     set beta_join_code=nullif(v_code,''),updated_by=v_admin,updated_at=now()
   where id=true;
  perform public.band_admin_log(v_admin,'set_beta_join_code',null,null,'{}'::jsonb);
  return true;
end; $$;
revoke all on function public.band_admin_set_beta_join_code(text) from public, anon, authenticated;
grant execute on function public.band_admin_set_beta_join_code(text) to authenticated;

create or replace function public.create_person_invite_link(p_person_id uuid)
returns table (id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_token text;
  v_id uuid;
  v_expires timestamptz := now() + interval '7 days';
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.persons p
    where p.id = p_person_id and p.owner_user_id = v_uid
  ) then
    raise exception 'PERSON_NOT_FOUND: Account not found' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('band-invite-link:'||v_uid::text,0));
  if (select count(*) from public.person_invite_links
      where owner_user_id=v_uid
        and created_at>now()-interval '1 hour')>=30 then
    raise exception 'BAND_RATE_LIMITED' using errcode = '42501';
  end if;

  v_token := rtrim(translate(encode(gen_random_bytes(32), 'base64'), '+/', '-_'), '=');

  insert into public.person_invite_links (
    person_id, owner_user_id, token_hash, expires_at, max_uses
  ) values (
    p_person_id, v_uid,
    encode(digest(v_token, 'sha256'), 'hex'),
    v_expires, 1
  )
  returning person_invite_links.id into v_id;

  return query select v_id, v_token, v_expires;
end;
$$;
revoke all on function public.create_person_invite_link(uuid) from public, anon, authenticated;
grant execute on function public.create_person_invite_link(uuid) to authenticated;

commit;
notify pgrst,'reload schema';
select true as band_owasp_top10_2025_ready;
