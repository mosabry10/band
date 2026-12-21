-- Band — نسخة تجربة وتعديلات
-- Phase 1 only: workspace + accounting foundation schema.
-- DO NOT run on production without Mohamed's explicit approval, a verified
-- backup/restore rehearsal, and a production schema snapshot.
-- Additive and reversible: existing persons/categories/transactions/invoices
-- rows and owner_user_id remain authoritative. This file creates no journal
-- entries and converts no historical advance transaction into accounting.

begin;

do $$
begin
  if to_regclass('public.journal_entries') is not null
     or to_regclass('public.journal_lines') is not null
     or to_regclass('public.roles') is not null
     or to_regclass('public.permissions') is not null then
    raise exception 'PHASE1_SUPERSEDED_SCHEMA_PRESENT: later-phase accounting schema already exists; do not mix migrations';
  end if;
  if to_regclass('public.persons') is null
     or to_regclass('public.categories') is null
     or to_regclass('public.transactions') is null
     or to_regclass('public.invoices') is null then
    raise exception 'PHASE1_EXISTING_TABLES_MISSING';
  end if;
end $$;

create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 1 and 160),
  is_personal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists organizations_one_personal_per_owner
  on public.organizations(owner_user_id) where is_personal;
create index if not exists organizations_owner_idx
  on public.organizations(owner_user_id);

-- Phase 1 membership foundation only. Full role/permission management is
-- Phase 2; member rows are created by the workspace RPCs below, not by
-- direct client writes.
create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_code text not null default 'member'
    check (role_code in ('owner','member','viewer')),
  status text not null default 'active'
    check (status in ('active','disabled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);
create unique index if not exists organization_members_one_owner
  on public.organization_members(organization_id) where role_code='owner';
create index if not exists organization_members_user_idx
  on public.organization_members(user_id,status);

create table if not exists public.currencies (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null check (code ~ '^[A-Z]{3}$'),
  name_ar text not null check (char_length(trim(name_ar)) > 0),
  name_en text not null check (char_length(trim(name_en)) > 0),
  decimal_places integer not null default 2 check (decimal_places between 0 and 3),
  is_active boolean not null default true,
  is_system_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id,code)
);

create table if not exists public.accounting_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  base_currency_code text not null default 'EGP',
  fiscal_year_start_month integer not null default 1
    check (fiscal_year_start_month between 1 and 12),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id,base_currency_code)
    references public.currencies(organization_id,code) on delete restrict
);

create table if not exists public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  from_currency_code text not null,
  to_currency_code text not null,
  rate numeric(24,10) not null check (rate > 0),
  effective_at timestamptz not null default now(),
  source text not null default 'manual' check (char_length(trim(source)) > 0),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_currency_code <> to_currency_code),
  unique (organization_id,from_currency_code,to_currency_code,effective_at),
  foreign key (organization_id,from_currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  foreign key (organization_id,to_currency_code)
    references public.currencies(organization_id,code) on delete restrict
);
create index if not exists exchange_rates_lookup_idx
  on public.exchange_rates(organization_id,from_currency_code,to_currency_code,effective_at desc);

create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null check (char_length(trim(code)) between 1 and 40),
  name_ar text not null check (char_length(trim(name_ar)) > 0),
  name_en text,
  account_type text not null
    check (account_type in ('asset','liability','equity','revenue','expense')),
  parent_id uuid,
  currency_code text,
  is_template boolean not null default false,
  is_postable boolean not null default true,
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,code),
  unique (organization_id,id),
  foreign key (organization_id,parent_id)
    references public.chart_of_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  check (parent_id is null or parent_id <> id),
  check (archived_at is null or not is_active)
);
create index if not exists chart_of_accounts_org_parent_idx
  on public.chart_of_accounts(organization_id,parent_id);
create index if not exists chart_of_accounts_org_type_idx
  on public.chart_of_accounts(organization_id,account_type,is_active);

create table if not exists public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (organization_id,starts_on,ends_on)
);
create index if not exists accounting_periods_org_dates_idx
  on public.accounting_periods(organization_id,starts_on,ends_on);

-- Nullable links only. No existing row is deleted, renamed, converted, or
-- given a new owner. scan_drafts is linked too when present (Phase 0 map).
alter table public.persons
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.categories
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.transactions
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.invoices
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;
do $$
begin
  if to_regclass('public.scan_drafts') is not null then
    execute 'alter table public.scan_drafts add column if not exists organization_id uuid references public.organizations(id) on delete set null';
  end if;
end $$;
create index if not exists persons_organization_idx on public.persons(organization_id);
create index if not exists categories_organization_idx on public.categories(organization_id);
create index if not exists transactions_organization_idx on public.transactions(organization_id);
create index if not exists invoices_organization_idx on public.invoices(organization_id);
do $$
begin
  if to_regclass('public.scan_drafts') is not null then
    execute 'create index if not exists scan_drafts_organization_idx on public.scan_drafts(organization_id)';
  end if;
end $$;

create or replace function public.band_phase1_is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and exists (
    select 1 from public.organization_members m
    where m.organization_id=p_org and m.user_id=auth.uid() and m.status='active'
  );
$$;
create or replace function public.band_phase1_is_org_owner(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and exists (
    select 1
    from public.organizations o
    join public.organization_members m
      on m.organization_id=o.id and m.user_id=o.owner_user_id
    where o.id=p_org and o.owner_user_id=auth.uid()
      and m.role_code='owner' and m.status='active'
  );
$$;
revoke all on function public.band_phase1_is_org_member(uuid),
  public.band_phase1_is_org_owner(uuid) from public,anon;
grant execute on function public.band_phase1_is_org_member(uuid),
  public.band_phase1_is_org_owner(uuid) to authenticated;

create or replace function public.band_phase1_touch_updated_at()
returns trigger language plpgsql set search_path=public as $$
begin
  new.updated_at:=now();
  return new;
end $$;
revoke all on function public.band_phase1_touch_updated_at() from public,anon,authenticated;

create or replace function public.band_phase1_guard_immutable_identity()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_table_name='organizations' then
    if new.id<>old.id or new.owner_user_id<>old.owner_user_id
       or new.is_personal<>old.is_personal then
      raise exception 'WORKSPACE_IDENTITY_IMMUTABLE' using errcode='42501';
    end if;
  elsif new.organization_id<>old.organization_id then
    raise exception 'ORGANIZATION_ID_IMMUTABLE' using errcode='42501';
  end if;
  if tg_table_name='currencies' then
    if new.code<>old.code then
      raise exception 'CURRENCY_CODE_IMMUTABLE' using errcode='42501';
    end if;
  elsif tg_table_name='chart_of_accounts' then
    if new.code<>old.code or new.account_type<>old.account_type then
      raise exception 'CHART_IDENTITY_IMMUTABLE' using errcode='42501';
    end if;
  elsif tg_table_name='accounting_periods' then
    if new.starts_on<>old.starts_on or new.ends_on<>old.ends_on then
      raise exception 'ACCOUNTING_PERIOD_DATES_IMMUTABLE' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.band_phase1_guard_immutable_identity()
  from public,anon,authenticated;

create or replace function public.band_phase1_guard_chart_parent()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_parent_type text; v_cursor uuid; v_guard integer:=0;
begin
  if new.parent_id is null then return new; end if;
  select account_type into v_parent_type
  from public.chart_of_accounts
  where organization_id=new.organization_id and id=new.parent_id;
  if not found then raise exception 'CHART_PARENT_NOT_IN_WORKSPACE' using errcode='23503'; end if;
  if v_parent_type <> new.account_type then
    raise exception 'CHART_PARENT_TYPE_MISMATCH' using errcode='23514';
  end if;
  v_cursor:=new.parent_id;
  while v_cursor is not null loop
    v_guard:=v_guard+1;
    if v_cursor=new.id or v_guard>100 then
      raise exception 'CHART_PARENT_CYCLE' using errcode='23514';
    end if;
    select parent_id into v_cursor from public.chart_of_accounts
    where organization_id=new.organization_id and id=v_cursor;
  end loop;
  return new;
end $$;
revoke all on function public.band_phase1_guard_chart_parent() from public,anon,authenticated;

create or replace function public.band_phase1_guard_period_overlap()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  -- Serialize period writes per workspace for the whole transaction, so two
  -- concurrent inserts/updates cannot both pass the overlap check below.
  -- Different organizations use different keys and do not block each other.
  -- On an organization change, lock both workspaces in a stable order.
  if tg_op='UPDATE' and old.organization_id is distinct from new.organization_id then
    perform pg_advisory_xact_lock(
      hashtextextended('band_phase1_period:'||least(old.organization_id::text,new.organization_id::text),0));
    perform pg_advisory_xact_lock(
      hashtextextended('band_phase1_period:'||greatest(old.organization_id::text,new.organization_id::text),0));
  else
    perform pg_advisory_xact_lock(
      hashtextextended('band_phase1_period:'||new.organization_id::text,0));
  end if;
  if exists (
    select 1 from public.accounting_periods p
    where p.organization_id=new.organization_id and p.id<>new.id
      and daterange(p.starts_on,p.ends_on,'[]') && daterange(new.starts_on,new.ends_on,'[]')
  ) then
    raise exception 'ACCOUNTING_PERIOD_OVERLAP' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function public.band_phase1_guard_period_overlap() from public,anon,authenticated;

-- Existing advance rows may link only to a workspace owned by the same
-- owner_user_id in Phase 1. Workspace membership therefore cannot expose
-- persons, private notes, categories, transactions, or invoices.
create or replace function public.band_phase1_guard_org_link()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.organization_id is null and new.owner_user_id is not null then
    select id into new.organization_id
    from public.organizations
    where owner_user_id=new.owner_user_id and is_personal
    limit 1;
  end if;
  if new.organization_id is not null and not exists (
    select 1 from public.organizations o
    where o.id=new.organization_id and o.owner_user_id=new.owner_user_id
  ) then
    raise exception 'ORGANIZATION_LINK_OWNER_MISMATCH' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function public.band_phase1_guard_org_link() from public,anon,authenticated;

do $$
declare t text;
begin
  foreach t in array array['organizations','organization_members','currencies',
    'accounting_settings','chart_of_accounts','accounting_periods'] loop
    execute format('drop trigger if exists band_phase1_touch on public.%I',t);
    execute format('create trigger band_phase1_touch before update on public.%I for each row execute function public.band_phase1_touch_updated_at()',t);
  end loop;
  foreach t in array array['organizations','accounting_settings','currencies',
    'chart_of_accounts','accounting_periods'] loop
    execute format('drop trigger if exists band_phase1_guard_identity on public.%I',t);
    execute format('create trigger band_phase1_guard_identity before update on public.%I for each row execute function public.band_phase1_guard_immutable_identity()',t);
  end loop;
  foreach t in array array['persons','categories','transactions','invoices'] loop
    execute format('drop trigger if exists band_phase1_guard_org_link on public.%I',t);
    execute format('create trigger band_phase1_guard_org_link before insert or update of organization_id,owner_user_id on public.%I for each row execute function public.band_phase1_guard_org_link()',t);
  end loop;
  if to_regclass('public.scan_drafts') is not null then
    execute 'drop trigger if exists band_phase1_guard_org_link on public.scan_drafts';
    execute 'create trigger band_phase1_guard_org_link before insert or update of organization_id,owner_user_id on public.scan_drafts for each row execute function public.band_phase1_guard_org_link()';
  end if;
end $$;
drop trigger if exists band_phase1_guard_chart_parent on public.chart_of_accounts;
create trigger band_phase1_guard_chart_parent
  before insert or update of organization_id,parent_id,account_type
  on public.chart_of_accounts for each row
  execute function public.band_phase1_guard_chart_parent();
drop trigger if exists band_phase1_guard_period_overlap on public.accounting_periods;
create trigger band_phase1_guard_period_overlap
  before insert or update of organization_id,starts_on,ends_on
  on public.accounting_periods for each row
  execute function public.band_phase1_guard_period_overlap();

create or replace function public.band_phase1_seed_workspace(
  p_org uuid, p_base_currency text default 'EGP')
returns void language plpgsql security definer set search_path=public as $$
declare
  v_base text:=upper(trim(coalesce(p_base_currency,'EGP')));
  v_parent uuid;
begin
  if v_base not in ('EGP','USD','EUR','GBP','SAR','AED','KWD') then
    raise exception 'PHASE1_BASE_CURRENCY_NOT_SEEDED' using errcode='23514';
  end if;
  insert into public.currencies(
    organization_id,code,name_ar,name_en,decimal_places,is_system_seed) values
   (p_org,'EGP','جنيه مصري','Egyptian pound',2,true),
   (p_org,'USD','دولار أمريكي','US dollar',2,true),
   (p_org,'EUR','يورو','Euro',2,true),
   (p_org,'GBP','جنيه إسترليني','Pound sterling',2,true),
   (p_org,'SAR','ريال سعودي','Saudi riyal',2,true),
   (p_org,'AED','درهم إماراتي','UAE dirham',2,true),
   (p_org,'KWD','دينار كويتي','Kuwaiti dinar',3,true)
  on conflict(organization_id,code) do nothing;

  insert into public.accounting_settings(organization_id,base_currency_code)
  values(p_org,v_base)
  on conflict(organization_id) do nothing;

  -- Template accounts only: no opening balances and no financial records.
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,currency_code,is_template,is_postable) values
   (p_org,'1000','الأصول','Assets','asset',v_base,true,false),
   (p_org,'2000','الالتزامات','Liabilities','liability',v_base,true,false),
   (p_org,'3000','حقوق الملكية','Equity','equity',v_base,true,false),
   (p_org,'4000','الإيرادات','Revenue','revenue',v_base,true,false),
   (p_org,'5000','المصروفات','Expenses','expense',v_base,true,false)
  on conflict(organization_id,code) do nothing;

  select id into v_parent from public.chart_of_accounts
   where organization_id=p_org and code='1000';
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,parent_id,currency_code,is_template,is_postable) values
   (p_org,'1010','النقدية والخزينة','Cash and treasury','asset',v_parent,v_base,true,true),
   (p_org,'1020','البنوك','Banks','asset',v_parent,v_base,true,true),
   (p_org,'1030','عُهد لدى الأشخاص','Advances with people','asset',v_parent,v_base,true,true)
  on conflict(organization_id,code) do nothing;

  select id into v_parent from public.chart_of_accounts
   where organization_id=p_org and code='2000';
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,parent_id,currency_code,is_template,is_postable) values
   (p_org,'2010','مستحقات','Payables','liability',v_parent,v_base,true,true)
  on conflict(organization_id,code) do nothing;

  select id into v_parent from public.chart_of_accounts
   where organization_id=p_org and code='3000';
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,parent_id,currency_code,is_template,is_postable) values
   (p_org,'3010','رأس المال','Capital','equity',v_parent,v_base,true,true)
  on conflict(organization_id,code) do nothing;

  select id into v_parent from public.chart_of_accounts
   where organization_id=p_org and code='4000';
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,parent_id,currency_code,is_template,is_postable) values
   (p_org,'4010','إيرادات تشغيلية','Operating revenue','revenue',v_parent,v_base,true,true),
   (p_org,'4020','أرباح فروق عملة','FX gains','revenue',v_parent,v_base,true,true)
  on conflict(organization_id,code) do nothing;

  select id into v_parent from public.chart_of_accounts
   where organization_id=p_org and code='5000';
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,parent_id,currency_code,is_template,is_postable) values
   (p_org,'5010','مصروفات تشغيلية','Operating expenses','expense',v_parent,v_base,true,true),
   (p_org,'5020','خسائر فروق عملة','FX losses','expense',v_parent,v_base,true,true)
  on conflict(organization_id,code) do nothing;

  insert into public.accounting_periods(organization_id,name,starts_on,ends_on)
  select
    p_org,
    extract(year from current_date)::text,
    make_date(extract(year from current_date)::int,1,1),
    make_date(extract(year from current_date)::int,12,31)
  where not exists (
    select 1 from public.accounting_periods p
    where p.organization_id=p_org
      and daterange(p.starts_on,p.ends_on,'[]') &&
          daterange(make_date(extract(year from current_date)::int,1,1),
                    make_date(extract(year from current_date)::int,12,31),'[]'));
end $$;
revoke all on function public.band_phase1_seed_workspace(uuid,text)
  from public,anon,authenticated;

create or replace function public.band_phase1_link_existing_rows(
  p_user uuid, p_org uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_persons int; v_categories int; v_transactions int; v_invoices int; v_drafts int:=0;
begin
  update public.persons set organization_id=p_org
   where owner_user_id=p_user and organization_id is null;
  get diagnostics v_persons=row_count;
  update public.categories set organization_id=p_org
   where owner_user_id=p_user and organization_id is null;
  get diagnostics v_categories=row_count;
  update public.transactions set organization_id=p_org
   where owner_user_id=p_user and organization_id is null;
  get diagnostics v_transactions=row_count;
  update public.invoices set organization_id=p_org
   where owner_user_id=p_user and organization_id is null;
  get diagnostics v_invoices=row_count;
  if to_regclass('public.scan_drafts') is not null then
    execute 'update public.scan_drafts set organization_id=$1 where owner_user_id=$2 and organization_id is null'
      using p_org,p_user;
    get diagnostics v_drafts=row_count;
  end if;
  return jsonb_build_object(
    'persons',v_persons,'categories',v_categories,
    'transactions',v_transactions,'invoices',v_invoices,'scan_drafts',v_drafts);
end $$;
revoke all on function public.band_phase1_link_existing_rows(uuid,uuid)
  from public,anon,authenticated;

create or replace function public.ensure_my_workspace(
  p_name text default 'مساحة عملي')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('band-phase1-personal:'||v_uid::text,0));
  select id into v_org from public.organizations
   where owner_user_id=v_uid and is_personal limit 1;
  if v_org is null then
    insert into public.organizations(owner_user_id,name,is_personal)
    values(v_uid,coalesce(nullif(trim(p_name),''),'مساحة عملي'),true)
    returning id into v_org;
  end if;
  insert into public.organization_members(
    organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid)
  on conflict(organization_id,user_id)
  do update set role_code='owner',status='active',updated_at=now();
  perform public.band_phase1_seed_workspace(v_org,'EGP');
  perform public.band_phase1_link_existing_rows(v_uid,v_org);
  return v_org;
end $$;

create or replace function public.create_band_workspace(
  p_name text, p_base_currency text default 'EGP')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 160 then
    raise exception 'WORKSPACE_NAME_REQUIRED' using errcode='23514';
  end if;
  insert into public.organizations(owner_user_id,name,is_personal)
  values(v_uid,trim(p_name),false) returning id into v_org;
  insert into public.organization_members(
    organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid);
  perform public.band_phase1_seed_workspace(v_org,p_base_currency);
  return v_org;
end $$;
revoke all on function public.ensure_my_workspace(text),
  public.create_band_workspace(text,text) from public,anon;
grant execute on function public.ensure_my_workspace(text),
  public.create_band_workspace(text,text) to authenticated;

-- Safe backfill for users who already exist when this migration is approved
-- and run. It creates only a personal workspace + template configuration and
-- fills null organization links for rows owned by that same user.
create or replace function public.band_phase1_backfill_existing_users()
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  r record; v_org uuid; v_links jsonb;
  v_users int:=0; v_created int:=0;
  v_totals jsonb:=jsonb_build_object(
    'persons',0,'categories',0,'transactions',0,'invoices',0,'scan_drafts',0);
  k text;
begin
  for r in select id from auth.users order by created_at nulls last,id loop
    perform pg_advisory_xact_lock(hashtextextended('band-phase1-personal:'||r.id::text,0));
    v_users:=v_users+1;
    select id into v_org from public.organizations
     where owner_user_id=r.id and is_personal limit 1;
    if v_org is null then
      insert into public.organizations(owner_user_id,name,is_personal)
      values(r.id,'مساحة عملي',true) returning id into v_org;
      v_created:=v_created+1;
    end if;
    insert into public.organization_members(
      organization_id,user_id,role_code,status,created_by)
    values(v_org,r.id,'owner','active',r.id)
    on conflict(organization_id,user_id)
    do update set role_code='owner',status='active',updated_at=now();
    perform public.band_phase1_seed_workspace(v_org,'EGP');
    v_links:=public.band_phase1_link_existing_rows(r.id,v_org);
    foreach k in array array['persons','categories','transactions','invoices','scan_drafts'] loop
      v_totals:=jsonb_set(
        v_totals,array[k],
        to_jsonb(coalesce((v_totals->>k)::int,0)+coalesce((v_links->>k)::int,0)));
    end loop;
  end loop;
  return jsonb_build_object(
    'users_seen',v_users,'personal_workspaces_created',v_created,'links_filled',v_totals);
end $$;
revoke all on function public.band_phase1_backfill_existing_users()
  from public,anon,authenticated;

-- RLS is the authority. Members/viewers read foundation configuration;
-- only the workspace owner writes it in Phase 1. Existing advance-table
-- policies are not changed or widened by this migration.
do $$
declare t text;
begin
  foreach t in array array['organizations','organization_members',
    'accounting_settings','currencies','exchange_rates','chart_of_accounts',
    'accounting_periods'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
end $$;
grant select on public.organizations,public.organization_members,
  public.accounting_settings,public.currencies,public.exchange_rates,
  public.chart_of_accounts,public.accounting_periods to authenticated;
grant update on public.organizations,public.accounting_settings,
  public.currencies,public.chart_of_accounts,public.accounting_periods
  to authenticated;
grant insert on public.currencies,public.exchange_rates,
  public.chart_of_accounts,public.accounting_periods to authenticated;
-- No direct member management, no deletes, and no exchange-rate history edits.

drop policy if exists band_phase1_org_select on public.organizations;
create policy band_phase1_org_select on public.organizations
  for select to authenticated
  using (public.band_phase1_is_org_member(id));
drop policy if exists band_phase1_org_update on public.organizations;
create policy band_phase1_org_update on public.organizations
  for update to authenticated
  using (public.band_phase1_is_org_owner(id))
  with check (public.band_phase1_is_org_owner(id) and owner_user_id=auth.uid());

drop policy if exists band_phase1_members_select on public.organization_members;
create policy band_phase1_members_select on public.organization_members
  for select to authenticated
  using (
    user_id=auth.uid()
    or public.band_phase1_is_org_owner(organization_id));

drop policy if exists band_phase1_settings_select on public.accounting_settings;
create policy band_phase1_settings_select on public.accounting_settings
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
drop policy if exists band_phase1_settings_update on public.accounting_settings;
create policy band_phase1_settings_update on public.accounting_settings
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));

drop policy if exists band_phase1_currencies_select on public.currencies;
create policy band_phase1_currencies_select on public.currencies
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
drop policy if exists band_phase1_currencies_insert on public.currencies;
create policy band_phase1_currencies_insert on public.currencies
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id));
drop policy if exists band_phase1_currencies_update on public.currencies;
create policy band_phase1_currencies_update on public.currencies
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));

drop policy if exists band_phase1_rates_select on public.exchange_rates;
create policy band_phase1_rates_select on public.exchange_rates
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
drop policy if exists band_phase1_rates_insert on public.exchange_rates;
create policy band_phase1_rates_insert on public.exchange_rates
  for insert to authenticated
  with check (
    public.band_phase1_is_org_owner(organization_id)
    and (created_by is null or created_by=auth.uid()));

drop policy if exists band_phase1_chart_select on public.chart_of_accounts;
create policy band_phase1_chart_select on public.chart_of_accounts
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
drop policy if exists band_phase1_chart_insert on public.chart_of_accounts;
create policy band_phase1_chart_insert on public.chart_of_accounts
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id));
drop policy if exists band_phase1_chart_update on public.chart_of_accounts;
create policy band_phase1_chart_update on public.chart_of_accounts
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));

drop policy if exists band_phase1_periods_select on public.accounting_periods;
create policy band_phase1_periods_select on public.accounting_periods
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
drop policy if exists band_phase1_periods_insert on public.accounting_periods;
create policy band_phase1_periods_insert on public.accounting_periods
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id));
drop policy if exists band_phase1_periods_update on public.accounting_periods;
create policy band_phase1_periods_update on public.accounting_periods
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));

select public.band_phase1_backfill_existing_users() as phase1_backfill;
notify pgrst,'reload schema';
select true as band_phase1_ready;
commit;
