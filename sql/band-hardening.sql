-- ============================================================
-- بند Band — تقوية نهائية (hardening) قبل الإنتاج
-- قابل لإعادة التشغيل. يُشغَّل بعد band-audit-fixes.sql.
-- لا يحذف بيانات مستخدمين. يغيّر قواعد المشاركة فقط:
--   * كل دعوة جديدة تبدأ pending دائمًا (لا تفعيل فوري يكشف
--     هل الإيميل مسجل/مؤكد)، وclaim وحده يفعّلها عند دخول
--     المتابع بإيميل مؤكد مطابق.
--   * لا سياسة UPDATE للمالك على person_shares (إلغاء = حذف).
--   * المتابع لا يقرأ جدول persons مباشرة ولا يرى note؛ يقرأ
--     view مقيدة shared_persons بلا note. البنود والحركات
--     بسياسات SELECT للمتابع كما هي، والكتابة ممنوعة.
--   * restore_backup يدعم schema v3 مع personShares ترجع
--     pending، ويظل يقرأ v1/v2. بصمة SHA-256 في الواجهة
--     تكشف تلف الملف فقط، لا تثبت ملكية ولا تمنع تعديلًا.
-- ============================================================

do $$
begin
  if to_regclass('public.person_shares') is null then
    raise exception 'MISSING_PERSON_SHARES: run band-supabase-all-in-one.sql before hardening'
      using errcode = '42P01';
  end if;
end;
$$;

-- دعوة جديدة: pending دائمًا، مع منع دعوة إيميل المالك.
create or replace function public.bind_person_share_viewer()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  new.viewer_email := lower(trim(new.viewer_email));
  if exists (
    select 1 from auth.users u
    where u.id = new.owner_user_id
      and lower(u.email) = new.viewer_email
  ) then
    raise exception 'SELF_SHARE: You cannot share an account with your own email'
      using errcode = '22023';
  end if;
  new.viewer_user_id := null;
  new.status := 'pending';
  return new;
end;
$$;

drop trigger if exists trg_person_shares_bind on public.person_shares;
create trigger trg_person_shares_bind
before insert on public.person_shares
for each row execute function public.bind_person_share_viewer();

drop policy if exists "person_shares_update_owner" on public.person_shares;
revoke update on table public.person_shares from authenticated;
revoke all on table public.person_shares from anon;

-- المتابع لا يقرأ persons مباشرة (وبالتالي لا يرى note).
drop policy if exists "persons_select_shared_viewer" on public.persons;

create or replace view public.shared_persons
with (security_barrier = true) as
select p.id, p.owner_user_id, p.name, p.is_archived, p.created_at
from public.persons p
join public.person_shares s
  on s.person_id = p.id
 and s.owner_user_id = p.owner_user_id
where s.viewer_user_id = auth.uid()
  and s.status = 'active';

revoke all on table public.shared_persons from public;
revoke all on table public.shared_persons from anon;
grant select on table public.shared_persons to authenticated;

-- دوال الـ triggers لا تُستدعى من الواجهة.
revoke all on function public.bind_person_share_viewer() from public;
revoke all on function public.bind_person_share_viewer() from anon;
revoke all on function public.bind_person_share_viewer() from authenticated;
revoke all on function public.guard_person_share_update() from public;
revoke all on function public.guard_person_share_update() from anon;
revoke all on function public.guard_person_share_update() from authenticated;

-- ============================================================
-- restore_backup — schema v1/v2/v3، ذرية، دعوات pending
-- ============================================================
create or replace function public.restore_backup(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_meta jsonb;
  v_version integer;
  v_persons jsonb;
  v_categories jsonb;
  v_transactions jsonb;
  v_drafts jsonb;
  v_shares jsonb;
  v_count_shares integer;
  v_settings jsonb;
  v_elem jsonb;
  v_idx bigint;
  v_id text;
  v_person_of jsonb := '{}'::jsonb;    -- category/draft id -> person id (نصي)
  v_person_ids jsonb := '{}'::jsonb;   -- مجموعة معرفات الأشخاص
  v_category_ids jsonb := '{}'::jsonb;
  v_draft_ids jsonb := '{}'::jsonb;
  v_tx_ids_seen jsonb := '{}'::jsonb;
  v_new_person jsonb := '{}'::jsonb;   -- قديم -> جديد
  v_new_category jsonb := '{}'::jsonb;
  v_new_draft jsonb := '{}'::jsonb;
  v_new_id uuid;
  v_ts timestamptz;
  v_shares_removed integer := 0;
  v_count_persons integer;
  v_count_categories integer;
  v_count_transactions integer;
  v_count_drafts integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'INVALID_BACKUP: payload must be a JSON object' using errcode = '22023';
  end if;
  if octet_length(payload::text) > 33554432 then
    raise exception 'BACKUP_TOO_LARGE: payload exceeds 32 MB' using errcode = '22023';
  end if;

  -- قفل لكل مستخدم يمنع استعادتين متزامنتين لنفس الحساب
  perform pg_advisory_xact_lock(hashtextextended('band_restore:' || v_uid::text, 0));

  -- ---------- meta ----------
  v_meta := payload -> 'meta';
  if v_meta is null or jsonb_typeof(v_meta) <> 'object' then
    raise exception 'INVALID_BACKUP: meta object is required' using errcode = '22023';
  end if;
  if coalesce(v_meta ->> 'app', '') <> 'band' then
    raise exception 'INVALID_BACKUP: meta.app must be "band"' using errcode = '22023';
  end if;
  if jsonb_typeof(v_meta -> 'schemaVersion') is distinct from 'number'
     or (v_meta ->> 'schemaVersion') !~ '^[0-9]+$' then
    raise exception 'INVALID_BACKUP: meta.schemaVersion must be an integer' using errcode = '22023';
  end if;
  v_version := (v_meta ->> 'schemaVersion')::integer;
  if v_version not in (1, 2, 3) then
    raise exception 'INVALID_BACKUP: unsupported schemaVersion % (supported: 1, 2, 3)', v_version
      using errcode = '22023';
  end if;
  if v_version >= 2 and coalesce(v_meta ->> 'scope', '') <> 'user_account' then
    raise exception 'INVALID_BACKUP: meta.scope must be "user_account"' using errcode = '22023';
  end if;
  if v_meta ? 'scope' and coalesce(v_meta ->> 'scope', '') <> 'user_account' then
    raise exception 'INVALID_BACKUP: meta.scope must be "user_account"' using errcode = '22023';
  end if;
  if v_meta ? 'checksum' and v_meta -> 'checksum' <> 'null'::jsonb
     and coalesce(v_meta ->> 'checksum', '') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'INVALID_BACKUP: meta.checksum must be 64 hex characters' using errcode = '22023';
  end if;
  if v_meta ? 'exportedAt' and v_meta -> 'exportedAt' <> 'null'::jsonb then
    begin
      v_ts := (v_meta ->> 'exportedAt')::timestamptz;
    exception when others then
      raise exception 'INVALID_BACKUP: meta.exportedAt is not a valid date' using errcode = '22023';
    end;
  end if;

  -- ---------- المصفوفات ----------
  v_persons := payload -> 'persons';
  v_categories := payload -> 'categories';
  v_transactions := payload -> 'transactions';
  v_drafts := coalesce(payload -> 'scanDrafts', '[]'::jsonb);
  v_shares := coalesce(payload -> 'personShares', '[]'::jsonb);
  if jsonb_typeof(v_persons) is distinct from 'array'
     or jsonb_typeof(v_categories) is distinct from 'array'
     or jsonb_typeof(v_transactions) is distinct from 'array'
     or jsonb_typeof(v_drafts) is distinct from 'array'
     or jsonb_typeof(v_shares) is distinct from 'array' then
    raise exception 'INVALID_BACKUP: persons/categories/transactions/scanDrafts/personShares must be arrays'
      using errcode = '22023';
  end if;
  v_count_persons := jsonb_array_length(v_persons);
  v_count_categories := jsonb_array_length(v_categories);
  v_count_transactions := jsonb_array_length(v_transactions);
  v_count_drafts := jsonb_array_length(v_drafts);
  v_count_shares := jsonb_array_length(v_shares);
  if v_version >= 2 and v_count_persons = 0 then
    raise exception 'INVALID_BACKUP: persons is empty; refusing to wipe the account' using errcode = '22023';
  end if;
  if v_count_persons > 5000 or v_count_categories > 20000
     or v_count_drafts > 5000 or v_count_transactions > 100000 or v_count_shares > 20000 then
    raise exception 'BACKUP_TOO_LARGE: too many rows (persons %, categories %, scanDrafts %, transactions %)',
      v_count_persons, v_count_categories, v_count_drafts, v_count_transactions
      using errcode = '22023';
  end if;

  -- counts إن وجدت لازم تطابق
  if v_meta ? 'counts' and v_meta -> 'counts' <> 'null'::jsonb then
    if jsonb_typeof(v_meta -> 'counts') <> 'object' then
      raise exception 'INVALID_BACKUP: meta.counts must be an object' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'persons')
       and coalesce(v_meta -> 'counts' ->> 'persons', '') <> v_count_persons::text then
      raise exception 'INVALID_BACKUP: meta.counts.persons does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'categories')
       and coalesce(v_meta -> 'counts' ->> 'categories', '') <> v_count_categories::text then
      raise exception 'INVALID_BACKUP: meta.counts.categories does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'transactions')
       and coalesce(v_meta -> 'counts' ->> 'transactions', '') <> v_count_transactions::text then
      raise exception 'INVALID_BACKUP: meta.counts.transactions does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'scanDrafts')
       and coalesce(v_meta -> 'counts' ->> 'scanDrafts', '') <> v_count_drafts::text then
      raise exception 'INVALID_BACKUP: meta.counts.scanDrafts does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'personShares')
       and coalesce(v_meta -> 'counts' ->> 'personShares', '') <> v_count_shares::text then
      raise exception 'INVALID_BACKUP: meta.counts.personShares does not match' using errcode = '22023';
    end if;
  end if;

  -- ---------- settings إن وجدت ----------
  v_settings := payload -> 'settings';
  if v_settings is not null and v_settings <> 'null'::jsonb then
    if jsonb_typeof(v_settings) <> 'object' then
      raise exception 'INVALID_BACKUP: settings must be an object' using errcode = '22023';
    end if;
    if v_settings ? 'numerals'
       and coalesce(v_settings ->> 'numerals', '') not in ('latn', 'arab') then
      raise exception 'INVALID_BACKUP: settings.numerals must be latn or arab' using errcode = '22023';
    end if;
    if v_settings ? 'theme'
       and coalesce(v_settings ->> 'theme', '') not in ('light', 'dark', 'system') then
      raise exception 'INVALID_BACKUP: settings.theme must be light, dark or system' using errcode = '22023';
    end if;
    if v_settings ? 'currency'
       and coalesce(v_settings ->> 'currency', '') !~ '^[A-Z]{3}$' then
      raise exception 'INVALID_BACKUP: settings.currency must be a 3-letter code' using errcode = '22023';
    end if;
    if v_settings ? 'decimals'
       and coalesce(v_settings ->> 'decimals', '') !~ '^[0-4]$' then
      raise exception 'INVALID_BACKUP: settings.decimals must be between 0 and 4' using errcode = '22023';
    end if;
  end if;

  -- ---------- تحقق الأشخاص ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_persons) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: persons[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is null or trim(v_id) = '' or length(v_id) > 200 then
      raise exception 'INVALID_BACKUP: persons[%].id is required', v_idx using errcode = '22023';
    end if;
    if v_person_ids ? v_id then
      raise exception 'INVALID_BACKUP: duplicate person id %', v_id using errcode = '22023';
    end if;
    v_person_ids := v_person_ids || jsonb_build_object(v_id, true);
    if jsonb_typeof(v_elem -> 'name') is distinct from 'string'
       or trim(v_elem ->> 'name') = '' or length(v_elem ->> 'name') > 500 then
      raise exception 'INVALID_BACKUP: persons[%].name must be a non-empty string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'note' and v_elem -> 'note' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'note') <> 'string' or length(v_elem ->> 'note') > 2000) then
      raise exception 'INVALID_BACKUP: persons[%].note must be a string', v_idx using errcode = '22023';
    end if;
    if v_elem ? 'is_archived' and v_elem -> 'is_archived' <> 'null'::jsonb
       and jsonb_typeof(v_elem -> 'is_archived') <> 'boolean' then
      raise exception 'INVALID_BACKUP: persons[%].is_archived must be boolean', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: persons[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: persons[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;

  -- ---------- تحقق البنود ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_categories) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: categories[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is null or trim(v_id) = '' or length(v_id) > 200 then
      raise exception 'INVALID_BACKUP: categories[%].id is required', v_idx using errcode = '22023';
    end if;
    if v_category_ids ? v_id then
      raise exception 'INVALID_BACKUP: duplicate category id %', v_id using errcode = '22023';
    end if;
    v_category_ids := v_category_ids || jsonb_build_object(v_id, true);
    if coalesce(v_elem ->> 'person_id', '') = ''
       or not (v_person_ids ? (v_elem ->> 'person_id')) then
      raise exception 'INVALID_BACKUP: categories[%].person_id does not reference a person in the backup', v_idx
        using errcode = '22023';
    end if;
    v_person_of := v_person_of || jsonb_build_object('c:' || v_id, v_elem ->> 'person_id');
    if jsonb_typeof(v_elem -> 'name') is distinct from 'string'
       or trim(v_elem ->> 'name') = '' or length(v_elem ->> 'name') > 500 then
      raise exception 'INVALID_BACKUP: categories[%].name must be a non-empty string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'color' and v_elem -> 'color' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'color') <> 'string' or length(v_elem ->> 'color') > 32) then
      raise exception 'INVALID_BACKUP: categories[%].color must be a short string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'sort_order' and v_elem -> 'sort_order' <> 'null'::jsonb
       and coalesce(v_elem ->> 'sort_order', '') !~ '^-?[0-9]{1,9}$' then
      raise exception 'INVALID_BACKUP: categories[%].sort_order must be an integer', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: categories[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: categories[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;

  -- ---------- تحقق مسودات الاسكان ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_drafts) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: scanDrafts[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is null or trim(v_id) = '' or length(v_id) > 200 then
      raise exception 'INVALID_BACKUP: scanDrafts[%].id is required', v_idx using errcode = '22023';
    end if;
    if v_draft_ids ? v_id then
      raise exception 'INVALID_BACKUP: duplicate scan draft id %', v_id using errcode = '22023';
    end if;
    v_draft_ids := v_draft_ids || jsonb_build_object(v_id, true);
    if coalesce(v_elem ->> 'person_id', '') = ''
       or not (v_person_ids ? (v_elem ->> 'person_id')) then
      raise exception 'INVALID_BACKUP: scanDrafts[%].person_id does not reference a person in the backup', v_idx
        using errcode = '22023';
    end if;
    v_person_of := v_person_of || jsonb_build_object('d:' || v_id, v_elem ->> 'person_id');
    if v_elem ? 'category_id' and v_elem -> 'category_id' <> 'null'::jsonb then
      if not (v_category_ids ? coalesce(v_elem ->> 'category_id', '')) then
        raise exception 'INVALID_BACKUP: scanDrafts[%].category_id does not reference a category in the backup', v_idx
          using errcode = '22023';
      end if;
      if v_person_of ->> ('c:' || (v_elem ->> 'category_id')) <> (v_elem ->> 'person_id') then
        raise exception 'INVALID_BACKUP: scanDrafts[%].category belongs to a different person', v_idx
          using errcode = '22023';
      end if;
    end if;
    if v_elem ? 'status' and v_elem -> 'status' <> 'null'::jsonb
       and coalesce(v_elem ->> 'status', '') not in ('draft', 'confirmed', 'discarded') then
      raise exception 'INVALID_BACKUP: scanDrafts[%].status is invalid', v_idx using errcode = '22023';
    end if;
    if v_elem ? 'batch_count' and v_elem -> 'batch_count' <> 'null'::jsonb
       and coalesce(v_elem ->> 'batch_count', '') !~ '^[0-9]{1,6}$' then
      raise exception 'INVALID_BACKUP: scanDrafts[%].batch_count must be a positive integer', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'items' and v_elem -> 'items' <> 'null'::jsonb then
      if jsonb_typeof(v_elem -> 'items') <> 'array'
         or jsonb_array_length(v_elem -> 'items') > 500 then
        raise exception 'INVALID_BACKUP: scanDrafts[%].items must be an array of at most 500 items', v_idx
          using errcode = '22023';
      end if;
    end if;
    if v_elem ? 'confirmed_at' and v_elem -> 'confirmed_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'confirmed_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: scanDrafts[%].confirmed_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'content_fingerprint' and v_elem -> 'content_fingerprint' <> 'null'::jsonb
       and coalesce(v_elem ->> 'content_fingerprint', '') !~ '^[0-9a-fA-F]{32,128}$' then
      raise exception 'INVALID_BACKUP: scanDrafts[%].content_fingerprint is invalid', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: scanDrafts[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: scanDrafts[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;


  -- ---------- تحقق دعوات المتابعة (v3؛ ترجع pending دائمًا) ----------
  declare
    v_share_keys jsonb := '{}'::jsonb;
    v_share_ids jsonb := '{}'::jsonb;
    v_email text;
  begin
    for v_elem, v_idx in
      select value, ordinality from jsonb_array_elements(v_shares) with ordinality
    loop
      if jsonb_typeof(v_elem) <> 'object' then
        raise exception 'INVALID_BACKUP: personShares[%] must be an object', v_idx using errcode = '22023';
      end if;
      v_id := v_elem ->> 'id';
      if v_id is null or trim(v_id) = '' or length(v_id) > 200 or (v_share_ids ? v_id) then
        raise exception 'INVALID_BACKUP: personShares[%].id is missing or duplicated', v_idx using errcode = '22023';
      end if;
      v_share_ids := v_share_ids || jsonb_build_object(v_id, true);
      if coalesce(v_elem ->> 'person_id', '') = ''
         or not (v_person_ids ? (v_elem ->> 'person_id')) then
        raise exception 'INVALID_BACKUP: personShares[%].person_id does not reference a person in the backup', v_idx using errcode = '22023';
      end if;
      v_email := lower(trim(coalesce(v_elem ->> 'viewer_email', '')));
      if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(v_email) > 320 then
        raise exception 'INVALID_BACKUP: personShares[%].viewer_email is invalid', v_idx using errcode = '22023';
      end if;
      if lower(coalesce(auth.jwt() ->> 'email', '')) = v_email then
        raise exception 'INVALID_BACKUP: personShares[%] invites the owner email', v_idx using errcode = '22023';
      end if;
      if v_share_keys ? ((v_elem ->> 'person_id') || '|' || v_email) then
        raise exception 'INVALID_BACKUP: duplicate personShares invite at %', v_idx using errcode = '22023';
      end if;
      v_share_keys := v_share_keys || jsonb_build_object((v_elem ->> 'person_id') || '|' || v_email, true);
    end loop;
  end;

  -- ---------- تحقق الحركات ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_transactions) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: transactions[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is not null and trim(v_id) <> '' then
      if v_tx_ids_seen ? v_id then
        raise exception 'INVALID_BACKUP: duplicate transaction id %', v_id using errcode = '22023';
      end if;
      v_tx_ids_seen := v_tx_ids_seen || jsonb_build_object(v_id, true);
    end if;
    if coalesce(v_elem ->> 'person_id', '') = ''
       or not (v_person_ids ? (v_elem ->> 'person_id')) then
      raise exception 'INVALID_BACKUP: transactions[%].person_id does not reference a person in the backup', v_idx
        using errcode = '22023';
    end if;
    if coalesce(v_elem ->> 'tx_type', '') not in ('cash_in', 'expense') then
      raise exception 'INVALID_BACKUP: transactions[%].tx_type must be cash_in or expense', v_idx
        using errcode = '22023';
    end if;
    if jsonb_typeof(v_elem -> 'amount_minor') is distinct from 'number'
       or coalesce(v_elem ->> 'amount_minor', '') !~ '^[0-9]{1,15}$'
       or (v_elem ->> 'amount_minor')::bigint < 1
       or (v_elem ->> 'amount_minor')::bigint > 100000000000000 then
      raise exception 'INVALID_BACKUP: transactions[%].amount_minor must be an integer between 1 and 100000000000000', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'source' and v_elem -> 'source' <> 'null'::jsonb
       and coalesce(v_elem ->> 'source', '') not in ('manual', 'ocr_confirmed') then
      raise exception 'INVALID_BACKUP: transactions[%].source is invalid', v_idx using errcode = '22023';
    end if;
    if v_elem ? 'category_id' and v_elem -> 'category_id' <> 'null'::jsonb then
      if (v_elem ->> 'tx_type') = 'cash_in' then
        raise exception 'INVALID_BACKUP: transactions[%] is cash_in and cannot have a category', v_idx
          using errcode = '22023';
      end if;
      if not (v_category_ids ? coalesce(v_elem ->> 'category_id', '')) then
        raise exception 'INVALID_BACKUP: transactions[%].category_id does not reference a category in the backup', v_idx
          using errcode = '22023';
      end if;
      if v_person_of ->> ('c:' || (v_elem ->> 'category_id')) <> (v_elem ->> 'person_id') then
        raise exception 'INVALID_BACKUP: transactions[%].category belongs to a different person', v_idx
          using errcode = '22023';
      end if;
    end if;
    if v_elem ? 'draft_id' and v_elem -> 'draft_id' <> 'null'::jsonb then
      if not (v_draft_ids ? coalesce(v_elem ->> 'draft_id', '')) then
        raise exception 'INVALID_BACKUP: transactions[%].draft_id does not reference a scan draft in the backup', v_idx
          using errcode = '22023';
      end if;
      if v_person_of ->> ('d:' || (v_elem ->> 'draft_id')) <> (v_elem ->> 'person_id') then
        raise exception 'INVALID_BACKUP: transactions[%].draft belongs to a different person', v_idx
          using errcode = '22023';
      end if;
    end if;
    if jsonb_typeof(v_elem -> 'occurred_at') is distinct from 'string' then
      raise exception 'INVALID_BACKUP: transactions[%].occurred_at is required', v_idx
        using errcode = '22023';
    end if;
    begin
      v_ts := (v_elem ->> 'occurred_at')::timestamptz;
    exception when others then
      raise exception 'INVALID_BACKUP: transactions[%].occurred_at is not a valid date', v_idx
        using errcode = '22023';
    end;
    if v_ts < timestamptz '1900-01-01' or v_ts > timestamptz '2100-01-01' then
      raise exception 'INVALID_BACKUP: transactions[%].occurred_at is out of range', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'description' and v_elem -> 'description' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'description') <> 'string'
            or length(v_elem ->> 'description') > 2000) then
      raise exception 'INVALID_BACKUP: transactions[%].description must be a string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'notes' and v_elem -> 'notes' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'notes') <> 'string'
            or length(v_elem ->> 'notes') > 2000) then
      raise exception 'INVALID_BACKUP: transactions[%].notes must be a string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: transactions[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: transactions[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;

  -- ==========================================================
  -- التحقق اكتمل. من هنا فقط يبدأ الحذف والإدخال، وكلها في
  -- نفس المعاملة: أي خطأ لاحق يلغي كل شيء.
  -- ==========================================================
  select count(*) into v_shares_removed
  from public.person_shares
  where owner_user_id = v_uid;

  delete from public.transactions where owner_user_id = v_uid;
  delete from public.scan_drafts  where owner_user_id = v_uid;
  delete from public.categories   where owner_user_id = v_uid;
  -- حذف الأشخاص يحذف مشاركاتهم بالتسلسل (موثق أعلى الملف)
  delete from public.persons      where owner_user_id = v_uid;

  for v_elem in select value from jsonb_array_elements(v_persons)
  loop
    insert into public.persons (owner_user_id, name, note, is_archived, created_at, updated_at)
    values (
      v_uid,
      trim(v_elem ->> 'name'),
      coalesce(v_elem ->> 'note', ''),
      coalesce((v_elem ->> 'is_archived')::boolean, false),
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now())
    )
    returning id into v_new_id;
    v_new_person := v_new_person || jsonb_build_object(v_elem ->> 'id', v_new_id::text);
  end loop;

  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_categories) with ordinality
  loop
    insert into public.categories
      (owner_user_id, person_id, name, color, sort_order, created_at, updated_at)
    values (
      v_uid,
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      trim(v_elem ->> 'name'),
      coalesce(nullif(v_elem ->> 'color', ''), '#0F5C4D'),
      coalesce((v_elem ->> 'sort_order')::integer, (v_idx - 1)::integer),
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now())
    )
    returning id into v_new_id;
    v_new_category := v_new_category || jsonb_build_object(v_elem ->> 'id', v_new_id::text);
  end loop;

  for v_elem in select value from jsonb_array_elements(v_drafts)
  loop
    insert into public.scan_drafts
      (owner_user_id, person_id, category_id, status, batch_count, items,
       content_fingerprint, created_at, updated_at, confirmed_at)
    values (
      v_uid,
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      case when v_elem -> 'category_id' is null
                or v_elem -> 'category_id' = 'null'::jsonb then null
           else (v_new_category ->> (v_elem ->> 'category_id'))::uuid end,
      coalesce(nullif(v_elem ->> 'status', ''), 'draft'),
      greatest(1, coalesce((v_elem ->> 'batch_count')::integer, 1)),
      coalesce(v_elem -> 'items', '[]'::jsonb),
      case when v_elem -> 'content_fingerprint' is null
                or v_elem -> 'content_fingerprint' = 'null'::jsonb then null
           else lower(v_elem ->> 'content_fingerprint') end,
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now()),
      case
        when v_elem -> 'confirmed_at' is not null
             and v_elem -> 'confirmed_at' <> 'null'::jsonb
          then (v_elem ->> 'confirmed_at')::timestamptz
        when coalesce(nullif(v_elem ->> 'status', ''), 'draft') = 'confirmed'
          then now()
        else null
      end
    )
    returning id into v_new_id;
    v_new_draft := v_new_draft || jsonb_build_object(v_elem ->> 'id', v_new_id::text);
  end loop;

  -- الإدخال بترتيب المصفوفة يحفظ ترتيب seq النسبي
  for v_elem in select value from jsonb_array_elements(v_transactions)
  loop
    insert into public.transactions
      (owner_user_id, person_id, category_id, draft_id, tx_type,
       amount_minor, description, notes, occurred_at, source,
       created_at, updated_at)
    values (
      v_uid,
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      case when v_elem -> 'category_id' is null
                or v_elem -> 'category_id' = 'null'::jsonb then null
           else (v_new_category ->> (v_elem ->> 'category_id'))::uuid end,
      case when v_elem -> 'draft_id' is null
                or v_elem -> 'draft_id' = 'null'::jsonb then null
           else (v_new_draft ->> (v_elem ->> 'draft_id'))::uuid end,
      v_elem ->> 'tx_type',
      (v_elem ->> 'amount_minor')::bigint,
      coalesce(v_elem ->> 'description', ''),
      coalesce(v_elem ->> 'notes', ''),
      (v_elem ->> 'occurred_at')::timestamptz,
      coalesce(nullif(v_elem ->> 'source', ''), 'manual'),
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now())
    );
  end loop;

  -- دعوات v3 ترجع pending فقط؛ claim يفعّلها عند دخول المتابع
  for v_elem in select value from jsonb_array_elements(v_shares)
  loop
    insert into public.person_shares
      (person_id, owner_user_id, viewer_email, viewer_user_id, status)
    values (
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      v_uid,
      lower(trim(v_elem ->> 'viewer_email')),
      null,
      'pending'
    );
  end loop;

  if v_settings is not null and v_settings <> 'null'::jsonb then
    insert into public.user_settings
      (owner_user_id, numerals, theme, currency, decimals)
    values (
      v_uid,
      coalesce(nullif(v_settings ->> 'numerals', ''), 'latn'),
      coalesce(nullif(v_settings ->> 'theme', ''), 'light'),
      coalesce(nullif(v_settings ->> 'currency', ''), 'EGP'),
      coalesce((v_settings ->> 'decimals')::smallint, 2)
    )
    on conflict (owner_user_id) do update
      set numerals = case when v_settings ? 'numerals' then excluded.numerals else public.user_settings.numerals end,
          theme = case when v_settings ? 'theme' then excluded.theme else public.user_settings.theme end,
          currency = case when v_settings ? 'currency' then excluded.currency else public.user_settings.currency end,
          decimals = excluded.decimals,
          updated_at = now();
  end if;

  return jsonb_build_object(
    'ok', true,
    'schemaVersion', v_version,
    'counts', jsonb_build_object(
      'persons', v_count_persons,
      'categories', v_count_categories,
      'transactions', v_count_transactions,
      'scanDrafts', v_count_drafts,
      'personShares', v_count_shares
    ),
    'personSharesRemoved', v_shares_removed
  );
end;
$$;

revoke all on function public.restore_backup(jsonb) from public;
revoke all on function public.restore_backup(jsonb) from anon;
grant execute on function public.restore_backup(jsonb) to authenticated;


-- نهاية التقوية النهائية

-- ============================================================
-- صلاحيات دقيقة: لا TRUNCATE/REFERENCES/TRIGGER لأي دور واجهة
-- (default privileges في Supabase قد تمنحها؛ نسحبها صراحة)
-- ============================================================
revoke all on all tables in schema public from public;
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant select, insert, update, delete on table
  public.user_settings, public.persons, public.categories,
  public.scan_drafts, public.transactions to authenticated;
grant select, insert, delete on table public.person_shares to authenticated;
grant select on table public.shared_persons to authenticated;
do $$
begin
  if to_regclass('public.person_balances') is not null then
    execute 'grant select on table public.person_balances to authenticated';
  end if;
end;
$$;

-- حذف حساب متابع لا يفشل: مشاركته تموت مع حسابه.
do $$
declare v_con text;
begin
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.person_shares'::regclass
    and contype = 'f'
    and pg_get_constraintdef(oid) like '%viewer_user_id%auth.users%';
  if v_con is not null then
    execute format('alter table public.person_shares drop constraint %I', v_con);
  end if;
  alter table public.person_shares
    add constraint fk_person_shares_viewer
    foreign key (viewer_user_id) references auth.users(id) on delete cascade;
exception when duplicate_object then null;
end;
$$;
