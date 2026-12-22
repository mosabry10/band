-- Band experiment only: fix reversed free/pro plan limits.
-- The free plan was seeded unlimited while pro had finite limits.
-- Safe to re-run: it only fills unlimited free fields with the small
-- defaults and only unlimits pro while the reversed pattern is present,
-- so later edits from the admin dashboard are not overwritten.
-- DO NOT run on production until Mohamed approves moving experiment to main.
begin;
alter table public.band_plans add column if not exists price_minor integer not null default 0 check(price_minor>=0);
alter table public.band_plans add column if not exists currency text not null default 'EGP';
alter table public.band_plans add column if not exists billing_period_days integer check(billing_period_days is null or billing_period_days>0);
alter table public.band_plans add column if not exists storage_mb_limit integer check(storage_mb_limit is null or storage_mb_limit>=0);
alter table public.band_plans add column if not exists is_paid boolean not null default false;
alter table public.band_plans add column if not exists name_en text;
alter table public.band_plans add column if not exists description text;
alter table public.band_plans add column if not exists description_en text;

insert into public.band_plans(code,name,name_en,description,description_en,accounts_limit,invoices_limit,storage_mb_limit,price_minor,billing_period_days,is_paid,is_active)
values
 ('free','مجانية','Free','البداية الأساسية لإدارة الحسابات.','The basics for managing accounts.',3,20,50,0,null,false,true),
 ('pro','احترافية','Pro','حسابات وفواتير ومساحة بلا حدود.','Unlimited accounts, invoices, and storage.',null,null,null,0,30,true,true)
on conflict(code) do nothing;

-- Free plan: small limits (only where it is currently unlimited).
update public.band_plans set
  accounts_limit=coalesce(accounts_limit,3),
  invoices_limit=coalesce(invoices_limit,20),
  storage_mb_limit=coalesce(storage_mb_limit,50),
  price_minor=0,
  billing_period_days=null,
  is_paid=false,
  updated_at=now()
where code='free'
  and accounts_limit is null and invoices_limit is null and storage_mb_limit is null;

-- Pro plan: unlimited, but only while it still carries the exact old
-- finite seed limits (50/500/500), so finite limits Mohamed sets later
-- in the dashboard are never overwritten by a re-run.
update public.band_plans set
  name=case when name='احترافية (مستقبلية)' then 'احترافية' else name end,
  accounts_limit=null,
  invoices_limit=null,
  storage_mb_limit=null,
  billing_period_days=coalesce(billing_period_days,30),
  is_paid=true,
  updated_at=now()
where code='pro'
  and accounts_limit=50 and invoices_limit=500 and storage_mb_limit=500;

-- Pro name/description cleanup without touching dashboard edits.
update public.band_plans set
  name=case when name='احترافية (مستقبلية)' then 'احترافية' else name end,
  description=case when description='سعة أكبر للحسابات والفواتير والمساحة.'
    then 'حسابات وفواتير ومساحة بلا حدود.' else description end,
  description_en=case when description_en='More capacity for accounts, invoices, and storage.'
    then 'Unlimited accounts, invoices, and storage.' else description_en end,
  billing_period_days=coalesce(billing_period_days,30),
  updated_at=now()
where code='pro'
  and (name='احترافية (مستقبلية)' or billing_period_days is null
    or description='سعة أكبر للحسابات والفواتير والمساحة.');

commit;
notify pgrst,'reload schema';
select code,name,accounts_limit,invoices_limit,storage_mb_limit,price_minor,billing_period_days,is_paid
from public.band_plans where code in ('free','pro') order by is_paid,code;
select true as band_plans_limits_fix_ready;
