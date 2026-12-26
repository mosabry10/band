begin;
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('revoke all on table public.%I from anon', r.tablename);
  end loop;
end $$;
alter table public.band_email_outbox drop constraint if exists band_email_outbox_attempts_cap;
alter table public.band_email_outbox add constraint band_email_outbox_attempts_cap check (attempts between 0 and 5);
create or replace function public.band_email_daily_cap()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.requested_by is not null and (
    select count(*) from public.band_email_outbox
    where requested_by=new.requested_by and created_at >= date_trunc('day',now())
  ) >= 50 then
    raise exception 'BAND_EMAIL_DAILY_CAP' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function public.band_email_daily_cap() from public,anon,authenticated;
drop trigger if exists band_email_daily_cap_trg on public.band_email_outbox;
create trigger band_email_daily_cap_trg before insert on public.band_email_outbox
for each row execute function public.band_email_daily_cap();
select
  not exists(select 1 from pg_tables t join pg_class c on c.relname=t.tablename join pg_namespace n on n.oid=c.relnamespace and n.nspname='public' where t.schemaname='public' and not c.relrowsecurity)
  and exists(select 1 from pg_constraint where conname='band_email_outbox_attempts_cap')
  as band_seven_rules_ready;
commit;
