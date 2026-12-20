create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

alter function public.create_person_invite_link(uuid)
  set search_path = public, auth, extensions;
alter function public.claim_person_invite_link(text)
  set search_path = public, auth, extensions;

notify pgrst, 'reload schema';
