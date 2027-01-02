-- Rollback for band-offline-person-save-2027-01-02.sql (EXPERIMENT ONLY).
-- Restores the stricter phone shape only when every stored phone already
-- matches it. Columns and saved persons are deliberately kept: dropping
-- them would destroy data Mohamed added.
begin;
do $$
begin
  if not exists (
    select 1 from public.persons
    where phone is not null and phone !~ '^\+?[0-9 ()-]{6,20}$'
  ) then
    alter table public.persons drop constraint if exists persons_phone_len;
    alter table public.persons
      add constraint persons_phone_shape
      check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$');
  end if;
end $$;
commit;
notify pgrst,'reload schema';
select true as band_offline_person_save_rollback_ready;
