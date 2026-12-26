-- Band EXPERIMENT trial ONLY (project xiftdvnqpasdclnvnkmh «التجربه»). NEVER production.
-- Step 53: RLS initplan optimization. Wraps auth.uid()/auth.role()/auth.jwt()
-- and the disable/maintenance/admin guard calls inside existing policy
-- expressions in (select ...) so PostgreSQL evaluates them once per query
-- (InitPlan) instead of once per row. Permissions are NOT changed:
-- same policies, roles, commands, permissive/restrictive flags.
-- Idempotent: running it again changes nothing.
begin;

create temp table band_rls_initplan_result(changed integer) on commit drop;

do $$
declare
  p record;
  v_qual text;
  v_check text;
  v_sql text;
  v_changed integer := 0;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
  loop
    v_qual := p.qual;
    v_check := p.with_check;

    -- Normalize already-wrapped forms back to bare, then wrap once.
    if v_qual is not null then
      v_qual := regexp_replace(v_qual, '\(\s*select\s+(public\.)?band_(user_is_disabled|is_admin)\(\(\s*select\s+auth\.uid\(\)(\s+as\s+\w+)?\s*\)\)(\s+as\s+\w+)?\s*\)', 'public.band_\2(auth.uid())', 'gi');
      v_qual := regexp_replace(v_qual, '\(\s*select\s+(public\.)?band_maintenance_active\(\)(\s+as\s+\w+)?\s*\)', 'public.band_maintenance_active()', 'gi');
      v_qual := regexp_replace(v_qual, '\(\s*select\s+auth\.(uid|role|jwt)\(\)(\s+as\s+\w+)?\s*\)', 'auth.\1()', 'gi');
      v_qual := replace(v_qual, 'auth.uid()', '(select auth.uid())');
      v_qual := replace(v_qual, 'auth.role()', '(select auth.role())');
      v_qual := replace(v_qual, 'auth.jwt()', '(select auth.jwt())');
      v_qual := regexp_replace(v_qual, '(public\.)?band_(user_is_disabled|is_admin)\(\(select auth\.uid\(\)\)\)', '(select public.band_\2((select auth.uid())))', 'g');
      v_qual := regexp_replace(v_qual, '(public\.)?band_maintenance_active\(\)', '(select public.band_maintenance_active())', 'g');
    end if;

    if v_check is not null then
      v_check := regexp_replace(v_check, '\(\s*select\s+(public\.)?band_(user_is_disabled|is_admin)\(\(\s*select\s+auth\.uid\(\)(\s+as\s+\w+)?\s*\)\)(\s+as\s+\w+)?\s*\)', 'public.band_\2(auth.uid())', 'gi');
      v_check := regexp_replace(v_check, '\(\s*select\s+(public\.)?band_maintenance_active\(\)(\s+as\s+\w+)?\s*\)', 'public.band_maintenance_active()', 'gi');
      v_check := regexp_replace(v_check, '\(\s*select\s+auth\.(uid|role|jwt)\(\)(\s+as\s+\w+)?\s*\)', 'auth.\1()', 'gi');
      v_check := replace(v_check, 'auth.uid()', '(select auth.uid())');
      v_check := replace(v_check, 'auth.role()', '(select auth.role())');
      v_check := replace(v_check, 'auth.jwt()', '(select auth.jwt())');
      v_check := regexp_replace(v_check, '(public\.)?band_(user_is_disabled|is_admin)\(\(select auth\.uid\(\)\)\)', '(select public.band_\2((select auth.uid())))', 'g');
      v_check := regexp_replace(v_check, '(public\.)?band_maintenance_active\(\)', '(select public.band_maintenance_active())', 'g');
    end if;

    if v_qual is distinct from p.qual or v_check is distinct from p.with_check then
      v_sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
      if p.qual is not null then
        v_sql := v_sql || format(' using (%s)', v_qual);
      end if;
      if p.with_check is not null then
        v_sql := v_sql || format(' with check (%s)', v_check);
      end if;
      execute v_sql;
      v_changed := v_changed + 1;
    end if;
  end loop;

  insert into band_rls_initplan_result values (v_changed);
  raise notice 'band_rls_initplan policies changed: %', v_changed;
end $$;

select
  true as band_rls_initplan_ready,
  (select changed from band_rls_initplan_result) as policies_changed,
  count(*) filter (
    where coalesce(qual, '') ilike '%auth.uid()%'
      and coalesce(qual, '') not ilike '%select auth.uid()%'
  ) as policies_with_bare_uid_in_using,
  count(*) as policies_total
from pg_policies
where schemaname in ('public', 'storage');

commit;
