-- Band person-lock biometrics (WebAuthn) — experiment/trial database ONLY.
-- Optional face/fingerprint unlock for a locked person, verified
-- server-side by the band-webauthn Edge Function. The PIN stays the
-- always-available fallback; biometrics never replace it.
--
-- Boundaries (reviewed before building):
-- * Only the account OWNER can enrol or use biometrics for a person.
--   A shared viewer can never enrol, list, revoke, or unlock.
-- * No biometric image/template is ever stored here: only the
--   credential's public key, id, signature counter and device label.
-- * Challenges are single-use, expire in 5 minutes, and live in a
--   table no client role can read. Verification happens ONLY in the
--   Edge Function (service_role); the browser cannot mark itself
--   unlocked.
-- * A successful biometric check creates the SAME device-bound
--   unlock session as the PIN (15 minutes, heartbeat-renewed).
-- * Changing/resetting/removing the PIN deletes every enrolled
--   credential (trigger below), so a lost device cannot outlive
--   the PIN it was enrolled under.
-- * Credentials are bound to the site origin/RP id they were created
--   on (stored per row). Enrolling on a preview URL will not work
--   on the final address; re-enrol there.
begin;

do $$
begin
  if to_regclass('public.band_person_locks') is null then
    raise exception 'BAND_WEBAUTHN_PREREQ: run band-person-lock (step 21) first';
  end if;
end $$;

create table if not exists public.band_webauthn_credentials (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete cascade,
  owner_user_id uuid not null,
  credential_id text not null,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_label text not null default '',
  rp_id text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  unique (person_id, credential_id)
);

create table if not exists public.band_webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete cascade,
  owner_user_id uuid not null,
  kind text not null check (kind in ('register','authenticate')),
  challenge text not null,
  rp_id text not null,
  origin text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes'
);
create index if not exists band_webauthn_challenges_lookup
  on public.band_webauthn_challenges (person_id, owner_user_id, kind, expires_at);

alter table public.band_webauthn_credentials enable row level security;
alter table public.band_webauthn_challenges enable row level security;
revoke all on table public.band_webauthn_credentials,
  public.band_webauthn_challenges from public, anon, authenticated;

-- PIN change / reset / removal kills every enrolled credential.
create or replace function public.band_webauthn_clear_on_pin_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if tg_op = 'DELETE' or new.pin_hash is distinct from old.pin_hash then
    delete from public.band_webauthn_credentials
     where person_id = old.person_id;
    delete from public.band_webauthn_challenges
     where person_id = old.person_id;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists band_webauthn_clear_on_pin_change
  on public.band_person_locks;
create trigger band_webauthn_clear_on_pin_change
  after update of pin_hash or delete on public.band_person_locks
  for each row execute function public.band_webauthn_clear_on_pin_change();

-- Owner-only status for the UI: how many devices, and their labels.
-- Never returns credential ids or public keys to the browser.
-- enrolled counts ONLY the caller's current site origin (p_rp_id):
-- a credential enrolled on another address cannot unlock here, so
-- the gate must not offer biometrics for it. devices lists every
-- origin (with rp_id) so old-address devices can still be revoked.
-- Re-running replaces the old one-argument version.
drop function if exists public.band_webauthn_status(uuid);
create or replace function public.band_webauthn_status(
  p_person_id uuid, p_rp_id text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  select owner_user_id into v_owner from public.persons where id = p_person_id;
  if v_owner is null or v_owner <> auth.uid() then
    return jsonb_build_object('enrolled', 0, 'devices', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'enrolled', (select count(*) from public.band_webauthn_credentials
                  where person_id = p_person_id and owner_user_id = auth.uid()
                    and (p_rp_id is null or rp_id = p_rp_id)),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'label', c.device_label, 'rp_id', c.rp_id,
               'created_at', c.created_at, 'last_used_at', c.last_used_at)
             order by c.created_at)
        from public.band_webauthn_credentials c
       where c.person_id = p_person_id and c.owner_user_id = auth.uid()
    ), '[]'::jsonb));
end;
$$;

-- Owner-only revoke of one enrolled device.
create or replace function public.band_webauthn_revoke(p_credential_row_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_deleted integer;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  delete from public.band_webauthn_credentials
   where id = p_credential_row_id and owner_user_id = auth.uid();
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

-- PIN re-check for enrolment, callable ONLY by the Edge Function
-- (service_role). Same rate limit as unlock: 5 wrong -> 15 minutes.
-- Returns: ok | wrong_pin | temp_locked | not_owner | no_lock
create or replace function public.band_webauthn_verify_pin(
  p_person_id uuid, p_owner_user_id uuid, p_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_lock public.band_person_locks%rowtype;
begin
  select * into v_lock from public.band_person_locks
    where person_id = p_person_id for update;
  if not found then return 'no_lock'; end if;
  if v_lock.owner_user_id <> p_owner_user_id then return 'not_owner'; end if;
  if v_lock.locked_until is not null and v_lock.locked_until > now() then
    return 'temp_locked';
  end if;
  if p_pin is null or extensions.crypt(p_pin, v_lock.pin_hash) <> v_lock.pin_hash then
    update public.band_person_locks
      set locked_until = case when failed_attempts + 1 >= 5
                              then now() + interval '15 minutes' else locked_until end,
          failed_attempts = case when failed_attempts + 1 >= 5 then 0
                                 else failed_attempts + 1 end,
          updated_at = now()
      where person_id = p_person_id;
    return 'wrong_pin';
  end if;
  update public.band_person_locks
    set failed_attempts = 0, locked_until = null, updated_at = now()
    where person_id = p_person_id;
  return 'ok';
end;
$$;

revoke all on function public.band_webauthn_status(uuid, text),
  public.band_webauthn_revoke(uuid)
  from public, anon;
grant execute on function public.band_webauthn_status(uuid, text),
  public.band_webauthn_revoke(uuid)
  to authenticated;

-- The PIN oracle must never be reachable from a browser token.
revoke all on function public.band_webauthn_verify_pin(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.band_webauthn_verify_pin(uuid, uuid, text)
  to service_role;

-- The Edge Function runs as service_role. This project does not grant
-- table access by default, so every table it touches needs an explicit
-- grant (the same root cause previously fixed for employees/admin).
grant usage on schema public to service_role;
grant select on table public.persons, public.band_person_locks
  to service_role;
grant select, insert, update, delete
  on table public.band_webauthn_credentials,
           public.band_webauthn_challenges
  to service_role;
grant select, insert, update
  on table public.band_person_unlock_sessions
  to service_role;

select true as band_webauthn_ready;

commit;
