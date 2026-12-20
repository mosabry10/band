# بند Band

## العربية

**بند** تطبيق ويب لإدارة العُهد والمصروفات بحسابات مستقلة لكل شخص، وبنود مصروفات، ودفتر حركات تراكمي، وتقارير وطباعة وتصدير Excel، ومسح أوراق بمراجعة قبل الحفظ، ومشاركة حساب للمتابعة للقراءة فقط.

- الموقع: https://mosabry10.github.io/band/
- المستودع: https://github.com/mosabry10/band
- الواجهة: HTML/CSS/JavaScript ثابتة على GitHub Pages.
- الحسابات وقاعدة البيانات: Supabase Auth + PostgreSQL Row Level Security.
- اللغات: العربية الفصحى RTL والإنجليزية LTR.
- لا يحتوي المستودع على كلمات سر أو `service_role` أو بيانات مالية شخصية؛ الموجود في الواجهة هو المفتاح العام القابل للنشر فقط، والحماية تعتمد على تسجيل الدخول وRLS.

### التشغيل محليًا

```bash
python3 -m http.server 8000
```

ثم افتح `http://localhost:8000/`. تسجيل الدخول والبيانات يحتاجان مشروع Supabase المضبوط للبرنامج واتصالًا بالإنترنت.

### الاختبارات

```bash
npm install
npm test
npm run test:dom
```

اختبارات DOM تستخدم `jsdom`. اختبارات SQL المحلية موجودة في `tests/` وتحتاج PostgreSQL محليًا يحاكي Supabase؛ لا تشغّل أي SQL إنتاجي دون نسخة احتياطية وموافقة صريحة.

### خريطة المجلدات

- `index.html`, `app.js`, `i18n.js`, `xlsx.js`, `styles.css`, `theme-init.js` — كود الواجهة في الجذر حتى يعمل GitHub Pages مباشرة.
- `assets/` — الشعار والأيقونات وصورة المشاركة.
- `vendor/` — مكتبة Supabase المضمّنة للواجهة.
- `sql/` — ترحيلات قاعدة البيانات الحالية، و`sql/archive/` للملفات المستبدلة.
- `tests/` — اختبارات Node وDOM وSQL.
- `docs/` — سجل التعديلات وقائمة ما قبل النشر وفهرس الملفات.

التفاصيل الكاملة في [`docs/FILE-INDEX.md`](docs/FILE-INDEX.md)، وحالة النشر في [`docs/PRE-RELEASE-CHECKLIST.md`](docs/PRE-RELEASE-CHECKLIST.md).

### الأمان والمشاركة

- كل مستخدم له مساحة خاصة معزولة بـRLS.
- المتابع يرى الحساب المشترك معه فقط للقراءة، ولا يستطيع تعديله أو إعادة مشاركته.
- المتابع يستطيع استخدام بند وإدارة حساباته الخاصة، ومن يدعوهم لا يرون الحساب المشترك معه.
- المسح لا يحفظ تلقائيًا؛ لا بد من مراجعة وتأكيد.
- بصمة النسخة الاحتياطية تكشف تلف الملف، ولا تثبت الملكية ولا تمنع التلاعب.

## English

**Band** is a web app for cash advances and expenses: independent person accounts, expense categories, a cumulative ledger, reports, printing, Excel export, reviewed OCR scanning, and strict read-only account sharing.

- Live site: https://mosabry10.github.io/band/
- Repository: https://github.com/mosabry10/band
- Frontend: static HTML/CSS/JavaScript on GitHub Pages.
- Accounts and database: Supabase Auth + PostgreSQL Row Level Security.
- Languages: Arabic RTL and English LTR.
- This repository contains no passwords, `service_role` key, or personal financial data. The frontend contains only the publishable key; protection depends on authentication and RLS.

### Run locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/`. Sign-in and data require the configured Supabase project and an internet connection.

### Tests

```bash
npm install
npm test
npm run test:dom
```

DOM tests use `jsdom`. Local SQL tests live in `tests/` and need a local PostgreSQL instance simulating Supabase. Never run production SQL without a backup and explicit approval.

### Repository map

- Root frontend files stay at the repository root so GitHub Pages serves them directly.
- `assets/` contains the logo, icons, and share image.
- `vendor/` contains the bundled Supabase browser library.
- `sql/` contains current database migrations; `sql/archive/` contains superseded files.
- `tests/` contains Node, DOM, and SQL tests.
- `docs/` contains the changelog, release checklist, and file index.
