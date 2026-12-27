create index concurrently transactions_owner_occurred_seq_idx
  on public.transactions (owner_user_id, occurred_at, seq);
