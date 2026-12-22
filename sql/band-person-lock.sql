-- Band person lock (experiment/trial database ONLY).
-- PIN is stored only as a bcrypt hash. Unlock is verified server-side,
-- rate-limited (5 wrong tries -> 15 minutes). Unlock stays open while the
-- user is active (heartbeat extends it) and expires 15 minutes after the
-- last activity / leaving the app.
-- While locked, restrictive RLS hides the person's categories,
-- transactions and invoices from everyone (owner included) until unlock.
begin;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.band_person_locks (
  person_id uuid primary key references public.persons(id) on delete cascade,
  owner_user_id uuid not null,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.band_person_unlock_sessions (
  person_id uuid not null references public.persons(id) on delete cascade,
  user_id uuid not null,
  expires_at timestamptz not null,
  primary key (person_id, user_id)
);

alter table public.band_person_locks enable row level security;
alter table public.band_person_unlock_sessions enable row level security;
revoke all on table public.band_person_locks,
  public.band_person_unlock_sessions from public, anon, authenticated;

create or replace function public.band_person_is_unlocked(p_person_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select not exists (
    select 1 from public.band_person_locks l where l.person_id = p_person_id
  ) or exists (
    select 1 from public.band_person_unlock_sessions s
    where s.person_id = p_person_id
      and s.user_id = auth.uid()
      and s.expires_at > now()
  );
$$;

-- Restrictive policies: ANDed with existing permissive policies.
drop policy if exists band_person_lock_guard on public.categories;
create policy band_person_lock_guard on public.categories
  as restrictive for all to authenticated
  using (public.band_person_is_unlocked(person_id))
  with check (public.band_person_is_unlocked(person_id));

drop policy if exists band_person_lock_guard on public.transactions;
create policy band_person_lock_guard on public.transactions
  as restrictive for all to authenticated
  using (public.band_person_is_unlocked(person_id))
  with check (public.band_person_is_unlocked(person_id));

drop policy if exists band_person_lock_guard on public.invoices;
create policy band_person_lock_guard on public.invoices
  as restrictive for all to authenticated
  using (public.band_person_is_unlocked(person_id))
  with check (public.band_person_is_unlocked(person_id));

-- Inventory tables too, when they already exist (either file may run first).
do $$
declare t text;
begin
  foreach t in array array['inventory_items','inventory_movements'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists band_person_lock_guard on public.%I', t);
      execute format('create policy band_person_lock_guard on public.%I
        as restrictive for all to authenticated
        using (public.band_person_is_unlocked(person_id))
        with check (public.band_person_is_unlocked(person_id))', t);
    end if;
  end loop;
end $$;

create or replace function public.band_person_lock_status()
returns table (person_id uuid, is_unlocked boolean, locked_until timestamptz)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select l.person_id,
         exists (select 1 from public.band_person_unlock_sessions s
                 where s.person_id = l.person_id and s.user_id = auth.uid()
                   and s.expires_at > now()),
         l.locked_until
  from public.band_person_locks l
  join public.persons p on p.id = l.person_id
  where l.owner_user_id = auth.uid()
     or exists (select 1 from public.person_shares sh
                where sh.person_id = l.person_id and sh.viewer_user_id = auth.uid());
$$;

create or replace function public.band_set_person_lock(p_person_id uuid, p_pin text, p_current_pin text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_owner uuid;
  v_existing public.band_person_locks%rowtype;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  if p_pin is null or length(p_pin) < 4 or length(p_pin) > 32 then
    raise exception 'BAND_LOCK_PIN_LENGTH';
  end if;
  select owner_user_id into v_owner from public.persons where id = p_person_id;
  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'BAND_LOCK_NOT_OWNER';
  end if;
  select * into v_existing from public.band_person_locks
    where person_id = p_person_id for update;
  if found then
    if v_existing.locked_until is not null and v_existing.locked_until > now() then
      return 'temp_locked';
    end if;
    if p_current_pin is null
       or extensions.crypt(p_current_pin, v_existing.pin_hash) <> v_existing.pin_hash then
      update public.band_person_locks
        set failed_attempts = failed_attempts + 1,
            locked_until = case when failed_attempts + 1 >= 5
                                then now() + interval '15 minutes' else locked_until end,
            updated_at = now()
        where person_id = p_person_id;
      return 'wrong_pin';
    end if;
    update public.band_person_locks
      set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)),
          failed_attempts = 0, locked_until = null, updated_at = now()
      where person_id = p_person_id;
  else
    insert into public.band_person_locks (person_id, owner_user_id, pin_hash)
    values (p_person_id, auth.uid(),
            extensions.crypt(p_pin, extensions.gen_salt('bf', 10)));
  end if;
  delete from public.band_person_unlock_sessions where person_id = p_person_id;
  return 'ok';
end;
$$;

create or replace function public.band_unlock_person(p_person_id uuid, p_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_lock public.band_person_locks%rowtype;
  v_expires timestamptz;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  select * into v_lock from public.band_person_locks
    where person_id = p_person_id for update;
  if not found then return 'ok'; end if;
  if v_lock.owner_user_id <> auth.uid() then
    raise exception 'BAND_LOCK_NOT_OWNER';
  end if;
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
  v_expires := now() + interval '15 minutes';
  insert into public.band_person_unlock_sessions (person_id, user_id, expires_at)
  values (p_person_id, auth.uid(), v_expires)
  on conflict (person_id, user_id) do update set expires_at = excluded.expires_at;
  return 'ok';
end;
$$;

create or replace function public.band_remove_person_lock(p_person_id uuid, p_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_lock public.band_person_locks%rowtype;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  select * into v_lock from public.band_person_locks
    where person_id = p_person_id for update;
  if not found then return 'ok'; end if;
  if v_lock.owner_user_id <> auth.uid() then
    raise exception 'BAND_LOCK_NOT_OWNER';
  end if;
  if v_lock.locked_until is not null and v_lock.locked_until > now() then
    return 'temp_locked';
  end if;
  if p_pin is null or extensions.crypt(p_pin, v_lock.pin_hash) <> v_lock.pin_hash then
    update public.band_person_locks
      set failed_attempts = failed_attempts + 1,
          locked_until = case when failed_attempts + 1 >= 5
                              then now() + interval '15 minutes' else locked_until end,
          updated_at = now()
      where person_id = p_person_id;
    return 'wrong_pin';
  end if;
  delete from public.band_person_unlock_sessions where person_id = p_person_id;
  delete from public.band_person_locks where person_id = p_person_id;
  return 'ok';
end;
$$;

create or replace function public.band_relock_person(p_person_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  delete from public.band_person_unlock_sessions
    where person_id = p_person_id and user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.band_touch_person_unlock(p_person_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_updated integer;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  update public.band_person_unlock_sessions
    set expires_at = now() + interval '15 minutes'
    where person_id = p_person_id
      and user_id = auth.uid()
      and expires_at > now()
      and exists (select 1 from public.band_person_locks l
                  where l.person_id = p_person_id
                    and l.owner_user_id = auth.uid());
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.band_person_is_unlocked(uuid),
  public.band_person_lock_status(),
  public.band_set_person_lock(uuid, text, text),
  public.band_unlock_person(uuid, text),
  public.band_remove_person_lock(uuid, text),
  public.band_relock_person(uuid),
  public.band_touch_person_unlock(uuid)
  from public, anon;
grant execute on function public.band_person_is_unlocked(uuid),
  public.band_person_lock_status(),
  public.band_set_person_lock(uuid, text, text),
  public.band_unlock_person(uuid, text),
  public.band_remove_person_lock(uuid, text),
  public.band_relock_person(uuid),
  public.band_touch_person_unlock(uuid)
  to authenticated;

select true as band_person_lock_ready;

commit;
