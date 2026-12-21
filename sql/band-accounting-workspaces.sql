-- Band — نسخة تجربة وتعديلات
-- Additive workspace + double-entry accounting foundation.
-- DO NOT run on production without Mohamed's explicit approval, a verified
-- backup, and a production schema snapshot. Existing advance tables and
-- owner_user_id remain authoritative; this file only adds new tables and
-- nullable organization_id links.

begin;

create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 1 and 160),
  base_currency_code text not null default 'EGP' check (base_currency_code ~ '^[A-Z]{3}$'),
  is_personal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists organizations_one_personal_per_owner
  on public.organizations(owner_user_id) where is_personal;

create table if not exists public.permissions (
  code text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null
);
create table if not exists public.roles (
  code text primary key check (code in ('owner','admin','accountant','manager','employee','viewer')),
  name_ar text not null,
  name_en text not null
);
create table if not exists public.role_permissions (
  role_code text not null references public.roles(code) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  primary key (role_code, permission_code)
);
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  invited_email text,
  role_code text not null references public.roles(code),
  status text not null default 'active' check (status in ('pending','active','disabled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_id is not null or invited_email is not null),
  check (invited_email is null or invited_email = lower(trim(invited_email)))
);
create unique index if not exists organization_members_unique_user
  on public.organization_members(organization_id,user_id) where user_id is not null;
create unique index if not exists organization_members_unique_invite
  on public.organization_members(organization_id,invited_email) where user_id is null and invited_email is not null;

insert into public.roles(code,name_ar,name_en) values
 ('owner','المالك','Owner'),('admin','مدير','Admin'),('accountant','محاسب','Accountant'),
 ('manager','مشرف','Manager'),('employee','موظف','Employee'),('viewer','متابع للقراءة فقط','Viewer')
on conflict(code) do update set name_ar=excluded.name_ar,name_en=excluded.name_en;

insert into public.permissions(code,description) values
 ('workspace.read','View workspace'),('workspace.manage_members','Manage members'),
 ('workspace.settings','Manage workspace settings'),('advances.read','View advance summaries'),
 ('advances.write','Manage advances'),('accounting.read','View accounting'),
 ('accounting.write','Create/edit draft journals and chart'),('accounting.post','Post journals'),
 ('accounting.approve','Approve journals and close periods'),('treasury.read','View treasury'),
 ('treasury.write','Manage treasury'),('budgets.read','View budgets'),
 ('budgets.write','Manage budgets'),('documents.read','View documents'),
 ('documents.write','Upload/link documents'),('reports.read','View reports'),
 ('reports.export','Export reports'),('audit.read','View audit log')
on conflict(code) do update set description=excluded.description;

insert into public.role_permissions(role_code,permission_code)
select 'owner',code from public.permissions on conflict do nothing;
insert into public.role_permissions(role_code,permission_code)
select 'admin',code from public.permissions where code <> 'workspace.settings' on conflict do nothing;
insert into public.role_permissions(role_code,permission_code) values
 ('accountant','workspace.read'),('accountant','advances.read'),('accountant','accounting.read'),
 ('accountant','accounting.write'),('accountant','accounting.post'),('accountant','treasury.read'),
 ('accountant','treasury.write'),('accountant','budgets.read'),('accountant','budgets.write'),
 ('accountant','documents.read'),('accountant','documents.write'),('accountant','reports.read'),
 ('accountant','reports.export'),
 ('manager','workspace.read'),('manager','advances.read'),('manager','advances.write'),
 ('manager','accounting.read'),('manager','treasury.read'),('manager','budgets.read'),
 ('manager','budgets.write'),('manager','documents.read'),('manager','documents.write'),
 ('manager','reports.read'),('manager','reports.export'),
 ('employee','workspace.read'),('employee','advances.read'),('employee','advances.write'),
 ('employee','documents.read'),('employee','documents.write'),('employee','reports.read'),
 ('viewer','workspace.read'),('viewer','advances.read'),('viewer','accounting.read'),
 ('viewer','treasury.read'),('viewer','budgets.read'),('viewer','documents.read'),
 ('viewer','reports.read')
on conflict do nothing;

create table if not exists public.accounting_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  base_currency_code text not null default 'EGP' check (base_currency_code ~ '^[A-Z]{3}$'),
  fiscal_year_start_month integer not null default 1 check (fiscal_year_start_month between 1 and 12),
  next_journal_number bigint not null default 1 check (next_journal_number > 0),
  require_journal_approval boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.currencies (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null check (code ~ '^[A-Z]{3}$'),
  name_ar text not null, name_en text not null,
  decimal_places integer not null default 2 check (decimal_places between 0 and 3),
  is_active boolean not null default true,
  primary key(organization_id,code)
);
create table if not exists public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  from_currency_code text not null, to_currency_code text not null,
  rate numeric(24,10) not null check (rate > 0),
  effective_at timestamptz not null default now(),
  source text not null default 'manual',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_currency_code <> to_currency_code),
  unique(organization_id,from_currency_code,to_currency_code,effective_at)
);
create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null check (char_length(trim(code)) between 1 and 40),
  name_ar text not null, name_en text,
  account_type text not null check (account_type in ('asset','liability','equity','revenue','expense')),
  parent_id uuid references public.chart_of_accounts(id) on delete restrict,
  currency_code text,
  opening_debit_minor bigint not null default 0 check (opening_debit_minor >= 0),
  opening_credit_minor bigint not null default 0 check (opening_credit_minor >= 0),
  is_fx_gain_loss boolean not null default false,
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,code), unique(organization_id,id),
  check (opening_debit_minor = 0 or opening_credit_minor = 0)
);
create table if not exists public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, starts_on date not null, ends_on date not null,
  status text not null default 'open' check (status in ('open','closed')),
  closed_by uuid references auth.users(id) on delete set null, closed_at timestamptz,
  reopened_by uuid references auth.users(id) on delete set null, reopened_at timestamptz,
  reopen_reason text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on), unique(organization_id,starts_on,ends_on)
);
create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  account_kind text not null check (account_kind in ('cash','bank','wallet','foreign_currency')),
  currency_code text not null default 'EGP',
  chart_account_id uuid references public.chart_of_accounts(id) on delete restrict,
  opening_balance_minor bigint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,id)
);
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  journal_number bigint,
  entry_date date not null default current_date,
  description text not null check (char_length(trim(description)) between 1 and 1000),
  reference text,
  currency_code text not null default 'EGP',
  exchange_rate numeric(24,10) not null default 1 check (exchange_rate > 0),
  status text not null default 'draft' check (status in ('draft','review','posted','reversed')),
  source_type text, source_id uuid,
  reversal_of uuid references public.journal_entries(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  posted_by uuid references auth.users(id) on delete set null, posted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,journal_number), unique(organization_id,id)
);
create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  journal_entry_id uuid not null references public.journal_entries(id) on delete cascade,
  chart_account_id uuid not null references public.chart_of_accounts(id) on delete restrict,
  person_id uuid, category_id uuid,
  financial_account_id uuid references public.financial_accounts(id) on delete restrict,
  description text,
  debit_minor bigint not null default 0 check (debit_minor >= 0),
  credit_minor bigint not null default 0 check (credit_minor >= 0),
  base_debit_minor bigint not null default 0 check (base_debit_minor >= 0),
  base_credit_minor bigint not null default 0 check (base_credit_minor >= 0),
  created_at timestamptz not null default now(),
  check ((debit_minor > 0) <> (credit_minor > 0))
);
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  bucket_id text not null default 'band-documents', file_path text not null unique,
  file_name text not null, mime_type text not null, file_size bigint not null check (file_size > 0),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), unique(organization_id,id)
);
create table if not exists public.document_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  attachment_id uuid not null references public.attachments(id) on delete cascade,
  entity_type text not null check (entity_type in ('expense','receipt','journal_entry','person','reconciliation','invoice','other')),
  entity_id uuid not null, created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(attachment_id,entity_type,entity_id)
);
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, person_id uuid, category_id uuid,
  financial_account_id uuid references public.financial_accounts(id) on delete set null,
  starts_on date not null, ends_on date not null,
  amount_minor bigint not null check (amount_minor > 0), currency_code text not null default 'EGP',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), check (ends_on >= starts_on)
);
create table if not exists public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  financial_account_id uuid not null references public.financial_accounts(id) on delete restrict,
  statement_date date not null,
  book_balance_minor bigint not null, actual_balance_minor bigint not null,
  difference_minor bigint generated always as (actual_balance_minor - book_balance_minor) stored,
  reason text, status text not null default 'draft' check (status in ('draft','review','approved')),
  adjustment_journal_id uuid references public.journal_entries(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null, entity_type text not null, entity_id text,
  old_values jsonb, new_values jsonb, created_at timestamptz not null default now()
);

-- Nullable links only. Existing rows and owner_user_id logic are preserved.
alter table public.persons add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.categories add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.transactions add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.invoices add column if not exists organization_id uuid references public.organizations(id) on delete set null;
alter table public.scan_drafts add column if not exists organization_id uuid references public.organizations(id) on delete set null;

create or replace function public.band_has_org_permission(p_org uuid,p_permission text)
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.organization_members m
    join public.role_permissions rp on rp.role_code=m.role_code
    where m.organization_id=p_org and m.user_id=auth.uid() and m.status='active'
      and rp.permission_code=p_permission
  );
$$;
create or replace function public.band_is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.band_has_org_permission(p_org,'workspace.read');
$$;
revoke all on function public.band_has_org_permission(uuid,text),public.band_is_org_member(uuid) from public,anon;
grant execute on function public.band_has_org_permission(uuid,text),public.band_is_org_member(uuid) to authenticated;

create or replace function public.band_seed_workspace(p_org uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_base text;
begin
  select base_currency_code into v_base from public.organizations where id=p_org;
  insert into public.accounting_settings(organization_id,base_currency_code) values(p_org,v_base)
  on conflict(organization_id) do nothing;
  insert into public.currencies(organization_id,code,name_ar,name_en,decimal_places) values
   (p_org,'EGP','جنيه مصري','Egyptian pound',2),(p_org,'USD','دولار أمريكي','US dollar',2),
   (p_org,'EUR','يورو','Euro',2),(p_org,'GBP','جنيه إسترليني','Pound sterling',2),
   (p_org,'SAR','ريال سعودي','Saudi riyal',2),(p_org,'AED','درهم إماراتي','UAE dirham',2),
   (p_org,'KWD','دينار كويتي','Kuwaiti dinar',3)
  on conflict(organization_id,code) do nothing;
  insert into public.chart_of_accounts(organization_id,code,name_ar,name_en,account_type,currency_code) values
   (p_org,'1000','الأصول','Assets','asset',v_base),(p_org,'1010','النقدية والخزينة','Cash and treasury','asset',v_base),
   (p_org,'1020','البنوك','Banks','asset',v_base),(p_org,'1030','عُهد لدى الأشخاص','Advances with people','asset',v_base),
   (p_org,'2000','الالتزامات','Liabilities','liability',v_base),(p_org,'2010','مستحقات','Payables','liability',v_base),
   (p_org,'3000','حقوق الملكية','Equity','equity',v_base),(p_org,'3010','رأس المال','Capital','equity',v_base),
   (p_org,'4000','الإيرادات','Revenue','revenue',v_base),(p_org,'4010','إيرادات تشغيلية','Operating revenue','revenue',v_base),
   (p_org,'5000','المصروفات','Expenses','expense',v_base),(p_org,'5010','مصروفات تشغيلية','Operating expenses','expense',v_base)
  on conflict(organization_id,code) do nothing;
  insert into public.chart_of_accounts(organization_id,code,name_ar,name_en,account_type,currency_code,is_fx_gain_loss) values
   (p_org,'4020','أرباح فروق عملة','FX gains','revenue',v_base,true),
   (p_org,'5020','خسائر فروق عملة','FX losses','expense',v_base,true)
  on conflict(organization_id,code) do nothing;
  insert into public.accounting_periods(organization_id,name,starts_on,ends_on)
  values(p_org,extract(year from current_date)::text,
         make_date(extract(year from current_date)::int,1,1),
         make_date(extract(year from current_date)::int,12,31))
  on conflict(organization_id,starts_on,ends_on) do nothing;
end $$;
revoke all on function public.band_seed_workspace(uuid) from public,anon,authenticated;

create or replace function public.ensure_my_workspace(p_name text default 'مساحة عملي')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select id into v_org from public.organizations where owner_user_id=v_uid and is_personal limit 1;
  if v_org is null then
    insert into public.organizations(owner_user_id,name,is_personal)
    values(v_uid,coalesce(nullif(trim(p_name),''),'مساحة عملي'),true) returning id into v_org;
  end if;
  insert into public.organization_members(organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid)
  on conflict(organization_id,user_id) where user_id is not null
  do update set role_code='owner',status='active',updated_at=now();
  perform public.band_seed_workspace(v_org);
  update public.persons set organization_id=v_org where owner_user_id=v_uid and organization_id is null;
  update public.categories set organization_id=v_org where owner_user_id=v_uid and organization_id is null;
  update public.transactions set organization_id=v_org where owner_user_id=v_uid and organization_id is null;
  update public.invoices set organization_id=v_org where owner_user_id=v_uid and organization_id is null;
  update public.scan_drafts set organization_id=v_org where owner_user_id=v_uid and organization_id is null;
  return v_org;
end $$;

create or replace function public.create_band_workspace(p_name text,p_base_currency text default 'EGP')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  insert into public.organizations(owner_user_id,name,base_currency_code)
  values(v_uid,trim(p_name),upper(p_base_currency)) returning id into v_org;
  insert into public.organization_members(organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid);
  perform public.band_seed_workspace(v_org);
  return v_org;
end $$;

create or replace function public.claim_my_workspace_invites()
returns integer language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_email text; v_n integer;
begin
  select lower(email) into v_email from auth.users where id=v_uid and email_confirmed_at is not null;
  if v_uid is null or v_email is null then return 0; end if;
  update public.organization_members set user_id=v_uid,status='active',updated_at=now()
  where user_id is null and invited_email=v_email and status='pending';
  get diagnostics v_n=row_count; return v_n;
end $$;

create or replace function public.invite_workspace_member(p_org uuid,p_email text,p_role text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  if not public.band_has_org_permission(p_org,'workspace.manage_members') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  if p_role='owner' and not public.band_has_org_permission(p_org,'workspace.settings') then
    raise exception 'OWNER_ONLY' using errcode='42501'; end if;
  insert into public.organization_members(organization_id,invited_email,role_code,status,created_by)
  values(p_org,lower(trim(p_email)),p_role,'pending',auth.uid())
  on conflict(organization_id,invited_email) where user_id is null and invited_email is not null
  do update set role_code=excluded.role_code,status='pending',updated_at=now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.band_convert_minor(p_amount bigint,p_rate numeric,p_from_decimals int,p_to_decimals int)
returns bigint language sql immutable as $$
  select round(p_amount::numeric * p_rate * power(10::numeric,p_to_decimals-p_from_decimals))::bigint;
$$;

create or replace function public.band_guard_journal_line()
returns trigger language plpgsql security definer set search_path=public as $$
declare e public.journal_entries%rowtype; v_from int; v_to int; v_base text;
begin
  select * into e from public.journal_entries where id=new.journal_entry_id;
  if not found or e.organization_id<>new.organization_id then raise exception 'JOURNAL_ORG_MISMATCH'; end if;
  if e.status in ('posted','reversed') then raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501'; end if;
  if not exists(select 1 from public.chart_of_accounts a where a.id=new.chart_account_id
      and a.organization_id=new.organization_id and a.is_active and a.archived_at is null) then
    raise exception 'ACCOUNT_NOT_ACTIVE_IN_WORKSPACE'; end if;
  if new.financial_account_id is not null and not exists(
      select 1 from public.financial_accounts f where f.id=new.financial_account_id and f.organization_id=new.organization_id) then
    raise exception 'FINANCIAL_ACCOUNT_ORG_MISMATCH'; end if;
  select base_currency_code into v_base from public.accounting_settings where organization_id=new.organization_id;
  select decimal_places into v_from from public.currencies where organization_id=new.organization_id and code=e.currency_code;
  select decimal_places into v_to from public.currencies where organization_id=new.organization_id and code=v_base;
  v_from:=coalesce(v_from,2); v_to:=coalesce(v_to,2);
  new.base_debit_minor:=public.band_convert_minor(new.debit_minor,e.exchange_rate,v_from,v_to);
  new.base_credit_minor:=public.band_convert_minor(new.credit_minor,e.exchange_rate,v_from,v_to);
  return new;
end $$;
drop trigger if exists band_guard_journal_line on public.journal_lines;
create trigger band_guard_journal_line before insert or update on public.journal_lines
for each row execute function public.band_guard_journal_line();

create or replace function public.band_guard_journal_entry()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and old.status in ('posted','reversed') then
    if new.organization_id is distinct from old.organization_id
       or new.entry_date is distinct from old.entry_date
       or new.description is distinct from old.description
       or new.currency_code is distinct from old.currency_code
       or new.exchange_rate is distinct from old.exchange_rate
       or new.journal_number is distinct from old.journal_number then
      raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501';
    end if;
  end if;
  if tg_op='DELETE' and old.status in ('posted','reversed') then
    raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501';
  end if;
  new.updated_at:=now(); return new;
end $$;
drop trigger if exists band_guard_journal_entry on public.journal_entries;
create trigger band_guard_journal_entry before update or delete on public.journal_entries
for each row execute function public.band_guard_journal_entry();

create or replace function public.band_guard_chart_delete()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.journal_lines where chart_account_id=old.id)
     or exists(select 1 from public.financial_accounts where chart_account_id=old.id)
     or exists(select 1 from public.chart_of_accounts where parent_id=old.id) then
    raise exception 'ACCOUNT_IN_USE_ARCHIVE_INSTEAD' using errcode='23503';
  end if;
  return old;
end $$;
drop trigger if exists band_guard_chart_delete on public.chart_of_accounts;
create trigger band_guard_chart_delete before delete on public.chart_of_accounts
for each row execute function public.band_guard_chart_delete();

create or replace function public.band_guard_exchange_rate_history()
returns trigger language plpgsql as $$
begin raise exception 'EXCHANGE_RATE_HISTORY_IMMUTABLE' using errcode='42501'; end $$;
drop trigger if exists band_guard_exchange_rate_history on public.exchange_rates;
create trigger band_guard_exchange_rate_history before update or delete on public.exchange_rates
for each row execute function public.band_guard_exchange_rate_history();

create or replace function public.post_journal_entry(p_entry uuid)
returns bigint language plpgsql security definer set search_path=public as $$
declare e public.journal_entries%rowtype; v_debit bigint; v_credit bigint; v_lines int; v_number bigint; v_require boolean;
begin
  select * into e from public.journal_entries where id=p_entry for update;
  if not found then raise exception 'JOURNAL_NOT_FOUND'; end if;
  if not public.band_has_org_permission(e.organization_id,'accounting.post') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  if e.status='posted' then return e.journal_number; end if;
  if e.status='reversed' then raise exception 'JOURNAL_REVERSED'; end if;
  select require_journal_approval into v_require from public.accounting_settings where organization_id=e.organization_id;
  if coalesce(v_require,false) and e.approved_at is null then raise exception 'JOURNAL_APPROVAL_REQUIRED'; end if;
  if exists(select 1 from public.accounting_periods p where p.organization_id=e.organization_id
      and e.entry_date between p.starts_on and p.ends_on and p.status='closed') then
    raise exception 'ACCOUNTING_PERIOD_CLOSED'; end if;
  select count(*),coalesce(sum(base_debit_minor),0),coalesce(sum(base_credit_minor),0)
    into v_lines,v_debit,v_credit from public.journal_lines where journal_entry_id=p_entry;
  if v_lines<2 or v_debit<=0 or v_debit<>v_credit then raise exception 'JOURNAL_NOT_BALANCED'; end if;
  update public.accounting_settings set next_journal_number=next_journal_number+1,updated_at=now()
   where organization_id=e.organization_id returning next_journal_number-1 into v_number;
  update public.journal_entries set status='posted',journal_number=v_number,
    posted_by=auth.uid(),posted_at=now() where id=p_entry;
  return v_number;
end $$;

create or replace function public.approve_journal_entry(p_entry uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare e public.journal_entries%rowtype;
begin
  select * into e from public.journal_entries where id=p_entry for update;
  if not found or not public.band_has_org_permission(e.organization_id,'accounting.approve') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  if e.status not in ('draft','review') then raise exception 'JOURNAL_NOT_APPROVABLE'; end if;
  update public.journal_entries set status='review',approved_by=auth.uid(),approved_at=now() where id=p_entry;
  return true;
end $$;

create or replace function public.reverse_journal_entry(p_entry uuid,p_date date default current_date,p_reason text default 'قيد عكسي')
returns uuid language plpgsql security definer set search_path=public as $$
declare e public.journal_entries%rowtype; v_new uuid;
begin
  select * into e from public.journal_entries where id=p_entry for update;
  if not found or e.status<>'posted' then raise exception 'ONLY_POSTED_CAN_REVERSE'; end if;
  if not public.band_has_org_permission(e.organization_id,'accounting.post') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  insert into public.journal_entries(organization_id,entry_date,description,reference,currency_code,exchange_rate,status,source_type,source_id,reversal_of,created_by,approved_by,approved_at)
  values(e.organization_id,p_date,p_reason||' — '||e.description,e.reference,e.currency_code,e.exchange_rate,'draft','reversal',e.id,e.id,auth.uid(),auth.uid(),now())
  returning id into v_new;
  insert into public.journal_lines(organization_id,journal_entry_id,chart_account_id,person_id,category_id,financial_account_id,description,debit_minor,credit_minor)
  select organization_id,v_new,chart_account_id,person_id,category_id,financial_account_id,description,credit_minor,debit_minor
  from public.journal_lines where journal_entry_id=e.id;
  perform public.post_journal_entry(v_new);
  update public.journal_entries set status='reversed' where id=e.id;
  return v_new;
end $$;

create or replace function public.set_accounting_period_status(p_period uuid,p_status text,p_reason text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare p public.accounting_periods%rowtype;
begin
  select * into p from public.accounting_periods where id=p_period for update;
  if not found or not public.band_has_org_permission(p.organization_id,'accounting.approve') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  if p_status='closed' then
    update public.accounting_periods set status='closed',closed_by=auth.uid(),closed_at=now() where id=p_period;
  elsif p_status='open' then
    if nullif(trim(coalesce(p_reason,'')),'') is null then raise exception 'REOPEN_REASON_REQUIRED'; end if;
    update public.accounting_periods set status='open',reopened_by=auth.uid(),reopened_at=now(),reopen_reason=p_reason where id=p_period;
  else raise exception 'INVALID_PERIOD_STATUS'; end if;
  return true;
end $$;

create or replace function public.workspace_advance_summary(p_org uuid)
returns table(person_id uuid,person_name text,received_minor bigint,expenses_minor bigint,balance_minor bigint,tx_count bigint)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.band_has_org_permission(p_org,'advances.read') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  return query
  select p.id,p.name,
    coalesce(sum(t.amount_minor) filter(where t.tx_type='cash_in'),0)::bigint,
    coalesce(sum(t.amount_minor) filter(where t.tx_type='expense'),0)::bigint,
    (coalesce(sum(t.amount_minor) filter(where t.tx_type='cash_in'),0)
     -coalesce(sum(t.amount_minor) filter(where t.tx_type='expense'),0))::bigint,
    count(t.id)::bigint
  from public.persons p left join public.transactions t on t.person_id=p.id
  where p.organization_id=p_org
  group by p.id,p.name order by p.created_at;
end $$;

create or replace function public.accounting_report(p_org uuid,p_from date default null,p_to date default null)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_result jsonb;
begin
  if not public.band_has_org_permission(p_org,'reports.read') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  with lines as (
    select l.*,a.code,a.name_ar,a.account_type,e.entry_date,e.journal_number,e.description journal_description
    from public.journal_lines l
    join public.journal_entries e on e.id=l.journal_entry_id and e.status in ('posted','reversed')
    join public.chart_of_accounts a on a.id=l.chart_account_id
    where l.organization_id=p_org
      and (p_from is null or e.entry_date>=p_from) and (p_to is null or e.entry_date<=p_to)
  ), trial as (
    select a.id,a.code,a.name_ar,a.account_type,
      a.opening_debit_minor+coalesce(sum(l.base_debit_minor),0) debit_minor,
      a.opening_credit_minor+coalesce(sum(l.base_credit_minor),0) credit_minor
    from public.chart_of_accounts a left join lines l on l.chart_account_id=a.id
    where a.organization_id=p_org group by a.id,a.code,a.name_ar,a.account_type,a.opening_debit_minor,a.opening_credit_minor
  )
  select jsonb_build_object(
    'trial_balance',coalesce((select jsonb_agg(to_jsonb(t) order by t.code) from trial t),'[]'::jsonb),
    'totals',jsonb_build_object(
      'assets',coalesce((select sum(debit_minor-credit_minor) from trial where account_type='asset'),0),
      'liabilities',coalesce((select sum(credit_minor-debit_minor) from trial where account_type='liability'),0),
      'equity',coalesce((select sum(credit_minor-debit_minor) from trial where account_type='equity'),0),
      'revenue',coalesce((select sum(credit_minor-debit_minor) from trial where account_type='revenue'),0),
      'expenses',coalesce((select sum(debit_minor-credit_minor) from trial where account_type='expense'),0)),
    'ledger',coalesce((select jsonb_agg(to_jsonb(l) order by l.entry_date,l.journal_number) from lines l),'[]'::jsonb),
    'incomplete',not exists(select 1 from lines)
  ) into v_result;
  return v_result;
end $$;

create or replace function public.budget_status(p_org uuid)
returns table(budget_id uuid,name text,budget_minor bigint,actual_minor bigint,remaining_minor bigint,percent_used numeric)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.band_has_org_permission(p_org,'budgets.read') then
    raise exception 'PERMISSION_DENIED' using errcode='42501'; end if;
  return query
  select b.id,b.name,b.amount_minor,coalesce(sum(l.base_debit_minor-l.base_credit_minor),0)::bigint,
    (b.amount_minor-coalesce(sum(l.base_debit_minor-l.base_credit_minor),0))::bigint,
    round(coalesce(sum(l.base_debit_minor-l.base_credit_minor),0)::numeric*100/nullif(b.amount_minor,0),2)
  from public.budgets b
  left join public.journal_entries e on e.organization_id=b.organization_id and e.status in ('posted','reversed')
    and e.entry_date between b.starts_on and b.ends_on
  left join public.journal_lines l on l.journal_entry_id=e.id
    and (b.person_id is null or l.person_id=b.person_id)
    and (b.category_id is null or l.category_id=b.category_id)
    and (b.financial_account_id is null or l.financial_account_id=b.financial_account_id)
  left join public.chart_of_accounts a on a.id=l.chart_account_id and a.account_type='expense'
  where b.organization_id=p_org
  group by b.id,b.name,b.amount_minor;
end $$;

create or replace function public.band_audit_row()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_org uuid; v_id text;
begin
  v_org:=coalesce((to_jsonb(new)->>'organization_id')::uuid,(to_jsonb(old)->>'organization_id')::uuid);
  v_id:=coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id');
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,old_values,new_values)
  values(v_org,auth.uid(),lower(tg_op),tg_table_name,v_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new,old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations','organization_members','chart_of_accounts','accounting_periods',
    'journal_entries','journal_lines','financial_accounts','attachments','document_links','budgets',
    'reconciliations','currencies','exchange_rates','accounting_settings'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  end loop;
  foreach t in array array['chart_of_accounts','accounting_periods','journal_entries','financial_accounts',
    'attachments','budgets','reconciliations','organization_members'] loop
    execute format('drop trigger if exists band_audit_%I on public.%I',t,t);
    execute format('create trigger band_audit_%I after insert or update or delete on public.%I for each row execute function public.band_audit_row()',t,t);
  end loop;
end $$;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.permissions,public.roles,public.role_permissions,public.audit_logs from public,anon;
grant select on public.permissions,public.roles,public.role_permissions,public.audit_logs to authenticated;
drop policy if exists band_roles_read on public.roles;
create policy band_roles_read on public.roles for select to authenticated using(true);
drop policy if exists band_permissions_read on public.permissions;
create policy band_permissions_read on public.permissions for select to authenticated using(true);
drop policy if exists band_role_permissions_read on public.role_permissions;
create policy band_role_permissions_read on public.role_permissions for select to authenticated using(true);
drop policy if exists band_audit_read on public.audit_logs;
create policy band_audit_read on public.audit_logs for select to authenticated
using(organization_id is not null and public.band_has_org_permission(organization_id,'audit.read'));

-- Generic organization policies. Viewer receives SELECT only because viewer
-- has no *.write/post/approve/manage permissions.
do $$
declare spec record;
begin
  for spec in select * from (values
    ('organizations','workspace.read','workspace.settings'),
    ('organization_members','workspace.read','workspace.manage_members'),
    ('accounting_settings','workspace.read','workspace.settings'),
    ('currencies','accounting.read','accounting.write'),
    ('exchange_rates','accounting.read','accounting.write'),
    ('chart_of_accounts','accounting.read','accounting.write'),
    ('accounting_periods','accounting.read','accounting.approve'),
    ('journal_entries','accounting.read','accounting.write'),
    ('journal_lines','accounting.read','accounting.write'),
    ('financial_accounts','treasury.read','treasury.write'),
    ('attachments','documents.read','documents.write'),
    ('document_links','documents.read','documents.write'),
    ('budgets','budgets.read','budgets.write'),
    ('reconciliations','treasury.read','treasury.write')
  ) as v(tbl,read_perm,write_perm) loop
    execute format('drop policy if exists band_org_select on public.%I',spec.tbl);
    execute format('drop policy if exists band_org_insert on public.%I',spec.tbl);
    execute format('drop policy if exists band_org_update on public.%I',spec.tbl);
    execute format('drop policy if exists band_org_delete on public.%I',spec.tbl);
    if spec.tbl='organizations' then
      execute 'create policy band_org_select on public.organizations for select to authenticated using(public.band_has_org_permission(id,''workspace.read''))';
      execute 'create policy band_org_update on public.organizations for update to authenticated using(public.band_has_org_permission(id,''workspace.settings'')) with check(public.band_has_org_permission(id,''workspace.settings''))';
    elsif spec.tbl='accounting_settings' then
      execute 'create policy band_org_select on public.accounting_settings for select to authenticated using(public.band_has_org_permission(organization_id,''workspace.read''))';
      execute 'create policy band_org_update on public.accounting_settings for update to authenticated using(public.band_has_org_permission(organization_id,''workspace.settings'')) with check(public.band_has_org_permission(organization_id,''workspace.settings''))';
    else
      execute format('create policy band_org_select on public.%I for select to authenticated using(public.band_has_org_permission(organization_id,%L))',spec.tbl,spec.read_perm);
      execute format('create policy band_org_insert on public.%I for insert to authenticated with check(public.band_has_org_permission(organization_id,%L))',spec.tbl,spec.write_perm);
      execute format('create policy band_org_update on public.%I for update to authenticated using(public.band_has_org_permission(organization_id,%L)) with check(public.band_has_org_permission(organization_id,%L))',spec.tbl,spec.write_perm,spec.write_perm);
      execute format('create policy band_org_delete on public.%I for delete to authenticated using(public.band_has_org_permission(organization_id,%L))',spec.tbl,spec.write_perm);
    end if;
  end loop;
end $$;

-- Private document bucket. Path: organization_id/attachment_id/filename
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('band-documents','band-documents',false,10485760,
 array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
 allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists band_documents_select on storage.objects;
create policy band_documents_select on storage.objects for select to authenticated
using(bucket_id='band-documents' and public.band_has_org_permission((storage.foldername(name))[1]::uuid,'documents.read'));
drop policy if exists band_documents_insert on storage.objects;
create policy band_documents_insert on storage.objects for insert to authenticated
with check(bucket_id='band-documents' and public.band_has_org_permission((storage.foldername(name))[1]::uuid,'documents.write'));
drop policy if exists band_documents_update on storage.objects;
create policy band_documents_update on storage.objects for update to authenticated
using(bucket_id='band-documents' and public.band_has_org_permission((storage.foldername(name))[1]::uuid,'documents.write'))
with check(bucket_id='band-documents' and public.band_has_org_permission((storage.foldername(name))[1]::uuid,'documents.write'));
drop policy if exists band_documents_delete on storage.objects;
create policy band_documents_delete on storage.objects for delete to authenticated
using(bucket_id='band-documents' and public.band_has_org_permission((storage.foldername(name))[1]::uuid,'documents.write'));

revoke all on function public.ensure_my_workspace(text),public.create_band_workspace(text,text),
 public.claim_my_workspace_invites(),public.invite_workspace_member(uuid,text,text),
 public.post_journal_entry(uuid),public.approve_journal_entry(uuid),
 public.reverse_journal_entry(uuid,date,text),public.set_accounting_period_status(uuid,text,text),
 public.workspace_advance_summary(uuid),public.accounting_report(uuid,date,date),public.budget_status(uuid)
 from public,anon;
grant execute on function public.ensure_my_workspace(text),public.create_band_workspace(text,text),
 public.claim_my_workspace_invites(),public.invite_workspace_member(uuid,text,text),
 public.post_journal_entry(uuid),public.approve_journal_entry(uuid),
 public.reverse_journal_entry(uuid,date,text),public.set_accounting_period_status(uuid,text,text),
 public.workspace_advance_summary(uuid),public.accounting_report(uuid,date,date),public.budget_status(uuid)
 to authenticated;

create index if not exists journal_entries_org_date_idx on public.journal_entries(organization_id,entry_date desc);
create index if not exists journal_lines_entry_idx on public.journal_lines(journal_entry_id);
create index if not exists journal_lines_account_idx on public.journal_lines(organization_id,chart_account_id);
create index if not exists audit_logs_org_created_idx on public.audit_logs(organization_id,created_at desc);
create index if not exists attachments_org_created_idx on public.attachments(organization_id,created_at desc);
create index if not exists persons_org_idx on public.persons(organization_id);
create index if not exists transactions_org_idx on public.transactions(organization_id,occurred_at desc);

notify pgrst,'reload schema';
select true as band_accounting_workspaces_ready;
commit;
