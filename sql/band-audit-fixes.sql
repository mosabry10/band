-- ============================================================
-- بند Band — إصلاحات تدقيق قاعدة البيانات (audit fixes)
-- ملف migration مستقل قابل لإعادة التشغيل ومتوافق للخلف.
-- يُشغَّل بعد band-supabase-all-in-one.sql، ثم يُشغَّل band-hardening.sql بعده.
-- لا يحتوي أسرارًا ولا يلمس بيانات إلا عند استدعاء الدوال.
--
-- المحتوى:
--   1) restore_backup(payload jsonb): استعادة ذرية واحدة
--      بتحقق كامل قبل أي حذف، وبمعرفات جديدة مربوطة.
--   2) فرض تطابق person بين category/draft/transaction
--      بـ triggers فورية + composite FKs (بعد فحص واضح
--      للبيانات المخالفة الحالية — انظر آخر الملف).
--   3) منع تزوير person_shares.status/viewer_user_id:
--      التفعيل فقط عبر bind عند الإنشاء أو claim، وبشرط
--      إيميل مؤكد مطابق. سحب صلاحية UPDATE من authenticated
--      (الإلغاء = حذف الصف) + trigger دفاعي.
--   4) confirm_scan_draft: نوع حركة لكل بند
--      (expense/cash_in)، حدود مبلغ/عدد، بصمة محتوى اختيارية
--      لمنع تكرار استيراد نفس المسودة.
--   5) فهارس أداء إضافية دون تكرار الموجود.
--
-- ملاحظة مشاركات عند الاستعادة: الاستعادة تستبدل أشخاص
-- المالك، فتُحذف مشاركاتهم تلقائيًا بالحذف المتسلسل
-- (on delete cascade)، ولا تُستعاد أي مشاركات من النسخة
-- الاحتياطية. على المالك إعادة الدعوة بعد الاستعادة إن أراد.
-- عدد المشاركات المحذوفة يرجع في نتيجة restore_backup.
--
-- حدود الأمان الموحدة: amount_minor بين 1 و 100000000000000
-- (10^14 وحدة صغرى = 10^12 جنيه عند منزلتين عشريتين).
-- ============================================================

create extension if not exists "pgcrypto";

-- فحص مسبق قبل أي تغيير: لو توجد علاقات مخالفة قديمة نتوقف
-- قبل لمس أي شيء، ولا نغيّر بيانات.
do $$
declare v_tx_cat bigint; v_draft_cat bigint; v_tx_draft bigint;
begin
  if to_regclass('public.person_shares') is null then
    raise exception 'MISSING_PERSON_SHARES: run band-supabase-all-in-one.sql (or band-share-viewer.sql) before this migration' using errcode = '42P01';
  end if;
  select count(*) into v_tx_cat from public.transactions t
    join public.categories c on c.id=t.category_id
    where c.person_id<>t.person_id or c.owner_user_id<>t.owner_user_id;
  select count(*) into v_draft_cat from public.scan_drafts d
    join public.categories c on c.id=d.category_id
    where c.person_id<>d.person_id or c.owner_user_id<>d.owner_user_id;
  select count(*) into v_tx_draft from public.transactions t
    join public.scan_drafts d on d.id=t.draft_id
    where d.person_id<>t.person_id or d.owner_user_id<>t.owner_user_id;
  if v_tx_cat>0 or v_draft_cat>0 or v_tx_draft>0 then
    raise exception 'EXISTING_RELATION_VIOLATIONS: transactions/category=%, scan_drafts/category=%, transactions/draft=%. Fix these rows manually (no data was changed), then re-run this file.',v_tx_cat,v_draft_cat,v_tx_draft using errcode='23503';
  end if;
end;
$$;


-- ============================================================
-- 4-أ) عمود بصمة المحتوى الاختيارية لمسودات الاسكان
-- ============================================================
alter table public.scan_drafts
  add column if not exists content_fingerprint text;

-- بصمة واحدة مؤكدة لكل مالك: يمنع تأكيد نفس المحتوى مرتين
-- عندما يرسل العميل بصمة. العمود جديد (كله null) فلا يكسر
-- أي بيانات حالية.
create unique index if not exists uq_scan_drafts_owner_fingerprint_confirmed
  on public.scan_drafts (owner_user_id, content_fingerprint)
  where content_fingerprint is not null and status = 'confirmed';

-- ============================================================
-- 2-أ) Triggers فرض تطابق الشخص (تعمل فورًا للمستقبل)
-- ============================================================
create or replace function public.guard_transaction_relations()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id
      and c.owner_user_id = new.owner_user_id
      and c.person_id = new.person_id
  ) then
    raise exception 'CATEGORY_PERSON_MISMATCH: category does not belong to transaction person/owner'
      using errcode = '23503';
  end if;
  if new.draft_id is not null and not exists (
    select 1 from public.scan_drafts d
    where d.id = new.draft_id
      and d.owner_user_id = new.owner_user_id
      and d.person_id = new.person_id
  ) then
    raise exception 'DRAFT_PERSON_MISMATCH: scan draft does not belong to transaction person/owner'
      using errcode = '23503';
  end if;
  -- Manual cash-in never carries a category. The ONE designed exception
  -- is an inventory sale posted by band_post_inventory_cash (or the
  -- step-25 repair in band-inventory.sql): source='inventory', the
  -- person's own «مبيعات المخزن» category, and the transaction-local
  -- band.inventory_posting flag that only that internal security-definer
  -- function / repair sets. Forging source='inventory' from the client
  -- is not enough. Editing an existing inventory-sale entry while
  -- keeping its category stays allowed (the app resends category_id).
  if new.tx_type = 'cash_in' and new.category_id is not null
     and not (
       new.source = 'inventory'
       and exists (
         select 1 from public.categories c
         where c.id = new.category_id
           and c.owner_user_id = new.owner_user_id
           and c.person_id = new.person_id
           and c.name = 'مبيعات المخزن'
       )
       and (
         coalesce(current_setting('band.inventory_posting', true), '') = '1'
         or (tg_op = 'UPDATE' and old.tx_type = 'cash_in'
             and old.source = 'inventory'
             and old.category_id = new.category_id)
       )
     ) then
    raise exception 'CASH_IN_CATEGORY: cash_in transactions cannot have a category'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_transactions_guard_relations on public.transactions;
create trigger trg_transactions_guard_relations
before insert or update of person_id, category_id, draft_id, owner_user_id, tx_type, source
on public.transactions
for each row execute function public.guard_transaction_relations();

create or replace function public.guard_scan_draft_relations()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id
      and c.owner_user_id = new.owner_user_id
      and c.person_id = new.person_id
  ) then
    raise exception 'CATEGORY_PERSON_MISMATCH: category does not belong to draft person/owner'
      using errcode = '23503';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_scan_drafts_guard_relations on public.scan_drafts;
create trigger trg_scan_drafts_guard_relations
before insert or update of person_id, category_id, owner_user_id
on public.scan_drafts
for each row execute function public.guard_scan_draft_relations();

-- تغيير شخص/مالك بند أو مسودة مستخدمة فعلًا ممنوع إن كان
-- سيكسر تطابق الحركات/المسودات المرتبطة (بدل كسر صامت).
create or replace function public.guard_category_person_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (new.person_id <> old.person_id or new.owner_user_id <> old.owner_user_id)
     and (
       exists (select 1 from public.transactions t
               where t.category_id = old.id
                 and (t.person_id <> new.person_id
                      or t.owner_user_id <> new.owner_user_id))
       or exists (select 1 from public.scan_drafts d
                  where d.category_id = old.id
                    and (d.person_id <> new.person_id
                         or d.owner_user_id <> new.owner_user_id))
     ) then
    raise exception 'CATEGORY_IN_USE: category is used by rows of another person/owner'
      using errcode = '23503';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_categories_guard_person_change on public.categories;
create trigger trg_categories_guard_person_change
before update of person_id, owner_user_id on public.categories
for each row execute function public.guard_category_person_change();

create or replace function public.guard_draft_person_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (new.person_id <> old.person_id or new.owner_user_id <> old.owner_user_id)
     and exists (select 1 from public.transactions t
                 where t.draft_id = old.id
                   and (t.person_id <> new.person_id
                        or t.owner_user_id <> new.owner_user_id)) then
    raise exception 'DRAFT_IN_USE: scan draft is used by transactions of another person/owner'
      using errcode = '23503';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_scan_drafts_guard_person_change on public.scan_drafts;
create trigger trg_scan_drafts_guard_person_change
before update of person_id, owner_user_id on public.scan_drafts
for each row execute function public.guard_draft_person_change();

-- ============================================================
-- 3) منع تزوير تفعيل المشاركة
-- التغيير الوحيد المسموح في status/viewer_user_id:
--   pending + viewer فارغ  ->  active + viewer هو صاحب
--   الإيميل المدعو نفسه وإيميله مؤكد وليس المالك.
-- هذا هو بالضبط ما تفعله claim_person_shares (security
-- definer)، فلا تنكسر، وأي تزوير لشخص آخر يُرفض حتى لو
-- مُنحت صلاحية UPDATE من جديد. الدالة security definer
-- لقراءة auth.users للتحقق فقط، ولا تكتب شيئًا.
-- ============================================================
create or replace function public.guard_person_share_update()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.person_id <> old.person_id
     or new.owner_user_id <> old.owner_user_id
     or new.viewer_email <> old.viewer_email then
    raise exception 'SHARE_IMMUTABLE: Cancel the share and create a new invite instead'
      using errcode = '22023';
  end if;

  if new.status is distinct from old.status
     or new.viewer_user_id is distinct from old.viewer_user_id then
    if not (
      old.status = 'pending'
      and old.viewer_user_id is null
      and new.status = 'active'
      and new.viewer_user_id is not null
      and new.viewer_user_id <> new.owner_user_id
      and exists (
        select 1 from auth.users u
        where u.id = new.viewer_user_id
          and lower(u.email) = new.viewer_email
          and u.email_confirmed_at is not null
      )
    ) then
      raise exception 'SHARE_ACTIVATION_FORBIDDEN: shares activate only via bind/claim with a confirmed matching email'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- إعادة إنشاء الـ trigger (لو جدول المشاركة موجود)
do $$
begin
  if to_regclass('public.person_shares') is null then
    raise exception 'MISSING_PERSON_SHARES: run band-supabase-all-in-one.sql (or band-share-viewer.sql) before this migration'
      using errcode = '42P01';
  end if;
end;
$$;

drop trigger if exists trg_person_shares_guard on public.person_shares;
create trigger trg_person_shares_guard
before update on public.person_shares
for each row execute function public.guard_person_share_update();

-- الواجهة لا تحتاج UPDATE على المشاركات (إنشاء/عرض/حذف فقط).
-- سحبها يغلق باب التزوير المباشر أصلًا؛ claim تعمل بـ
-- security definer فلا تتأثر، وbind تعمل عند INSERT.
revoke update on table public.person_shares from authenticated;
revoke all on table public.person_shares from anon;

-- ============================================================
-- 4) confirm_scan_draft — نوع لكل بند + حدود + بصمة اختيارية
-- التوافق: نفس الاسم ونفس أول 4 معاملات ونفس الإرجاع؛
-- المعامل الخامس اختياري. البند بلا tx_type = expense كما قبل.
-- cash_in بلا category أبدًا (لا من البند ولا الافتراضي).
-- ============================================================
drop function if exists public.confirm_scan_draft(uuid, jsonb, uuid, timestamptz);

create or replace function public.confirm_scan_draft(
  p_draft_id uuid,
  p_items jsonb default null,
  p_default_category_id uuid default null,
  p_occurred_at timestamptz default now(),
  p_content_fingerprint text default null
)
returns table (
  draft_id uuid,
  inserted_count integer,
  total_amount_minor bigint,
  transaction_ids uuid[]
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_draft public.scan_drafts%rowtype;
  v_items jsonb;
  v_item jsonb;
  v_tx_type text;
  v_cat_id uuid;
  v_amount bigint;
  v_desc text;
  v_confirmed boolean;
  v_occurred_at timestamptz;
  v_tx_id uuid;
  v_tx_ids uuid[] := '{}';
  v_count integer := 0;
  v_total bigint := 0;
  v_fingerprint text := nullif(lower(trim(coalesce(p_content_fingerprint, ''))), '');
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;

  if v_fingerprint is not null and v_fingerprint !~ '^[0-9a-f]{32,128}$' then
    raise exception 'INVALID_FINGERPRINT: content fingerprint must be 32-128 hex characters'
      using errcode = '22023';
  end if;

  select *
  into v_draft
  from public.scan_drafts
  where id = p_draft_id
    and owner_user_id = v_uid
  for update;

  if not found then
    raise exception 'DRAFT_NOT_FOUND: Draft not found or not owned by current user' using errcode = 'P0002';
  end if;

  if v_draft.status <> 'draft' then
    raise exception 'DRAFT_ALREADY_PROCESSED: Draft status is %', v_draft.status using errcode = 'P0001';
  end if;

  -- منع تكرار استيراد نفس المحتوى عند إرسال بصمة
  if v_fingerprint is not null and exists (
    select 1 from public.scan_drafts d
    where d.owner_user_id = v_uid
      and d.id <> v_draft.id
      and d.status = 'confirmed'
      and d.content_fingerprint = v_fingerprint
  ) then
    raise exception 'DUPLICATE_IMPORT: this content was already confirmed before'
      using errcode = '23505';
  end if;

  v_items := coalesce(p_items, v_draft.items);

  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'EMPTY_DRAFT_ITEMS: Draft contains no items to confirm' using errcode = '22023';
  end if;

  if jsonb_array_length(v_items) > 500 then
    raise exception 'TOO_MANY_ITEMS: at most 500 items per draft confirmation'
      using errcode = '22023';
  end if;

  if p_default_category_id is not null and not exists (
    select 1
    from public.categories c
    where c.id = p_default_category_id
      and c.owner_user_id = v_uid
      and c.person_id = v_draft.person_id
  ) then
    raise exception 'INVALID_CATEGORY_OWNERSHIP: Default category does not match person/owner' using errcode = '42501';
  end if;

  for v_item in select value from jsonb_array_elements(v_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'INVALID_ITEM: each item must be an object' using errcode = '22023';
    end if;

    begin
      v_confirmed := coalesce((v_item ->> 'confirmed')::boolean, true);
    exception when others then
      raise exception 'INVALID_CONFIRMED: confirmed must be true or false' using errcode = '22023';
    end;

    if not v_confirmed then
      continue;
    end if;

    v_tx_type := coalesce(
      nullif(trim(coalesce(v_item ->> 'tx_type', '')), ''),
      nullif(trim(coalesce(v_item ->> 'txType', '')), ''),
      'expense'
    );
    if v_tx_type not in ('expense', 'cash_in') then
      raise exception 'INVALID_TX_TYPE: tx_type must be expense or cash_in' using errcode = '22023';
    end if;

    begin
      v_amount := coalesce(
        nullif(v_item ->> 'amountMinor', '')::bigint,
        nullif(v_item ->> 'amount_minor', '')::bigint
      );
    exception when others then
      raise exception 'INVALID_AMOUNT: Each confirmed item must have amount_minor > 0' using errcode = '22023';
    end;

    if v_amount is null or v_amount <= 0 or v_amount > 100000000000000 then
      raise exception 'INVALID_AMOUNT: amount_minor must be between 1 and 100000000000000'
        using errcode = '22023';
    end if;

    v_desc := trim(coalesce(v_item ->> 'description', ''));
    if length(v_desc) > 2000 then
      raise exception 'INVALID_DESCRIPTION: description is too long' using errcode = '22023';
    end if;

    if v_tx_type = 'cash_in' then
      -- أي category صريح مع cash_in خطأ، والافتراضي لا يُطبَّق
      if nullif(v_item ->> 'categoryId', '') is not null
         or nullif(v_item ->> 'category_id', '') is not null then
        raise exception 'CASH_IN_CATEGORY: cash_in items cannot have a category'
          using errcode = '22023';
      end if;
      v_cat_id := null;
    else
      begin
        v_cat_id := coalesce(
          nullif(v_item ->> 'categoryId', '')::uuid,
          nullif(v_item ->> 'category_id', '')::uuid,
          p_default_category_id,
          v_draft.category_id
        );
      exception when others then
        raise exception 'INVALID_CATEGORY: category_id must be a valid uuid' using errcode = '22023';
      end;

      if v_cat_id is not null and not exists (
        select 1
        from public.categories c
        where c.id = v_cat_id
          and c.owner_user_id = v_uid
          and c.person_id = v_draft.person_id
      ) then
        raise exception 'INVALID_CATEGORY_OWNERSHIP: Category % does not match person/owner', v_cat_id using errcode = '42501';
      end if;
    end if;

    begin
      v_occurred_at := coalesce(
        nullif(v_item ->> 'occurredAt', '')::timestamptz,
        nullif(v_item ->> 'occurred_at', '')::timestamptz,
        nullif(v_item ->> 'date', '')::timestamptz,
        p_occurred_at
      );
    exception when others then
      raise exception 'INVALID_DATE: Item date must be a valid date' using errcode = '22023';
    end;

    if v_occurred_at is null
       or v_occurred_at < timestamptz '1900-01-01'
       or v_occurred_at > timestamptz '2100-01-01' then
      raise exception 'INVALID_DATE: Item date is out of range' using errcode = '22023';
    end if;

    if v_total > 90000000000000000 - v_amount then
      raise exception 'TOTAL_TOO_LARGE: draft total exceeds the safe limit'
        using errcode = '22023';
    end if;

    insert into public.transactions (
      owner_user_id, person_id, category_id, draft_id,
      tx_type, amount_minor, description, occurred_at, source
    )
    values (
      v_uid, v_draft.person_id, v_cat_id, v_draft.id,
      v_tx_type, v_amount,
      coalesce(nullif(v_desc, ''), 'بند من كشف ممسوح'),
      v_occurred_at, 'ocr_confirmed'
    )
    returning id into v_tx_id;

    v_tx_ids := array_append(v_tx_ids, v_tx_id);
    v_count := v_count + 1;
    v_total := v_total + v_amount;
  end loop;

  if v_count = 0 then
    raise exception 'NO_CONFIRMED_ITEMS: At least one item must be confirmed' using errcode = '22023';
  end if;

  update public.scan_drafts
  set
    status = 'confirmed',
    items = v_items,
    category_id = coalesce(p_default_category_id, category_id),
    content_fingerprint = coalesce(v_fingerprint, content_fingerprint),
    confirmed_at = now()
  where id = v_draft.id
    and owner_user_id = v_uid;

  return query
  select v_draft.id, v_count, v_total, v_tx_ids;
end;
$$;

revoke all on function public.confirm_scan_draft(uuid, jsonb, uuid, timestamptz, text) from public;
revoke all on function public.confirm_scan_draft(uuid, jsonb, uuid, timestamptz, text) from anon;
grant execute on function public.confirm_scan_draft(uuid, jsonb, uuid, timestamptz, text) to authenticated;

-- ============================================================
-- 1) restore_backup — استعادة ذرية بتحقق كامل قبل الحذف
-- security invoker: RLS يطبق، وكل كتابة بـ owner = auth.uid()
-- فقط، فلا كتابة لغير المالك حتى لو النسخة من حساب آخر
-- (ownerUserId في النسخة يُتجاهل عمدًا).
-- بصمة meta.checksum: الواجهة تتحقق منها قبل النداء (canonical
-- JSON في المتصفح لا يُعاد حسابه هنا)؛ هنا يُتحقق من شكلها
-- ومن كل البنية والعلاقات والقيم. أي خطأ = لا حذف ولا إدخال.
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
  if v_version not in (1, 2) then
    raise exception 'INVALID_BACKUP: unsupported schemaVersion % (supported: 1, 2)', v_version
      using errcode = '22023';
  end if;
  if v_version = 2 and coalesce(v_meta ->> 'scope', '') <> 'user_account' then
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
  if jsonb_typeof(v_persons) is distinct from 'array'
     or jsonb_typeof(v_categories) is distinct from 'array'
     or jsonb_typeof(v_transactions) is distinct from 'array'
     or jsonb_typeof(v_drafts) is distinct from 'array' then
    raise exception 'INVALID_BACKUP: persons/categories/transactions/scanDrafts must be arrays'
      using errcode = '22023';
  end if;
  v_count_persons := jsonb_array_length(v_persons);
  v_count_categories := jsonb_array_length(v_categories);
  v_count_transactions := jsonb_array_length(v_transactions);
  v_count_drafts := jsonb_array_length(v_drafts);
  if v_count_persons > 5000 or v_count_categories > 20000
     or v_count_drafts > 5000 or v_count_transactions > 100000 then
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
      set numerals = excluded.numerals,
          theme = excluded.theme,
          currency = excluded.currency,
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
      'scanDrafts', v_count_drafts
    ),
    'personSharesRemoved', v_shares_removed
  );
end;
$$;

revoke all on function public.restore_backup(jsonb) from public;
revoke all on function public.restore_backup(jsonb) from anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

-- ============================================================
-- 5) فهارس أداء إضافية (دون تكرار الموجود في all-in-one)
-- الموجود أصلًا: persons(owner,created), categories(owner,
-- person,sort), drafts(owner,person,status), tx(owner,person,
-- time,seq), tx(owner,category,time), shares unique(person,
-- email), shares(owner,person), shares(viewer), shares(email
-- pending). الجديد يخدم: قراءة المتابع بالشخص فقط، حذف
-- الشخص بالتسلسل، جلب مسودة/حركاتها، وحالة المسودات.
-- ============================================================
create index if not exists idx_categories_person
  on public.categories (person_id);
create index if not exists idx_scan_drafts_person
  on public.scan_drafts (person_id);
create index if not exists idx_transactions_person_time
  on public.transactions (person_id, occurred_at asc, seq asc);
create index if not exists idx_transactions_owner_draft
  on public.transactions (owner_user_id, draft_id)
  where draft_id is not null;
create index if not exists idx_transactions_owner_type_time
  on public.transactions (owner_user_id, tx_type, occurred_at desc);
create index if not exists idx_scan_drafts_owner_status_created
  on public.scan_drafts (owner_user_id, status, created_at desc);
create index if not exists idx_person_shares_viewer_active
  on public.person_shares (viewer_user_id, person_id)
  where status = 'active' and viewer_user_id is not null;

-- ============================================================
-- 2-ب) Composite FKs — بعد فحص صريح للبيانات الحالية
-- لو وُجدت مخالفات قديمة، يتوقف هذا القسم برسالة واضحة
-- بالأعداد ولا يغيّر أي بيانات (لا تصفير صامت). الأقسام
-- السابقة تكون قد طُبقت إن شُغّل الملف عبارةً عبارة،
-- والـ triggers تمنع مخالفات جديدة؛ أصلح الصفوف المخالفة
-- يدويًا ثم أعد تشغيل الملف كله (قابل لإعادة التشغيل).
-- تشخيص يدوي (للمراجعة فقط):
--   select t.id, t.person_id, c.person_id as category_person
--   from public.transactions t
--   join public.categories c on c.id = t.category_id
--   where c.person_id <> t.person_id or c.owner_user_id <> t.owner_user_id;
--   -- وبالمثل scan_drafts/category و transactions/draft.
-- ============================================================
do $$
declare
  v_tx_cat bigint;
  v_draft_cat bigint;
  v_tx_draft bigint;
begin
  select count(*) into v_tx_cat
  from public.transactions t
  join public.categories c on c.id = t.category_id
  where c.person_id <> t.person_id or c.owner_user_id <> t.owner_user_id;

  select count(*) into v_draft_cat
  from public.scan_drafts d
  join public.categories c on c.id = d.category_id
  where c.person_id <> d.person_id or c.owner_user_id <> d.owner_user_id;

  select count(*) into v_tx_draft
  from public.transactions t
  join public.scan_drafts d on d.id = t.draft_id
  where d.person_id <> t.person_id or d.owner_user_id <> t.owner_user_id;

  if v_tx_cat > 0 or v_draft_cat > 0 or v_tx_draft > 0 then
    raise exception 'EXISTING_RELATION_VIOLATIONS: transactions/category=%, scan_drafts/category=%, transactions/draft=%. Fix these rows manually (no data was changed), then re-run this file.',
      v_tx_cat, v_draft_cat, v_tx_draft
      using errcode = '23503';
  end if;
end;
$$;

-- مفاتيح فريدة مركبة تسمح بالـ FKs المركبة
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'uq_categories_id_person_owner'
                   and conrelid = 'public.categories'::regclass) then
    alter table public.categories
      add constraint uq_categories_id_person_owner
      unique (id, person_id, owner_user_id);
  end if;
  if not exists (select 1 from pg_constraint
                 where conname = 'uq_scan_drafts_id_person_owner'
                   and conrelid = 'public.scan_drafts'::regclass) then
    alter table public.scan_drafts
      add constraint uq_scan_drafts_id_person_owner
      unique (id, person_id, owner_user_id);
  end if;
end;
$$;

-- استبدال FKs المالك فقط بمركبة (شخص+مالك).
-- on delete set null (category_id) يحتاج PostgreSQL 15+
-- (Supabase الحالي 15+). حذف البند/المسودة يصفّر الربط فقط
-- ولا يمس person_id.
alter table public.transactions
  drop constraint if exists fk_tx_category_owner;
alter table public.transactions
  drop constraint if exists fk_tx_category_person_owner;
alter table public.transactions
  add constraint fk_tx_category_person_owner
  foreign key (category_id, person_id, owner_user_id)
  references public.categories (id, person_id, owner_user_id)
  on delete set null (category_id);

alter table public.transactions
  drop constraint if exists fk_tx_draft_owner;
alter table public.transactions
  drop constraint if exists fk_tx_draft_person_owner;
alter table public.transactions
  add constraint fk_tx_draft_person_owner
  foreign key (draft_id, person_id, owner_user_id)
  references public.scan_drafts (id, person_id, owner_user_id)
  on delete set null (draft_id);

alter table public.scan_drafts
  drop constraint if exists fk_drafts_category_owner;
alter table public.scan_drafts
  drop constraint if exists fk_drafts_category_person_owner;
alter table public.scan_drafts
  add constraint fk_drafts_category_person_owner
  foreign key (category_id, person_id, owner_user_id)
  references public.categories (id, person_id, owner_user_id)
  on delete set null (category_id);

-- ============================================================
-- نهاية إصلاحات التدقيق
-- ============================================================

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
