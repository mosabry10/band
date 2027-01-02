-- Band offline person save (EXPERIMENT ONLY).
-- Run once on «التجربه» xiftdvnqpasdclnvnkmh only. Never production.
-- Ensures a person added offline (for example «ابراهيم») can be saved
-- exactly as added and leaves the waiting queue only after the insert.
-- No person or other data is deleted, merged, or renamed by this file.
begin;

alter table public.persons
  add column if not exists phone text,
  add column if not exists client_mutation_id uuid,
  add column if not exists organization_id uuid
    references public.organizations(id) on delete set null;

create unique index if not exists persons_owner_client_mutation_uidx
  on public.persons(owner_user_id,client_mutation_id)
  where client_mutation_id is not null;

-- A queued phone must never block saving the person himself. Keep a
-- generous length guard, but do not reject local formats that the
-- owner typed while offline.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid='public.persons'::regclass
      and contype='c'
      and pg_get_constraintdef(oid) ilike '%phone%'
  loop
    execute format('alter table public.persons drop constraint %I',c);
  end loop;
end $$;
alter table public.persons
  add constraint persons_phone_len
  check (phone is null or char_length(phone)<=32);

commit;
notify pgrst,'reload schema';
select true as band_offline_person_save_ready;
