-- Band experiment only: store the low-stock alert setting per user.
-- Adds the on/off switch and the default threshold to user_settings,
-- whose existing row-level policies already limit each row to its owner.
-- Safe to re-run. DO NOT run on production until Mohamed approves
-- moving the experiment to main.
begin;

alter table public.user_settings
  add column if not exists low_stock_alert boolean not null default true;
alter table public.user_settings
  add column if not exists low_stock_threshold integer not null default 10;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_settings_low_stock_threshold_range'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_low_stock_threshold_range
      check (low_stock_threshold between 0 and 1000000);
  end if;
end;
$$;

commit;
notify pgrst, 'reload schema';
select true as band_low_stock_threshold_ready;
