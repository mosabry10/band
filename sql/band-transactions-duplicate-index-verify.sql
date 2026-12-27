select
  to_regclass('public.transactions_owner_occurred_seq_idx') is null
    as duplicate_index_removed,
  to_regclass('public.idx_transactions_owner_time_seq') is not null
    as kept_index_exists,
  to_regclass('public.idx_transactions_occurred_seq') is not null
    as recent_index_exists,
  (
    select pg_get_indexdef(i.indexrelid)
    from pg_index i
    where i.indexrelid = 'public.idx_transactions_owner_time_seq'::regclass
  ) as kept_index_definition,
  (
    select i.indisvalid and i.indisready
    from pg_index i
    where i.indexrelid = 'public.idx_transactions_owner_time_seq'::regclass
  ) as kept_index_valid_ready,
  (
    select i.indisvalid and i.indisready
    from pg_index i
    where i.indexrelid = 'public.idx_transactions_occurred_seq'::regclass
  ) as recent_index_valid_ready,
  pg_size_pretty(pg_indexes_size('public.transactions'))
    as transactions_indexes_size;
