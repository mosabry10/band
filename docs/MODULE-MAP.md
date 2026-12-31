# خريطة أجزاء بند — نسخة التجربة

تاريخ الخريطة: 2026-12-31. الفرع: experiment-edits. دي خريطة وصفية بس، من غير نقل ملفات.

## الواجهة الرئيسية (المالك)

- `index.html` + `app-core.js`: هيكل الصفحة وأدوات مشتركة وحسابات واشتراك.
- `login.js`: تسجيل الدخول وإنشاء الحساب.
- `home.js`: الرئيسية والتنبيهات والبحث السريع.
- `people.js` + `person.js`: الأشخاص وصفحة الشخص.
- `movements.js` + `owner/category-movements.js`: الحركات وإضافة وتعديل حركة.
- `reports.js` + `xlsx.js`: التقارير والتصدير والطباعة.
- `more.js` + `account-settings.js` + `employees/defaults.js` + `employees/auth-client.js` (استدعاء دالة مصادقة الموظف وتجديد الجلسة) + `employees-access.js` + `app-extras.js`: المزيد والإعدادات والموظفون من جهة المالك.
- `i18n.js`: الترجمة إنجليزي/عربي من غير ترجمة بيانات المستخدم.

## أجزاء المالك الداخلية `owner/`

- `lazy.js`: تحميل الحزم عند الحاجة (people/person/movements/reports/invoices/inventory/more/notifications/actions).
- `core-access.js`: ربط الوحدات ببعضها وتمرير الاعتماديات، وده أكبر نقطة تشابك.
- `data.js`: تحميل البيانات من Supabase والمجاميع والبحث في النطاقات.
- `navigation-shell.js`: التنقل والهيدر والسايدبار والشريط السفلي.
- `person-ledger.js`: دفتر الشخص والقفل والمشاركة والدعوات.
- `invoices.js` + `invoices-hub.js`: الفواتير.
- `inventory.js`: المخزون.
- `backup-scan.js`: النسخ الاحتياطي ومسح الكشوف.
- `settings-employee.js` + `shared.js` + `boot.js`: إعدادات ودخول الموظف وأدوات مشتركة وبدء التشغيل.

## الموظف `employee/`

- `emp-core.js` أساس، و`emp-home/accounts/account/movements/expense/invoices/inventory/myaccount/waiting.js` شاشات منفصلة.

## الأدمن `admin/` + `admin.html` + `admin.js` + `admin-i18n.js`

- أقسام منفصلة: overview/users/packages/promos/announcements/features/more/mfa، وملفات أحداث منفصلة لكل قسم، و`admin/lazy.js` للتحميل الكسول.

## التنسيقات `css/`

- أساس `base.css`، وملف لكل منطقة (home/people/person/movements/reports/more/invoices/inventory/employee/login/search/sidebar-home/desktop).
- ملفات قديمة لسه موجودة: `people-person-legacy.css` و`invoices-reports-legacy.css` و`inventory-header-legacy.css` و`responsive-admin.css` — تتنضف قسم قسم باختبار بعد كل قسم.

## قاعدة البيانات `sql/`

- 68 ملف SQL. لسه مفيش خريطة مطبّق/تاريخي/رجوع لكل ملف، ودي أخطر نقطة قبل النقل للأصلي.
- اختبارات SQL محلية في `tests/run-*-sql.py` على PostgreSQL محلي مؤقت.

## الاختبارات `tests/`

- `npm test`: اختبارات أساسية سريعة.
- `npm run test:gate`: بوابة واحدة تشغّل الأساسي وكل اختبارات DOM واحد واحد وتطلع ملخص ناجح/واقع.
- اختبارات SQL المحلية منفصلة لأنها محتاجة PostgreSQL.

## نقاط التشابك المعروفة

- حالة مشتركة عامة واعتماديات مباشرة بين ملفات المالك.
- استدعاءات Supabase مباشرة في ملفات كتير بدل طبقة بيانات واحدة.
- أرقام نسخ أصول كتير مختلفة (`?v=...` حوالي 29 صيغة) — تتوحد في خطوة لوحدها.
- أكبر ملفات: `employees-access.js` و`app-core.js` و`owner/data.js` و`owner/person-ledger.js`.
