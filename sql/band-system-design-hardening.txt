-- Band main: System Design hardening (indexes for actual queries).
-- Idempotent and data-preserving: creates indexes only, only when the
-- table and every column exist. No rows are inserted, updated, or deleted.
begin;

do $$
declare spec record;
begin
  for spec in select * from (values
    ('persons','persons_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('categories','categories_owner_person_sort_idx','owner_user_id,person_id,sort_order,created_at','owner_user_id,person_id,sort_order,created_at'),
    ('transactions','transactions_owner_occurred_seq_idx','owner_user_id,occurred_at,seq','owner_user_id,occurred_at,seq'),
    ('transactions','transactions_owner_person_occurred_idx','owner_user_id,person_id,occurred_at','owner_user_id,person_id,occurred_at'),
    ('invoices','invoices_owner_issued_created_idx','owner_user_id,issued_at desc,created_at desc','owner_user_id,issued_at,created_at'),
    ('person_shares','person_shares_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('person_invite_links','person_invite_links_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at'),
    ('scan_drafts','scan_drafts_owner_created_idx','owner_user_id,created_at','owner_user_id,created_at')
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

commit;
notify pgrst,'reload schema';
select true as band_system_design_hardening_ready;
