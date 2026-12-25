-- Band step 48 (EXPERIMENT ONLY): notifications, Web Push, email outbox.
-- Run on «التجربه» only. Secrets and provider keys never live in this file.
begin;
do $$
begin
  if to_regclass('public.persons') is null
     or to_regclass('public.person_shares') is null
     or to_regclass('public.band_employee_spend_requests') is null
     or to_regclass('public.invoices') is null
     or to_regclass('public.inventory_items') is null then
    raise exception 'BAND_STEP48_PREREQ' using errcode='42P01';
  end if;
end $$;

create table if not exists public.band_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  in_app_enabled boolean not null default true,
  push_enabled boolean not null default true,
  email_enabled boolean not null default false,
  spend_requests boolean not null default true,
  invoice_review boolean not null default true,
  low_stock boolean not null default true,
  invites boolean not null default true,
  subscription boolean not null default true,
  announcements boolean not null default true,
  login_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists public.band_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('spend_request','spend_decision','invoice_review','invoice_decision','low_stock','invite','subscription','announcement','login','test')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 1000),
  action_view text check (action_view is null or action_view in ('home','employees','invoicesHub','inventoryHub','followers','subscription','movements','invoices','myaccount','more')),
  action_params jsonb not null default '{}'::jsonb check (jsonb_typeof(action_params)='object'),
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 200),
  read_at timestamptz,
  push_sent_at timestamptz,
  email_queued_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists band_notifications_dedupe_idx
  on public.band_notifications(user_id,kind,dedupe_key) where dedupe_key is not null;
create index if not exists band_notifications_user_created_idx
  on public.band_notifications(user_id,created_at desc,id desc);
create index if not exists band_notifications_unread_idx
  on public.band_notifications(user_id,created_at desc) where read_at is null;
create index if not exists band_notifications_push_pending_idx
  on public.band_notifications(created_at) where push_sent_at is null;

create table if not exists public.band_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) between 20 and 512),
  auth_secret text not null check (char_length(auth_secret) between 8 and 512),
  user_agent text not null default '' check (char_length(user_agent) <= 500),
  enabled boolean not null default true,
  failure_count integer not null default 0 check (failure_count >= 0),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,endpoint)
);
create index if not exists band_push_subscriptions_user_idx
  on public.band_push_subscriptions(user_id,enabled,last_seen_at desc);

create table if not exists public.band_email_outbox (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid references auth.users(id) on delete set null,
  recipient_email text not null check (recipient_email = lower(trim(recipient_email)) and recipient_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  template text not null check (template in ('invite','notification','spend_decision','invoice_decision','subscription_decision','test')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object'),
  status text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text not null default '' check (char_length(last_error) <= 500),
  provider_message_id text check (provider_message_id is null or char_length(provider_message_id) <= 300),
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 240),
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists band_email_outbox_dedupe_idx
  on public.band_email_outbox(dedupe_key) where dedupe_key is not null;
create index if not exists band_email_outbox_pending_idx
  on public.band_email_outbox(next_attempt_at,created_at) where status in ('queued','failed');

alter table public.band_notification_preferences enable row level security;
alter table public.band_notifications enable row level security;
alter table public.band_push_subscriptions enable row level security;
alter table public.band_email_outbox enable row level security;
revoke all on table public.band_notification_preferences,public.band_notifications,public.band_push_subscriptions,public.band_email_outbox from public,anon,authenticated;
grant select,insert,update,delete on table public.band_notification_preferences,public.band_notifications,public.band_push_subscriptions,public.band_email_outbox to service_role;

create or replace function public.band_notification_category_enabled(p_user uuid,p_kind text)
returns boolean language sql stable security definer set search_path=public,auth as $$
  select coalesce((select case
    when p_kind in ('spend_request','spend_decision') then spend_requests
    when p_kind in ('invoice_review','invoice_decision') then invoice_review
    when p_kind='low_stock' then low_stock
    when p_kind='invite' then invites
    when p_kind='subscription' then subscription
    when p_kind='announcement' then announcements
    when p_kind='login' then login_alerts
    else true end
    from public.band_notification_preferences where user_id=p_user),true)
$$;
revoke all on function public.band_notification_category_enabled(uuid,text) from public,anon,authenticated;

create or replace function public.band_create_notification(
  p_user uuid,p_kind text,p_title text,p_body text,p_action_view text,
  p_action_params jsonb,p_dedupe_key text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_id uuid; v_email text; v_email_enabled boolean;
begin
  if p_user is null then return null; end if;
  if not public.band_notification_category_enabled(p_user,p_kind) then return null; end if;
  if exists(select 1 from public.band_notification_preferences where user_id=p_user and not in_app_enabled) then return null; end if;
  insert into public.band_notifications(user_id,kind,title,body,action_view,action_params,dedupe_key)
  values(p_user,p_kind,left(trim(p_title),160),left(coalesce(p_body,''),1000),p_action_view,coalesce(p_action_params,'{}'::jsonb),p_dedupe_key)
  on conflict(user_id,kind,dedupe_key) where dedupe_key is not null do nothing
  returning id into v_id;
  if v_id is null then return null; end if;
  select email into v_email from auth.users where id=p_user;
  select coalesce(email_enabled,false) into v_email_enabled
    from public.band_notification_preferences where user_id=p_user;
  if coalesce(v_email_enabled,false) and v_email is not null
     and lower(v_email) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     and lower(v_email) !~ '@(example\.(com|invalid)|band\.invalid)$' then
    insert into public.band_email_outbox(requested_by,recipient_email,template,payload,dedupe_key)
    values(p_user,lower(v_email),'notification',
      jsonb_build_object('title',left(trim(p_title),160),'body',left(coalesce(p_body,''),1000),'action_view',p_action_view),
      'notification:'||v_id::text)
    on conflict(dedupe_key) where dedupe_key is not null do nothing;
    update public.band_notifications set email_queued_at=now() where id=v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.band_create_notification(uuid,text,text,text,text,jsonb,text) from public,anon,authenticated;

create or replace function public.band_notifications_state(p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_limit integer:=least(greatest(coalesce(p_limit,50),1),100);
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  return jsonb_build_object(
    'preferences',coalesce((select to_jsonb(p)-'user_id' from public.band_notification_preferences p where p.user_id=v_uid),
      jsonb_build_object('in_app_enabled',true,'push_enabled',true,'email_enabled',false,'spend_requests',true,'invoice_review',true,'low_stock',true,'invites',true,'subscription',true,'announcements',true,'login_alerts',true)),
    'unread',(select count(*) from public.band_notifications where user_id=v_uid and read_at is null),
    'push_devices',(select count(*) from public.band_push_subscriptions where user_id=v_uid and enabled),
    'items',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id desc) from (
      select id,kind,title,body,action_view,action_params,read_at,created_at
      from public.band_notifications where user_id=v_uid
      order by created_at desc,id desc limit v_limit) n),'[]'::jsonb));
end $$;
revoke all on function public.band_notifications_state(integer) from public,anon,authenticated;
grant execute on function public.band_notifications_state(integer) to authenticated;

create or replace function public.band_notification_preferences_save(p_preferences jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if p_preferences is null or jsonb_typeof(p_preferences)<>'object' then raise exception 'BAND_PREFERENCES_INVALID' using errcode='22023'; end if;
  insert into public.band_notification_preferences as p(
    user_id,in_app_enabled,push_enabled,email_enabled,spend_requests,invoice_review,low_stock,invites,subscription,announcements,login_alerts)
  values(v_uid,
    coalesce((p_preferences->>'in_app_enabled')::boolean,true),
    coalesce((p_preferences->>'push_enabled')::boolean,true),
    coalesce((p_preferences->>'email_enabled')::boolean,false),
    coalesce((p_preferences->>'spend_requests')::boolean,true),
    coalesce((p_preferences->>'invoice_review')::boolean,true),
    coalesce((p_preferences->>'low_stock')::boolean,true),
    coalesce((p_preferences->>'invites')::boolean,true),
    coalesce((p_preferences->>'subscription')::boolean,true),
    coalesce((p_preferences->>'announcements')::boolean,true),
    coalesce((p_preferences->>'login_alerts')::boolean,true))
  on conflict(user_id) do update set
    in_app_enabled=excluded.in_app_enabled,push_enabled=excluded.push_enabled,email_enabled=excluded.email_enabled,
    spend_requests=excluded.spend_requests,invoice_review=excluded.invoice_review,low_stock=excluded.low_stock,
    invites=excluded.invites,subscription=excluded.subscription,announcements=excluded.announcements,
    login_alerts=excluded.login_alerts,updated_at=now();
  return public.band_notifications_state(50);
end $$;
revoke all on function public.band_notification_preferences_save(jsonb) from public,anon,authenticated;
grant execute on function public.band_notification_preferences_save(jsonb) to authenticated;

create or replace function public.band_notifications_mark_read(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_count integer;
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  update public.band_notifications set read_at=coalesce(read_at,now())
   where user_id=v_uid and (p_ids is null or id=any(p_ids));
  get diagnostics v_count=row_count;
  return v_count;
end $$;
revoke all on function public.band_notifications_mark_read(uuid[]) from public,anon,authenticated;
grant execute on function public.band_notifications_mark_read(uuid[]) to authenticated;

create or replace function public.band_push_subscription_save(p_endpoint text,p_p256dh text,p_auth text,p_user_agent text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if coalesce(p_endpoint,'') !~ '^https://' or char_length(p_endpoint)>2048
     or char_length(coalesce(p_p256dh,'')) not between 20 and 512
     or char_length(coalesce(p_auth,'')) not between 8 and 512 then
    raise exception 'BAND_PUSH_SUBSCRIPTION_INVALID' using errcode='22023';
  end if;
  insert into public.band_push_subscriptions(user_id,endpoint,p256dh,auth_secret,user_agent)
  values(v_uid,p_endpoint,p_p256dh,p_auth,left(coalesce(p_user_agent,''),500))
  on conflict(user_id,endpoint) do update set p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,
    user_agent=excluded.user_agent,enabled=true,failure_count=0,last_seen_at=now(),updated_at=now();
  return jsonb_build_object('saved',true,'devices',(select count(*) from public.band_push_subscriptions where user_id=v_uid and enabled));
end $$;
revoke all on function public.band_push_subscription_save(text,text,text,text) from public,anon,authenticated;
grant execute on function public.band_push_subscription_save(text,text,text,text) to authenticated;

create or replace function public.band_push_subscription_delete(p_endpoint text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_count integer;
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  delete from public.band_push_subscriptions where user_id=v_uid and endpoint=p_endpoint;
  get diagnostics v_count=row_count;
  return v_count>0;
end $$;
revoke all on function public.band_push_subscription_delete(text) from public,anon,authenticated;
grant execute on function public.band_push_subscription_delete(text) to authenticated;

create or replace function public.band_notifications_test()
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  return public.band_create_notification(v_uid,'test','إشعار تجريبي من بند',
    'وصلتك الإشعارات داخل البرنامج. إن فعّلت إشعارات الجهاز، فسيصلك هذا التنبيه عليه أيضًا.',
    'more','{}'::jsonb,'test:'||gen_random_uuid()::text);
end $$;
revoke all on function public.band_notifications_test() from public,anon,authenticated;
grant execute on function public.band_notifications_test() to authenticated;

create or replace function public.band_queue_invite_email(p_share_id uuid,p_invite_url text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_share public.person_shares%rowtype; v_person text; v_id uuid;
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if coalesce(p_invite_url,'') !~ '^https://' or char_length(p_invite_url)>2048 then
    raise exception 'BAND_INVITE_URL_INVALID' using errcode='22023';
  end if;
  select * into v_share from public.person_shares
   where id=p_share_id and owner_user_id=v_uid and status='pending';
  if not found then raise exception 'BAND_INVITE_NOT_FOUND' using errcode='42501'; end if;
  select name into v_person from public.persons where id=v_share.person_id and owner_user_id=v_uid;
  insert into public.band_email_outbox(requested_by,recipient_email,template,payload,dedupe_key)
  values(v_uid,lower(v_share.viewer_email),'invite',
    jsonb_build_object('account_name',coalesce(v_person,''),'invite_url',p_invite_url),
    'invite:'||v_share.id::text||':'||md5(p_invite_url))
  on conflict(dedupe_key) where dedupe_key is not null do update set updated_at=now()
  returning id into v_id;
  return jsonb_build_object('queued',true,'outbox_id',v_id,'recipient_email',lower(v_share.viewer_email));
end $$;
revoke all on function public.band_queue_invite_email(uuid,text) from public,anon,authenticated;
grant execute on function public.band_queue_invite_email(uuid,text) to authenticated;

create or replace function public.band_notify_spend_request()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare v_employee text; v_person text;
begin
  if tg_op='INSERT' then
    select coalesce(nullif(display_name,''),'موظف') into v_employee from public.band_employees where id=new.employee_id;
    select name into v_person from public.persons where id=new.person_id;
    perform public.band_create_notification(new.owner_user_id,'spend_request','طلب صرف جديد',
      coalesce(v_employee,'موظف')||' طلب صرفًا على حساب '||coalesce(v_person,'')||'. راجعه قبل الموافقة.',
      'employees',jsonb_build_object('request_id',new.id),'spend-request:'||new.id::text);
  elsif tg_op='UPDATE' and old.status='pending' and new.status in ('approved','rejected') then
    perform public.band_create_notification(new.requested_by,'spend_decision',
      case when new.status='approved' then 'قُبل طلب الصرف' else 'رُفض طلب الصرف' end,
      case when new.status='approved' then 'وافق صاحب الحساب على طلب الصرف.'
           else 'رفض صاحب الحساب طلب الصرف.'||case when coalesce(new.decision_reason,'')<>'' then ' السبب: '||new.decision_reason else '' end end,
      'movements',jsonb_build_object('request_id',new.id),'spend-decision:'||new.id::text||':'||new.status);
  end if;
  return new;
end $$;
revoke all on function public.band_notify_spend_request() from public,anon,authenticated;
drop trigger if exists band_notify_spend_request_trg on public.band_employee_spend_requests;
create trigger band_notify_spend_request_trg
after insert or update of status on public.band_employee_spend_requests
for each row execute function public.band_notify_spend_request();

create or replace function public.band_notify_invoice()
returns trigger language plpgsql security definer set search_path=public,auth as $$
begin
  if tg_op='INSERT' and new.uploaded_by_employee_id is not null and new.review_status='pending' then
    perform public.band_create_notification(new.owner_user_id,'invoice_review','فاتورة تحتاج مراجعة',
      'رفع موظف فاتورة جديدة، وهي بانتظار مراجعتك.','invoicesHub',
      jsonb_build_object('invoice_id',new.id),'invoice-review:'||new.id::text);
  elsif tg_op='UPDATE' and old.review_status is distinct from new.review_status
        and new.review_status in ('accepted','reupload') and new.created_by is not null then
    perform public.band_create_notification(new.created_by,'invoice_decision',
      case when new.review_status='accepted' then 'قُبلت الفاتورة' else 'يلزم إعادة رفع الفاتورة' end,
      case when new.review_status='accepted' then 'راجع صاحب الحساب الفاتورة وقبلها.'
           else 'طلب صاحب الحساب إعادة رفع الفاتورة.'||case when coalesce(new.review_reason,'')<>'' then ' السبب: '||new.review_reason else '' end end,
      'invoices',jsonb_build_object('invoice_id',new.id),'invoice-decision:'||new.id::text||':'||new.review_status||':'||coalesce(new.reviewed_at::text,''));
  end if;
  return new;
end $$;
revoke all on function public.band_notify_invoice() from public,anon,authenticated;
drop trigger if exists band_notify_invoice_trg on public.invoices;
create trigger band_notify_invoice_trg
after insert or update of review_status on public.invoices
for each row execute function public.band_notify_invoice();

create or replace function public.band_notify_low_stock()
returns trigger language plpgsql security definer set search_path=public,auth as $$
begin
  if not new.is_archived and new.min_quantity>0 and new.quantity<=new.min_quantity
     and (tg_op='INSERT' or old.quantity>old.min_quantity or old.min_quantity is distinct from new.min_quantity) then
    perform public.band_create_notification(new.owner_user_id,'low_stock','صنف مخزون ناقص',
      'انخفض «'||new.name||'» إلى حد الإنذار أو أقل. افتح المخزون لمراجعته.','inventoryHub',
      jsonb_build_object('item_id',new.id,'person_id',new.person_id),
      'low-stock:'||new.id::text||':'||new.quantity::text||':'||new.min_quantity::text);
  end if;
  return new;
end $$;
revoke all on function public.band_notify_low_stock() from public,anon,authenticated;
drop trigger if exists band_notify_low_stock_trg on public.inventory_items;
create trigger band_notify_low_stock_trg
after insert or update of quantity,min_quantity,is_archived on public.inventory_items
for each row execute function public.band_notify_low_stock();

create or replace function public.band_notify_share()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare v_person text;
begin
  if tg_op='UPDATE' and old.status<>'active' and new.status='active' then
    select name into v_person from public.persons where id=new.person_id;
    perform public.band_create_notification(new.owner_user_id,'invite','بدأ المتابع المشاهدة',
      'فعّل المتابع دعوة حساب '||coalesce(v_person,'')||'، وهو يشاهده للقراءة فقط.','followers',
      jsonb_build_object('share_id',new.id),'invite-active:'||new.id::text);
  end if;
  return new;
end $$;
revoke all on function public.band_notify_share() from public,anon,authenticated;
drop trigger if exists band_notify_share_trg on public.person_shares;
create trigger band_notify_share_trg
after update of status on public.person_shares
for each row execute function public.band_notify_share();

do $$
begin
  if to_regclass('public.band_subscription_requests') is not null then
    execute $fn$
      create or replace function public.band_notify_subscription()
      returns trigger language plpgsql security definer set search_path=public,auth as $body$
      begin
        if tg_op='UPDATE' and old.status='pending' and new.status in ('approved','rejected') then
          perform public.band_create_notification(new.user_id,'subscription',
            case when new.status='approved' then 'فُعّل اشتراكك' else 'لم يُقبل طلب الاشتراك' end,
            case when new.status='approved' then 'راجعنا طلب الاشتراك وفعّلنا باقتك.'
                 else 'راجعنا طلب الاشتراك ولم نقبله. افتح الباقات لمراجعة التفاصيل.' end,
            'subscription',jsonb_build_object('request_id',new.id),
            'subscription-decision:'||new.id::text||':'||new.status);
        end if;
        return new;
      end $body$;
      revoke all on function public.band_notify_subscription() from public,anon,authenticated;
      drop trigger if exists band_notify_subscription_trg on public.band_subscription_requests;
      create trigger band_notify_subscription_trg
      after update of status on public.band_subscription_requests
      for each row execute function public.band_notify_subscription();
    $fn$;
  end if;
end $$;

commit;
select true as band_notifications_email_ready;
