-- Local-only additions for Phases 2–6 tests. Run after the Phase 1 fixture
-- and before Phase 1 seed/migration so every user also gets a personal
-- Phase 1 workspace. The minimal storage schema simulates Supabase Storage
-- enough to prove private bucket policies; it is not production DDL.
insert into auth.users(id,email,email_confirmed_at,created_at) values
 ('55555555-5555-5555-5555-555555555555','admin@example.invalid',now(),'2026-12-20T00:04:00Z'),
 ('66666666-6666-6666-6666-666666666666','accountant@example.invalid',now(),'2026-12-20T00:05:00Z'),
 ('77777777-7777-7777-7777-777777777777','manager@example.invalid',now(),'2026-12-20T00:06:00Z'),
 ('88888888-8888-8888-8888-888888888888','employee@example.invalid',now(),'2026-12-20T00:07:00Z'),
 ('99999999-9999-9999-9999-999999999999','invitee@example.invalid',now(),'2026-12-20T00:08:00Z'),
 ('abababab-abab-abab-abab-abababababab','second-owner@example.invalid',now(),'2026-12-20T00:09:00Z')
on conflict(id) do nothing;

create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now(),
  unique(bucket_id,name)
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
revoke all on storage.buckets,storage.objects from public,anon,authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
grant usage on schema storage to authenticated;
