# فهرس ملفات بند Band

## الواجهة في الجذر
- `index.html` — صفحة البرنامج وروابط الأصول وCSP.
- `app-core.js` — الدوال النقية (مبالغ/تواريخ/OCR/دعوات/معاينة مخزون) بلا DOM؛ تُحمَّل قبل `app.js` (البند ٦، `docs/APP-SPLIT-PLAN.md`).
- `app.js` — إقلاع صغير فقط: تهيئة وحدات الصفحات ثم بدء الجلسة.
- `owner/` — وحدات صاحب الحساب بالمسؤولية: الوصول، الإعدادات والموظف، البيانات، التنقل، الفواتير، الشخص والدفتر، المخزون، البنود والحركات، النسخ والمسح، الإقلاع.
- `i18n.js` — نصوص العربية الفصحى والإنجليزية واتجاه الواجهة.
- `xlsx.js` — إنشاء ملف Excel متعدد الأوراق بهوية بند.
- `css/base.css` وملفات `css/*legacy.css` و`css/ledger.css` و`css/sidebar-home.css` و`css/responsive-admin.css` — تنسيقات مقسمة بالمسؤولية وبنفس ترتيب التحميل السابق.
- `theme-init.js` — تطبيق الثيم قبل الرسم لمنع الوميض.
- `admin.html` — هيكل لوحة الإدارة فقط، و`admin/templates/` قوالب كل تبويب، و`admin/` وحدات كل تبويب وتحكماته، و`admin.js` إقلاع صغير. إعادة التصميم المعتمدة خطوة منفصلة لاحقة.
- `package.json` و`package-lock.json` — أوامر الاختبار واعتمادية `jsdom` للتطوير فقط.

## الأصول والمكتبات
- `assets/logo.png` — شعار بند المختار.
- `assets/favicon-32.png`, `assets/favicon-192.png`, `assets/favicon-512.png`, `assets/apple-touch-icon.png` — أيقونات المتصفح والهاتف.
- `assets/og-preview.png` — صورة معاينة الرابط عند المشاركة.
- `vendor/supabase.min.js` — مكتبة Supabase للمتصفح.

## قاعدة البيانات
- `docs/SQL-MIGRATION-REGISTRY.md` — سجل مرقم لكل ملف SQL: اتشغل إمتى وعلى الأصلية ولا «التجربه» ولا لسه.
- `docs/SQL-RUN-CHECKLIST-EXPERIMENT.md` — قائمة تشغيل واحدة مرتبة لملفات SQL الواقفة على «التجربه» (خطوات 19–24) بروابطها ونتيجة كل واحدة المتوقعة (البند ٩).
- `docs/MIGRATION-TO-ORIGINAL-PLAN.md` — خطة نقل التجربة للأصلية بمراحل صغيرة، كل مرحلة بموافقة محمد ونسخة مجربة الاسترجاع وطريقة رجوع؛ خطة بس، ما اتنقلش حاجة (البند ١٠).
- `sql/band-audit-fixes.sql` — إصلاحات التدقيق والاستعادة الذرية والصلاحيات.
- `sql/band-hardening.sql` — تقوية إضافية للصلاحيات والدوال.
- `sql/band-invite-links.sql` — روابط دعوة المتابعة.
- `sql/band-invite-links-fix.sql` — إصلاح مسار `pgcrypto` في Supabase.
- `sql/band-strict-readonly-viewer.sql` — فرض المتابعة للقراءة فقط والعزل الكامل.
- `sql/band-scoped-invite-claim.sql` — تفعيل دعوة بريد واحدة محددة فقط وإيقاف التفعيل الجماعي عند الدخول؛ لم يُشغّل إنتاجيًا بعد.
- `sql/band-invoices.sql` — فواتير لكل حساب وملفات خاصة؛ لم يُشغّل إنتاجيًا بعد.
- `sql/band-admin-stats.sql` — إحصاءات مستخدمين مجمعة لصاحب البرنامج فقط، دون بيانات مالية؛ شُغّل إنتاجيًا في 2026-12-21.
- `sql/band-admin-users.sql` — قائمة المستخدمين الأولى؛ يستبدلها `band-admin-suite.sql` ولا تُشغّل بعده.
- `sql/band-admin-suite.sql` و`.txt` — لوحة الإدارة الكاملة والدعم والصيانة والصلاحيات والنسخ والمحذوفات والاشتراكات المستقبلية؛ لم يُشغّل إنتاجيًا بعد.
- `sql/archive/band-viewer-permissions-fix.sql` — ملف مستبدل بملف strict-readonly؛ لا يُشغّل من جديد.
- `sql/band-phase1-workspace-foundation.sql` — Phase 1 في نسخة تجربة وتعديلات فقط: أساس مساحات العمل والمحاسبة دون قيود أو تحويل حركات تاريخية؛ لم يُشغّل على الإنتاج.
- `sql/band-phase1-workspace-foundation-rollback.sql` — رجوع Phase 1 فقط مع الحفاظ على بيانات العُهد.

## الاختبارات
- `tests/run-tests.js` — اختبارات Node للحسابات والمبالغ والترجمة وExcel والعيوب.
- `tests/dom-navigation.js` — التنقل وزر الرجوع والدخول للرئيسية.
- `tests/dom-bulk-amounts.js` — جمع المبالغ القديمة والتواريخ.
- `tests/dom-scan-review.js` — مراجعة المسح قبل الحفظ.
- `tests/dom-category-search.js` — البحث داخل البند.
- `tests/dom-share-invite.js` — المشاركة والدعوات ومتابعو الحساب.
- `tests/dom-language.js` — العربية/الإنجليزية وعدم ترجمة بيانات المستخدم.
- `tests/dom-category-print.js` — طباعة بند واحد فقط والمتابع للقراءة فقط.
- `tests/dom-admin-stats.js` — لوحة الإدارة المنفصلة للمالك فقط، ورفض المستخدم العادي والمتابع، وغياب الإدارة عن برنامج بند الأساسي.
- `tests/dom-invoices.js` — فاتورة بصورة فقط وفاتورة كاملة ومتابع للقراءة فقط.
- `tests/band-invoices-tests.sql` — RLS الفواتير والملفات الخاصة محليًا.
- `tests/band-admin-stats-tests.sql` — اختبارات دالة إحصاءات الإدارة ورفض غير المالك وanon محليًا.
- `tests/band-admin-suite-tests.sql` — اختبارات PostgreSQL محلية للوحة الإدارة الكاملة وأدوار المساعدين.
- `tests/band-strict-readonly-viewer-tests.sql` — اختبارات RLS محلية.
- `tests/run-phase1-sql.py` — تشغيل Phase 1 وrollback وإعادة التطبيق على PostgreSQL محلي مؤقت.
- `tests/band-phase1-*.sql` — fixture وseed واختبارات مساحات العمل وRLS والمتابع والعزل والرجوع.

## التوثيق
- `README.md` — شرح المشروع والتشغيل والاختبارات بالعربية والإنجليزية.
- `docs/FILE-INDEX.md` — هذا الفهرس.
- `docs/CHANGELOG.md` — سجل التعديلات.
- `docs/PRE-RELEASE-CHECKLIST.md` — ما اختُبر وما يزال يحتاج اختبارًا حقيقيًا.
- `docs/PHASE0-AUDIT-AND-PLAN.md` — تدقيق وخطة تطوير بند في نسخة تجربة وتعديلات.
- `docs/PHASE1-WORKSPACE-FOUNDATION.md` — تقرير تسليم Phase 1 وحدودها وطريقة الرجوع.
- `sql/README.md` — ترتيب ملفات SQL وحالتها.
- `tests/README.md` — طريقة تشغيل الاختبارات وحدودها.
