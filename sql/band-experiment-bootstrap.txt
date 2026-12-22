-- بند Band — نسخة تجربة وتعديلات فقط
-- Bootstrap for the EMPTY experiment Supabase project «التجربه»
-- (xiftdvnqpasdclnvnkmh). NEVER run this on the production project.
-- Creates the core advance tables that the historical overlay migrations
-- assume already exist, so the documented activation order can run on a
-- fresh database. Idempotent: safe to re-run on the experiment project.
-- Activation order: docs/EXPERIMENT-ACTIVATION.md

begin;

create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

-- ---------------------------------------------------------------- settings
create table if not exists public.user_settings (
  owner_user_id uuid primary key
    references auth.users(id) on delete cascade,
  numerals text not null default 'western',
  theme text not null default 'light',
  currency text not null default 'EGP',
  decimals integer not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- persons
create table if not exists public.persons (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  name text not null,
  note text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint persons_name_len check (char_length(trim(name)) between 1 and 200),
  constraint persons_id_owner_unique unique (id, owner_user_id)
);

-- -------------------------------------------------------------- categories
create table if not exists public.categories (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  person_id uuid not null,
  name text not null,
  color text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_name_len check (char_length(trim(name)) between 1 and 200),
  constraint categories_id_person_owner_unique unique (id, person_id, owner_user_id),
  constraint categories_id_owner_unique unique (id, owner_user_id),
  constraint fk_categories_person_owner
    foreign key (person_id, owner_user_id)
    references public.persons (id, owner_user_id) on delete cascade
);

-- ------------------------------------------------------------- scan drafts
create table if not exists public.scan_drafts (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  person_id uuid not null,
  category_id uuid,
  status text not null default 'draft',
  batch_count integer not null default 0,
  items jsonb not null default '[]'::jsonb,
  content_fingerprint text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scan_drafts_id_person_owner_unique unique (id, person_id, owner_user_id),
  constraint fk_scan_drafts_person_owner
    foreign key (person_id, owner_user_id)
    references public.persons (id, owner_user_id) on delete cascade
);

-- ------------------------------------------------------------ transactions
create table if not exists public.transactions (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  person_id uuid not null,
  category_id uuid,
  draft_id uuid,
  tx_type text not null check (tx_type in ('cash_in', 'expense')),
  amount_minor bigint not null check (amount_minor > 0),
  description text not null default '',
  notes text,
  occurred_at timestamptz not null default now(),
  seq bigint generated always as identity,
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- cash_in carries a category only for inventory sales
  -- («مبيعات المخزن»); guard_transaction_relations narrows it further
  -- to that category plus the internal posting flag.
  constraint transactions_cash_in_category_inventory_only
    check (tx_type <> 'cash_in' or category_id is null
           or source = 'inventory'),
  constraint fk_transactions_person_owner
    foreign key (person_id, owner_user_id)
    references public.persons (id, owner_user_id) on delete cascade
);

-- ------------------------------------------------------------ person shares
create table if not exists public.person_shares (
  id uuid primary key default extensions.gen_random_uuid(),
  person_id uuid not null,
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  viewer_email text not null,
  viewer_user_id uuid references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_person_shares_person_owner
    foreign key (person_id, owner_user_id)
    references public.persons (id, owner_user_id) on delete cascade,
  constraint person_shares_person_email_unique
    unique (person_id, viewer_email)
);

-- ---------------------------------------------------------------- invoices
-- Same shape as sql/band-invoices.sql (which later adds validation,
-- policies and the private storage bucket); created here so a fresh
-- experiment database has the table from step one.
create table if not exists public.invoices (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  person_id uuid not null
    references public.persons(id) on delete cascade,
  category_id uuid
    references public.categories(id) on delete set null,
  transaction_id uuid
    references public.transactions(id) on delete set null,
  invoice_number text not null default '',
  supplier text not null default '',
  description text not null default '',
  amount_minor bigint check (amount_minor is null or amount_minor > 0),
  issued_at date,
  due_at date,
  status text check (status is null or status in ('paid','unpaid')),
  file_path text,
  file_name text not null default '',
  file_mime text not null default '',
  file_size bigint check (file_size is null or (file_size > 0 and file_size <= 10485760)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_invoice_number_len check (char_length(invoice_number) <= 120),
  constraint invoices_supplier_len check (char_length(supplier) <= 200),
  constraint invoices_description_len check (char_length(description) <= 1000),
  constraint invoices_file_name_len check (char_length(file_name) <= 255),
  constraint invoices_file_mime_len check (char_length(file_mime) <= 120),
  constraint invoices_due_not_before_issued check (due_at is null or issued_at is null or due_at >= issued_at),
  constraint invoices_photo_or_amount check (file_path is not null or amount_minor is not null),
  constraint invoices_no_amount_no_transaction check (amount_minor is not null or transaction_id is null),
  constraint invoices_file_fields_together check (
    (file_path is null and file_name = '' and file_mime = '' and file_size is null)
    or
    (file_path is not null and file_name <> '' and file_mime <> '' and file_size is not null)
  )
);

-- ------------------------------------------------------- admin foundation
-- band-admin-suite.sql alters these before creating them (they already
-- existed in production), so a fresh experiment database needs them first.
create table if not exists public.band_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.band_settings (
  id boolean primary key default true check (id),
  maintenance_enabled boolean not null default false,
  maintenance_message text not null default 'بند في صيانة مؤقتة، حاول بعد قليل.',
  maintenance_message_en text not null default 'Band is temporarily under maintenance. Please try again shortly.',
  maintenance_starts_at timestamptz,
  maintenance_ends_at timestamptz,
  subscriptions_enabled boolean not null default false,
  beta_join_code text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.band_settings(id) values(true) on conflict(id) do nothing;
create table if not exists public.band_announcements (
  id uuid primary key default extensions.gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  title_en text,
  body_en text,
  is_active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
alter table public.band_admins enable row level security;
alter table public.band_settings enable row level security;
alter table public.band_announcements enable row level security;
revoke all on table public.band_admins, public.band_settings,
  public.band_announcements from public, anon, authenticated;

-- ------------------------------------------------------------ shared view
-- Private person note is never exposed to viewers.
create or replace view public.shared_persons
with (security_invoker = true) as
select p.id, p.owner_user_id, p.name, p.is_archived, p.created_at
from public.persons p
join public.person_shares s on s.person_id = p.id
where s.viewer_user_id = auth.uid() and s.status = 'active';

-- ------------------------------------------------------------- RLS + grants
-- Baseline owner policies; later overlay migrations replace these with the
-- strict viewer / maintenance / disabled-aware versions.
alter table public.user_settings enable row level security;
alter table public.persons enable row level security;
alter table public.categories enable row level security;
alter table public.scan_drafts enable row level security;
alter table public.transactions enable row level security;
alter table public.person_shares enable row level security;
alter table public.invoices enable row level security;

do $$
declare t text;
begin
  foreach t in array array['user_settings','persons','categories','scan_drafts',
                           'transactions','person_shares','invoices']
  loop
    execute format('drop policy if exists %I on public.%I',
                   t || '_bootstrap_own', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (owner_user_id = auth.uid()) '
      'with check (owner_user_id = auth.uid())',
      t || '_bootstrap_own', t);
  end loop;
end;
$$;

revoke all on table public.user_settings, public.persons, public.categories,
  public.scan_drafts, public.transactions, public.person_shares,
  public.invoices, public.shared_persons from public, anon;
grant select, insert, update, delete on table
  public.user_settings, public.persons, public.categories,
  public.scan_drafts, public.transactions, public.person_shares,
  public.invoices to authenticated;
grant select on table public.shared_persons to authenticated;

select true as band_experiment_bootstrap_ready;

commit;
