# Band load slowdown diagnosis and optimization — 2026-12-26

Local isolated PostgreSQL only (1.5 shared CPU, 6 GB), synthetic
120k users / 1m transactions. Production and trial untouched.

## Why it slowed at 100 concurrent
Single calls were only ~10-40 ms, but each touched ~1,700-2,500
buffer pages, so at 100 concurrent the 1.5 CPU saturated and
everything queued (throughput fell from c50 to c100, zero errors).
Exact causes:
- `band_emp_home()` called `band_emp42_account_json()` per account,
  computing balance + daily/monthly limits + ALL movements, only to
  display the last movement; it also counted re-uploads by building
  every visible invoice, and used `date_trunc` on row timestamps.
- `band_person_aggregates()` joined all visible persons to all
  transactions twice with no explicit owner filter.
- RLS policies called `auth.uid()` and caller helper functions per
  candidate row instead of once per statement (initplan).
- `guard_transaction_relations()` re-evaluated category RLS helper
  policies on every transaction write.

## Step 46 (`sql/band-load-optimization.txt`, trial only)
Employee home fetches only the last visible movement per account,
range-based month/day checks, one request aggregate, direct
re-upload count; aggregates aggregate per visible person through
indexes; covering indexes for creator/time lookups; RLS caller
checks wrapped as initplans; relation guard runs as definer with
the same owner/person match. Results verified identical before/
after for sampled employees and owners; step re-run is idempotent;
invalid category writes are still rejected.

## Measured (same workload, 20 s stages, zero errors)
Baseline c100: 139.5 and 135.4 ops/s, p95 2,126 / 2,217 ms;
emp_home p95 3,791 / 4,101 ms; aggregates p95 1,931 / 2,200 ms;
write p95 2,589 / 2,877 ms.
Optimized c100 (two full repeats): 168.6/165.3 and 173.4/177.4
ops/s, p95 1,764/1,987 and 1,821/1,806 ms; emp_home p95
2,078/2,182 and 2,597/2,228 ms; aggregates p95 1,597/1,692 and
1,803/1,690 ms; write p95 2,602/2,910 and 2,602/2,714 ms.
Throughput up roughly 25-30% at c100; employee home p95 roughly
halved. Write p95 is unchanged because the box is still CPU-bound
and more total work now completes; remaining bottlenecks are
emp_accounts/emp_movements full-list functions and write guards.
This still is not 100k simultaneously active users on this box:
that needs bigger DB CPU, connection pooling, and aggregate
caching/replicas before a large launch.
