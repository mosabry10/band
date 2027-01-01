begin;
create or replace function public.band_emp42_movements(
  p_employee public.band_employees)
returns table (
  kind text, id uuid, person_id uuid, person_name text,
  category_id uuid, category_name text, description text,
  amount_minor bigint, tx_type text, occurred_at timestamptz,
  created_at timestamptz, status text, invoice_id uuid,
  has_invoice boolean, can_edit boolean, decision_reason text, is_own boolean)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  return query
  select 'transaction', t.id, t.person_id,
         public.band_emp42_display_name(g.permissions, p.name),
         case when cg.id is not null then t.category_id else null end,
         case when cg.id is not null then c.name else null end,
         t.description, t.amount_minor, t.tx_type, t.occurred_at,
         t.created_at, 'recorded',
         case when public.band_emp42_invoice_can_view(g.permissions)
                   or inv.created_by = p_employee.employee_user_id
              then inv.id else null end,
         inv.id is not null,
         public.band_emp42_can_edit_tx(p_employee, g.permissions, t),
         ''::text, t.created_by = p_employee.employee_user_id
    from public.band_employee_grants g
    join public.persons p
      on p.id = g.resource_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
    join public.transactions t
      on t.person_id = p.id
     and t.owner_user_id = p_employee.owner_user_id
    left join public.categories c on c.id = t.category_id
    left join public.band_employee_grants cg
      on cg.employee_id = p_employee.id
     and cg.resource_type = 'category'
     and cg.resource_id = t.category_id
     and cg.person_id = p.id
     and public.band_emp42_grant_live(cg)
    left join public.invoices inv on inv.transaction_id = t.id
   where g.employee_id = p_employee.id
     and g.resource_type = 'person'
     and public.band_emp42_grant_live(g)
     and public.band_person_is_unlocked(p.id)
     and case coalesce(g.permissions ->> 'tx_scope', 'none')
           when 'own' then t.created_by = p_employee.employee_user_id
           when 'all' then true
           when 'days' then t.occurred_at >= now() - make_interval(
             days => greatest(coalesce(
               (g.permissions ->> 'tx_days')::integer, 0), 0))
           else false end
     and (t.category_id is null
          or t.created_by = p_employee.employee_user_id
          or cg.id is not null
          or not exists (select 1 from public.band_employee_grants x
                          where x.employee_id = p_employee.id
                            and x.resource_type = 'category'
                            and x.person_id = p.id
                            and public.band_emp42_grant_live(x)))
  union all
  select 'request', r.id, r.person_id,
         public.band_emp42_display_name(g.permissions, p.name),
         case when cg.id is not null then r.category_id else null end,
         case when cg.id is not null then c.name else null end,
         r.description, r.amount_minor, 'expense', r.occurred_at,
         r.created_at,
         case when r.status = 'pending' and r.expires_at <= now()
              then 'expired' else r.status end,
         r.invoice_id, r.invoice_id is not null, false,
         coalesce(r.decision_reason, ''), true
    from public.band_employee_spend_requests r
    join public.band_employee_grants g
      on g.employee_id = p_employee.id
     and g.resource_type = 'person'
     and g.resource_id = r.person_id
    join public.persons p
      on p.id = r.person_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
    left join public.categories c on c.id = r.category_id
    left join public.band_employee_grants cg
      on cg.employee_id = p_employee.id
     and cg.resource_type = 'category'
     and cg.resource_id = r.category_id
     and cg.person_id = r.person_id
     and public.band_emp42_grant_live(cg)
   where r.employee_id = p_employee.id
     and public.band_emp42_grant_live(g)
     and public.band_person_is_unlocked(p.id)
     and (r.status in ('pending','rejected')
          or (r.status = 'approved' and r.transaction_id is null));
end;
$$;
revoke all on function public.band_emp42_movements(public.band_employees) from public, anon, authenticated;
commit;
notify pgrst, 'reload schema';
select true as band_employee_movements_union_fix_ready;
