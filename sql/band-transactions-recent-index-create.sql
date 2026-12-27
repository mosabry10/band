create index concurrently idx_transactions_occurred_seq
  on public.transactions (occurred_at desc, seq desc);
