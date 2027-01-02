-- Rollback for band-push-activation-2027-01-02.sql (EXPERIMENT ONLY).
-- Keeps notifications, subscriptions and preferences. Removing the config
-- table destroys the server VAPID private key, so existing device
-- subscriptions would need to be created again after a later reactivation.
begin;
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname='band-push-activation';
  end if;
exception when others then null;
end $$;
drop trigger if exists band_notify_push_dispatch_trg on public.band_notifications;
drop function if exists public.band_notify_push_dispatch();
drop function if exists public.band_push_cron_tick();
drop function if exists public.band_dispatch_push(uuid);
drop function if exists public.band_generate_subscription_expiry_notifications();
drop index if exists public.band_notifications_push_claim_idx;
alter table public.band_notifications
  drop column if exists push_claimed_at,
  drop column if exists push_attempts,
  drop column if exists push_last_error;
drop table if exists public.band_push_config;
commit;
select true as band_push_activation_rollback_ready;
