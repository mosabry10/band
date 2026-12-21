create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

do $$
begin
  if to_regclass('public.person_shares') is null then
    raise exception 'MISSING_PERSON_SHARES: run band-share-viewer.sql first'
      using errcode = '42P01';
  end if;
end;
$$;

create table if not exists public.person_invite_links (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null,
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  token_hash text not null unique
    check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null default (now() + interval '7 days'),
  max_uses integer not null default 1 check (max_uses between 1 and 10),
  used_count integer not null default 0 check (used_count >= 0),
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint fk_invite_link_person_owner
    foreign key (person_id, owner_user_id)
    references public.persons (id, owner_user_id)
    on delete cascade,
  constraint chk_invite_link_uses check (used_count <= max_uses)
);

create index if not exists idx_person_invite_links_owner_person
  on public.person_invite_links (owner_user_id, person_id, created_at desc);
create index if not exists idx_person_invite_links_active
  on public.person_invite_links (expires_at)
  where revoked_at is null;

alter table public.person_invite_links enable row level security;

drop policy if exists "person_invite_links_select_owner" on public.person_invite_links;
create policy "person_invite_links_select_owner" on public.person_invite_links
  for select to authenticated using (owner_user_id = auth.uid());

revoke all on table public.person_invite_links from public;
revoke all on table public.person_invite_links from anon;
revoke all on table public.person_invite_links from authenticated;
grant select on table public.person_invite_links to authenticated;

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
  where person_invite_links.id = p_link_id and person_invite_links.owner_user_id = v_uid;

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

revoke all on function public.bind_person_share_viewer() from public;
revoke all on function public.bind_person_share_viewer() from anon;
revoke all on function public.bind_person_share_viewer() from authenticated;
revoke all on function public.guard_person_share_update() from public;
revoke all on function public.guard_person_share_update() from anon;
revoke all on function public.guard_person_share_update() from authenticated;
revoke all on function public.create_person_invite_link(uuid) from public;
revoke all on function public.create_person_invite_link(uuid) from anon;
grant execute on function public.create_person_invite_link(uuid) to authenticated;
revoke all on function public.revoke_person_invite_link(uuid) from public;
revoke all on function public.revoke_person_invite_link(uuid) from anon;
grant execute on function public.revoke_person_invite_link(uuid) to authenticated;
revoke all on function public.claim_person_invite_link(text) from public;
revoke all on function public.claim_person_invite_link(text) from anon;
grant execute on function public.claim_person_invite_link(text) to authenticated;
