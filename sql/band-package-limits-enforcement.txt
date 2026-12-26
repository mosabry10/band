-- Band package limits enforcement v2.
-- Trial database «التجربه» ONLY until Mohamed approves moving the
-- experiment to the original Band project. Safe to re-run.
--
-- Why usage could show 2007/90 accounts and 2002/80 invoices:
-- band_effective_limit() returned NULL (unlimited) whenever
-- band_settings.subscriptions_enabled was false, and that switch is
-- off by default ("تفعيل حدود الاشتراكات مستقبلًا"). The usage UI
-- still displayed the plan limits, so the numbers looked enforced
-- while the database triggers were deliberately bypassed. Seeding
-- 2000 test persons/invoices therefore succeeded.
--
-- This step:
-- * turns subscriptions_enabled ON (trial only) so plan limits apply;
-- * keeps require_subscription untouched (that separate switch
--   controls read-only-after-expiry, not package limits);
-- * falls back to the free plan limits when a trial/paid period has
--   ended, instead of keeping the paid plan limits forever;
-- * fails closed (limit 0) when the entitled plan row is missing,
--   instead of treating a missing plan as unlimited;
-- * applies a per-user override for its own kind even while the
--   master switch is off, without leaking the other kind's limit;
-- * counts accounts the same way the usage UI does (non-archived
--   persons) and blocks un-archiving / owner transfer past the limit;
-- * serialises concurrent inserts per owner with an advisory
--   transaction lock so two parallel inserts cannot both pass a
--   count check at limit-1;
-- * enforces the storage limit on invoice insert AND file_size /
--   owner update, not only on insert.
-- Existing rows above a limit are never deleted or hidden; only new
-- rows (or un-archiving) are refused until usage drops or the plan
-- is upgraded. Reads and edits of existing rows keep working.
begin;

do $$
begin
  if to_regclass('public.band_settings') is null
     or to_regclass('public.band_plans') is null
     or to_regclass('public.band_user_limits') is null
     or to_regclass('public.persons') is null
     or to_regclass('public.invoices') is null then
    raise exception 'MISSING_PREREQUISITE: run the admin suite first'
      using errcode='42P01';
  end if;
end $$;

alter table public.band_settings
  add column if not exists subscriptions_enabled boolean not null default false;
alter table public.band_plans
  add column if not exists storage_mb_limit integer
    check (storage_mb_limit is null or storage_mb_limit >= 0);
alter table public.band_user_limits
  add column if not exists accounts_limit_override integer
    check (accounts_limit_override is null or accounts_limit_override >= 0),
  add column if not exists invoices_limit_override integer
    check (invoices_limit_override is null or invoices_limit_override >= 0),
  add column if not exists storage_mb_override integer
    check (storage_mb_override is null or storage_mb_override >= 0),
  add column if not exists subscription_status text not null default 'free',
  add column if not exists subscription_ends_at timestamptz,
  add column if not exists trial_ends_at timestamptz;
alter table public.persons
  add column if not exists is_archived boolean not null default false;
alter table public.invoices
  add column if not exists file_size bigint;

create or replace function public.band_effective_limit(p_user uuid, p_kind text)
returns integer
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_enabled boolean;
  v_override integer;
  v_plan_code text;
  v_status text;
  v_entitled boolean;
  v_limit integer;
  v_found boolean;
begin
  if p_user is null or p_kind not in ('accounts','invoices','storage') then
    return 0;
  end if;
  select coalesce(s.subscriptions_enabled, false) into v_enabled
  from public.band_settings s where s.id = true;
  select case p_kind
           when 'accounts' then l.accounts_limit_override
           when 'invoices' then l.invoices_limit_override
           else l.storage_mb_override end,
         coalesce(l.plan_code, 'free'),
         coalesce(l.subscription_status, 'free'),
         case
           when coalesce(l.subscription_status,'free') = 'trial'
             then coalesce(l.trial_ends_at, l.subscription_ends_at) > now()
           when coalesce(l.subscription_status,'free') = 'active'
             then l.subscription_ends_at is null
                  or l.subscription_ends_at > now()
           when coalesce(l.subscription_status,'free') = 'free'
             then coalesce(l.plan_code,'free') = 'free'
           else false
         end
    into v_override, v_plan_code, v_status, v_entitled
  from (select 1) x
  left join public.band_user_limits l on l.user_id = p_user;

  -- Master switch off: plan limits do not apply, but an explicit
  -- per-user override for this exact kind still does.
  if not coalesce(v_enabled, false) then
    return v_override;
  end if;
  if v_override is not null then
    return v_override;
  end if;

  if not coalesce(v_entitled, false) then
    v_plan_code := 'free';
  end if;
  select case p_kind
           when 'accounts' then pl.accounts_limit
           when 'invoices' then pl.invoices_limit
           else pl.storage_mb_limit end,
         true
    into v_limit, v_found
  from public.band_plans pl where pl.code = v_plan_code;
  if not coalesce(v_found, false) and v_plan_code <> 'free' then
    select case p_kind
             when 'accounts' then pl.accounts_limit
             when 'invoices' then pl.invoices_limit
             else pl.storage_mb_limit end,
           true
      into v_limit, v_found
    from public.band_plans pl where pl.code = 'free';
  end if;
  -- A missing plan row must never silently mean "unlimited".
  -- A present plan with a NULL limit still means unlimited.
  if not coalesce(v_found, false) then
    return 0;
  end if;
  return v_limit;
end;
$$;
revoke all on function public.band_effective_limit(uuid,text)
  from public, anon, authenticated;

create or replace function public.band_enforce_person_limit()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_limit integer;
  v_count bigint;
begin
  if coalesce(new.is_archived, false) then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and not coalesce(old.is_archived, false)
     and old.owner_user_id is not distinct from new.owner_user_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-limit:accounts:' || new.owner_user_id::text, 0));
  v_limit := public.band_effective_limit(new.owner_user_id, 'accounts');
  if v_limit is null then
    return new;
  end if;
  select count(*) into v_count
  from public.persons p
  where p.owner_user_id = new.owner_user_id
    and not coalesce(p.is_archived, false)
    and p.id is distinct from new.id;
  if v_count >= v_limit then
    raise exception 'BAND_ACCOUNT_LIMIT_REACHED' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.band_enforce_person_limit()
  from public, anon, authenticated;
drop trigger if exists band_person_limit on public.persons;
create trigger band_person_limit
  before insert or update of owner_user_id, is_archived on public.persons
  for each row execute function public.band_enforce_person_limit();

create or replace function public.band_enforce_invoice_limit()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_limit integer;
  v_storage_mb integer;
  v_count bigint;
  v_used bigint;
begin
  if tg_op = 'UPDATE'
     and old.owner_user_id is not distinct from new.owner_user_id
     and coalesce(new.file_size,0) <= coalesce(old.file_size,0) then
    return new;
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-limit:invoices:' || new.owner_user_id::text, 0));
  v_limit := public.band_effective_limit(new.owner_user_id, 'invoices');
  if v_limit is not null then
    select count(*) into v_count
    from public.invoices i
    where i.owner_user_id = new.owner_user_id
      and i.id is distinct from new.id;
    if v_count >= v_limit then
      raise exception 'BAND_INVOICE_LIMIT_REACHED' using errcode='23514';
    end if;
  end if;
  v_storage_mb := public.band_effective_limit(new.owner_user_id, 'storage');
  if v_storage_mb is not null then
    select coalesce(sum(coalesce(i.file_size,0)),0) into v_used
    from public.invoices i
    where i.owner_user_id = new.owner_user_id
      and i.id is distinct from new.id;
    if v_used + coalesce(new.file_size,0) > v_storage_mb::bigint * 1048576 then
      raise exception 'BAND_STORAGE_LIMIT_REACHED' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.band_enforce_invoice_limit()
  from public, anon, authenticated;
drop trigger if exists band_invoice_limit on public.invoices;
create trigger band_invoice_limit
  before insert or update of owner_user_id, file_size on public.invoices
  for each row execute function public.band_enforce_invoice_limit();

-- Trial activation: package limits apply from now on. Existing
-- over-limit test data stays readable/editable; new persons and
-- invoices are refused until usage is under the plan limit, an
-- override is set, the plan is upgraded, or the owner turns
-- "تفعيل حدود الاشتراكات" off again in the admin dashboard.
update public.band_settings
set subscriptions_enabled = true
where id = true;

commit;
notify pgrst, 'reload schema';
select true as band_package_limits_enforcement_ready,
  coalesce((select subscriptions_enabled from public.band_settings
            where id = true), false) as subscriptions_enabled,
  exists (select 1 from pg_trigger
          where tgname = 'band_person_limit'
            and tgrelid = 'public.persons'::regclass
            and not tgisinternal) as person_limit_trigger_ready,
  exists (select 1 from pg_trigger
          where tgname = 'band_invoice_limit'
            and tgrelid = 'public.invoices'::regclass
            and not tgisinternal) as invoice_limit_trigger_ready;
