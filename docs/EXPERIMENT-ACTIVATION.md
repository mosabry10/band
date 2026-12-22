# بند Band — تفعيل نسخة تجربة وتعديلات على مشروع «التجربه»

> **نسخة تجربة وتعديلات فقط.** كل ما هنا يخص مشروع Supabase المنفصل
> «التجربه» (`xiftdvnqpasdclnvnkmh`) فقط. لا تشغّل أي ملف من هذه
> القائمة على مشروع الإنتاج، ولا تضع رابط/مفتاح الإنتاج في هذه النسخة.

- مشروع التجربة: https://supabase.com/dashboard/project/xiftdvnqpasdclnvnkmh
- SQL Editor: https://supabase.com/dashboard/project/xiftdvnqpasdclnvnkmh/sql/new
- رابط المشروع: `https://xiftdvnqpasdclnvnkmh.supabase.co`

## قبل التشغيل

1. سجّل حساب المالك أولًا في نسخة التجربة بنفس بريد حساب بند الأصلي،
   لأن خطوة 7 (`band-admin-stats`) تزرع صلاحية المالك بمطابقة بصمة
   البريد. لو شغّلت SQL قبل التسجيل، أعد تشغيل خطوة 7 بعد التسجيل.
2. ضع المفتاح العام لمشروع «التجربه» في `experiment-config.js`
   (Settings → API Keys → Publishable key) بدل
   `REPLACE_WITH_EXPERIMENT_PUBLISHABLE_KEY`. هذا الملف هو المكان
   الوحيد للرابط والمفتاح في نسخة التجربة.
3. شغّل الملفات بالترتيب التالي واحدًا واحدًا في SQL Editor، وانتظر
   نجاح كل ملف قبل التالي. روابط `.txt` هي نسخ مطابقة لملفات `.sql`
   لسهولة النسخ في المتصفح.

## ترتيب التشغيل

| # | الملف | الرابط |
|---|-------|--------|
| 1 | الأساس للقاعدة الفاضية | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-experiment-bootstrap.txt |
| 2 | إصلاحات التدقيق | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-audit-fixes.txt |
| 3 | التقوية | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-hardening.txt |
| 4 | روابط الدعوة | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-invite-links.txt |
| 5 | إصلاح روابط الدعوة | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-invite-links-fix.txt |
| 6 | المتابع للقراءة فقط | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-strict-readonly-viewer.txt |
| 7 | إحصاءات الإدارة وزرع المالك | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-admin-stats.txt |
| 8 | دعوة محددة الحساب | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-scoped-invite-claim.txt |
| 9 | الفواتير والملفات الخاصة | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-invoices.txt |
| 10 | لوحة الإدارة الكاملة | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-admin-suite.txt |
| 11 | صلاحيات دوال RLS | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-rls-function-permissions-fix.txt |
| 12 | إصلاحات الإدارة | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-admin-fix-all.txt |
| 13 | الحالة الحية (صيانة/إشعار) | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-live-status-fix.txt |
| 14 | صيانة وإشعارات عربي/إنجليزي | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-bilingual-maintenance-announcements.txt |
| 15 | Phase 1 — مساحات العمل | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-phase1-workspace-foundation.txt |
| 16 | Phases 2–10 — صلاحيات ومحاسبة | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-phases2-10.txt |
| 17 | الاشتراكات الذاتية | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-self-service-subscriptions.txt |
| 18 | System Design: منع تكرار وفهارس | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-system-design-hardening.txt |
| 19 | الثغرات الخمس: IDOR وسعر السيرفر وRate Limiting | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-five-vulns-hardening.txt |
| 20 | OWASP Top 10 2025: حدود مستندات وكود تجربة ودوال داخلية | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-owasp2025-hardening.txt |
| 21 | قفل الشخص برقم سري (فتح على الجهاز ده بس) | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-person-lock.txt |
| 22 | المخزون الاختياري لكل شخص بمتوسط تكلفة مرجح | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory.txt |
| 23 | فرض الاشتراكات في RLS: المنتهي ما يكتبش والمتابع يفضل يشوف | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-subscription-enforcement.txt |
| 24 | حواف البند ٨: حذف مستخدم بملفات واسترجاع فاتورة بلا ملف | https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-edge-cases-item8.txt |

الخطوات 19–24 الواقفة لها قائمة تشغيل واحدة بنتيجة كل خطوة
المتوقعة: `docs/SQL-RUN-CHECKLIST-EXPERIMENT.md` (البند ٩).
القفل والمخزون (21 و22) قبل فرض الاشتراكات (23) عشان الفرض
يغطي المخزون من أول مرة من غير إعادة تشغيل.

لا تشغّل `band-admin-users.sql` (خطوة 10 تستبدله)، ولا
`band-accounting-workspaces.sql` (مسودة قديمة مستبدلة بالخطوتين 15 و16).

## إعداد روابط تأكيد البريد

في مشروع «التجربه» فقط: Authentication → URL Configuration.

- Site URL: `https://raw.githack.com/mosabry10/band/experiment-edits/index.html`
- Redirect URLs: أضف الرابط نفسه تمامًا.

من غير الخطوة دي Supabase بيرجع للعنوان الافتراضي `localhost:3000`،
خصوصًا لو التسجيل اتعمل من ملف محلي `file://`. الكود نفسه بيبعت
رابط التجربة في `emailRedirectTo` وروابط استعادة كلمة المرور.

## التحقق المحلي

الترتيب كله مختبر من قاعدة فارغة محليًا (محاكاة auth/storage فقط):

```bash
BAND_PG_BIN=/path/to/postgresql/bin \
  python3 tests/run-experiment-activation-sql.py
# BAND_EXPERIMENT_ACTIVATION_OK
```

## بعد التفعيل

- افتح `index.html` و`accounting.html` و`admin.html` من نسخة التجربة؛
  كلها تحمل بانر «نسخة تجربة وتعديلات» وتتصل بمشروع «التجربه» فقط.
- مشروع «التجربه» مؤقت للاختبار ويُحذف بعد انتهاء المراجعة.

## فرض الاشتراكات (خطوة 23)

- الفرض بيشتغل بس لما `subscriptions_enabled` و`require_subscription`
  الاتنين مفعّلين من لوحة الإدارة؛ إطفاء أي واحد يرجّع السلوك الحالي فورًا.
- المنتهي (أو التجربة خلصت) ما يكتبش في بياناته: أشخاص وبنود وحركات
  ومسودات وفواتير ومشاركات وروابط دعوة ومخزون وملفات فواتير/مستندات.
  القراءة ما بتتقيّدش: صاحب البيانات والمتابع يفضلوا يشوفوا،
  وكتابة المتابع في مساحته بتتحاسب باشتراكه هو مش باشتراك صاحب الحساب.
- طلب الاشتراك وبدء التجربة والدعم والتقييم يفضلوا مفتوحين للمنتهي.
- الرفض كود عام واحد `BAND_SUBSCRIPTION_REQUIRED` والواجهة تعرض رسالة
  عامة من غير نص خطأ قاعدة البيانات.
