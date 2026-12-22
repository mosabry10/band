-- بند Band — قفل حواف مفتوحة (البند ٨، 2026-12-22). تجربة فقط
-- لحد موافقة محمد؛ سجل الهجرات رقم ٣٢.
-- ١) حذف مستخدم عنده ملفات (فواتير أو مستندات محاسبة): رفض صريح
--    BAND_USER_HAS_STORAGE_FILES قبل أي حذف، عشان الملفات الفيزيائية
--    ما تبقاش يتيمة ولا الحذف يفشل بخطأ FK خام. فاتورة بمبلغ من
--    غير ملف تُحذف عادي مع الحساب.
-- ٢) استرجاع فاتورة من المحذوفات وملفها اتمسح: لو فيه مبلغ تُسترجع
--    من غير ملف ('restored_without_file')، ولو صورة فقط تُرفض
--    BAND_INVOICE_FILE_MISSING وصف المحذوفات يفضل مكانه.
-- حدود الفشل دي موثقة في docs/MODULE-BOUNDARIES.md.
begin;

-- ---------------------------------------------------------------------
-- ٢) استرجاع المحذوفات: نوع الإرجاع صار نصًا يصف النتيجة.
-- ---------------------------------------------------------------------
drop function if exists public.restore_my_band_trash(uuid);
create function public.restore_my_band_trash(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_row public.band_trash%rowtype;
  v_data jsonb;
  v_file_path text;
  v_file_missing boolean := false;
begin
  select * into v_row from public.band_trash
   where id = p_id and user_id = auth.uid() and expires_at > now();
  if not found then return 'not_found'; end if;
  v_data := v_row.row_data;
  if v_row.table_name = 'persons' then
    insert into public.persons
      select * from jsonb_populate_record(null::public.persons, v_data)
      on conflict (id) do nothing;
  elsif v_row.table_name = 'categories' then
    insert into public.categories
      select * from jsonb_populate_record(null::public.categories, v_data)
      on conflict (id) do nothing;
  elsif v_row.table_name = 'transactions' then
    insert into public.transactions
      select * from jsonb_populate_record(null::public.transactions, v_data)
      on conflict (id) do nothing;
  elsif v_row.table_name = 'invoices' then
    v_file_path := nullif(v_data->>'file_path', '');
    if v_file_path is not null and to_regclass('storage.objects') is not null then
      v_file_missing := not exists (
        select 1 from storage.objects
         where bucket_id = 'band-invoices' and name = v_file_path);
    end if;
    if v_file_missing then
      if nullif(v_data->>'amount_minor', '') is null then
        -- صورة فقط وملفها راح: لا صف وهمي ولا خطأ قيد خام.
        raise exception 'BAND_INVOICE_FILE_MISSING' using errcode = 'P0002';
      end if;
      v_data := v_data || jsonb_build_object(
        'file_path', null, 'file_name', '', 'file_mime', '',
        'file_size', null);
    end if;
    insert into public.invoices
      select * from jsonb_populate_record(null::public.invoices, v_data)
      on conflict (id) do nothing;
    delete from public.band_trash where id = p_id;
    return case when v_file_missing
      then 'restored_without_file' else 'restored' end;
  end if;
  delete from public.band_trash where id = p_id;
  return 'restored';
end;
$$;
revoke all on function public.restore_my_band_trash(uuid)
  from public, anon, authenticated;
grant execute on function public.restore_my_band_trash(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- ١) حذف مستخدم: رفض صريح لو عنده ملفات، وحذف صريح للوحدات
-- الاختيارية (مخزون/قفل/محذوفات/نسخ) لو جداولها موجودة.
-- ---------------------------------------------------------------------
create or replace function public.band_admin_delete_user(
  p_user_id uuid, p_confirm_email text)
returns boolean
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_admin uuid := public.band_assert_admin('user_manager');
  v_email text;
  t text;
  v_has_attachments boolean;
begin
  select lower(trim(u.email)) into v_email
    from auth.users u
   where u.id = p_user_id and u.deleted_at is null;
  if v_email is null then
    raise exception 'BAND_USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_user_id = v_admin or exists (
    select 1 from public.band_admins a where a.user_id = p_user_id
  ) then
    raise exception 'BAND_ADMIN_PROTECTED' using errcode = '42501';
  end if;
  if lower(trim(coalesce(p_confirm_email, ''))) <> v_email then
    raise exception 'BAND_DELETE_CONFIRMATION_MISMATCH' using errcode = '22023';
  end if;
  -- ملفات فيزيائية: الحذف من SQL لا يمسحها من التخزين، فالرفض
  -- الصريح قبل أي حذف هو حد الفشل المصمم (رسالة في لوحة الإدارة).
  if to_regclass('storage.objects') is not null and exists (
    select 1 from storage.objects
     where bucket_id in ('band-invoices', 'band-documents')
       and (storage.foldername(name))[1] = p_user_id::text
  ) then
    raise exception 'BAND_USER_HAS_STORAGE_FILES' using errcode = '55000';
  end if;
  if to_regclass('public.attachments') is not null then
    execute 'select exists(select 1 from public.attachments where uploaded_by = $1)'
      into v_has_attachments using p_user_id;
    if v_has_attachments then
      raise exception 'BAND_USER_HAS_STORAGE_FILES' using errcode = '55000';
    end if;
  end if;
  -- جداول اختيارية حسب ما اتشغل على المشروع ده.
  foreach t in array array[
    'band_trash', 'band_user_backups', 'inventory_movements',
    'inventory_items', 'band_person_unlock_sessions',
    'band_person_locks', 'band_feedback', 'band_support_tickets',
    'band_beta_users', 'band_login_events', 'band_client_errors',
    'band_tool_events', 'band_page_events', 'band_user_limits',
    'band_user_profiles', 'band_user_controls']
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'delete from public.%I where %I = $1', t,
        case when t like 'inventory_%' or t = 'band_person_locks'
             then 'owner_user_id' else 'user_id' end)
        using p_user_id;
    end if;
  end loop;
  delete from public.invoices where owner_user_id = p_user_id;
  delete from public.person_invite_links where owner_user_id = p_user_id;
  delete from public.person_shares
   where owner_user_id = p_user_id or viewer_user_id = p_user_id;
  delete from public.transactions where owner_user_id = p_user_id;
  delete from public.scan_drafts where owner_user_id = p_user_id;
  delete from public.categories where owner_user_id = p_user_id;
  delete from public.persons where owner_user_id = p_user_id;
  delete from public.user_settings where owner_user_id = p_user_id;
  if to_regclass('public.band_announcements') is not null then
    execute 'update public.band_announcements set created_by = null where created_by = $1'
      using p_user_id;
  end if;
  perform public.band_admin_log(
    v_admin, 'delete_user', p_user_id, v_email, '{}'::jsonb);
  delete from auth.users where id = p_user_id;
  return true;
end;
$$;
revoke all on function public.band_admin_delete_user(uuid, text)
  from public, anon, authenticated;
grant execute on function public.band_admin_delete_user(uuid, text)
  to authenticated;

commit;
