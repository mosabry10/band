select
  c.relname as index_name,
  pg_get_indexdef(i.indexrelid) as index_definition,
  pg_size_pretty(pg_relation_size(i.indexrelid)) as index_size,
  pg_relation_size(i.indexrelid) as index_bytes,
  i.indisvalid as index_valid,
  i.indisready as index_ready,
  i.indisunique as index_unique,
  i.indisprimary as index_primary,
  i.indisexclusion as index_exclusion,
  i.indisreplident as index_replica_identity,
  exists (
    select 1
    from pg_constraint con
    where con.conindid = i.indexrelid
  ) as constraint_backed,
  coalesce((
    select string_agg(con.conname || ':' || con.contype::text, ',' order by con.conname)
    from pg_constraint con
    where con.conindid = i.indexrelid
  ), '') as constraints,
  coalesce((
    select string_agg(distinct dep.classid::regclass::text || ':' || dep.deptype::text, ',' order by dep.classid::regclass::text || ':' || dep.deptype::text)
    from pg_depend dep
    where dep.refclassid = 'pg_class'::regclass
      and dep.refobjid = i.indexrelid
      and dep.classid <> 'pg_class'::regclass
  ), '') as external_dependencies,
  s.idx_scan,
  s.idx_tup_read,
  s.idx_tup_fetch
from pg_index i
join pg_class c on c.oid = i.indexrelid
join pg_namespace n on n.oid = c.relnamespace
left join pg_stat_user_indexes s on s.indexrelid = i.indexrelid
where n.nspname = 'public'
  and i.indrelid = 'public.transactions'::regclass
  and c.relname in (
    'idx_transactions_owner_time_seq',
    'transactions_owner_occurred_seq_idx',
    'idx_transactions_occurred_seq'
  )
order by c.relname;

select
  stats_reset,
  pg_size_pretty(pg_total_relation_size('public.transactions')) as transactions_total_size,
  pg_size_pretty(pg_indexes_size('public.transactions')) as transactions_indexes_size
from pg_stat_database
where datname = current_database();
