-- Band step 47 (EXPERIMENT ONLY): walkthrough fixes.
-- Run on the experiment project «التجربه» only, after step 42.
-- Employee invoice month summary is independent of search/filter and
-- an invoice without issued_at counts by its creation date.
begin;

create or replace function public.band_emp_invoices(
  p_query text, p_filter text, p_cursor text, p_limit integer)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_limit integer := public.band_emp42_limit(p_limit);
  v_q text := public.band_emp42_query(p_query);
  v_filter text := coalesce(nullif(trim(coalesce(p_filter, '')), ''), 'all');
  v_cursor jsonb := public.band_emp42_cursor_decode(p_cursor);
  v_items jsonb;
  v_next text;
  v_counts jsonb;
  v_summary jsonb;
begin
  if v_filter not in ('all','pending','accepted','reupload') then
    raise exception 'EMPLOYEE_FILTER_INVALID' using errcode = '22023';
  end if;
  with base as (
    select v.* from public.band_emp42_invoices(v_employee) v
     where v_q = ''
        or v.title ilike '%' || v_q || '%' escape '\'
        or coalesce(v.category_name, '') ilike '%' || v_q || '%' escape '\'
        or v.person_name ilike '%' || v_q || '%' escape '\'
        or v.file_name ilike '%' || v_q || '%' escape '\'
  ), page as (
    select * from base
     where (v_filter = 'all' or review_status = v_filter)
       and (v_cursor is null
            or (created_at, invoice_id)
               < ((v_cursor ->> 't')::timestamptz,
                  (v_cursor ->> 'id')::uuid))
     order by created_at desc, invoice_id desc
     limit v_limit + 1
  )
  select coalesce((select jsonb_agg(jsonb_build_object(
            'invoice_id', x.invoice_id, 'person_id', x.person_id,
            'person_name', x.person_name, 'category_id', x.category_id,
            'category_name', x.category_name, 'title', x.title,
            'amount_minor', x.amount_minor,
            'amount_visible', x.amount_visible, 'issued_at', x.issued_at,
            'created_at', x.created_at, 'review_status', x.review_status,
            'review_reason', x.review_reason, 'has_file', x.has_file,
            'file_name', x.file_name, 'file_mime', x.file_mime,
            'can_reupload', x.can_reupload, 'can_view', x.can_view)
            order by x.created_at desc, x.invoice_id desc)
          from (select * from page
                 order by created_at desc, invoice_id desc
                 limit v_limit) x), '[]'::jsonb),
         case when (select count(*) from page) > v_limit then (
           select public.band_emp42_cursor_encode(jsonb_build_object(
             't', y.created_at, 'id', y.invoice_id))
             from (select * from page
                    order by created_at desc, invoice_id desc
                    limit v_limit) y
            order by y.created_at, y.invoice_id limit 1)
         else null end,
         (select jsonb_build_object(
            'all', count(*),
            'pending', count(*) filter (where review_status = 'pending'),
            'accepted', count(*) filter (where review_status = 'accepted'),
            'reupload', count(*) filter (where review_status = 'reupload'))
            from base),
         (select jsonb_build_object(
            'month_count', count(*) filter (
              where to_char(coalesce(issued_at,
                      (created_at at time zone 'Africa/Cairo')::date),
                    'YYYY-MM')
                    = to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM')),
            'pending', count(*) filter (where review_status = 'pending'),
            'reupload', count(*) filter (where review_status = 'reupload'))
            from public.band_emp42_invoices(v_employee))
    into v_items, v_next, v_counts, v_summary;
  return jsonb_build_object('summary', v_summary, 'items', v_items,
    'next_cursor', v_next, 'counts', v_counts);
end;
$$;

commit;
select true as band_walkthrough_fixes_ready;
