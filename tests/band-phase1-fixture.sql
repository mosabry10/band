-- Local PostgreSQL fixture simulating Band/Supabase pieces before Phase 1.
-- Existing advance access mirrors production intent: owner CRUD, person
-- viewer SELECT-only through shares, private person note never in shared view.
create extension if not exists pgcrypto;
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users(
  id uuid primary key,email text,email_confirmed_at timestamptz,
  created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;

create table if not exists public.persons(
  id uuid primary key default gen_random_uuid(),owner_user_id uuid not null,
  name text not null,note text,is_archived boolean default false,
  created_at timestamptz default now());
create table if not exists public.categories(
  id uuid primary key default gen_random_uuid(),owner_user_id uuid not null,
  person_id uuid not null references public.persons(id),name text not null,
  created_at timestamptz default now());
create table if not exists public.transactions(
  id uuid primary key default gen_random_uuid(),owner_user_id uuid not null,
  person_id uuid not null references public.persons(id),
  category_id uuid references public.categories(id),
  tx_type text not null,amount_minor bigint not null,description text,
  occurred_at timestamptz default now());
create table if not exists public.invoices(
  id uuid primary key default gen_random_uuid(),owner_user_id uuid not null,
  person_id uuid not null references public.persons(id),
  category_id uuid references public.categories(id),
  transaction_id uuid references public.transactions(id),
  amount_minor bigint,file_path text,created_at timestamptz default now());
create table if not exists public.scan_drafts(
  id uuid primary key default gen_random_uuid(),owner_user_id uuid not null,
  person_id uuid references public.persons(id),
  category_id uuid references public.categories(id),
  items jsonb default '[]',created_at timestamptz default now());
create table if not exists public.person_shares(
  person_id uuid not null references public.persons(id),
  owner_user_id uuid not null,viewer_user_id uuid not null,
  primary key(person_id,viewer_user_id));

alter table public.persons enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.scan_drafts enable row level security;
alter table public.person_shares enable row level security;

create policy persons_own on public.persons for all to authenticated
  using(owner_user_id=auth.uid()) with check(owner_user_id=auth.uid());
create policy categories_own on public.categories for all to authenticated
  using(owner_user_id=auth.uid()) with check(owner_user_id=auth.uid());
create policy categories_viewer_select on public.categories for select to authenticated
  using(exists(select 1 from public.person_shares s
    where s.person_id=categories.person_id and s.viewer_user_id=auth.uid()));
create policy transactions_own on public.transactions for all to authenticated
  using(owner_user_id=auth.uid()) with check(owner_user_id=auth.uid());
create policy transactions_viewer_select on public.transactions for select to authenticated
  using(exists(select 1 from public.person_shares s
    where s.person_id=transactions.person_id and s.viewer_user_id=auth.uid()));
create policy invoices_own on public.invoices for all to authenticated
  using(owner_user_id=auth.uid()) with check(owner_user_id=auth.uid());
create policy invoices_viewer_select on public.invoices for select to authenticated
  using(exists(select 1 from public.person_shares s
    where s.person_id=invoices.person_id and s.viewer_user_id=auth.uid()));
create policy scan_drafts_own on public.scan_drafts for all to authenticated
  using(owner_user_id=auth.uid()) with check(owner_user_id=auth.uid());
create policy person_shares_own on public.person_shares for all to authenticated
  using(owner_user_id=auth.uid()) with check(owner_user_id=auth.uid());
create policy person_shares_viewer_select on public.person_shares for select to authenticated
  using(viewer_user_id=auth.uid());

create or replace view public.shared_persons as
select p.id,p.owner_user_id,p.name,p.is_archived,p.created_at
from public.persons p
join public.person_shares s on s.person_id=p.id
where s.viewer_user_id=auth.uid();

grant usage on schema public,auth to anon,authenticated;
grant select,insert,update,delete on public.persons,public.categories,
  public.transactions,public.invoices,public.scan_drafts,public.person_shares
  to authenticated;
grant select on public.shared_persons to authenticated;
grant select on auth.users to authenticated;
revoke all on public.persons,public.categories,public.transactions,
  public.invoices,public.scan_drafts,public.person_shares,public.shared_persons
  from anon;
