select
  i.indisvalid as index_valid,
  i.indisready as index_ready,
  pg_get_indexdef(i.indexrelid) as index_definition,
  pg_size_pretty(pg_relation_size(i.indexrelid)) as index_size
from pg_index i
where i.indexrelid = 'public.idx_transactions_occurred_seq'::regclass;
