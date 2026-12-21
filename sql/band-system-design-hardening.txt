-- Band experiment only: System Design hardening (concurrency + indexes).
-- DO NOT run on production. Run after band-self-service-subscriptions.sql
-- on the separate «التجربه» project only.
begin;

do $$
declare spec record;
begin
  for spec in select * from (values
    ('persons','persons_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('categories','categories_owner_person_sort_idx','owner_user_id,person_id,sort_order,created_at','owner_user_id,person_id,sort_order,created_at'),
    ('transactions','transactions_owner_occurred_seq_idx','owner_user_id,occurred_at,seq','owner_user_id,occurred_at,seq'),
    ('invoices','invoices_owner_issued_created_idx','owner_user_id,issued_at desc,created_at desc','owner_user_id,issued_at,created_at'),
    ('person_shares','person_shares_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('person_invite_links','person_invite_links_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('scan_drafts','scan_drafts_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('organization_members','organization_members_org_status_created_idx','organization_id,status,created_at','organization_id,status,created_at'),
    ('accounting_periods','accounting_periods_org_starts_idx','organization_id,starts_on desc','organization_id,starts_on'),
    ('financial_accounts','financial_accounts_org_name_idx','organization_id,name','organization_id,name'),
    ('budgets','budgets_org_starts_idx','organization_id,starts_on desc','organization_id,starts_on'),
    ('reconciliations','reconciliations_org_statement_idx','organization_id,statement_date desc','organization_id,statement_date'),
    ('document_links','document_links_org_attachment_idx','organization_id,attachment_id','organization_id,attachment_id'),
    ('journal_lines','journal_lines_org_entry_line_idx','organization_id,entry_id,line_number','organization_id,entry_id,line_number'),
    ('attachments','attachments_org_mime_created_idx','organization_id,mime_type,created_at desc','organization_id,mime_type,created_at')
  ) as s(tbl,idx,cols,check_cols) loop
    if to_regclass('public.'||spec.tbl) is not null
       and not exists (
         select 1 from unnest(string_to_array(spec.check_cols,',')) c
         where not exists (
           select 1 from information_schema.columns
           where table_schema='public' and table_name=spec.tbl and column_name=c)) then
      execute format('create index if not exists %I on public.%I (%s)',spec.idx,spec.tbl,spec.cols);
    end if;
  end loop;
end $$;

do $$
begin
  if to_regclass('public.band_subscription_requests') is not null then
    if not exists (
      select 1 from public.band_subscription_requests
      where status='pending' group by user_id,plan_code having count(*)>1) then
      create unique index if not exists band_subscription_one_pending_per_plan
        on public.band_subscription_requests(user_id,plan_code)
        where status='pending';
    else
      raise notice 'BAND_PENDING_SUBSCRIPTION_DUPLICATES_EXIST_INDEX_SKIPPED';
    end if;
    if not exists (
      select 1 from public.band_subscription_requests
      where status='pending' and payment_reference is not null
        and trim(payment_reference)<>''
      group by user_id,trim(payment_reference) having count(*)>1) then
      create unique index if not exists band_subscription_one_pending_reference
        on public.band_subscription_requests(user_id,(trim(payment_reference)))
        where status='pending' and payment_reference is not null
          and trim(payment_reference)<>'';
    else
      raise notice 'BAND_PENDING_PAYMENT_REFERENCE_DUPLICATES_EXIST_INDEX_SKIPPED';
    end if;
  end if;
end $$;

create or replace function public.request_my_band_subscription(p_plan_code text,p_payment_method text default null,p_payment_reference text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
  v_plan text:=lower(trim(coalesce(p_plan_code,'')));
  v_reference text:=nullif(trim(coalesce(p_payment_reference,'')),'');
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then
   raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 if not exists(select 1 from public.band_plans where code=v_plan and is_active) then
   raise exception 'BAND_PLAN_NOT_FOUND' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(
   hashtextextended('band-subscription-request:'||v_uid::text,0));
 if exists(select 1 from public.band_subscription_requests
    where user_id=v_uid and status='pending'
      and (plan_code=v_plan
        or (v_reference is not null
            and trim(coalesce(payment_reference,''))=v_reference))) then
   raise exception 'BAND_REQUEST_PENDING' using errcode='23514'; end if;
 begin
  insert into public.band_subscription_requests(
    user_id,plan_code,payment_method,payment_reference,note)
  values(v_uid,v_plan,left(nullif(trim(p_payment_method),''),80),
    left(v_reference,160),left(nullif(trim(p_note),''),500))
  returning id into v_id;
 exception when unique_violation then
  raise exception 'BAND_REQUEST_PENDING' using errcode='23514';
 end;
 return jsonb_build_object('id',v_id,'status','pending',
   'state',public.band_subscription_state(v_uid));
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text)
  to authenticated;

commit;
notify pgrst,'reload schema';
select true as band_system_design_hardening_ready;
