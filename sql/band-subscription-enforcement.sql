-- Band subscription enforcement (experiment/trial database «التجربه» ONLY,
-- never the original until Mohamed approves moving the experiment).
-- Run after band-self-service-subscriptions.sql (activation step 17);
-- documented as activation step 21 so it also runs after the hardening
-- steps. Safe to re-run; re-run it after installing an optional module
-- (inventory) if that module was installed after this file.
--
-- Model:
-- * Enforcement is active only when BOTH subscriptions_enabled and
--   require_subscription are on in band_settings. Turning either off
--   restores today's behaviour immediately; no data is touched.
-- * An expired/cancelled/past-due owner (or an ended trial) cannot
--   WRITE own custody data: persons, categories, transactions,
--   scan_drafts, invoices, person_shares, person_invite_links and,
--   when present, inventory_items/inventory_movements, plus invoice
--   and document files in storage.
-- * Reads are NOT restricted here: the owner keeps seeing own data and
--   a viewer keeps seeing a followed account read-only without paying
--   (the viewer's own writes are judged by the viewer's subscription,
--   never by the followed owner's).
-- * Restrictive RLS policies cover direct table/storage writes. A
--   BEFORE trigger with the same rule covers SECURITY DEFINER RPCs
--   (restore_backup, confirm_scan_draft, band_inventory_move, invite
--   link create/revoke, trash restore), which bypass RLS by design.
--   The trigger only fires when the row owner is the caller, so a
--   viewer claiming an invite and an admin acting on another user
--   are unaffected; calls with no auth.uid() (SQL editor, service
--   role) are unaffected.
-- * Subscription requests, starting a trial, support and feedback
--   stay writable so an expired user can pay or ask for help.
-- * Rejection is one generic code, BAND_SUBSCRIPTION_REQUIRED
--   (42501); the UI maps it to a generic message and never shows the
--   raw database error.
begin;

do $$
begin
  if to_regclass('public.band_settings') is null
     or to_regclass('public.band_user_limits') is null
     or to_regclass('public.band_plans') is null
     or to_regclass('public.persons') is null
     or not exists (select 1 from information_schema.columns
       where table_schema='public' and table_name='band_settings'
         and column_name='require_subscription')
     or not exists (select 1 from pg_proc
       where proname='band_is_admin'
         and pronamespace='public'::regnamespace) then
    raise exception 'MISSING_PREREQUISITE: run the admin suite and band-self-service-subscriptions.sql first'
      using errcode='42P01';
  end if;
end $$;

-- Single source of truth for "may this user write own data now".
create or replace function public.band_subscription_write_allowed(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select case
    when p_user is null then false
    -- Only answer about the caller (or for an admin caller), so the
    -- function cannot be used to probe other users' subscriptions.
    when auth.uid() is not null
         and p_user is distinct from auth.uid()
         and not public.band_is_admin(auth.uid()) then false
    when public.band_is_admin(p_user) then true
    else coalesce((
      select case
        when not coalesce(s.subscriptions_enabled,false)
          or not coalesce(s.require_subscription,false) then true
        when coalesce(l.subscription_status,'free')='trial'
          and l.trial_ends_at > now() then true
        when coalesce(l.subscription_status,'free')='active'
          and (l.subscription_ends_at is null
               or l.subscription_ends_at > now()) then true
        when coalesce(l.subscription_status,'free')='free'
          and coalesce(l.plan_code,'free')='free'
          and exists (select 1 from public.band_plans p
            where p.code='free' and p.is_active and not p.is_paid)
          then true
        else false
      end
      from public.band_settings s
      left join public.band_user_limits l on l.user_id = p_user
      where s.id = true
    ), true)
  end;
$$;
revoke all on function public.band_subscription_write_allowed(uuid)
  from public, anon, authenticated;
-- RLS policy expressions run as the caller, so authenticated needs it.
grant execute on function public.band_subscription_write_allowed(uuid)
  to authenticated;

-- Keep the catalog state consistent with enforcement: access_allowed
-- must not say "ended" while writes are still allowed because
-- subscriptions are switched off.
create or replace function public.band_subscription_state(p_user uuid)
returns jsonb language sql stable security definer set search_path=public,auth as $$
 select jsonb_build_object(
  'enabled',coalesce(s.subscriptions_enabled,false),'require_subscription',coalesce(s.require_subscription,false),
  'trial_days',coalesce(s.trial_days,14),'trial_plan_code',s.trial_plan_code,
  'payment_instructions',s.payment_instructions,'payment_instructions_en',s.payment_instructions_en,
  'plan_code',coalesce(l.plan_code,'free'),'status',coalesce(l.subscription_status,'free'),
  'trial_started_at',l.trial_started_at,'trial_ends_at',l.trial_ends_at,
  'starts_at',l.subscription_started_at,'ends_at',l.subscription_ends_at,
  'trial_available',l.trial_started_at is null and coalesce(s.trial_days,0)>0,
  'write_allowed',public.band_subscription_write_allowed(p_user),
  'access_allowed',public.band_subscription_write_allowed(p_user))
 from public.band_settings s left join public.band_user_limits l on l.user_id=p_user where s.id=true;
$$;
revoke all on function public.band_subscription_state(uuid) from public,anon,authenticated;

-- Backstop for SECURITY DEFINER RPCs, which bypass RLS.
create or replace function public.band_guard_subscription_write()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_owner := nullif(coalesce(
    to_jsonb(new)->>'owner_user_id',
    to_jsonb(old)->>'owner_user_id'), '')::uuid;
  if v_owner is not null and v_owner = auth.uid()
     and not public.band_subscription_write_allowed(auth.uid()) then
    raise exception 'BAND_SUBSCRIPTION_REQUIRED' using errcode='42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.band_guard_subscription_write()
  from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'persons','categories','transactions','scan_drafts','invoices',
    'person_shares','person_invite_links',
    'inventory_items','inventory_movements']
  loop
    if to_regclass('public.' || t) is null then
      continue; -- optional module (e.g. inventory) not installed yet
    end if;
    execute format(
      'drop policy if exists band_subscription_write_guard_insert on public.%I', t);
    execute format(
      'create policy band_subscription_write_guard_insert on public.%I
         as restrictive for insert to authenticated
         with check (owner_user_id is distinct from auth.uid()
                     or public.band_subscription_write_allowed(auth.uid()))', t);
    execute format(
      'drop policy if exists band_subscription_write_guard_update on public.%I', t);
    execute format(
      -- USING stays true so an expired owner's update reaches the
      -- WITH CHECK / trigger and fails loudly instead of silently
      -- matching zero rows; the permissive owner policy still applies.
      'create policy band_subscription_write_guard_update on public.%I
         as restrictive for update to authenticated
         using (true)
         with check (owner_user_id is distinct from auth.uid()
                     or public.band_subscription_write_allowed(auth.uid()))', t);
    execute format(
      'drop policy if exists band_subscription_write_guard_delete on public.%I', t);
    execute format(
      -- DELETE has no WITH CHECK; USING true lets the guard trigger
      -- raise BAND_SUBSCRIPTION_REQUIRED instead of a silent 0 rows.
      'create policy band_subscription_write_guard_delete on public.%I
         as restrictive for delete to authenticated
         using (true)', t);
    execute format(
      'drop trigger if exists band_subscription_write_guard on public.%I', t);
    execute format(
      'create trigger band_subscription_write_guard
         before insert or update or delete on public.%I
         for each row execute function public.band_guard_subscription_write()', t);
  end loop;

  -- Invoice/document files: writes under the caller's own folder only.
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists band_subscription_write_guard_insert on storage.objects';
    execute $p$create policy band_subscription_write_guard_insert on storage.objects
      as restrictive for insert to authenticated
      with check (bucket_id not in ('band-invoices','band-documents')
        or coalesce((storage.foldername(name))[1],'') is distinct from auth.uid()::text
        or public.band_subscription_write_allowed(auth.uid()))$p$;
    execute 'drop policy if exists band_subscription_write_guard_update on storage.objects';
    execute $p$create policy band_subscription_write_guard_update on storage.objects
      as restrictive for update to authenticated
      using (bucket_id not in ('band-invoices','band-documents')
        or coalesce((storage.foldername(name))[1],'') is distinct from auth.uid()::text
        or public.band_subscription_write_allowed(auth.uid()))
      with check (bucket_id not in ('band-invoices','band-documents')
        or coalesce((storage.foldername(name))[1],'') is distinct from auth.uid()::text
        or public.band_subscription_write_allowed(auth.uid()))$p$;
    execute 'drop policy if exists band_subscription_write_guard_delete on storage.objects';
    execute $p$create policy band_subscription_write_guard_delete on storage.objects
      as restrictive for delete to authenticated
      using (bucket_id not in ('band-invoices','band-documents')
        or coalesce((storage.foldername(name))[1],'') is distinct from auth.uid()::text
        or public.band_subscription_write_allowed(auth.uid()))$p$;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
select true as band_subscription_enforcement_ready,
  exists (select 1 from pg_policies
    where schemaname='public' and tablename='persons'
      and policyname='band_subscription_write_guard_insert')
    as persons_write_guard_ready;
