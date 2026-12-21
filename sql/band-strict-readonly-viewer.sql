-- ============================================================
-- Band — Strict read-only viewer permissions
-- Safe, idempotent, backward-compatible migration.
-- Run once in Supabase SQL Editor after the existing Band,
-- sharing, audit/hardening and invite-link migrations.
-- It does not delete or modify financial records.
--
-- Model: ownership is per account. A viewer may use Band
-- normally and manage only their own separate workspace. For
-- an account shared with them they receive SELECT only for
-- that account's categories/transactions and the restricted
-- shared_persons view. They cannot write, reshare or invite
-- anyone to the shared account. Sharing their own accounts
-- grants no access to accounts shared with them.
-- ============================================================

create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'user_settings','persons','categories','scan_drafts',
    'transactions','person_shares','person_invite_links'
  ] loop
    if to_regclass('public.' || v_table) is null then
      raise exception 'MISSING_TABLE: public.% does not exist; run the earlier Band migrations first', v_table
        using errcode = '42P01';
    end if;
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- Remove every existing policy on Band tables, then recreate
-- the exact allow-list below. This closes drift from permissive
-- policies added outside the reviewed migrations.
-- ------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'user_settings','persons','categories','scan_drafts',
        'transactions','person_shares','person_invite_links'
      )
  loop
    execute format('drop policy if exists %I on %I.%I',
      r.policyname, r.schemaname, r.tablename);
  end loop;
end;
$$;

alter table public.user_settings enable row level security;
alter table public.persons enable row level security;
alter table public.categories enable row level security;
alter table public.scan_drafts enable row level security;
alter table public.transactions enable row level security;
alter table public.person_shares enable row level security;
alter table public.person_invite_links enable row level security;

-- Own display/financial settings only. A viewer has no policy
-- for the account owner's settings row.
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated using (owner_user_id = auth.uid());
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated
  with check (owner_user_id = auth.uid());
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());
create policy "user_settings_delete_own" on public.user_settings
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Persons: owner CRUD only. Viewers never select this table
-- directly, so the private note cannot leak.
create policy "persons_select_own" on public.persons
  for select to authenticated using (owner_user_id = auth.uid());
create policy "persons_insert_own" on public.persons
  for insert to authenticated
  with check (owner_user_id = auth.uid());
create policy "persons_update_own" on public.persons
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());
create policy "persons_delete_own" on public.persons
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Categories: owner CRUD for own accounts; active viewer SELECT
-- only for explicitly shared accounts.
create policy "categories_select_own_or_shared_viewer" on public.categories
  for select to authenticated
  using (
    owner_user_id = auth.uid()
    or exists (
      select 1 from public.person_shares s
      where s.person_id = categories.person_id
        and s.owner_user_id = categories.owner_user_id
        and s.viewer_user_id = auth.uid()
        and s.status = 'active'
    )
  );
create policy "categories_insert_own" on public.categories
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = categories.person_id
        and p.owner_user_id = auth.uid()
    )
  );
create policy "categories_update_own" on public.categories
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = categories.person_id
        and p.owner_user_id = auth.uid()
    )
  );
create policy "categories_delete_own" on public.categories
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Scan drafts: owner only. No viewer policy at all.
create policy "scan_drafts_select_own" on public.scan_drafts
  for select to authenticated using (owner_user_id = auth.uid());
create policy "scan_drafts_insert_own" on public.scan_drafts
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = scan_drafts.person_id
        and p.owner_user_id = auth.uid()
    )
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = scan_drafts.category_id
          and c.owner_user_id = auth.uid()
          and c.person_id = scan_drafts.person_id
      )
    )
  );
create policy "scan_drafts_update_own" on public.scan_drafts
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = scan_drafts.person_id
        and p.owner_user_id = auth.uid()
    )
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = scan_drafts.category_id
          and c.owner_user_id = auth.uid()
          and c.person_id = scan_drafts.person_id
      )
    )
  );
create policy "scan_drafts_delete_own" on public.scan_drafts
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Transactions: owner CRUD for own accounts; active viewer
-- SELECT only for explicitly shared accounts.
create policy "transactions_select_own_or_shared_viewer" on public.transactions
  for select to authenticated
  using (
    owner_user_id = auth.uid()
    or exists (
      select 1 from public.person_shares s
      where s.person_id = transactions.person_id
        and s.owner_user_id = transactions.owner_user_id
        and s.viewer_user_id = auth.uid()
        and s.status = 'active'
    )
  );
create policy "transactions_insert_own" on public.transactions
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = transactions.person_id
        and p.owner_user_id = auth.uid()
    )
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = transactions.category_id
          and c.owner_user_id = auth.uid()
          and c.person_id = transactions.person_id
      )
    )
    and (
      draft_id is null
      or exists (
        select 1 from public.scan_drafts d
        where d.id = transactions.draft_id
          and d.owner_user_id = auth.uid()
          and d.person_id = transactions.person_id
      )
    )
  );
create policy "transactions_update_own" on public.transactions
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = transactions.person_id
        and p.owner_user_id = auth.uid()
    )
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = transactions.category_id
          and c.owner_user_id = auth.uid()
          and c.person_id = transactions.person_id
      )
    )
    and (
      draft_id is null
      or exists (
        select 1 from public.scan_drafts d
        where d.id = transactions.draft_id
          and d.owner_user_id = auth.uid()
          and d.person_id = transactions.person_id
      )
    )
  );
create policy "transactions_delete_own" on public.transactions
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Sharing management: only the account owner can create or
-- revoke a share. The viewer may read only their own active
-- share row. There is deliberately no UPDATE policy/grant;
-- activation happens only through the guarded claim functions.
create policy "person_shares_select_owner_or_viewer" on public.person_shares
  for select to authenticated
  using (owner_user_id = auth.uid() or viewer_user_id = auth.uid());
create policy "person_shares_insert_owner" on public.person_shares
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
   
    and exists (
      select 1 from public.persons p
      where p.id = person_shares.person_id
        and p.owner_user_id = auth.uid()
    )
  );
create policy "person_shares_delete_owner" on public.person_shares
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Invite links: owner can list links for own accounts. Create
-- and revoke happen only through owner-checked RPCs below.
-- Viewers receive no direct table access to another owner's links.
create policy "person_invite_links_select_owner" on public.person_invite_links
  for select to authenticated using (owner_user_id = auth.uid());

-- Restricted shared-account view: no private person note, and
-- only active shares for the signed-in viewer.
create or replace view public.shared_persons
with (security_barrier = true) as
select p.id, p.owner_user_id, p.name, p.is_archived, p.created_at
from public.persons p
join public.person_shares s
  on s.person_id = p.id
 and s.owner_user_id = p.owner_user_id
where s.viewer_user_id = auth.uid()
  and s.status = 'active';

-- person_balances, when present, must obey the caller's RLS.
do $$
begin
  if to_regclass('public.person_balances') is not null then
    execute 'alter view public.person_balances set (security_invoker = true)';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- Share activation guards. Direct UPDATE remains unavailable;
-- claim functions are security definer and validate the
-- confirmed viewer email / invitation token server-side.
-- ------------------------------------------------------------
create or replace function public.bind_person_share_viewer()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  new.viewer_email := lower(trim(new.viewer_email));
  if exists (
    select 1 from auth.users u
    where u.id = new.owner_user_id
      and lower(u.email) = new.viewer_email
  ) then
    raise exception 'SELF_SHARE: You cannot share an account with your own email'
      using errcode = '22023';
  end if;

  if coalesce(current_setting('band.claiming_invite_link', true), '') = '1'
     and new.status = 'active'
     and new.viewer_user_id is not null
     and new.viewer_user_id <> new.owner_user_id
     and exists (
       select 1 from auth.users u
       where u.id = new.viewer_user_id
         and lower(u.email) = new.viewer_email
         and u.email_confirmed_at is not null
     ) then
    return new;
  end if;

  new.viewer_user_id := null;
  new.status := 'pending';
  return new;
end;
$$;

drop trigger if exists trg_person_shares_bind on public.person_shares;
create trigger trg_person_shares_bind
before insert on public.person_shares
for each row execute function public.bind_person_share_viewer();

create or replace function public.guard_person_share_update()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if new.person_id <> old.person_id
     or new.owner_user_id <> old.owner_user_id
     or new.viewer_email <> old.viewer_email then
    raise exception 'SHARE_IMMUTABLE: Cancel the share and create a new invite instead'
      using errcode = '22023';
  end if;

  if new.status is distinct from old.status
     or new.viewer_user_id is distinct from old.viewer_user_id then
    if not (
      old.status = 'pending'
      and old.viewer_user_id is null
      and new.status = 'active'
      and new.viewer_user_id is not null
      and new.viewer_user_id <> new.owner_user_id
      and exists (
        select 1 from auth.users u
        where u.id = new.viewer_user_id
          and lower(u.email) = new.viewer_email
          and u.email_confirmed_at is not null
      )
      and (
        auth.uid() = new.viewer_user_id
        or coalesce(current_setting('band.claiming_invite_link', true), '') = '1'
      )
    ) then
      raise exception 'SHARE_ACTIVATION_FORBIDDEN: shares activate only for a confirmed viewer'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_person_shares_guard on public.person_shares;
create trigger trg_person_shares_guard
before update on public.person_shares
for each row execute function public.guard_person_share_update();

create or replace function public.claim_person_share(
  p_share_id uuid default null,
  p_account_name text default null
)
returns table (person_id uuid, account_name text)
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_share public.person_shares%rowtype;
  v_name text;
  v_matches integer;
begin
  if v_uid is null or v_email = '' then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and lower(u.email) = v_email
      and u.email_confirmed_at is not null
  ) then
    raise exception 'EMAIL_NOT_CONFIRMED: Confirm your email first' using errcode = '42501';
  end if;
  if p_share_id is null and nullif(trim(coalesce(p_account_name, '')), '') is null then
    raise exception 'INVITE_INVALID: Invitation does not identify an account' using errcode = '22023';
  end if;

  if p_share_id is not null then
    select s.*
      into v_share
      from public.person_shares s
     where s.id = p_share_id
       and s.viewer_email = v_email
       and s.owner_user_id <> v_uid
     for update;
    if not found then
      raise exception 'INVITE_NOT_FOUND: Invitation is not available' using errcode = '22023';
    end if;
  else
    -- Legacy email links carried only the account name. Accept them only
    -- when they identify exactly one invite for this confirmed email.
    select count(*)
      into v_matches
      from public.person_shares s
      join public.persons p on p.id = s.person_id
     where s.viewer_email = v_email
       and s.owner_user_id <> v_uid
       and p.name = trim(p_account_name)
       and (s.status = 'pending' or (s.status = 'active' and s.viewer_user_id = v_uid));
    if v_matches = 0 then
      raise exception 'INVITE_NOT_FOUND: Invitation is not available' using errcode = '22023';
    end if;
    if v_matches > 1 then
      raise exception 'INVITE_AMBIGUOUS: Ask for a new invitation link for this account' using errcode = '22023';
    end if;
    select s.*
      into v_share
      from public.person_shares s
      join public.persons p on p.id = s.person_id
     where s.viewer_email = v_email
       and s.owner_user_id <> v_uid
       and p.name = trim(p_account_name)
       and (s.status = 'pending' or (s.status = 'active' and s.viewer_user_id = v_uid))
     for update of s;
  end if;

  select p.name into v_name from public.persons p where p.id = v_share.person_id;
  if v_share.status = 'active' and v_share.viewer_user_id = v_uid then
    return query select v_share.person_id, v_name;
    return;
  end if;
  if v_share.status <> 'pending' or v_share.viewer_user_id is not null then
    raise exception 'INVITE_NOT_FOUND: Invitation is not available' using errcode = '22023';
  end if;

  update public.person_shares
     set viewer_user_id = v_uid,
         status = 'active',
         updated_at = now()
   where id = v_share.id;

  return query select v_share.person_id, v_name;
end;
$$;

-- Backward-compatible no-op: logging in must not activate every
-- pending email invite. Only claim_person_share / claim_person_invite_link
-- may activate the one invite explicitly opened.
create or replace function public.claim_person_shares()
returns integer
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  return 0;
end;
$$;

-- Invite-link RPCs reassert owner checks. Claim is the only
-- viewer-callable write path and it can only activate the
-- caller's own confirmed-email share from a valid token.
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
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.persons p
    where p.id = p_person_id and p.owner_user_id = v_uid
  ) then
    raise exception 'PERSON_NOT_FOUND: Account not found' using errcode = '42501';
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

create or replace function public.revoke_person_invite_link(p_link_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;

  update public.person_invite_links
  set revoked_at = coalesce(revoked_at, now())
  where person_invite_links.id = p_link_id
    and person_invite_links.owner_user_id = v_uid;

  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

create or replace function public.claim_person_invite_link(p_token text)
returns table (person_id uuid, account_name text)
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_link public.person_invite_links%rowtype;
  v_share public.person_shares%rowtype;
  v_share_found boolean := false;
  v_name text;
begin
  if v_uid is null or v_email = '' then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'INVITE_INVALID: Invitation link is invalid' using errcode = '22023';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and lower(u.email) = v_email
      and u.email_confirmed_at is not null
  ) then
    raise exception 'EMAIL_NOT_CONFIRMED: Confirm your email first' using errcode = '42501';
  end if;

  select *
  into v_link
  from public.person_invite_links
  where person_invite_links.token_hash = encode(digest(p_token, 'sha256'), 'hex')
  for update;

  if not found then
    raise exception 'INVITE_INVALID: Invitation link is invalid' using errcode = '22023';
  end if;
  if v_link.owner_user_id = v_uid then
    raise exception 'SELF_SHARE: You cannot use your own invitation link' using errcode = '22023';
  end if;
  if v_link.revoked_at is not null then
    raise exception 'INVITE_REVOKED: Invitation link was revoked' using errcode = '22023';
  end if;
  if v_link.expires_at <= now() then
    raise exception 'INVITE_EXPIRED: Invitation link has expired' using errcode = '22023';
  end if;

  select *
  into v_share
  from public.person_shares
  where person_shares.person_id = v_link.person_id
    and person_shares.viewer_email = v_email
  for update;
  v_share_found := found;

  if v_share_found and v_share.status = 'active' and v_share.viewer_user_id = v_uid then
    select p.name into v_name from public.persons p where p.id = v_link.person_id;
    return query select v_link.person_id, v_name;
    return;
  end if;

  if v_link.used_count >= v_link.max_uses then
    raise exception 'INVITE_USED: Invitation link has already been used' using errcode = '22023';
  end if;

  perform set_config('band.claiming_invite_link', '1', true);

  if v_share_found then
    update public.person_shares
    set viewer_user_id = v_uid,
        status = 'active',
        updated_at = now()
    where person_shares.id = v_share.id;
  else
    insert into public.person_shares (
      person_id, owner_user_id, viewer_email, viewer_user_id, status
    ) values (
      v_link.person_id, v_link.owner_user_id, v_email, v_uid, 'active'
    );
  end if;

  update public.person_invite_links
  set used_count = used_count + 1,
      last_used_at = now()
  where person_invite_links.id = v_link.id;

  select p.name into v_name from public.persons p where p.id = v_link.person_id;
  return query select v_link.person_id, v_name;
end;
$$;

-- ------------------------------------------------------------
-- Exact table grants. RLS decides which rows; grants decide
-- which operations can even be attempted through PostgREST.
-- ------------------------------------------------------------
revoke all on all tables in schema public from public;
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select, insert, update, delete on table
  public.user_settings,
  public.persons,
  public.categories,
  public.scan_drafts,
  public.transactions
to authenticated;

-- No UPDATE on shares; no direct writes on invite links/views.
grant select, insert, delete on table public.person_shares to authenticated;
grant select on table public.person_invite_links to authenticated;
grant select on table public.shared_persons to authenticated;

do $$
begin
  if to_regclass('public.person_balances') is not null then
    execute 'grant select on table public.person_balances to authenticated';
  end if;
end;
$$;

revoke all on all sequences in schema public from public;
revoke all on all sequences in schema public from anon;
grant usage, select on all sequences in schema public to authenticated;

-- Future Band objects must not inherit broad API access.
alter default privileges in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

-- ------------------------------------------------------------
-- Exact RPC execution grants. Trigger/helper functions are
-- not callable. confirm_scan_draft and restore_backup remain
-- security invoker in their reviewed definitions, so RLS and
-- owner checks apply; a viewer cannot target shared data.
-- ------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'set_updated_at',
        'guard_transaction_relations',
        'guard_scan_draft_relations',
        'guard_category_person_change',
        'guard_draft_person_change',
        'bind_person_share_viewer',
        'guard_person_share_update',
        'claim_person_shares',
        'claim_person_share',
        'create_person_invite_link',
        'revoke_person_invite_link',
        'claim_person_invite_link',
        'confirm_scan_draft',
        'restore_backup'
      )
  loop
    execute format('revoke all on function %s from public', r.signature);
    execute format('revoke all on function %s from anon', r.signature);
    execute format('revoke all on function %s from authenticated', r.signature);
  end loop;
end;
$$;

grant execute on function public.claim_person_shares() to authenticated;
grant execute on function public.claim_person_share(uuid, text) to authenticated;
grant execute on function public.create_person_invite_link(uuid) to authenticated;
grant execute on function public.revoke_person_invite_link(uuid) to authenticated;
grant execute on function public.claim_person_invite_link(text) to authenticated;

do $$
begin
  if to_regprocedure('public.confirm_scan_draft(uuid,jsonb,uuid,timestamptz,text)') is not null then
    execute 'alter function public.confirm_scan_draft(uuid,jsonb,uuid,timestamptz,text) set search_path = public, auth, extensions';
    execute 'grant execute on function public.confirm_scan_draft(uuid,jsonb,uuid,timestamptz,text) to authenticated';
  end if;
  if to_regprocedure('public.restore_backup(jsonb)') is not null then
    execute 'alter function public.restore_backup(jsonb) set search_path = public, auth, extensions';
    execute 'grant execute on function public.restore_backup(jsonb) to authenticated';
  end if;
end;
$$;

notify pgrst, 'reload schema';
