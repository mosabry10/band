-- Band — scoped invite claim (privacy fix)
-- One invite must activate only its own account. Logging in must not
-- activate every pending email invite for the same viewer.
-- Run once in Supabase SQL Editor after explicit owner approval.
-- Safe to rerun. Does not delete or activate any existing share.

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

-- Backward-compatible no-op: old clients called this on every login and
-- it activated ALL pending invites for the email. It must never do that.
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

revoke all on function public.claim_person_share(uuid, text) from public;
revoke all on function public.claim_person_share(uuid, text) from anon;
grant execute on function public.claim_person_share(uuid, text) to authenticated;
revoke all on function public.claim_person_shares() from public;
revoke all on function public.claim_person_shares() from anon;
grant execute on function public.claim_person_shares() to authenticated;

notify pgrst, 'reload schema';
