begin;
create index if not exists idx_transactions_owner_time_seq on public.transactions (owner_user_id, occurred_at, seq);
create index if not exists idx_categories_owner_sort on public.categories (owner_user_id, sort_order, created_at);
create index if not exists idx_person_shares_owner_created on public.person_shares (owner_user_id, created_at);
create index if not exists idx_invoices_owner_issued on public.invoices (owner_user_id, issued_at desc, created_at desc);
create index if not exists idx_inventory_items_owner_created on public.inventory_items (owner_user_id, created_at);
create index if not exists idx_inventory_movements_owner_created on public.inventory_movements (owner_user_id, created_at desc);
create index if not exists idx_inventory_batches_owner_date on public.inventory_batches (owner_user_id, batch_date, created_at);
create index if not exists idx_inventory_allocations_owner_created on public.inventory_batch_allocations (owner_user_id, created_at);
commit;
select
  to_regclass('public.idx_transactions_owner_time_seq') is not null
  and to_regclass('public.idx_categories_owner_sort') is not null
  and to_regclass('public.idx_invoices_owner_issued') is not null
  and to_regclass('public.idx_inventory_movements_owner_created') is not null
    as band_performance_indexes_ready;
