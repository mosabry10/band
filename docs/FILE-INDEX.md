# فهرس ملفات بند Band

## الواجهة في الجذر
- `index.html` — صفحة البرنامج وروابط الأصول وCSP.
- `app.js` — منطق الحسابات والبنود والحركات والتقارير والمشاركة والمسح والنسخ الاحتياطي.
- `i18n.js` — نصوص العربية الفصحى والإنجليزية واتجاه الواجهة.
- `xlsx.js` — إنشاء ملف Excel متعدد الأوراق بهوية بند.
- `styles.css` — الهوية والألوان والوضع الليلي والموبايل والطباعة.
- `theme-init.js` — تطبيق الثيم قبل الرسم لمنع الوميض.
- `package.json` و`package-lock.json` — أوامر الاختبار واعتمادية `jsdom` للتطوير فقط.

## الأصول والمكتبات
- `assets/logo.png` — شعار بند المختار.
- `assets/favicon-32.png`, `assets/favicon-192.png`, `assets/favicon-512.png`, `assets/apple-touch-icon.png` — أيقونات المتصفح والهاتف.
- `assets/og-preview.png` — صورة معاينة الرابط عند المشاركة.
- `vendor/supabase.min.js` — مكتبة Supabase للمتصفح.

## قاعدة البيانات
- `sql/band-audit-fixes.sql` — إصلاحات التدقيق والاستعادة الذرية والصلاحيات.
- `sql/band-hardening.sql` — تقوية إضافية للصلاحيات والدوال.
- `sql/band-invite-links.sql` — روابط دعوة المتابعة.
- `sql/band-invite-links-fix.sql` — إصلاح مسار `pgcrypto` في Supabase.
- `sql/band-strict-readonly-viewer.sql` — فرض المتابعة للقراءة فقط والعزل الكامل.
- `sql/archive/band-viewer-permissions-fix.sql` — ملف مستبدل بملف strict-readonly؛ لا يُشغّل من جديد.

## الاختبارات
- `tests/run-tests.js` — اختبارات Node للحسابات والمبالغ والترجمة وExcel والعيوب.
- `tests/dom-navigation.js` — التنقل وزر الرجوع والدخول للرئيسية.
- `tests/dom-bulk-amounts.js` — جمع المبالغ القديمة والتواريخ.
- `tests/dom-scan-review.js` — مراجعة المسح قبل الحفظ.
- `tests/dom-category-search.js` — البحث داخل البند.
- `tests/dom-share-invite.js` — المشاركة والدعوات ومتابعو الحساب.
- `tests/dom-language.js` — العربية/الإنجليزية وعدم ترجمة بيانات المستخدم.
- `tests/dom-category-print.js` — طباعة بند واحد فقط والمتابع للقراءة فقط.
- `tests/band-strict-readonly-viewer-tests.sql` — اختبارات RLS محلية.

## التوثيق
- `README.md` — شرح المشروع والتشغيل والاختبارات بالعربية والإنجليزية.
- `docs/FILE-INDEX.md` — هذا الفهرس.
- `docs/CHANGELOG.md` — سجل التعديلات.
- `docs/PRE-RELEASE-CHECKLIST.md` — ما اختُبر وما يزال يحتاج اختبارًا حقيقيًا.
- `sql/README.md` — ترتيب ملفات SQL وحالتها.
- `tests/README.md` — طريقة تشغيل الاختبارات وحدودها.
