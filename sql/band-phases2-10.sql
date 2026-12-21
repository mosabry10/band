-- Band — نسخة تجربة وتعديلات فقط (experiment-edits)
-- Phases 2–6 implementation. The file name is retained for the requested
-- phases2-10 package; phases 7–10 have no specified schema in this task and
-- deliberately create no objects here.
-- Builds only on Phase 1 organizations/organization_members/
-- accounting_settings/currencies/exchange_rates/chart_of_accounts/
-- accounting_periods. It does not use or merge the superseded
-- band-accounting-workspaces draft.
-- Existing advances remain governed by owner_user_id. Workspace membership
-- grants no automatic access to persons/categories/transactions/invoices/
-- scan_drafts and never exposes private notes. Existing advance policies are
-- not changed.
-- DO NOT run on production without explicit approval, backup/restore proof,
-- and a production schema snapshot.

begin;

do $$
begin
  if to_regclass('public.organizations') is null
     or to_regclass('public.organization_members') is null
     or to_regclass('public.accounting_settings') is null
     or to_regclass('public.currencies') is null
     or to_regclass('public.exchange_rates') is null
     or to_regclass('public.chart_of_accounts') is null
     or to_regclass('public.accounting_periods') is null
     or to_regprocedure('public.band_phase1_is_org_member(uuid)') is null
     or to_regprocedure('public.band_phase1_is_org_owner(uuid)') is null then
    raise exception 'PHASES2_6_PHASE1_REQUIRED';
  end if;
  if to_regprocedure('public.band_has_org_permission(uuid,text)') is not null
     or to_regprocedure('public.workspace_advance_summary(uuid)') is not null then
    raise exception 'PHASES2_6_SUPERSEDED_DRAFT_PRESENT: do not mix migrations';
  end if;
  if to_regclass('public.band_phase_versions') is null
     and (to_regclass('public.permissions') is not null
       or to_regclass('public.roles') is not null
       or to_regclass('public.journal_entries') is not null
       or to_regclass('public.attachments') is not null
       or to_regclass('public.financial_accounts') is not null
       or to_regclass('public.audit_logs') is not null) then
    raise exception 'PHASES2_6_UNMARKED_SCHEMA_PRESENT: inspect before applying';
  end if;
end $$;

create extension if not exists pgcrypto;

create table if not exists public.band_phase_versions (
  phase_key text primary key,
  applied_at timestamptz not null default now(),
  notes text not null default ''
);

-- ---------------------------------------------------------------------------
-- Phase 2: roles, permissions, invitations, member management, audit
-- ---------------------------------------------------------------------------
create table if not exists public.permissions (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
  category text not null,
  name_ar text not null,
  name_en text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  code text not null check (code in
    ('owner','admin','accountant','manager','employee','viewer')),
  name_ar text not null,
  name_en text not null,
  rank integer not null check (rank between 1 and 100),
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,code),
  unique (organization_id,id)
);
create unique index if not exists roles_system_code_unique
  on public.roles(code) where organization_id is null;

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_code text not null references public.permissions(code) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (role_id,permission_code)
);
create index if not exists role_permissions_permission_idx
  on public.role_permissions(permission_code,role_id);

insert into public.permissions(code,category,name_ar,name_en,description) values
 ('workspace.view','workspace','عرض مساحة العمل','View workspace',''),
 ('workspace.settings.manage','workspace','إدارة إعدادات مساحة العمل','Manage workspace settings',''),
 ('workspace.transfer','workspace','نقل ملكية مساحة العمل','Transfer workspace ownership','Owner only'),
 ('members.view','members','عرض الأعضاء','View members',''),
 ('members.invite','members','دعوة الأعضاء','Invite members',''),
 ('members.manage','members','إدارة الأعضاء','Manage members','Role/status/removal, constrained by rank'),
 ('accounting.view','accounting','عرض المحاسبة','View accounting',''),
 ('accounting.create','accounting','إنشاء قيود','Create journal entries',''),
 ('accounting.edit','accounting','تعديل مسودات القيود','Edit journal drafts',''),
 ('accounting.delete','accounting','حذف مسودات القيود','Delete journal drafts',''),
 ('accounting.approve','accounting','اعتماد القيود','Approve journal entries','Creator separation except owner/admin'),
 ('accounting.post','accounting','ترحيل القيود','Post journal entries',''),
 ('accounting.reverse','accounting','عكس القيود','Reverse journal entries',''),
 ('chart.manage','accounting','إدارة دليل الحسابات','Manage chart of accounts',''),
 ('periods.manage','accounting','إدارة الفترات المحاسبية','Manage accounting periods','Reopening remains owner/admin'),
 ('currencies.view','currencies','عرض العملات والأسعار','View currencies and rates',''),
 ('currencies.manage','currencies','إدارة العملات','Manage currencies',''),
 ('rates.manage','currencies','إدارة أسعار الصرف','Manage exchange rates','Historical rows are immutable'),
 ('documents.view','documents','عرض المستندات','View documents',''),
 ('documents.upload','documents','رفع المستندات','Upload documents',''),
 ('documents.delete','documents','حذف المستندات','Delete documents',''),
 ('treasury.view','treasury','عرض الخزينة','View treasury',''),
 ('treasury.manage','treasury','إدارة الحسابات المالية','Manage financial accounts',''),
 ('treasury.transfer','treasury','التحويل بين الحسابات المالية','Transfer between financial accounts',''),
 ('treasury.reconcile','treasury','تسوية الحسابات المالية','Reconcile financial accounts',''),
 ('budgets.view','budgets','عرض الموازنات','View budgets',''),
 ('budgets.manage','budgets','إدارة الموازنات','Manage budgets',''),
 ('reports.view','reports','عرض التقارير','View reports',''),
 ('reports.export','reports','تصدير التقارير','Export reports',''),
 ('reports.print','reports','طباعة التقارير','Print reports',''),
 ('audit.view','audit','عرض سجل التدقيق','View audit log',''),
 ('advances.view','advances','عرض العُهد','View advances','Catalog only here; no automatic legacy access'),
 ('advances.manage','advances','إدارة العُهد','Manage advances','Catalog only here; legacy owner_user_id still governs')
on conflict(code) do update set
  category=excluded.category,name_ar=excluded.name_ar,
  name_en=excluded.name_en,description=excluded.description;

insert into public.roles(organization_id,code,name_ar,name_en,rank,is_system) values
 (null,'owner','المالك','Owner',100,true),
 (null,'admin','مدير النظام','Admin',90,true),
 (null,'accountant','محاسب','Accountant',70,true),
 (null,'manager','مدير','Manager',60,true),
 (null,'employee','موظف','Employee',30,true),
 (null,'viewer','مشاهد','Viewer',10,true)
on conflict(code) where organization_id is null do update set
  name_ar=excluded.name_ar,name_en=excluded.name_en,
  rank=excluded.rank,is_system=true,updated_at=now();

-- Rebuild only system-role grants so reruns converge to this matrix.
delete from public.role_permissions rp
using public.roles r
where rp.role_id=r.id and r.organization_id is null and r.is_system;

insert into public.role_permissions(role_id,permission_code)
select r.id,p.code
from public.roles r cross join public.permissions p
where r.organization_id is null and r.code='owner';

insert into public.role_permissions(role_id,permission_code)
select r.id,p.code
from public.roles r cross join public.permissions p
where r.organization_id is null and r.code='admin'
  and p.code <> 'workspace.transfer';

insert into public.role_permissions(role_id,permission_code)
select r.id,v.code
from public.roles r
join (values
 ('workspace.view'),('accounting.view'),('accounting.create'),
 ('accounting.edit'),('accounting.delete'),('accounting.approve'),
 ('accounting.post'),('chart.manage'),('periods.manage'),
 ('currencies.view'),('rates.manage'),('documents.view'),
 ('documents.upload'),('documents.delete'),('treasury.view'),
 ('treasury.manage'),('treasury.transfer'),('treasury.reconcile'),
 ('budgets.view'),('reports.view'),('reports.export'),('reports.print')
) v(code) on true
where r.organization_id is null and r.code='accountant';

insert into public.role_permissions(role_id,permission_code)
select r.id,v.code
from public.roles r
join (values
 ('workspace.view'),('accounting.view'),('currencies.view'),
 ('documents.view'),('treasury.view'),('budgets.view'),
 ('budgets.manage'),('reports.view'),('reports.export'),('reports.print')
) v(code) on true
where r.organization_id is null and r.code='manager';

insert into public.role_permissions(role_id,permission_code)
select r.id,'workspace.view'
from public.roles r
where r.organization_id is null and r.code='employee';

insert into public.role_permissions(role_id,permission_code)
select r.id,v.code
from public.roles r
join (values
 ('workspace.view'),('accounting.view'),('currencies.view'),
 ('documents.view'),('treasury.view'),('budgets.view'),('reports.view')
) v(code) on true
where r.organization_id is null and r.code='viewer';

-- Expand Phase 1 membership in place. Legacy member -> employee and
-- disabled -> suspended; no membership is deleted.
alter table public.organization_members
  add column if not exists role_id uuid references public.roles(id) on delete restrict,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references auth.users(id) on delete set null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid='public.organization_members'::regclass
      and contype='c'
      and (pg_get_constraintdef(oid) ilike '%role_code%'
        or pg_get_constraintdef(oid) ilike '%status%')
  loop
    execute format('alter table public.organization_members drop constraint %I',c.conname);
  end loop;
end $$;

update public.organization_members
set role_code='employee' where role_code='member';
update public.organization_members
set status='suspended',suspended_at=coalesce(suspended_at,now())
where status='disabled';

alter table public.organization_members
  alter column role_code set default 'employee',
  alter column status set default 'active';
do $$
begin
  if not exists(select 1 from pg_constraint
      where conrelid='public.organization_members'::regclass
        and conname='band_members_role_check') then
    alter table public.organization_members add constraint band_members_role_check
      check (role_code in ('owner','admin','accountant','manager','employee','viewer'));
  end if;
  if not exists(select 1 from pg_constraint
      where conrelid='public.organization_members'::regclass
        and conname='band_members_status_check') then
    alter table public.organization_members add constraint band_members_status_check
      check (status in ('active','suspended'));
  end if;
end $$;

update public.organization_members m
set role_id=r.id
from public.roles r
where r.organization_id is null and r.code=m.role_code
  and m.role_id is distinct from r.id;
create index if not exists organization_members_role_idx
  on public.organization_members(role_id,status);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(trim(action)) between 1 and 120),
  entity_type text not null check (char_length(trim(entity_type)) between 1 and 80),
  entity_id uuid,
  target_user_id uuid references auth.users(id) on delete set null,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_created_idx
  on public.audit_logs(organization_id,created_at desc);
create index if not exists audit_logs_actor_created_idx
  on public.audit_logs(actor_user_id,created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs(organization_id,entity_type,entity_id,created_at desc);

create table if not exists public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email=lower(trim(email)) and position('@' in email)>1),
  role_code text not null check (role_code in
    ('admin','accountant','manager','employee','viewer')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending'
    check (status in ('pending','accepted','revoked','expired')),
  created_by uuid not null references auth.users(id) on delete restrict,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  check (expires_at > created_at),
  check ((status='accepted') = (accepted_by is not null and accepted_at is not null)),
  check ((status='revoked') = (revoked_at is not null))
);
create unique index if not exists organization_invites_one_pending
  on public.organization_invites(organization_id,email) where status='pending';
create index if not exists organization_invites_org_status_idx
  on public.organization_invites(organization_id,status,expires_at);

create or replace function public.band_role_rank(p_role text)
returns integer language sql immutable set search_path=public as $$
  select case p_role
    when 'owner' then 100 when 'admin' then 90 when 'accountant' then 70
    when 'manager' then 60 when 'employee' then 30 when 'viewer' then 10
    else 0 end;
$$;

create or replace function public.band_actor_role(p_org uuid,p_user uuid)
returns text language sql stable security definer set search_path=public as $$
  select m.role_code from public.organization_members m
  where m.organization_id=p_org and m.user_id=p_user and m.status='active';
$$;

create or replace function public.band_actor_has_permission(
  p_org uuid,p_permission text,p_user uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select p_org is not null and p_user is not null
    and exists(select 1 from public.permissions p where p.code=p_permission)
    and exists(
      select 1
      from public.organization_members m
      join public.roles r on r.id=m.role_id
      join public.role_permissions rp
        on rp.role_id=r.id and rp.permission_code=p_permission
      where m.organization_id=p_org and m.user_id=p_user
        and m.status='active'
        and (r.organization_id is null or r.organization_id=p_org)
    );
$$;

create or replace function public.band_has_permission(
  p_org uuid,p_permission text)
returns boolean language sql stable security definer set search_path=public as $$
  select public.band_actor_has_permission(p_org,p_permission,auth.uid());
$$;

create or replace function public.band_audit_event(
  p_org uuid,p_action text,p_entity_type text,p_entity_id uuid default null,
  p_target_user uuid default null,p_before jsonb default null,
  p_after jsonb default null,p_metadata jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  insert into public.audit_logs(
    organization_id,actor_user_id,action,entity_type,entity_id,
    target_user_id,before_data,after_data,metadata)
  values(p_org,auth.uid(),p_action,p_entity_type,p_entity_id,
    p_target_user,p_before,p_after,coalesce(p_metadata,'{}'::jsonb))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.band_guard_audit_append_only()
returns trigger language plpgsql set search_path=public as $$
begin
  if current_user in ('authenticated','anon') then
    raise exception 'AUDIT_LOG_APPEND_ONLY' using errcode='42501';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;

create or replace function public.band_sync_member_role()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_role uuid;
begin
  select id into v_role from public.roles
  where organization_id is null and code=new.role_code;
  if v_role is null then
    raise exception 'ROLE_NOT_FOUND' using errcode='23514';
  end if;
  if new.role_id is not null and new.role_id<>v_role
     and tg_op='INSERT' then
    raise exception 'ROLE_CODE_ID_MISMATCH' using errcode='23514';
  end if;
  new.role_id:=v_role;
  if new.status='active' then
    new.suspended_at:=null; new.suspended_by:=null;
  elsif new.suspended_at is null then
    new.suspended_at:=now();
  end if;
  return new;
end $$;

create or replace function public.band_guard_member_invariants()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_internal boolean :=
  coalesce(current_setting('band.internal_member_transition',true),'')='1'
  and current_user not in ('authenticated','anon');
begin
  if tg_op='DELETE' then
    if old.role_code='owner' then
      raise exception 'LAST_OWNER_PROTECTED' using errcode='42501';
    end if;
    return old;
  end if;
  if new.organization_id<>old.organization_id or new.user_id<>old.user_id then
    raise exception 'MEMBERSHIP_IDENTITY_IMMUTABLE' using errcode='42501';
  end if;
  if old.role_code='owner'
     and (new.role_code<>'owner' or new.status<>'active')
     and not v_internal then
    raise exception 'LAST_OWNER_PROTECTED' using errcode='42501';
  end if;
  if new.role_code='owner' and old.role_code<>'owner' and not v_internal then
    raise exception 'OWNER_ROLE_TRANSFER_ONLY' using errcode='42501';
  end if;
  return new;
end $$;

drop trigger if exists band_audit_append_only on public.audit_logs;
create trigger band_audit_append_only
  before update or delete on public.audit_logs
  for each row execute function public.band_guard_audit_append_only();
drop trigger if exists band_sync_member_role on public.organization_members;
create trigger band_sync_member_role
  before insert or update of role_code,role_id,status
  on public.organization_members for each row
  execute function public.band_sync_member_role();
drop trigger if exists band_guard_member_invariants on public.organization_members;
create trigger band_guard_member_invariants
  before update or delete on public.organization_members
  for each row execute function public.band_guard_member_invariants();
drop trigger if exists band_phase1_touch on public.organization_invites;
create trigger band_phase1_touch before update on public.organization_invites
  for each row execute function public.band_phase1_touch_updated_at();
drop trigger if exists band_phase1_touch on public.roles;
create trigger band_phase1_touch before update on public.roles
  for each row execute function public.band_phase1_touch_updated_at();

create or replace function public.band_assert_can_manage_member(
  p_org uuid,p_target uuid,p_desired_role text default null)
returns text language plpgsql stable security definer set search_path=public as $$
declare
  v_actor uuid:=auth.uid();
  v_actor_role text;
  v_target_role text;
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if not public.band_has_permission(p_org,'members.manage') then
    raise exception 'MEMBERS_MANAGE_FORBIDDEN' using errcode='42501';
  end if;
  v_actor_role:=public.band_actor_role(p_org,v_actor);
  select role_code into v_target_role
  from public.organization_members
  where organization_id=p_org and user_id=p_target;
  if v_target_role is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode='P0002';
  end if;
  if p_target=v_actor then
    raise exception 'CANNOT_MANAGE_SELF' using errcode='42501';
  end if;
  if v_target_role='owner' then
    raise exception 'OWNER_TRANSFER_ONLY' using errcode='42501';
  end if;
  if v_actor_role='admin'
     and (v_target_role='admin'
       or public.band_role_rank(p_desired_role)>=90) then
    raise exception 'ADMIN_SCOPE_FORBIDDEN' using errcode='42501';
  end if;
  if p_desired_role='owner' then
    raise exception 'OWNER_TRANSFER_ONLY' using errcode='42501';
  end if;
  return v_target_role;
end $$;

create or replace function public.band_assert_last_admin_action(
  p_org uuid,p_target uuid,p_confirm boolean)
returns void language plpgsql stable security definer set search_path=public as $$
declare v_active_admins integer;
begin
  if exists(select 1 from public.organization_members
      where organization_id=p_org and user_id=p_target
        and role_code='admin' and status='active') then
    select count(*) into v_active_admins
    from public.organization_members
    where organization_id=p_org and role_code='admin' and status='active';
    if v_active_admins<=1
       and not (public.band_actor_role(p_org,auth.uid())='owner'
                and coalesce(p_confirm,false)) then
      raise exception 'LAST_ADMIN_CONFIRMATION_REQUIRED' using errcode='42501';
    end if;
  end if;
end $$;

create or replace function public.band_list_organization_members(p_org uuid)
returns table(
  user_id uuid,email text,role_code text,status text,
  created_by uuid,created_at timestamptz,updated_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.band_has_permission(p_org,'members.view') then
    raise exception 'MEMBERS_VIEW_FORBIDDEN' using errcode='42501';
  end if;
  return query
  select m.user_id,u.email,m.role_code,m.status,
         m.created_by,m.created_at,m.updated_at
  from public.organization_members m
  join auth.users u on u.id=m.user_id
  where m.organization_id=p_org
  order by public.band_role_rank(m.role_code) desc,m.created_at,m.user_id;
end $$;

create or replace function public.band_invite_organization_member(
  p_org uuid,p_email text,p_role text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_actor uuid:=auth.uid();
  v_actor_role text;
  v_email text:=lower(trim(coalesce(p_email,'')));
  v_token text;
  v_invite uuid;
  v_expires timestamptz:=now()+interval '7 days';
begin
  if v_actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if not public.band_has_permission(p_org,'members.invite') then
    raise exception 'MEMBERS_INVITE_FORBIDDEN' using errcode='42501';
  end if;
  v_actor_role:=public.band_actor_role(p_org,v_actor);
  if p_role not in ('admin','accountant','manager','employee','viewer') then
    raise exception 'INVITE_ROLE_FORBIDDEN' using errcode='42501';
  end if;
  if v_actor_role='admin' and public.band_role_rank(p_role)>=90 then
    raise exception 'ADMIN_SCOPE_FORBIDDEN' using errcode='42501';
  end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or char_length(v_email)>254 then
    raise exception 'INVITE_EMAIL_INVALID' using errcode='23514';
  end if;
  if (select count(*) from public.organization_invites
      where organization_id=p_org and created_by=v_actor
        and created_at>now()-interval '1 hour')>=20 then
    raise exception 'INVITE_RATE_LIMITED' using errcode='42501';
  end if;
  if exists(
    select 1 from public.organization_members m
    join auth.users u on u.id=m.user_id
    where m.organization_id=p_org and lower(u.email)=v_email) then
    raise exception 'INVITE_NOT_AVAILABLE' using errcode='23514';
  end if;

  update public.organization_invites
  set status='revoked',revoked_by=v_actor,revoked_at=now()
  where organization_id=p_org and email=v_email and status='pending';

  v_token:=replace(gen_random_uuid()::text,'-','')
          ||replace(gen_random_uuid()::text,'-','');
  insert into public.organization_invites(
    organization_id,email,role_code,token_hash,status,created_by,expires_at)
  values(
    p_org,v_email,p_role,
    encode(sha256(convert_to(v_token,'UTF8')),'hex'),
    'pending',v_actor,v_expires)
  returning id into v_invite;

  perform public.band_audit_event(
    p_org,'member.invite_created','organization_invite',v_invite,null,null,
    jsonb_build_object('email',v_email,'role_code',p_role,
      'expires_at',v_expires),'{}'::jsonb);
  -- Plain token is returned once to the inviter and never stored/audited.
  return jsonb_build_object(
    'invite_id',v_invite,'organization_id',p_org,'email',v_email,
    'role_code',p_role,'token',v_token,'expires_at',v_expires);
end $$;

create or replace function public.band_accept_organization_invite(p_token text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_actor uuid:=auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_invite public.organization_invites%rowtype;
  v_failures integer;
begin
  if v_actor is null then
    return jsonb_build_object('accepted',false,'error','INVITE_INVALID');
  end if;
  select lower(email),email_confirmed_at into v_email,v_confirmed
  from auth.users where id=v_actor;
  select count(*) into v_failures from public.audit_logs
  where actor_user_id=v_actor and action='member.invite_accept_failed'
    and created_at>now()-interval '15 minutes';
  if v_failures>=10 then
    return jsonb_build_object('accepted',false,'error','INVITE_INVALID');
  end if;

  select * into v_invite
  from public.organization_invites
  where token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex')
  for update;

  if not found or v_confirmed is null or v_email is distinct from v_invite.email
     or v_invite.status<>'pending' or v_invite.expires_at<=now()
     or exists(select 1 from public.organization_members
        where organization_id=v_invite.organization_id and user_id=v_actor) then
    if found and v_invite.status='pending' and v_invite.expires_at<=now() then
      update public.organization_invites set status='expired'
      where id=v_invite.id;
    end if;
    perform public.band_audit_event(
      case when found then v_invite.organization_id else null end,
      'member.invite_accept_failed','organization_invite',
      case when found then v_invite.id else null end,
      v_actor,null,null,'{}'::jsonb);
    return jsonb_build_object('accepted',false,'error','INVITE_INVALID');
  end if;

  insert into public.organization_members(
    organization_id,user_id,role_code,status,created_by)
  values(v_invite.organization_id,v_actor,v_invite.role_code,'active',
         v_invite.created_by);
  update public.organization_invites
  set status='accepted',accepted_by=v_actor,accepted_at=now()
  where id=v_invite.id;
  perform public.band_audit_event(
    v_invite.organization_id,'member.invite_accepted','organization_invite',
    v_invite.id,v_actor,
    jsonb_build_object('status','pending'),
    jsonb_build_object('status','accepted','role_code',v_invite.role_code),
    '{}'::jsonb);
  return jsonb_build_object(
    'accepted',true,'organization_id',v_invite.organization_id,
    'role_code',v_invite.role_code);
end $$;

create or replace function public.band_revoke_organization_invite(p_invite uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_invite public.organization_invites%rowtype; v_actor_role text;
begin
  select * into v_invite from public.organization_invites
  where id=p_invite for update;
  if not found
     or not public.band_has_permission(v_invite.organization_id,'members.invite') then
    raise exception 'INVITE_REVOKE_FORBIDDEN' using errcode='42501';
  end if;
  v_actor_role:=public.band_actor_role(v_invite.organization_id,auth.uid());
  if v_actor_role='admin' and public.band_role_rank(v_invite.role_code)>=90 then
    raise exception 'ADMIN_SCOPE_FORBIDDEN' using errcode='42501';
  end if;
  if v_invite.status<>'pending' then return false; end if;
  update public.organization_invites
  set status='revoked',revoked_by=auth.uid(),revoked_at=now()
  where id=p_invite;
  perform public.band_audit_event(
    v_invite.organization_id,'member.invite_revoked','organization_invite',
    p_invite,null,jsonb_build_object('status','pending','email',v_invite.email),
    jsonb_build_object('status','revoked'),'{}'::jsonb);
  return true;
end $$;

create or replace function public.band_change_organization_member_role(
  p_org uuid,p_target uuid,p_role text,
  p_confirm_last_admin boolean default false)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_old text;
begin
  if p_role not in ('admin','accountant','manager','employee','viewer') then
    raise exception 'MEMBER_ROLE_FORBIDDEN' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-members:'||p_org::text,0));
  v_old:=public.band_assert_can_manage_member(p_org,p_target,p_role);
  if v_old='admin' and p_role<>'admin' then
    perform public.band_assert_last_admin_action(
      p_org,p_target,p_confirm_last_admin);
  end if;
  update public.organization_members set role_code=p_role
  where organization_id=p_org and user_id=p_target;
  perform public.band_audit_event(
    p_org,'member.role_changed','organization_member',null,p_target,
    jsonb_build_object('role_code',v_old),
    jsonb_build_object('role_code',p_role),
    jsonb_build_object('last_admin_confirmed',
      coalesce(p_confirm_last_admin,false)));
  return true;
end $$;

create or replace function public.band_set_organization_member_status(
  p_org uuid,p_target uuid,p_status text,
  p_confirm_last_admin boolean default false)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_old_role text; v_old_status text;
begin
  if p_status not in ('active','suspended') then
    raise exception 'MEMBER_STATUS_INVALID' using errcode='23514';
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-members:'||p_org::text,0));
  v_old_role:=public.band_assert_can_manage_member(p_org,p_target,null);
  select status into v_old_status from public.organization_members
  where organization_id=p_org and user_id=p_target;
  if p_status='suspended' and v_old_status='active' then
    perform public.band_assert_last_admin_action(
      p_org,p_target,p_confirm_last_admin);
  end if;
  update public.organization_members
  set status=p_status,
      suspended_by=case when p_status='suspended' then auth.uid() else null end
  where organization_id=p_org and user_id=p_target;
  perform public.band_audit_event(
    p_org,'member.status_changed','organization_member',null,p_target,
    jsonb_build_object('role_code',v_old_role,'status',v_old_status),
    jsonb_build_object('role_code',v_old_role,'status',p_status),
    jsonb_build_object('last_admin_confirmed',
      coalesce(p_confirm_last_admin,false)));
  return true;
end $$;

create or replace function public.band_remove_organization_member(
  p_org uuid,p_target uuid,p_confirm_last_admin boolean default false)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_old_role text; v_old_status text;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('band-members:'||p_org::text,0));
  v_old_role:=public.band_assert_can_manage_member(p_org,p_target,null);
  select status into v_old_status from public.organization_members
  where organization_id=p_org and user_id=p_target;
  perform public.band_assert_last_admin_action(
    p_org,p_target,p_confirm_last_admin);
  delete from public.organization_members
  where organization_id=p_org and user_id=p_target;
  perform public.band_audit_event(
    p_org,'member.removed','organization_member',null,p_target,
    jsonb_build_object('role_code',v_old_role,'status',v_old_status),null,
    jsonb_build_object('last_admin_confirmed',
      coalesce(p_confirm_last_admin,false)));
  return true;
end $$;

create or replace function public.band_transfer_workspace_ownership(
  p_org uuid,p_new_owner uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare
  v_actor uuid:=auth.uid();
  v_personal boolean;
  v_target_role text;
  v_target_status text;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('band-members:'||p_org::text,0));
  if v_actor is null
     or not public.band_has_permission(p_org,'workspace.transfer')
     or public.band_actor_role(p_org,v_actor)<>'owner' then
    raise exception 'WORKSPACE_TRANSFER_FORBIDDEN' using errcode='42501';
  end if;
  select is_personal into v_personal
  from public.organizations where id=p_org and owner_user_id=v_actor;
  if not found then
    raise exception 'WORKSPACE_TRANSFER_FORBIDDEN' using errcode='42501';
  end if;
  if v_personal then
    raise exception 'PERSONAL_WORKSPACE_TRANSFER_FORBIDDEN' using errcode='42501';
  end if;
  if p_new_owner=v_actor then
    raise exception 'WORKSPACE_TRANSFER_SELF' using errcode='23514';
  end if;
  select role_code,status into v_target_role,v_target_status
  from public.organization_members
  where organization_id=p_org and user_id=p_new_owner for update;
  if not found or v_target_status<>'active' then
    raise exception 'NEW_OWNER_MUST_BE_ACTIVE_MEMBER' using errcode='23514';
  end if;
  perform set_config('band.internal_member_transition','1',true);
  update public.organization_members set role_code='admin',status='active'
  where organization_id=p_org and user_id=v_actor;
  update public.organization_members set role_code='owner',status='active'
  where organization_id=p_org and user_id=p_new_owner;
  update public.organizations set owner_user_id=p_new_owner where id=p_org;
  perform set_config('band.internal_member_transition','0',true);
  perform public.band_audit_event(
    p_org,'workspace.ownership_transferred','organization',p_org,p_new_owner,
    jsonb_build_object('owner_user_id',v_actor),
    jsonb_build_object('owner_user_id',p_new_owner,
      'previous_owner_role','admin','new_owner_previous_role',v_target_role),
    '{}'::jsonb);
  return true;
end $$;

-- Preserve Phase 1 workspace creation, adding audit rows for new workspaces.
create or replace function public.ensure_my_workspace(
  p_name text default 'مساحة عملي')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid; v_created boolean:=false;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-phase1-personal:'||v_uid::text,0));
  select id into v_org from public.organizations
   where owner_user_id=v_uid and is_personal limit 1;
  if v_org is null then
    insert into public.organizations(owner_user_id,name,is_personal)
    values(v_uid,coalesce(nullif(trim(p_name),''),'مساحة عملي'),true)
    returning id into v_org;
    v_created:=true;
  end if;
  insert into public.organization_members(
    organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid)
  on conflict(organization_id,user_id)
  do update set role_code='owner',status='active',updated_at=now();
  perform public.band_phase1_seed_workspace(v_org,'EGP');
  perform public.band_phase1_link_existing_rows(v_uid,v_org);
  if v_created then
    perform public.band_audit_event(
      v_org,'workspace.created','organization',v_org,v_uid,null,
      jsonb_build_object('is_personal',true,'owner_role','owner'),'{}'::jsonb);
  end if;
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
  perform public.band_audit_event(
    v_org,'workspace.created','organization',v_org,v_uid,null,
    jsonb_build_object('is_personal',false,'owner_role','owner',
      'base_currency_code',upper(trim(coalesce(p_base_currency,'EGP')))),
    '{}'::jsonb);
  return v_org;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 4 foundations used by Phase 3: currency precision/history
-- ---------------------------------------------------------------------------
alter table public.currencies
  add column if not exists symbol text,
  add column if not exists minor_unit_name_ar text,
  add column if not exists minor_unit_name_en text;
alter table public.exchange_rates
  alter column rate type numeric(30,12),
  add column if not exists rate_type text not null default 'manual',
  add column if not exists note text;
do $$
begin
  if not exists(select 1 from pg_constraint
      where conrelid='public.exchange_rates'::regclass
        and conname='band_exchange_rate_type_check') then
    alter table public.exchange_rates add constraint band_exchange_rate_type_check
      check (rate_type in ('manual','official','market','agreed'));
  end if;
  if not exists(select 1 from pg_constraint
      where conrelid='public.accounting_periods'::regclass
        and conname='accounting_periods_org_id_unique') then
    alter table public.accounting_periods
      add constraint accounting_periods_org_id_unique unique(organization_id,id);
  end if;
end $$;
create index if not exists exchange_rates_history_idx
  on public.exchange_rates(
    organization_id,from_currency_code,to_currency_code,effective_at desc,created_at desc);

-- Preserve Phase 1 identity guards, with two narrow additions: ownership
-- transfer through its RPC and immutable currency precision.
create or replace function public.band_phase1_guard_immutable_identity()
returns trigger language plpgsql set search_path=public as $$
declare v_transfer boolean :=
  coalesce(current_setting('band.internal_member_transition',true),'')='1'
  and current_user not in ('authenticated','anon');
begin
  if tg_table_name='organizations' then
    if new.id<>old.id or new.is_personal<>old.is_personal
       or (new.owner_user_id<>old.owner_user_id and not v_transfer) then
      raise exception 'WORKSPACE_IDENTITY_IMMUTABLE' using errcode='42501';
    end if;
  elsif new.organization_id<>old.organization_id then
    raise exception 'ORGANIZATION_ID_IMMUTABLE' using errcode='42501';
  end if;
  if tg_table_name='currencies' then
    if new.code<>old.code or new.decimal_places<>old.decimal_places then
      raise exception 'CURRENCY_IDENTITY_IMMUTABLE' using errcode='42501';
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

create or replace function public.band_guard_currency_change()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.is_active and not new.is_active and exists(
    select 1 from public.accounting_settings s
    where s.organization_id=old.organization_id
      and s.base_currency_code=old.code) then
    raise exception 'BASE_CURRENCY_CANNOT_DEACTIVATE' using errcode='23514';
  end if;
  return new;
end $$;

create or replace function public.band_guard_exchange_rate_history()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_op='INSERT' then
    if current_user in ('authenticated','anon') then
      new.created_by:=auth.uid();
    end if;
    if char_length(trim(coalesce(new.source,'')))=0 then
      raise exception 'EXCHANGE_RATE_SOURCE_REQUIRED' using errcode='23514';
    end if;
    return new;
  end if;
  if current_user in ('authenticated','anon') then
    raise exception 'EXCHANGE_RATE_HISTORY_IMMUTABLE' using errcode='42501';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;

create or replace function public.band_guard_accounting_settings()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.base_currency_code<>old.base_currency_code
     and to_regclass('public.journal_entries') is not null then
    if exists(select 1 from public.journal_entries
        where organization_id=old.organization_id
          and status in ('posted','reversed')) then
      raise exception 'BASE_CURRENCY_LOCKED_AFTER_POSTING' using errcode='23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.band_guard_period_status()
returns trigger language plpgsql set search_path=public as $$
declare v_internal boolean :=
  coalesce(current_setting('band.internal_period_transition',true),'')='1'
  and current_user not in ('authenticated','anon');
begin
  if tg_op='UPDATE' and new.status<>old.status and not v_internal then
    raise exception 'PERIOD_STATUS_RPC_ONLY' using errcode='42501';
  end if;
  if tg_op='DELETE' and current_user in ('authenticated','anon') then
    raise exception 'ACCOUNTING_PERIOD_DELETE_FORBIDDEN' using errcode='42501';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;

drop trigger if exists band_guard_currency_change on public.currencies;
create trigger band_guard_currency_change
  before update on public.currencies for each row
  execute function public.band_guard_currency_change();
drop trigger if exists band_guard_exchange_rate_history on public.exchange_rates;
create trigger band_guard_exchange_rate_history
  before insert or update or delete on public.exchange_rates
  for each row execute function public.band_guard_exchange_rate_history();
drop trigger if exists band_guard_accounting_settings on public.accounting_settings;
create trigger band_guard_accounting_settings
  before update on public.accounting_settings for each row
  execute function public.band_guard_accounting_settings();
drop trigger if exists band_guard_period_status on public.accounting_periods;
create trigger band_guard_period_status
  before update or delete on public.accounting_periods
  for each row execute function public.band_guard_period_status();

-- Rate convention: 1 unit of from_currency = rate units of to_currency.
-- Lookup uses the latest direct or inverse historical row effective at/before
-- the requested instant. It never rewrites a stored historical rate.
create or replace function public.band_exchange_rate_as_of_internal(
  p_org uuid,p_from text,p_to text,p_at timestamptz default now())
returns numeric language sql stable security definer set search_path=public as $$
  select case when p_from=p_to then 1::numeric else (
    select candidate.rate
    from (
      select r.rate,r.effective_at,r.created_at
      from public.exchange_rates r
      where r.organization_id=p_org
        and r.from_currency_code=p_from and r.to_currency_code=p_to
        and r.effective_at<=coalesce(p_at,now())
      union all
      select (1::numeric/r.rate),r.effective_at,r.created_at
      from public.exchange_rates r
      where r.organization_id=p_org
        and r.from_currency_code=p_to and r.to_currency_code=p_from
        and r.effective_at<=coalesce(p_at,now())
    ) candidate
    order by candidate.effective_at desc,candidate.created_at desc
    limit 1
  ) end;
$$;

create or replace function public.band_convert_minor_internal(
  p_org uuid,p_amount_minor bigint,p_from text,p_to text,
  p_at timestamptz default now(),p_rate numeric default null)
returns bigint language plpgsql stable security definer set search_path=public as $$
declare
  v_from_decimals integer;
  v_to_decimals integer;
  v_rate numeric:=p_rate;
  v_value numeric;
begin
  select decimal_places into v_from_decimals from public.currencies
  where organization_id=p_org and code=p_from;
  select decimal_places into v_to_decimals from public.currencies
  where organization_id=p_org and code=p_to;
  if v_from_decimals is null or v_to_decimals is null then
    raise exception 'CURRENCY_NOT_IN_WORKSPACE' using errcode='23503';
  end if;
  if v_rate is null then
    v_rate:=public.band_exchange_rate_as_of_internal(p_org,p_from,p_to,p_at);
  end if;
  if v_rate is null or v_rate<=0 then
    raise exception 'EXCHANGE_RATE_NOT_FOUND' using errcode='P0002';
  end if;
  v_value:=p_amount_minor::numeric*v_rate
    *power(10::numeric,(v_to_decimals-v_from_decimals));
  -- PostgreSQL numeric round is half away from zero.
  return round(v_value)::bigint;
end $$;

create or replace function public.band_exchange_rate_as_of(
  p_org uuid,p_from text,p_to text,p_at timestamptz default now())
returns numeric language plpgsql stable security definer set search_path=public as $$
begin
  if not public.band_has_permission(p_org,'currencies.view') then
    raise exception 'CURRENCIES_VIEW_FORBIDDEN' using errcode='42501';
  end if;
  return public.band_exchange_rate_as_of_internal(
    p_org,upper(trim(p_from)),upper(trim(p_to)),p_at);
end $$;

create or replace function public.band_convert_minor(
  p_org uuid,p_amount_minor bigint,p_from text,p_to text,
  p_at timestamptz default now())
returns bigint language plpgsql stable security definer set search_path=public as $$
begin
  if not public.band_has_permission(p_org,'currencies.view') then
    raise exception 'CURRENCIES_VIEW_FORBIDDEN' using errcode='42501';
  end if;
  return public.band_convert_minor_internal(
    p_org,p_amount_minor,upper(trim(p_from)),upper(trim(p_to)),p_at,null);
end $$;

create or replace function public.band_set_accounting_period_status(
  p_period uuid,p_status text,p_reason text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_period public.accounting_periods%rowtype;
begin
  select * into v_period from public.accounting_periods
  where id=p_period for update;
  if not found then raise exception 'PERIOD_NOT_FOUND' using errcode='P0002'; end if;
  if p_status not in ('open','closed') then
    raise exception 'PERIOD_STATUS_INVALID' using errcode='23514';
  end if;
  if p_status='closed' then
    if not public.band_has_permission(v_period.organization_id,'periods.manage') then
      raise exception 'PERIOD_CLOSE_FORBIDDEN' using errcode='42501';
    end if;
    if to_regclass('public.journal_entries') is not null and exists(
      select 1 from public.journal_entries
      where period_id=p_period and status in ('draft','approved')) then
      raise exception 'PERIOD_HAS_UNPOSTED_ENTRIES' using errcode='23514';
    end if;
  else
    if not public.band_has_permission(
        v_period.organization_id,'workspace.settings.manage') then
      raise exception 'PERIOD_REOPEN_FORBIDDEN' using errcode='42501';
    end if;
  end if;
  if v_period.status=p_status then return false; end if;
  perform set_config('band.internal_period_transition','1',true);
  update public.accounting_periods set status=p_status where id=p_period;
  perform set_config('band.internal_period_transition','0',true);
  perform public.band_audit_event(
    v_period.organization_id,'accounting_period.status_changed',
    'accounting_period',p_period,null,
    jsonb_build_object('status',v_period.status),
    jsonb_build_object('status',p_status),
    jsonb_build_object('reason',nullif(trim(coalesce(p_reason,'')),'')));
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 3: balanced journal entries, posting, reversal, period locks
-- ---------------------------------------------------------------------------
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_id uuid not null,
  entry_number bigint check (entry_number is null or entry_number>0),
  entry_date date not null default current_date,
  description text not null check (char_length(trim(description)) between 1 and 500),
  reference text check (reference is null or char_length(trim(reference))<=120),
  -- Entry currency is the workspace base-currency snapshot. Lines may use
  -- other currencies and carry their own rate-to-base snapshot.
  currency_code text not null,
  exchange_rate numeric(30,12) not null default 1 check (exchange_rate=1),
  status text not null default 'draft'
    check (status in ('draft','approved','posted','reversed')),
  source_type text not null default 'manual'
    check (source_type in ('manual','transfer','reversal','opening','adjustment')),
  source_id uuid,
  reversal_of_id uuid,
  reversed_by_entry_id uuid,
  created_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  posted_by uuid references auth.users(id) on delete set null,
  posted_at timestamptz,
  reversed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,entry_number),
  foreign key (organization_id,period_id)
    references public.accounting_periods(organization_id,id) on delete restrict,
  foreign key (organization_id,currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  foreign key (organization_id,reversal_of_id)
    references public.journal_entries(organization_id,id) on delete restrict,
  foreign key (organization_id,reversed_by_entry_id)
    references public.journal_entries(organization_id,id) on delete restrict,
  check (reversal_of_id is null or reversal_of_id<>id),
  check (reversed_by_entry_id is null or reversed_by_entry_id<>id),
  check ((status in ('approved','posted','reversed'))
         = (approved_by is not null and approved_at is not null)),
  check ((status in ('posted','reversed'))
         = (posted_by is not null and posted_at is not null
            and entry_number is not null)),
  check ((status='reversed')=(reversed_by_entry_id is not null
            and reversed_at is not null))
);
create index if not exists journal_entries_org_date_idx
  on public.journal_entries(organization_id,entry_date desc,status);
create index if not exists journal_entries_period_status_idx
  on public.journal_entries(period_id,status);
create index if not exists journal_entries_source_idx
  on public.journal_entries(organization_id,source_type,source_id);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entry_id uuid not null,
  line_number integer not null check (line_number>0),
  chart_account_id uuid not null,
  financial_account_id uuid,
  description text check (description is null or char_length(trim(description))<=500),
  currency_code text not null,
  debit_minor bigint not null default 0 check (debit_minor>=0),
  credit_minor bigint not null default 0 check (credit_minor>=0),
  exchange_rate_to_base numeric(30,12) check (
    exchange_rate_to_base is null or exchange_rate_to_base>0),
  debit_base_minor bigint not null default 0 check (debit_base_minor>=0),
  credit_base_minor bigint not null default 0 check (credit_base_minor>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (entry_id,line_number),
  foreign key (organization_id,entry_id)
    references public.journal_entries(organization_id,id) on delete cascade,
  foreign key (organization_id,chart_account_id)
    references public.chart_of_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  check ((debit_minor>0) <> (credit_minor>0)),
  check ((debit_base_minor>0) <> (credit_base_minor>0)
         or (debit_minor>0 and debit_base_minor=0)
         or (credit_minor>0 and credit_base_minor=0))
);
create index if not exists journal_lines_entry_idx
  on public.journal_lines(entry_id,line_number);
create index if not exists journal_lines_chart_idx
  on public.journal_lines(organization_id,chart_account_id,entry_id);
create index if not exists journal_lines_financial_idx
  on public.journal_lines(organization_id,financial_account_id,entry_id)
  where financial_account_id is not null;

create or replace function public.band_journal_entry_org(p_entry uuid)
returns uuid language sql stable security definer set search_path=public as $$
  select organization_id from public.journal_entries where id=p_entry;
$$;
create or replace function public.band_journal_entry_status(p_entry uuid)
returns text language sql stable security definer set search_path=public as $$
  select status from public.journal_entries where id=p_entry;
$$;

create or replace function public.band_assert_journal_period(
  p_org uuid,p_period uuid,p_date date)
returns void language plpgsql stable security definer set search_path=public as $$
declare v_period public.accounting_periods%rowtype;
begin
  select * into v_period from public.accounting_periods
  where id=p_period and organization_id=p_org;
  if not found then
    raise exception 'PERIOD_NOT_IN_WORKSPACE' using errcode='23503';
  end if;
  if p_date<v_period.starts_on or p_date>v_period.ends_on then
    raise exception 'ENTRY_DATE_OUTSIDE_PERIOD' using errcode='23514';
  end if;
  if v_period.status<>'open' then
    raise exception 'ACCOUNTING_PERIOD_CLOSED' using errcode='42501';
  end if;
end $$;

create or replace function public.band_guard_journal_entry()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_base text;
  v_internal boolean :=
    coalesce(current_setting('band.internal_journal_transition',true),'')='1'
    and current_user not in ('authenticated','anon');
begin
  if tg_op='DELETE' then
    if old.status<>'draft' then
      raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501';
    end if;
    return old;
  end if;

  select base_currency_code into v_base
  from public.accounting_settings where organization_id=new.organization_id;
  if v_base is null then
    raise exception 'ACCOUNTING_SETTINGS_MISSING' using errcode='23503';
  end if;

  if tg_op='INSERT' then
    if current_user in ('authenticated','anon') then
      new.created_by:=auth.uid();
      new.status:='draft';
      new.entry_number:=null;
      new.approved_by:=null; new.approved_at:=null;
      new.posted_by:=null; new.posted_at:=null;
      new.reversed_by_entry_id:=null; new.reversed_at:=null;
      new.source_type:='manual'; new.source_id:=null; new.reversal_of_id:=null;
    end if;
    if new.created_by is null then
      raise exception 'JOURNAL_CREATOR_REQUIRED' using errcode='23514';
    end if;
    new.currency_code:=coalesce(nullif(trim(new.currency_code),''),v_base);
    if new.currency_code<>v_base then
      raise exception 'JOURNAL_ENTRY_CURRENCY_MUST_BE_BASE' using errcode='23514';
    end if;
    new.exchange_rate:=1;
    perform public.band_assert_journal_period(
      new.organization_id,new.period_id,new.entry_date);
    return new;
  end if;

  if new.id<>old.id or new.organization_id<>old.organization_id
     or new.created_by<>old.created_by
     or new.currency_code<>old.currency_code
     or new.exchange_rate<>old.exchange_rate
     or new.source_type<>old.source_type
     or new.source_id is distinct from old.source_id
     or new.reversal_of_id is distinct from old.reversal_of_id then
    raise exception 'JOURNAL_IDENTITY_IMMUTABLE' using errcode='42501';
  end if;

  if old.status in ('posted','reversed') then
    if not (v_internal and old.status='posted' and new.status='reversed'
      and new.period_id=old.period_id and new.entry_date=old.entry_date
      and new.description=old.description
      and new.reference is not distinct from old.reference
      and new.entry_number=old.entry_number
      and new.approved_by=old.approved_by and new.approved_at=old.approved_at
      and new.posted_by=old.posted_by and new.posted_at=old.posted_at) then
      raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501';
    end if;
    return new;
  end if;

  if old.status='approved' and not v_internal then
    raise exception 'APPROVED_JOURNAL_IMMUTABLE' using errcode='42501';
  end if;
  if new.status<>old.status and not v_internal then
    raise exception 'JOURNAL_STATUS_RPC_ONLY' using errcode='42501';
  end if;
  if new.status='draft' then
    new.entry_number:=null;
    new.approved_by:=null; new.approved_at:=null;
    new.posted_by:=null; new.posted_at:=null;
    new.reversed_by_entry_id:=null; new.reversed_at:=null;
  end if;
  perform public.band_assert_journal_period(
    new.organization_id,new.period_id,new.entry_date);
  return new;
end $$;

create or replace function public.band_guard_journal_line()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_entry public.journal_entries%rowtype;
  v_chart public.chart_of_accounts%rowtype;
  v_currency public.currencies%rowtype;
  v_financial record;
begin
  if tg_op='DELETE' then
    select * into v_entry from public.journal_entries
    where id=old.entry_id for update;
    if found and v_entry.status<>'draft' then
      raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501';
    end if;
    return old;
  end if;

  select * into v_entry from public.journal_entries
  where id=new.entry_id for update;
  if not found or v_entry.organization_id<>new.organization_id then
    raise exception 'JOURNAL_ENTRY_NOT_IN_WORKSPACE' using errcode='23503';
  end if;
  if v_entry.status<>'draft' then
    raise exception 'POSTED_JOURNAL_IMMUTABLE' using errcode='42501';
  end if;
  if tg_op='UPDATE' and (new.id<>old.id
      or new.organization_id<>old.organization_id
      or new.entry_id<>old.entry_id) then
    raise exception 'JOURNAL_LINE_IDENTITY_IMMUTABLE' using errcode='42501';
  end if;

  select * into v_chart from public.chart_of_accounts
  where id=new.chart_account_id and organization_id=new.organization_id;
  if not found or not v_chart.is_active or not v_chart.is_postable
     or v_chart.archived_at is not null then
    raise exception 'CHART_ACCOUNT_NOT_POSTABLE' using errcode='23514';
  end if;
  select * into v_currency from public.currencies
  where organization_id=new.organization_id and code=new.currency_code;
  if not found or not v_currency.is_active then
    raise exception 'CURRENCY_NOT_ACTIVE_IN_WORKSPACE' using errcode='23514';
  end if;
  if v_chart.currency_code is not null
     and v_chart.currency_code<>new.currency_code then
    raise exception 'CHART_ACCOUNT_CURRENCY_MISMATCH' using errcode='23514';
  end if;

  if new.financial_account_id is not null then
    if to_regclass('public.financial_accounts') is null then
      raise exception 'FINANCIAL_ACCOUNT_NOT_AVAILABLE' using errcode='23503';
    end if;
    execute
      'select organization_id,chart_account_id,currency_code,is_active
       from public.financial_accounts where id=$1'
      into v_financial using new.financial_account_id;
    if v_financial is null
       or v_financial.organization_id<>new.organization_id
       or v_financial.chart_account_id<>new.chart_account_id
       or v_financial.currency_code<>new.currency_code
       or not v_financial.is_active then
      raise exception 'FINANCIAL_ACCOUNT_MISMATCH' using errcode='23514';
    end if;
  end if;

  if new.currency_code=v_entry.currency_code then
    new.exchange_rate_to_base:=1;
  elsif new.exchange_rate_to_base is null then
    new.exchange_rate_to_base:=public.band_exchange_rate_as_of_internal(
      new.organization_id,new.currency_code,v_entry.currency_code,
      (v_entry.entry_date+1)::timestamp at time zone 'UTC'
        - interval '1 microsecond');
    if new.exchange_rate_to_base is null then
      raise exception 'EXCHANGE_RATE_NOT_FOUND' using errcode='P0002';
    end if;
  end if;

  new.debit_base_minor:=case when new.debit_minor>0 then
    public.band_convert_minor_internal(
      new.organization_id,new.debit_minor,new.currency_code,
      v_entry.currency_code,now(),new.exchange_rate_to_base) else 0 end;
  new.credit_base_minor:=case when new.credit_minor>0 then
    public.band_convert_minor_internal(
      new.organization_id,new.credit_minor,new.currency_code,
      v_entry.currency_code,now(),new.exchange_rate_to_base) else 0 end;
  return new;
end $$;

drop trigger if exists band_guard_journal_entry on public.journal_entries;
create trigger band_guard_journal_entry
  before insert or update or delete on public.journal_entries
  for each row execute function public.band_guard_journal_entry();
drop trigger if exists band_guard_journal_line on public.journal_lines;
create trigger band_guard_journal_line
  before insert or update or delete on public.journal_lines
  for each row execute function public.band_guard_journal_line();
drop trigger if exists band_phase1_touch on public.journal_entries;
create trigger band_phase1_touch before update on public.journal_entries
  for each row execute function public.band_phase1_touch_updated_at();
drop trigger if exists band_phase1_touch on public.journal_lines;
create trigger band_phase1_touch before update on public.journal_lines
  for each row execute function public.band_phase1_touch_updated_at();

create or replace function public.band_assert_journal_balanced(p_entry uuid)
returns void language plpgsql stable security definer set search_path=public as $$
declare v_count integer; v_debit bigint; v_credit bigint;
begin
  select count(*),coalesce(sum(debit_base_minor),0),
         coalesce(sum(credit_base_minor),0)
  into v_count,v_debit,v_credit
  from public.journal_lines where entry_id=p_entry;
  if v_count<2 or v_debit<=0 or v_debit<>v_credit then
    raise exception 'JOURNAL_ENTRY_NOT_BALANCED' using errcode='23514';
  end if;
end $$;

create or replace function public.band_assert_journal_lines_valid(p_entry uuid)
returns void language plpgsql stable security definer set search_path=public as $$
begin
  if exists(
    select 1
    from public.journal_lines l
    join public.chart_of_accounts c
      on c.organization_id=l.organization_id and c.id=l.chart_account_id
    join public.currencies cur
      on cur.organization_id=l.organization_id and cur.code=l.currency_code
    left join public.financial_accounts f
      on f.organization_id=l.organization_id
     and f.id=l.financial_account_id
    where l.entry_id=p_entry and (
      not c.is_active or not c.is_postable or c.archived_at is not null
      or not cur.is_active
      or (c.currency_code is not null and c.currency_code<>l.currency_code)
      or (l.financial_account_id is not null and (
        f.id is null or not f.is_active
        or f.chart_account_id<>l.chart_account_id
        or f.currency_code<>l.currency_code)))) then
    raise exception 'JOURNAL_LINE_ACCOUNT_NOT_POSTABLE' using errcode='23514';
  end if;
end $$;

create or replace function public.band_approve_journal_entry(p_entry uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_entry public.journal_entries%rowtype; v_role text;
begin
  select * into v_entry from public.journal_entries
  where id=p_entry for update;
  if not found then raise exception 'JOURNAL_ENTRY_NOT_FOUND' using errcode='P0002'; end if;
  if not public.band_has_permission(v_entry.organization_id,'accounting.approve') then
    raise exception 'JOURNAL_APPROVE_FORBIDDEN' using errcode='42501';
  end if;
  if v_entry.status<>'draft' then
    raise exception 'JOURNAL_ENTRY_NOT_DRAFT' using errcode='23514';
  end if;
  v_role:=public.band_actor_role(v_entry.organization_id,auth.uid());
  if v_entry.created_by=auth.uid() and v_role not in ('owner','admin') then
    raise exception 'JOURNAL_CREATOR_CANNOT_APPROVE' using errcode='42501';
  end if;
  perform public.band_assert_journal_period(
    v_entry.organization_id,v_entry.period_id,v_entry.entry_date);
  perform public.band_assert_journal_balanced(p_entry);
  perform public.band_assert_journal_lines_valid(p_entry);
  perform set_config('band.internal_journal_transition','1',true);
  update public.journal_entries
  set status='approved',approved_by=auth.uid(),approved_at=now()
  where id=p_entry;
  perform set_config('band.internal_journal_transition','0',true);
  perform public.band_audit_event(
    v_entry.organization_id,'journal.approved','journal_entry',p_entry,
    v_entry.created_by,jsonb_build_object('status','draft'),
    jsonb_build_object('status','approved'),'{}'::jsonb);
  return true;
end $$;

create or replace function public.band_return_journal_entry_to_draft(p_entry uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_entry public.journal_entries%rowtype;
begin
  select * into v_entry from public.journal_entries
  where id=p_entry for update;
  if not found then raise exception 'JOURNAL_ENTRY_NOT_FOUND' using errcode='P0002'; end if;
  if not public.band_has_permission(v_entry.organization_id,'accounting.edit') then
    raise exception 'JOURNAL_EDIT_FORBIDDEN' using errcode='42501';
  end if;
  if v_entry.status<>'approved' then
    raise exception 'JOURNAL_ENTRY_NOT_APPROVED' using errcode='23514';
  end if;
  perform public.band_assert_journal_period(
    v_entry.organization_id,v_entry.period_id,v_entry.entry_date);
  perform set_config('band.internal_journal_transition','1',true);
  update public.journal_entries set status='draft' where id=p_entry;
  perform set_config('band.internal_journal_transition','0',true);
  perform public.band_audit_event(
    v_entry.organization_id,'journal.returned_to_draft','journal_entry',
    p_entry,v_entry.created_by,jsonb_build_object('status','approved'),
    jsonb_build_object('status','draft'),'{}'::jsonb);
  return true;
end $$;

create or replace function public.band_post_journal_entry(p_entry uuid)
returns bigint language plpgsql security definer set search_path=public as $$
declare v_entry public.journal_entries%rowtype; v_number bigint;
begin
  select * into v_entry from public.journal_entries
  where id=p_entry for update;
  if not found then raise exception 'JOURNAL_ENTRY_NOT_FOUND' using errcode='P0002'; end if;
  if not public.band_has_permission(v_entry.organization_id,'accounting.post') then
    raise exception 'JOURNAL_POST_FORBIDDEN' using errcode='42501';
  end if;
  if v_entry.status<>'approved' then
    raise exception 'JOURNAL_ENTRY_NOT_APPROVED' using errcode='23514';
  end if;
  perform public.band_assert_journal_period(
    v_entry.organization_id,v_entry.period_id,v_entry.entry_date);
  perform public.band_assert_journal_balanced(p_entry);
  perform public.band_assert_journal_lines_valid(p_entry);
  perform pg_advisory_xact_lock(
    hashtextextended('band-journal-number:'||v_entry.organization_id::text,0));
  select coalesce(max(entry_number),0)+1 into v_number
  from public.journal_entries where organization_id=v_entry.organization_id;
  perform set_config('band.internal_journal_transition','1',true);
  update public.journal_entries
  set status='posted',entry_number=v_number,
      posted_by=auth.uid(),posted_at=now()
  where id=p_entry;
  perform set_config('band.internal_journal_transition','0',true);
  perform public.band_audit_event(
    v_entry.organization_id,'journal.posted','journal_entry',p_entry,
    v_entry.created_by,jsonb_build_object('status','approved'),
    jsonb_build_object('status','posted','entry_number',v_number),'{}'::jsonb);
  return v_number;
end $$;

create or replace function public.band_reverse_journal_entry(
  p_entry uuid,p_date date default current_date,p_reason text default 'قيد عكسي')
returns uuid language plpgsql security definer set search_path=public as $$
declare
  v_entry public.journal_entries%rowtype;
  v_period uuid;
  v_reversal uuid;
  v_number bigint;
begin
  select * into v_entry from public.journal_entries
  where id=p_entry for update;
  if not found then raise exception 'JOURNAL_ENTRY_NOT_FOUND' using errcode='P0002'; end if;
  if not public.band_has_permission(v_entry.organization_id,'accounting.reverse') then
    raise exception 'JOURNAL_REVERSE_FORBIDDEN' using errcode='42501';
  end if;
  if v_entry.status<>'posted' or v_entry.source_type='reversal' then
    raise exception 'JOURNAL_ENTRY_NOT_REVERSIBLE' using errcode='23514';
  end if;
  select id into v_period from public.accounting_periods
  where organization_id=v_entry.organization_id and status='open'
    and p_date between starts_on and ends_on
  order by starts_on limit 1;
  if v_period is null then
    raise exception 'REVERSAL_PERIOD_NOT_OPEN' using errcode='42501';
  end if;

  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,reference,
    currency_code,exchange_rate,status,source_type,source_id,
    reversal_of_id,created_by)
  values(
    v_entry.organization_id,v_period,p_date,
    coalesce(nullif(trim(p_reason),''),'قيد عكسي'),
    v_entry.reference,v_entry.currency_code,1,'draft','reversal',
    p_entry,p_entry,auth.uid())
  returning id into v_reversal;

  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,
    financial_account_id,description,currency_code,
    debit_minor,credit_minor,exchange_rate_to_base)
  select organization_id,v_reversal,line_number,chart_account_id,
         financial_account_id,description,currency_code,
         credit_minor,debit_minor,exchange_rate_to_base
  from public.journal_lines where entry_id=p_entry order by line_number;

  perform public.band_assert_journal_balanced(v_reversal);
  perform pg_advisory_xact_lock(
    hashtextextended('band-journal-number:'||v_entry.organization_id::text,0));
  select coalesce(max(entry_number),0)+1 into v_number
  from public.journal_entries where organization_id=v_entry.organization_id;
  perform set_config('band.internal_journal_transition','1',true);
  update public.journal_entries
  set status='posted',entry_number=v_number,
      approved_by=auth.uid(),approved_at=now(),
      posted_by=auth.uid(),posted_at=now()
  where id=v_reversal;
  update public.journal_entries
  set status='reversed',reversed_by_entry_id=v_reversal,reversed_at=now()
  where id=p_entry;
  perform set_config('band.internal_journal_transition','0',true);
  perform public.band_audit_event(
    v_entry.organization_id,'journal.reversed','journal_entry',p_entry,
    v_entry.created_by,jsonb_build_object('status','posted'),
    jsonb_build_object('status','reversed','reversal_entry_id',v_reversal,
      'reversal_entry_number',v_number),
    jsonb_build_object('reason',nullif(trim(coalesce(p_reason,'')),'')));
  return v_reversal;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 5: attachment metadata, document links, private storage policies
-- ---------------------------------------------------------------------------
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  bucket_id text not null default 'band-documents'
    check (bucket_id='band-documents'),
  storage_path text not null check (
    char_length(storage_path) between 40 and 1024
    and storage_path not like '/%'
    and position('..' in storage_path)=0),
  original_filename text not null
    check (char_length(trim(original_filename)) between 1 and 255),
  mime_type text not null check (char_length(trim(mime_type)) between 3 and 160),
  size_bytes bigint not null check (size_bytes>=0),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'active'
    check (status in ('active','quarantined','deleted')),
  uploaded_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (bucket_id,storage_path)
);
create index if not exists attachments_org_created_idx
  on public.attachments(organization_id,created_at desc);

create table if not exists public.document_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  attachment_id uuid not null,
  entity_type text not null check (entity_type in
    ('organization','journal_entry','journal_line','financial_account',
     'financial_transfer','budget','reconciliation')),
  entity_id uuid not null,
  link_role text not null default 'supporting'
    check (link_role in ('supporting','invoice','receipt','statement','other')),
  created_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (attachment_id,entity_type,entity_id,link_role),
  foreign key (organization_id,attachment_id)
    references public.attachments(organization_id,id) on delete cascade
);
create index if not exists document_links_entity_idx
  on public.document_links(organization_id,entity_type,entity_id);

create or replace function public.band_storage_organization_id(p_path text)
returns uuid language sql immutable set search_path=public as $$
  select case
    when split_part(coalesce(p_path,''),'/',1)
      ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then split_part(p_path,'/',1)::uuid else null end;
$$;

create or replace function public.band_guard_attachment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    if current_user in ('authenticated','anon') then
      new.uploaded_by:=auth.uid();
    end if;
    if public.band_storage_organization_id(new.storage_path)
       is distinct from new.organization_id then
      raise exception 'ATTACHMENT_PATH_WORKSPACE_MISMATCH' using errcode='42501';
    end if;
    return new;
  end if;
  if tg_op='DELETE' then return old; end if;
  if new.id<>old.id or new.organization_id<>old.organization_id
     or new.bucket_id<>old.bucket_id
     or new.storage_path<>old.storage_path
     or new.size_bytes<>old.size_bytes
     or new.sha256 is distinct from old.sha256
     or new.uploaded_by<>old.uploaded_by then
    raise exception 'ATTACHMENT_IDENTITY_IMMUTABLE' using errcode='42501';
  end if;
  return new;
end $$;

create or replace function public.band_guard_document_link()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_exists boolean:=false;
begin
  if current_user in ('authenticated','anon') then
    new.created_by:=auth.uid();
  end if;
  if not exists(select 1 from public.attachments
      where id=new.attachment_id
        and organization_id=new.organization_id and status='active') then
    raise exception 'ATTACHMENT_NOT_ACTIVE_IN_WORKSPACE' using errcode='23514';
  end if;
  if new.entity_type='organization' then
    v_exists:=(new.entity_id=new.organization_id);
  elsif new.entity_type='journal_entry' then
    select exists(select 1 from public.journal_entries
      where id=new.entity_id and organization_id=new.organization_id)
    into v_exists;
  elsif new.entity_type='journal_line' then
    select exists(select 1 from public.journal_lines
      where id=new.entity_id and organization_id=new.organization_id)
    into v_exists;
  elsif new.entity_type='financial_account'
        and to_regclass('public.financial_accounts') is not null then
    execute 'select exists(select 1 from public.financial_accounts
             where id=$1 and organization_id=$2)'
      into v_exists using new.entity_id,new.organization_id;
  elsif new.entity_type='financial_transfer'
        and to_regclass('public.financial_transfers') is not null then
    execute 'select exists(select 1 from public.financial_transfers
             where id=$1 and organization_id=$2)'
      into v_exists using new.entity_id,new.organization_id;
  elsif new.entity_type='budget'
        and to_regclass('public.budgets') is not null then
    execute 'select exists(select 1 from public.budgets
             where id=$1 and organization_id=$2)'
      into v_exists using new.entity_id,new.organization_id;
  elsif new.entity_type='reconciliation'
        and to_regclass('public.reconciliations') is not null then
    execute 'select exists(select 1 from public.reconciliations
             where id=$1 and organization_id=$2)'
      into v_exists using new.entity_id,new.organization_id;
  end if;
  if not coalesce(v_exists,false) then
    raise exception 'DOCUMENT_LINK_ENTITY_NOT_IN_WORKSPACE' using errcode='23503';
  end if;
  return new;
end $$;

drop trigger if exists band_guard_attachment on public.attachments;
create trigger band_guard_attachment
  before insert or update or delete on public.attachments
  for each row execute function public.band_guard_attachment();
drop trigger if exists band_guard_document_link on public.document_links;
create trigger band_guard_document_link
  before insert on public.document_links
  for each row execute function public.band_guard_document_link();
drop trigger if exists band_phase1_touch on public.attachments;
create trigger band_phase1_touch before update on public.attachments
  for each row execute function public.band_phase1_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Phase 6: financial accounts, budgets, reconciliations, transfers
-- ---------------------------------------------------------------------------
create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  account_type text not null check (account_type in ('cash','bank','wallet','other')),
  chart_account_id uuid not null,
  currency_code text not null,
  institution_name text check (
    institution_name is null or char_length(trim(institution_name))<=160),
  account_last4 text check (
    account_last4 is null or account_last4 ~ '^[0-9A-Za-z]{4}$'),
  is_active boolean not null default true,
  created_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,chart_account_id,currency_code),
  foreign key (organization_id,chart_account_id)
    references public.chart_of_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,currency_code)
    references public.currencies(organization_id,code) on delete restrict
);
create index if not exists financial_accounts_org_active_idx
  on public.financial_accounts(organization_id,is_active,account_type);

do $$
begin
  if not exists(select 1 from pg_constraint
      where conrelid='public.journal_lines'::regclass
        and conname='journal_lines_financial_account_fk') then
    alter table public.journal_lines
      add constraint journal_lines_financial_account_fk
      foreign key (organization_id,financial_account_id)
      references public.financial_accounts(organization_id,id)
      on delete restrict;
  end if;
end $$;

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  period_id uuid,
  chart_account_id uuid,
  starts_on date not null,
  ends_on date not null,
  currency_code text not null,
  amount_minor bigint not null check (amount_minor>0),
  status text not null default 'draft'
    check (status in ('draft','active','closed')),
  created_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  check (ends_on>=starts_on),
  foreign key (organization_id,period_id)
    references public.accounting_periods(organization_id,id) on delete restrict,
  foreign key (organization_id,chart_account_id)
    references public.chart_of_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,currency_code)
    references public.currencies(organization_id,code) on delete restrict
);
create index if not exists budgets_org_dates_idx
  on public.budgets(organization_id,starts_on,ends_on,status);

create table if not exists public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  financial_account_id uuid not null,
  period_id uuid,
  statement_date date not null,
  statement_balance_minor bigint not null,
  book_balance_minor bigint,
  difference_minor bigint,
  status text not null default 'draft'
    check (status in ('draft','completed','void')),
  description text check (
    description is null or char_length(trim(description))<=500),
  void_reason text check (
    void_reason is null or char_length(trim(void_reason))<=500),
  created_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,financial_account_id)
    references public.financial_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,period_id)
    references public.accounting_periods(organization_id,id) on delete restrict,
  check (status<>'draft' or
    (book_balance_minor is null and difference_minor is null
     and completed_by is null and completed_at is null)),
  check (status<>'completed' or
    (book_balance_minor is not null and difference_minor is not null
     and completed_by is not null and completed_at is not null)),
  check (status<>'void' or void_reason is not null)
);
create unique index if not exists reconciliations_one_completed
  on public.reconciliations(financial_account_id,statement_date)
  where status='completed';
create index if not exists reconciliations_org_account_idx
  on public.reconciliations(organization_id,financial_account_id,statement_date desc);

create table if not exists public.financial_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  from_financial_account_id uuid not null,
  to_financial_account_id uuid not null,
  transfer_date date not null default current_date,
  description text not null check (char_length(trim(description)) between 1 and 500),
  source_amount_minor bigint not null check (source_amount_minor>0),
  destination_amount_minor bigint not null check (destination_amount_minor>0),
  source_currency_code text not null,
  destination_currency_code text not null,
  source_exchange_rate_to_base numeric(30,12) not null
    check (source_exchange_rate_to_base>0),
  destination_exchange_rate_to_base numeric(30,12) not null
    check (destination_exchange_rate_to_base>0),
  fee_amount_minor bigint not null default 0 check (fee_amount_minor>=0),
  fee_currency_code text,
  fee_exchange_rate_to_base numeric(30,12)
    check (fee_exchange_rate_to_base is null or fee_exchange_rate_to_base>0),
  fee_chart_account_id uuid,
  journal_entry_id uuid,
  status text not null default 'draft'
    check (status in ('draft','posted','reversed')),
  created_by uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (journal_entry_id),
  check (from_financial_account_id<>to_financial_account_id),
  check ((fee_amount_minor=0)=
    (fee_currency_code is null and fee_exchange_rate_to_base is null
     and fee_chart_account_id is null)),
  foreign key (organization_id,from_financial_account_id)
    references public.financial_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,to_financial_account_id)
    references public.financial_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,source_currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  foreign key (organization_id,destination_currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  foreign key (organization_id,fee_currency_code)
    references public.currencies(organization_id,code) on delete restrict,
  foreign key (organization_id,fee_chart_account_id)
    references public.chart_of_accounts(organization_id,id) on delete restrict,
  foreign key (organization_id,journal_entry_id)
    references public.journal_entries(organization_id,id) on delete restrict
);
create index if not exists financial_transfers_org_date_idx
  on public.financial_transfers(organization_id,transfer_date desc,status);

create or replace function public.band_guard_financial_account()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_chart public.chart_of_accounts%rowtype;
begin
  if tg_op='DELETE' then
    if exists(select 1 from public.journal_lines
        where financial_account_id=old.id)
       or exists(select 1 from public.financial_transfers
        where from_financial_account_id=old.id
           or to_financial_account_id=old.id)
       or exists(select 1 from public.reconciliations
        where financial_account_id=old.id) then
      raise exception 'FINANCIAL_ACCOUNT_IN_USE' using errcode='23503';
    end if;
    return old;
  end if;
  if tg_op='INSERT' and current_user in ('authenticated','anon') then
    new.created_by:=auth.uid();
  end if;
  if tg_op='UPDATE' and (
      new.id<>old.id or new.organization_id<>old.organization_id
      or new.chart_account_id<>old.chart_account_id
      or new.currency_code<>old.currency_code
      or new.created_by<>old.created_by) then
    raise exception 'FINANCIAL_ACCOUNT_IDENTITY_IMMUTABLE' using errcode='42501';
  end if;
  select * into v_chart from public.chart_of_accounts
  where id=new.chart_account_id and organization_id=new.organization_id;
  if not found or not v_chart.is_active or not v_chart.is_postable then
    raise exception 'FINANCIAL_CHART_ACCOUNT_NOT_POSTABLE' using errcode='23514';
  end if;
  if new.account_type in ('cash','bank','wallet')
     and v_chart.account_type<>'asset' then
    raise exception 'FINANCIAL_CHART_ACCOUNT_MUST_BE_ASSET' using errcode='23514';
  end if;
  if v_chart.currency_code is not null
     and v_chart.currency_code<>new.currency_code then
    raise exception 'FINANCIAL_ACCOUNT_CURRENCY_MISMATCH' using errcode='23514';
  end if;
  return new;
end $$;

create or replace function public.band_guard_budget()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_period public.accounting_periods%rowtype;
begin
  if tg_op='DELETE' then
    if old.status<>'draft' then
      raise exception 'BUDGET_NOT_DRAFT' using errcode='42501';
    end if;
    return old;
  end if;
  if tg_op='INSERT' and current_user in ('authenticated','anon') then
    new.created_by:=auth.uid();
  end if;
  if tg_op='UPDATE' then
    if new.id<>old.id or new.organization_id<>old.organization_id
       or new.created_by<>old.created_by then
      raise exception 'BUDGET_IDENTITY_IMMUTABLE' using errcode='42501';
    end if;
    if old.status='closed' then
      raise exception 'BUDGET_CLOSED_IMMUTABLE' using errcode='42501';
    end if;
    if old.status='active' and (
        new.period_id is distinct from old.period_id
        or new.chart_account_id is distinct from old.chart_account_id
        or new.starts_on<>old.starts_on or new.ends_on<>old.ends_on
        or new.currency_code<>old.currency_code
        or new.amount_minor<>old.amount_minor) then
      raise exception 'ACTIVE_BUDGET_TERMS_IMMUTABLE' using errcode='42501';
    end if;
    if not ((old.status='draft' and new.status in ('draft','active','closed'))
         or (old.status='active' and new.status in ('active','closed'))) then
      raise exception 'BUDGET_STATUS_TRANSITION_INVALID' using errcode='23514';
    end if;
  end if;
  if new.period_id is not null then
    select * into v_period from public.accounting_periods
    where id=new.period_id and organization_id=new.organization_id;
    if not found or new.starts_on<v_period.starts_on
       or new.ends_on>v_period.ends_on then
      raise exception 'BUDGET_OUTSIDE_PERIOD' using errcode='23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.band_guard_reconciliation()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_internal boolean :=
    coalesce(current_setting('band.internal_reconciliation_transition',true),'')='1'
    and current_user not in ('authenticated','anon');
  v_period public.accounting_periods%rowtype;
begin
  if tg_op='DELETE' then
    if old.status<>'draft' then
      raise exception 'RECONCILIATION_NOT_DRAFT' using errcode='42501';
    end if;
    return old;
  end if;
  if tg_op='INSERT' then
    if current_user in ('authenticated','anon') then
      new.created_by:=auth.uid();
      new.status:='draft'; new.book_balance_minor:=null;
      new.difference_minor:=null; new.completed_by:=null;
      new.completed_at:=null; new.void_reason:=null;
    end if;
    if new.period_id is not null then
      select * into v_period from public.accounting_periods
      where id=new.period_id and organization_id=new.organization_id;
      if not found or new.statement_date<v_period.starts_on
         or new.statement_date>v_period.ends_on then
        raise exception 'RECONCILIATION_OUTSIDE_PERIOD' using errcode='23514';
      end if;
    end if;
    return new;
  end if;
  if new.id<>old.id or new.organization_id<>old.organization_id
     or new.financial_account_id<>old.financial_account_id
     or new.created_by<>old.created_by then
    raise exception 'RECONCILIATION_IDENTITY_IMMUTABLE' using errcode='42501';
  end if;
  if old.status<>'draft' and not v_internal then
    raise exception 'RECONCILIATION_IMMUTABLE' using errcode='42501';
  end if;
  if new.status<>old.status and not v_internal then
    raise exception 'RECONCILIATION_STATUS_RPC_ONLY' using errcode='42501';
  end if;
  if new.period_id is not null then
    select * into v_period from public.accounting_periods
    where id=new.period_id and organization_id=new.organization_id;
    if not found or new.statement_date<v_period.starts_on
       or new.statement_date>v_period.ends_on then
      raise exception 'RECONCILIATION_OUTSIDE_PERIOD' using errcode='23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.band_guard_financial_transfer()
returns trigger language plpgsql set search_path=public as $$
begin
  if current_user in ('authenticated','anon') then
    raise exception 'FINANCIAL_TRANSFER_RPC_ONLY' using errcode='42501';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;

drop trigger if exists band_guard_financial_account on public.financial_accounts;
create trigger band_guard_financial_account
  before insert or update or delete on public.financial_accounts
  for each row execute function public.band_guard_financial_account();
drop trigger if exists band_guard_budget on public.budgets;
create trigger band_guard_budget
  before insert or update or delete on public.budgets
  for each row execute function public.band_guard_budget();
drop trigger if exists band_guard_reconciliation on public.reconciliations;
create trigger band_guard_reconciliation
  before insert or update or delete on public.reconciliations
  for each row execute function public.band_guard_reconciliation();
drop trigger if exists band_guard_financial_transfer on public.financial_transfers;
create trigger band_guard_financial_transfer
  before insert or update or delete on public.financial_transfers
  for each row execute function public.band_guard_financial_transfer();
do $$
declare t text;
begin
  foreach t in array array['financial_accounts','budgets','reconciliations',
    'financial_transfers'] loop
    execute format('drop trigger if exists band_phase1_touch on public.%I',t);
    execute format('create trigger band_phase1_touch before update on public.%I for each row execute function public.band_phase1_touch_updated_at()',t);
  end loop;
end $$;

create or replace function public.band_financial_account_balance_internal(
  p_account uuid,p_as_of date default current_date)
returns bigint language sql stable security definer set search_path=public as $$
  select coalesce(sum(
    case when c.account_type in ('liability','equity','revenue')
      then l.credit_minor-l.debit_minor
      else l.debit_minor-l.credit_minor end),0)::bigint
  from public.journal_lines l
  join public.journal_entries e
    on e.organization_id=l.organization_id and e.id=l.entry_id
  join public.financial_accounts f
    on f.organization_id=l.organization_id and f.id=l.financial_account_id
  join public.chart_of_accounts c
    on c.organization_id=f.organization_id and c.id=f.chart_account_id
  where l.financial_account_id=p_account
    and e.status in ('posted','reversed')
    and e.entry_date<=coalesce(p_as_of,current_date);
$$;

create or replace function public.band_financial_account_balance(
  p_account uuid,p_as_of date default current_date)
returns bigint language plpgsql stable security definer set search_path=public as $$
declare v_org uuid; v_currency text;
begin
  select organization_id,currency_code into v_org,v_currency
  from public.financial_accounts where id=p_account;
  if not found then
    raise exception 'FINANCIAL_ACCOUNT_NOT_FOUND' using errcode='P0002';
  end if;
  if not public.band_has_permission(v_org,'treasury.view') then
    raise exception 'TREASURY_VIEW_FORBIDDEN' using errcode='42501';
  end if;
  return public.band_financial_account_balance_internal(p_account,p_as_of);
end $$;

create or replace function public.band_budget_status(p_budget uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare
  v_budget public.budgets%rowtype;
  v_base text;
  v_account_type text;
  v_actual_base bigint;
  v_actual bigint;
begin
  select * into v_budget from public.budgets where id=p_budget;
  if not found then raise exception 'BUDGET_NOT_FOUND' using errcode='P0002'; end if;
  if not public.band_has_permission(v_budget.organization_id,'budgets.view') then
    raise exception 'BUDGETS_VIEW_FORBIDDEN' using errcode='42501';
  end if;
  select base_currency_code into v_base from public.accounting_settings
  where organization_id=v_budget.organization_id;
  if v_budget.chart_account_id is not null then
    select account_type into v_account_type from public.chart_of_accounts
    where id=v_budget.chart_account_id
      and organization_id=v_budget.organization_id;
  end if;
  select coalesce(sum(
    case when v_account_type in ('liability','equity','revenue')
      then l.credit_base_minor-l.debit_base_minor
      else l.debit_base_minor-l.credit_base_minor end),0)::bigint
  into v_actual_base
  from public.journal_lines l
  join public.journal_entries e
    on e.organization_id=l.organization_id and e.id=l.entry_id
  join public.chart_of_accounts c
    on c.organization_id=l.organization_id and c.id=l.chart_account_id
  where l.organization_id=v_budget.organization_id
    and e.status in ('posted','reversed')
    and e.entry_date between v_budget.starts_on and v_budget.ends_on
    and ((v_budget.chart_account_id is null and c.account_type='expense')
      or l.chart_account_id=v_budget.chart_account_id);
  v_actual:=public.band_convert_minor_internal(
    v_budget.organization_id,v_actual_base,v_base,v_budget.currency_code,
    (v_budget.ends_on+1)::timestamp at time zone 'UTC'
      - interval '1 microsecond',null);
  return jsonb_build_object(
    'budget_id',v_budget.id,'organization_id',v_budget.organization_id,
    'currency_code',v_budget.currency_code,
    'budget_amount_minor',v_budget.amount_minor,
    'actual_amount_minor',v_actual,
    'remaining_amount_minor',v_budget.amount_minor-v_actual,
    'used_percent',round((v_actual::numeric*100)/v_budget.amount_minor,2),
    'status',v_budget.status);
end $$;

create or replace function public.band_complete_reconciliation(p_reconciliation uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_recon public.reconciliations%rowtype;
  v_book bigint;
  v_difference bigint;
begin
  select * into v_recon from public.reconciliations
  where id=p_reconciliation for update;
  if not found then
    raise exception 'RECONCILIATION_NOT_FOUND' using errcode='P0002';
  end if;
  if not public.band_has_permission(
      v_recon.organization_id,'treasury.reconcile') then
    raise exception 'TREASURY_RECONCILE_FORBIDDEN' using errcode='42501';
  end if;
  if v_recon.status<>'draft' then
    raise exception 'RECONCILIATION_NOT_DRAFT' using errcode='23514';
  end if;
  v_book:=public.band_financial_account_balance_internal(
    v_recon.financial_account_id,v_recon.statement_date);
  v_difference:=v_recon.statement_balance_minor-v_book;
  perform set_config('band.internal_reconciliation_transition','1',true);
  update public.reconciliations
  set status='completed',book_balance_minor=v_book,
      difference_minor=v_difference,completed_by=auth.uid(),
      completed_at=now()
  where id=p_reconciliation;
  perform set_config('band.internal_reconciliation_transition','0',true);
  perform public.band_audit_event(
    v_recon.organization_id,'reconciliation.completed','reconciliation',
    p_reconciliation,null,jsonb_build_object('status','draft'),
    jsonb_build_object('status','completed','book_balance_minor',v_book,
      'difference_minor',v_difference),'{}'::jsonb);
  return jsonb_build_object(
    'reconciliation_id',p_reconciliation,'book_balance_minor',v_book,
    'statement_balance_minor',v_recon.statement_balance_minor,
    'difference_minor',v_difference,'status','completed');
end $$;

create or replace function public.band_void_reconciliation(
  p_reconciliation uuid,p_reason text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_recon public.reconciliations%rowtype; v_role text;
begin
  select * into v_recon from public.reconciliations
  where id=p_reconciliation for update;
  if not found then
    raise exception 'RECONCILIATION_NOT_FOUND' using errcode='P0002';
  end if;
  v_role:=public.band_actor_role(v_recon.organization_id,auth.uid());
  if v_role not in ('owner','admin')
     or not public.band_has_permission(
       v_recon.organization_id,'treasury.manage') then
    raise exception 'RECONCILIATION_VOID_FORBIDDEN' using errcode='42501';
  end if;
  if char_length(trim(coalesce(p_reason,'')))=0 then
    raise exception 'RECONCILIATION_VOID_REASON_REQUIRED' using errcode='23514';
  end if;
  if v_recon.status='void' then return false; end if;
  perform set_config('band.internal_reconciliation_transition','1',true);
  update public.reconciliations
  set status='void',void_reason=trim(p_reason)
  where id=p_reconciliation;
  perform set_config('band.internal_reconciliation_transition','0',true);
  perform public.band_audit_event(
    v_recon.organization_id,'reconciliation.voided','reconciliation',
    p_reconciliation,null,jsonb_build_object('status',v_recon.status),
    jsonb_build_object('status','void'),
    jsonb_build_object('reason',trim(p_reason)));
  return true;
end $$;

create or replace function public.band_create_financial_transfer(
  p_org uuid,
  p_from_account uuid,
  p_to_account uuid,
  p_source_amount_minor bigint,
  p_destination_amount_minor bigint,
  p_transfer_date date default current_date,
  p_description text default 'تحويل بين حسابات مالية',
  p_fee_amount_minor bigint default 0,
  p_fee_currency_code text default null,
  p_fee_chart_account_id uuid default null,
  p_source_rate numeric default null,
  p_destination_rate numeric default null,
  p_fee_rate numeric default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_from public.financial_accounts%rowtype;
  v_to public.financial_accounts%rowtype;
  v_base text;
  v_period uuid;
  v_fee_currency text:=upper(nullif(trim(coalesce(p_fee_currency_code,'')),''));
  v_fee_chart uuid:=p_fee_chart_account_id;
  v_source_rate numeric:=p_source_rate;
  v_destination_rate numeric:=p_destination_rate;
  v_fee_rate numeric:=p_fee_rate;
  v_source_base bigint;
  v_destination_base bigint;
  v_fee_base bigint:=0;
  v_difference_base bigint;
  v_transfer uuid;
  v_entry uuid;
  v_number bigint;
  v_line integer:=0;
  v_fx_chart uuid;
begin
  if not public.band_has_permission(p_org,'treasury.transfer')
     or not public.band_has_permission(p_org,'accounting.post') then
    raise exception 'TREASURY_TRANSFER_FORBIDDEN' using errcode='42501';
  end if;
  if p_from_account=p_to_account
     or coalesce(p_source_amount_minor,0)<=0
     or coalesce(p_destination_amount_minor,0)<=0
     or coalesce(p_fee_amount_minor,0)<0 then
    raise exception 'TRANSFER_AMOUNTS_INVALID' using errcode='23514';
  end if;
  select * into v_from from public.financial_accounts
  where id=p_from_account and organization_id=p_org and is_active for update;
  select * into v_to from public.financial_accounts
  where id=p_to_account and organization_id=p_org and is_active for update;
  if v_from.id is null or v_to.id is null then
    raise exception 'TRANSFER_ACCOUNT_NOT_IN_WORKSPACE' using errcode='23503';
  end if;
  select base_currency_code into v_base from public.accounting_settings
  where organization_id=p_org;
  select id into v_period from public.accounting_periods
  where organization_id=p_org and status='open'
    and p_transfer_date between starts_on and ends_on
  order by starts_on limit 1;
  if v_period is null then
    raise exception 'TRANSFER_PERIOD_NOT_OPEN' using errcode='42501';
  end if;

  if v_source_rate is null then
    v_source_rate:=public.band_exchange_rate_as_of_internal(
      p_org,v_from.currency_code,v_base,
      (p_transfer_date+1)::timestamp at time zone 'UTC'
        - interval '1 microsecond');
  end if;
  if v_destination_rate is null then
    v_destination_rate:=public.band_exchange_rate_as_of_internal(
      p_org,v_to.currency_code,v_base,
      (p_transfer_date+1)::timestamp at time zone 'UTC'
        - interval '1 microsecond');
  end if;
  if coalesce(v_source_rate,0)<=0 or coalesce(v_destination_rate,0)<=0 then
    raise exception 'EXCHANGE_RATE_NOT_FOUND' using errcode='P0002';
  end if;

  if p_fee_amount_minor>0 then
    v_fee_currency:=coalesce(v_fee_currency,v_from.currency_code);
    if v_fee_chart is null then
      select id into v_fee_chart from public.chart_of_accounts
      where organization_id=p_org and code='5010';
    end if;
    if not exists(select 1 from public.chart_of_accounts
        where id=v_fee_chart and organization_id=p_org
          and account_type='expense' and is_active and is_postable
          and (currency_code is null or currency_code=v_fee_currency)) then
      raise exception 'TRANSFER_FEE_ACCOUNT_INVALID' using errcode='23514';
    end if;
    if v_fee_rate is null then
      v_fee_rate:=public.band_exchange_rate_as_of_internal(
        p_org,v_fee_currency,v_base,
        (p_transfer_date+1)::timestamp at time zone 'UTC'
          - interval '1 microsecond');
    end if;
    if coalesce(v_fee_rate,0)<=0 then
      raise exception 'EXCHANGE_RATE_NOT_FOUND' using errcode='P0002';
    end if;
  else
    v_fee_currency:=null; v_fee_chart:=null; v_fee_rate:=null;
  end if;

  if v_from.currency_code=v_to.currency_code
     and (p_fee_amount_minor=0 or v_fee_currency=v_from.currency_code)
     and p_destination_amount_minor+p_fee_amount_minor
         <>p_source_amount_minor then
    raise exception 'SAME_CURRENCY_TRANSFER_NOT_BALANCED' using errcode='23514';
  end if;

  v_source_base:=public.band_convert_minor_internal(
    p_org,p_source_amount_minor,v_from.currency_code,v_base,
    now(),v_source_rate);
  v_destination_base:=public.band_convert_minor_internal(
    p_org,p_destination_amount_minor,v_to.currency_code,v_base,
    now(),v_destination_rate);
  if p_fee_amount_minor>0 then
    v_fee_base:=public.band_convert_minor_internal(
      p_org,p_fee_amount_minor,v_fee_currency,v_base,now(),v_fee_rate);
  end if;
  v_difference_base:=v_source_base-v_destination_base-v_fee_base;

  insert into public.financial_transfers(
    organization_id,from_financial_account_id,to_financial_account_id,
    transfer_date,description,source_amount_minor,
    destination_amount_minor,source_currency_code,
    destination_currency_code,source_exchange_rate_to_base,
    destination_exchange_rate_to_base,fee_amount_minor,fee_currency_code,
    fee_exchange_rate_to_base,fee_chart_account_id,status,created_by)
  values(
    p_org,p_from_account,p_to_account,p_transfer_date,
    coalesce(nullif(trim(p_description),''),'تحويل بين حسابات مالية'),
    p_source_amount_minor,p_destination_amount_minor,
    v_from.currency_code,v_to.currency_code,v_source_rate,
    v_destination_rate,p_fee_amount_minor,v_fee_currency,v_fee_rate,
    v_fee_chart,'draft',auth.uid())
  returning id into v_transfer;

  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,currency_code,
    exchange_rate,status,source_type,source_id,created_by)
  values(
    p_org,v_period,p_transfer_date,
    coalesce(nullif(trim(p_description),''),'تحويل بين حسابات مالية'),
    v_base,1,'draft','transfer',v_transfer,auth.uid())
  returning id into v_entry;

  v_line:=v_line+1;
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,
    financial_account_id,description,currency_code,debit_minor,
    credit_minor,exchange_rate_to_base)
  values(p_org,v_entry,v_line,v_to.chart_account_id,v_to.id,
    'تحويل وارد',v_to.currency_code,p_destination_amount_minor,0,
    v_destination_rate);
  v_line:=v_line+1;
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,
    financial_account_id,description,currency_code,debit_minor,
    credit_minor,exchange_rate_to_base)
  values(p_org,v_entry,v_line,v_from.chart_account_id,v_from.id,
    'تحويل صادر',v_from.currency_code,0,p_source_amount_minor,
    v_source_rate);
  if p_fee_amount_minor>0 then
    v_line:=v_line+1;
    insert into public.journal_lines(
      organization_id,entry_id,line_number,chart_account_id,
      description,currency_code,debit_minor,credit_minor,
      exchange_rate_to_base)
    values(p_org,v_entry,v_line,v_fee_chart,'رسوم تحويل',
      v_fee_currency,p_fee_amount_minor,0,v_fee_rate);
  end if;
  if v_difference_base<>0 then
    -- Positive difference = received/fee value below source value (FX loss,
    -- debit). Negative difference = received above source value (FX gain,
    -- credit).
    select id into v_fx_chart from public.chart_of_accounts
    where organization_id=p_org
      and code=case when v_difference_base>0 then '5020' else '4020' end;
    if v_fx_chart is null then
      raise exception 'FX_DIFFERENCE_ACCOUNT_MISSING' using errcode='23503';
    end if;
    v_line:=v_line+1;
    insert into public.journal_lines(
      organization_id,entry_id,line_number,chart_account_id,
      description,currency_code,debit_minor,credit_minor,
      exchange_rate_to_base)
    values(p_org,v_entry,v_line,v_fx_chart,'فرق عملة تحويل',v_base,
      case when v_difference_base>0 then v_difference_base else 0 end,
      case when v_difference_base<0 then -v_difference_base else 0 end,1);
  end if;

  perform public.band_assert_journal_balanced(v_entry);
  perform pg_advisory_xact_lock(
    hashtextextended('band-journal-number:'||p_org::text,0));
  select coalesce(max(entry_number),0)+1 into v_number
  from public.journal_entries where organization_id=p_org;
  perform set_config('band.internal_journal_transition','1',true);
  update public.journal_entries
  set status='posted',entry_number=v_number,
      approved_by=auth.uid(),approved_at=now(),
      posted_by=auth.uid(),posted_at=now()
  where id=v_entry;
  perform set_config('band.internal_journal_transition','0',true);
  update public.financial_transfers
  set status='posted',journal_entry_id=v_entry where id=v_transfer;
  perform public.band_audit_event(
    p_org,'treasury.transfer_posted','financial_transfer',v_transfer,null,
    null,jsonb_build_object('status','posted','journal_entry_id',v_entry,
      'entry_number',v_number,'source_amount_minor',p_source_amount_minor,
      'destination_amount_minor',p_destination_amount_minor,
      'fee_amount_minor',p_fee_amount_minor),'{}'::jsonb);
  return jsonb_build_object(
    'transfer_id',v_transfer,'journal_entry_id',v_entry,
    'entry_number',v_number,'status','posted');
end $$;

-- Generic audit for direct authenticated writes. Sensitive RPCs write their
-- own explicit audit rows; security-definer RPC execution is not duplicated.
create or replace function public.band_audit_direct_write()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_org uuid;
  v_entity uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if current_user not in ('authenticated','anon') or auth.uid() is null then
    return case when tg_op='DELETE' then old else new end;
  end if;
  v_before:=case when tg_op in ('UPDATE','DELETE')
    then to_jsonb(old)-array['token_hash','storage_path','note'] else null end;
  v_after:=case when tg_op in ('INSERT','UPDATE')
    then to_jsonb(new)-array['token_hash','storage_path','note'] else null end;
  v_org:=coalesce(
    nullif(coalesce(v_after,v_before)->>'organization_id','')::uuid,
    case when tg_table_name='organizations'
      then nullif(coalesce(v_after,v_before)->>'id','')::uuid end);
  v_entity:=nullif(coalesce(v_after,v_before)->>'id','')::uuid;
  perform public.band_audit_event(
    v_org,lower(tg_table_name)||'.'||lower(tg_op),tg_table_name,
    v_entity,null,v_before,v_after,'{}'::jsonb);
  return case when tg_op='DELETE' then old else new end;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','accounting_settings','currencies','exchange_rates',
    'chart_of_accounts','accounting_periods','journal_entries',
    'journal_lines','attachments','document_links','financial_accounts',
    'budgets','reconciliations','financial_transfers'] loop
    execute format('drop trigger if exists band_audit_direct_write on public.%I',t);
    execute format(
      'create trigger band_audit_direct_write after insert or update or delete on public.%I for each row execute function public.band_audit_direct_write()',t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RLS and grants for every Phase 1–6 table
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'organizations','organization_members','accounting_settings',
    'currencies','exchange_rates','chart_of_accounts','accounting_periods',
    'band_phase_versions','permissions','roles','role_permissions',
    'audit_logs','organization_invites','journal_entries','journal_lines',
    'attachments','document_links','financial_accounts','budgets',
    'reconciliations','financial_transfers'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
end $$;

grant select on public.organizations,public.organization_members,
  public.accounting_settings,public.currencies,public.exchange_rates,
  public.chart_of_accounts,public.accounting_periods,public.permissions,
  public.roles,public.role_permissions,public.audit_logs,
  public.organization_invites,public.journal_entries,public.journal_lines,
  public.attachments,public.document_links,public.financial_accounts,
  public.budgets,public.reconciliations,public.financial_transfers
  to authenticated;
grant update on public.organizations,public.accounting_settings,
  public.currencies,public.chart_of_accounts,public.accounting_periods,
  public.journal_entries,public.journal_lines,public.attachments,
  public.financial_accounts,public.budgets,public.reconciliations
  to authenticated;
grant insert on public.currencies,public.exchange_rates,
  public.chart_of_accounts,public.accounting_periods,
  public.journal_entries,public.journal_lines,public.attachments,
  public.document_links,public.financial_accounts,public.budgets,
  public.reconciliations to authenticated;
grant delete on public.journal_entries,public.journal_lines,
  public.attachments,public.document_links,public.financial_accounts,
  public.budgets,public.reconciliations to authenticated;
-- No direct writes to members/invites/audit/catalog/transfers/marker.

do $$
declare p record;
begin
  for p in
    select policyname,tablename from pg_policies
    where schemaname='public' and (
      policyname like 'band_phase1_%' or policyname like 'band_p2_%')
  loop
    execute format('drop policy if exists %I on public.%I',
      p.policyname,p.tablename);
  end loop;
end $$;

create policy band_p2_org_select on public.organizations
  for select to authenticated
  using (public.band_has_permission(id,'workspace.view'));
create policy band_p2_org_update on public.organizations
  for update to authenticated
  using (public.band_has_permission(id,'workspace.settings.manage'))
  with check (public.band_has_permission(id,'workspace.settings.manage'));

create policy band_p2_members_select on public.organization_members
  for select to authenticated
  using (user_id=auth.uid()
    or public.band_has_permission(organization_id,'members.view'));

create policy band_p2_settings_select on public.accounting_settings
  for select to authenticated
  using (public.band_has_permission(organization_id,'workspace.view'));
create policy band_p2_settings_update on public.accounting_settings
  for update to authenticated
  using (public.band_has_permission(
    organization_id,'workspace.settings.manage'))
  with check (public.band_has_permission(
    organization_id,'workspace.settings.manage'));

create policy band_p2_currencies_select on public.currencies
  for select to authenticated
  using (public.band_has_permission(organization_id,'currencies.view'));
create policy band_p2_currencies_insert on public.currencies
  for insert to authenticated
  with check (public.band_has_permission(
    organization_id,'currencies.manage'));
create policy band_p2_currencies_update on public.currencies
  for update to authenticated
  using (public.band_has_permission(organization_id,'currencies.manage'))
  with check (public.band_has_permission(
    organization_id,'currencies.manage'));

create policy band_p2_rates_select on public.exchange_rates
  for select to authenticated
  using (public.band_has_permission(organization_id,'currencies.view'));
create policy band_p2_rates_insert on public.exchange_rates
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'rates.manage')
    and created_by=auth.uid());

create policy band_p2_chart_select on public.chart_of_accounts
  for select to authenticated
  using (public.band_has_permission(organization_id,'accounting.view'));
create policy band_p2_chart_insert on public.chart_of_accounts
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'chart.manage'));
create policy band_p2_chart_update on public.chart_of_accounts
  for update to authenticated
  using (public.band_has_permission(organization_id,'chart.manage'))
  with check (public.band_has_permission(organization_id,'chart.manage'));

create policy band_p2_periods_select on public.accounting_periods
  for select to authenticated
  using (public.band_has_permission(organization_id,'accounting.view'));
create policy band_p2_periods_insert on public.accounting_periods
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'periods.manage'));
create policy band_p2_periods_update on public.accounting_periods
  for update to authenticated
  using (public.band_has_permission(organization_id,'periods.manage'))
  with check (public.band_has_permission(organization_id,'periods.manage'));

create policy band_p2_permissions_select on public.permissions
  for select to authenticated using (true);
create policy band_p2_roles_select on public.roles
  for select to authenticated
  using (organization_id is null
    or public.band_has_permission(organization_id,'workspace.view'));
create policy band_p2_role_permissions_select on public.role_permissions
  for select to authenticated using (true);
create policy band_p2_audit_select on public.audit_logs
  for select to authenticated
  using (organization_id is not null
    and public.band_has_permission(organization_id,'audit.view'));
create policy band_p2_invites_select on public.organization_invites
  for select to authenticated
  using (public.band_has_permission(organization_id,'members.view'));

create policy band_p2_journal_entries_select on public.journal_entries
  for select to authenticated
  using (public.band_has_permission(organization_id,'accounting.view'));
create policy band_p2_journal_entries_insert on public.journal_entries
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'accounting.create')
    and created_by=auth.uid() and status='draft');
create policy band_p2_journal_entries_update on public.journal_entries
  for update to authenticated
  using (public.band_has_permission(organization_id,'accounting.edit')
    and status='draft')
  with check (public.band_has_permission(organization_id,'accounting.edit')
    and status='draft');
create policy band_p2_journal_entries_delete on public.journal_entries
  for delete to authenticated
  using (public.band_has_permission(organization_id,'accounting.delete')
    and status='draft');

create policy band_p2_journal_lines_select on public.journal_lines
  for select to authenticated
  using (public.band_has_permission(organization_id,'accounting.view'));
create policy band_p2_journal_lines_insert on public.journal_lines
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'accounting.create')
    and public.band_journal_entry_status(entry_id)='draft'
    and public.band_journal_entry_org(entry_id)=organization_id);
create policy band_p2_journal_lines_update on public.journal_lines
  for update to authenticated
  using (public.band_has_permission(organization_id,'accounting.edit')
    and public.band_journal_entry_status(entry_id)='draft')
  with check (public.band_has_permission(organization_id,'accounting.edit')
    and public.band_journal_entry_status(entry_id)='draft'
    and public.band_journal_entry_org(entry_id)=organization_id);
create policy band_p2_journal_lines_delete on public.journal_lines
  for delete to authenticated
  using (public.band_has_permission(organization_id,'accounting.delete')
    and public.band_journal_entry_status(entry_id)='draft');

create policy band_p2_attachments_select on public.attachments
  for select to authenticated
  using (public.band_has_permission(organization_id,'documents.view'));
create policy band_p2_attachments_insert on public.attachments
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'documents.upload')
    and uploaded_by=auth.uid());
create policy band_p2_attachments_update on public.attachments
  for update to authenticated
  using (public.band_has_permission(organization_id,'documents.upload')
    and (uploaded_by=auth.uid()
      or public.band_has_permission(organization_id,'documents.delete')))
  with check (public.band_has_permission(organization_id,'documents.upload')
    and (uploaded_by=auth.uid()
      or public.band_has_permission(organization_id,'documents.delete')));
create policy band_p2_attachments_delete on public.attachments
  for delete to authenticated
  using (public.band_has_permission(organization_id,'documents.delete'));
create policy band_p2_document_links_select on public.document_links
  for select to authenticated
  using (public.band_has_permission(organization_id,'documents.view'));
create policy band_p2_document_links_insert on public.document_links
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'documents.upload')
    and created_by=auth.uid());
create policy band_p2_document_links_delete on public.document_links
  for delete to authenticated
  using (public.band_has_permission(organization_id,'documents.delete'));

create policy band_p2_financial_accounts_select on public.financial_accounts
  for select to authenticated
  using (public.band_has_permission(organization_id,'treasury.view'));
create policy band_p2_financial_accounts_insert on public.financial_accounts
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'treasury.manage')
    and created_by=auth.uid());
create policy band_p2_financial_accounts_update on public.financial_accounts
  for update to authenticated
  using (public.band_has_permission(organization_id,'treasury.manage'))
  with check (public.band_has_permission(organization_id,'treasury.manage'));
create policy band_p2_financial_accounts_delete on public.financial_accounts
  for delete to authenticated
  using (public.band_has_permission(organization_id,'treasury.manage'));

create policy band_p2_budgets_select on public.budgets
  for select to authenticated
  using (public.band_has_permission(organization_id,'budgets.view'));
create policy band_p2_budgets_insert on public.budgets
  for insert to authenticated
  with check (public.band_has_permission(organization_id,'budgets.manage')
    and created_by=auth.uid());
create policy band_p2_budgets_update on public.budgets
  for update to authenticated
  using (public.band_has_permission(organization_id,'budgets.manage'))
  with check (public.band_has_permission(organization_id,'budgets.manage'));
create policy band_p2_budgets_delete on public.budgets
  for delete to authenticated
  using (public.band_has_permission(organization_id,'budgets.manage'));

create policy band_p2_reconciliations_select on public.reconciliations
  for select to authenticated
  using (public.band_has_permission(organization_id,'treasury.view'));
create policy band_p2_reconciliations_insert on public.reconciliations
  for insert to authenticated
  with check (public.band_has_permission(
      organization_id,'treasury.reconcile') and created_by=auth.uid());
create policy band_p2_reconciliations_update on public.reconciliations
  for update to authenticated
  using (public.band_has_permission(
      organization_id,'treasury.reconcile') and status='draft')
  with check (public.band_has_permission(
      organization_id,'treasury.reconcile') and status='draft');
create policy band_p2_reconciliations_delete on public.reconciliations
  for delete to authenticated
  using (public.band_has_permission(
      organization_id,'treasury.reconcile') and status='draft');

create policy band_p2_financial_transfers_select on public.financial_transfers
  for select to authenticated
  using (public.band_has_permission(organization_id,'treasury.view'));

-- Private Supabase Storage bucket/policies when the storage schema exists.
-- Local PostgreSQL without storage simply skips this block; the separate test
-- fixture creates a minimal storage schema to prove the policies.
do $$
declare v_has_owner boolean;
begin
  if to_regclass('storage.buckets') is not null
     and to_regclass('storage.objects') is not null then
    execute 'insert into storage.buckets(id,name,public)
             values(''band-documents'',''band-documents'',false)
             on conflict(id) do update set public=false';
    select exists(select 1 from information_schema.columns
      where table_schema='storage' and table_name='objects'
        and column_name='owner') into v_has_owner;
    execute 'drop policy if exists band_documents_select on storage.objects';
    execute 'drop policy if exists band_documents_insert on storage.objects';
    execute 'drop policy if exists band_documents_update on storage.objects';
    execute 'drop policy if exists band_documents_delete on storage.objects';
    execute 'create policy band_documents_select on storage.objects
      for select to authenticated using (
        bucket_id=''band-documents'' and public.band_has_permission(
          public.band_storage_organization_id(name),''documents.view''))';
    if v_has_owner then
      execute 'create policy band_documents_insert on storage.objects
        for insert to authenticated with check (
          bucket_id=''band-documents'' and owner=auth.uid()
          and public.band_has_permission(
            public.band_storage_organization_id(name),''documents.upload''))';
      execute 'create policy band_documents_update on storage.objects
        for update to authenticated using (
          bucket_id=''band-documents'' and owner=auth.uid()
          and public.band_has_permission(
            public.band_storage_organization_id(name),''documents.upload''))
        with check (
          bucket_id=''band-documents'' and owner=auth.uid()
          and public.band_has_permission(
            public.band_storage_organization_id(name),''documents.upload''))';
    else
      execute 'create policy band_documents_insert on storage.objects
        for insert to authenticated with check (
          bucket_id=''band-documents'' and public.band_has_permission(
            public.band_storage_organization_id(name),''documents.upload''))';
      execute 'create policy band_documents_update on storage.objects
        for update to authenticated using (
          bucket_id=''band-documents'' and public.band_has_permission(
            public.band_storage_organization_id(name),''documents.upload''))
        with check (
          bucket_id=''band-documents'' and public.band_has_permission(
            public.band_storage_organization_id(name),''documents.upload''))';
    end if;
    execute 'create policy band_documents_delete on storage.objects
      for delete to authenticated using (
        bucket_id=''band-documents'' and public.band_has_permission(
          public.band_storage_organization_id(name),''documents.delete''))';
  end if;
end $$;

-- Function privileges: public RPCs for authenticated only; internals and
-- trigger functions are not callable by clients.
revoke all on function
  public.band_role_rank(text),
  public.band_actor_role(uuid,uuid),
  public.band_actor_has_permission(uuid,text,uuid),
  public.band_has_permission(uuid,text),
  public.band_audit_event(uuid,text,text,uuid,uuid,jsonb,jsonb,jsonb),
  public.band_guard_audit_append_only(),
  public.band_sync_member_role(),
  public.band_guard_member_invariants(),
  public.band_assert_can_manage_member(uuid,uuid,text),
  public.band_assert_last_admin_action(uuid,uuid,boolean),
  public.band_list_organization_members(uuid),
  public.band_invite_organization_member(uuid,text,text),
  public.band_accept_organization_invite(text),
  public.band_revoke_organization_invite(uuid),
  public.band_change_organization_member_role(uuid,uuid,text,boolean),
  public.band_set_organization_member_status(uuid,uuid,text,boolean),
  public.band_remove_organization_member(uuid,uuid,boolean),
  public.band_transfer_workspace_ownership(uuid,uuid),
  public.band_guard_currency_change(),
  public.band_guard_exchange_rate_history(),
  public.band_guard_accounting_settings(),
  public.band_guard_period_status(),
  public.band_exchange_rate_as_of_internal(uuid,text,text,timestamptz),
  public.band_convert_minor_internal(uuid,bigint,text,text,timestamptz,numeric),
  public.band_exchange_rate_as_of(uuid,text,text,timestamptz),
  public.band_convert_minor(uuid,bigint,text,text,timestamptz),
  public.band_set_accounting_period_status(uuid,text,text),
  public.band_journal_entry_org(uuid),
  public.band_journal_entry_status(uuid),
  public.band_assert_journal_period(uuid,uuid,date),
  public.band_guard_journal_entry(),
  public.band_guard_journal_line(),
  public.band_assert_journal_balanced(uuid),
  public.band_assert_journal_lines_valid(uuid),
  public.band_approve_journal_entry(uuid),
  public.band_return_journal_entry_to_draft(uuid),
  public.band_post_journal_entry(uuid),
  public.band_reverse_journal_entry(uuid,date,text),
  public.band_storage_organization_id(text),
  public.band_guard_attachment(),
  public.band_guard_document_link(),
  public.band_guard_financial_account(),
  public.band_guard_budget(),
  public.band_guard_reconciliation(),
  public.band_guard_financial_transfer(),
  public.band_financial_account_balance_internal(uuid,date),
  public.band_financial_account_balance(uuid,date),
  public.band_budget_status(uuid),
  public.band_complete_reconciliation(uuid),
  public.band_void_reconciliation(uuid,text),
  public.band_create_financial_transfer(
    uuid,uuid,uuid,bigint,bigint,date,text,bigint,text,uuid,numeric,numeric,numeric),
  public.band_audit_direct_write()
from public,anon,authenticated;

revoke all on function public.ensure_my_workspace(text),
  public.create_band_workspace(text,text) from public,anon;
grant execute on function public.ensure_my_workspace(text),
  public.create_band_workspace(text,text) to authenticated;

grant execute on function
  public.band_has_permission(uuid,text),
  public.band_list_organization_members(uuid),
  public.band_invite_organization_member(uuid,text,text),
  public.band_accept_organization_invite(text),
  public.band_revoke_organization_invite(uuid),
  public.band_change_organization_member_role(uuid,uuid,text,boolean),
  public.band_set_organization_member_status(uuid,uuid,text,boolean),
  public.band_remove_organization_member(uuid,uuid,boolean),
  public.band_transfer_workspace_ownership(uuid,uuid),
  public.band_exchange_rate_as_of(uuid,text,text,timestamptz),
  public.band_convert_minor(uuid,bigint,text,text,timestamptz),
  public.band_set_accounting_period_status(uuid,text,text),
  public.band_journal_entry_org(uuid),
  public.band_journal_entry_status(uuid),
  public.band_approve_journal_entry(uuid),
  public.band_return_journal_entry_to_draft(uuid),
  public.band_post_journal_entry(uuid),
  public.band_reverse_journal_entry(uuid,date,text),
  public.band_storage_organization_id(text),
  public.band_financial_account_balance(uuid,date),
  public.band_budget_status(uuid),
  public.band_complete_reconciliation(uuid),
  public.band_void_reconciliation(uuid,text),
  public.band_create_financial_transfer(
    uuid,uuid,uuid,bigint,bigint,date,text,bigint,text,uuid,numeric,numeric,numeric)
to authenticated;

insert into public.band_phase_versions(phase_key,notes)
values('phases2-6','Roles/invites/audit, journal, currencies, documents, treasury')
on conflict(phase_key) do update set notes=excluded.notes;

notify pgrst,'reload schema';
select true as band_phases2_6_ready;
commit;
