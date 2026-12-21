-- Local PostgreSQL fixture simulating the Supabase pieces Band already uses.
create extension if not exists pgcrypto;
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
create schema if not exists storage;
create table if not exists storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
  select string_to_array(name,'/');
$$;
create table if not exists public.persons(id uuid primary key default gen_random_uuid(),owner_user_id uuid,name text,note text,is_archived boolean default false,created_at timestamptz default now());
create table if not exists public.categories(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,name text,created_at timestamptz default now());
create table if not exists public.transactions(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,category_id uuid,tx_type text,amount_minor bigint,description text,occurred_at timestamptz default now());
create table if not exists public.invoices(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,category_id uuid,transaction_id uuid,amount_minor bigint,file_path text,created_at timestamptz default now());
create table if not exists public.scan_drafts(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,category_id uuid,items jsonb default '[]',created_at timestamptz default now());
grant usage on schema public,auth,storage to anon,authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
grant select on auth.users to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
grant select,insert,update on storage.buckets to authenticated;
