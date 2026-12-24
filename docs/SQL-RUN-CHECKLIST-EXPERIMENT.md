# بند Band — قائمة تشغيل ملفات SQL الواقفة على «التجربه» (البند ٩)

قائمة واحدة مرتبة بملفات SQL على مشروع Supabase المنفصل
«التجربه». خطوات 19–24 اتشغلت ونجحت في 2026-12-22، ولسه
خطوة 25 بس: إعادة تشغيل ملف المخزون المحدّث مرة واحدة عشان
حركة بيع المخزون يبقى ليها بند «مبيعات المخزن» والكمية وسعر
الوحدة ظاهرين في الوصف، والحركات القديمة تتعبى من حركات
المخزون المرتبطة بيها. الأصلية (إنتاج المستخدمين) مش في
القائمة دي خالص.

## قبل ما تبدأ

1. افتح مشروع «التجربه» بس، واتأكد إن رابط الصفحة فيه
   `xiftdvnqpasdclnvnkmh`:
   https://supabase.com/dashboard/project/xiftdvnqpasdclnvnkmh/sql/new
2. الخطوات 1–24 اتشغلت قبل كده (سجلها في
   `docs/SQL-MIGRATION-REGISTRY.md`)؛ اللي لسه خطوة 25 بس.
   ما تعيدش 1–24.
3. الترتيب النهائي هنا حاطط قفل الشخص والمخزون قبل فرض
   الاشتراكات، عشان فرض الاشتراكات يغطي جداول المخزون من
   أول مرة وما تحتاجش تعيد تشغيله. عشان كده فرض الاشتراكات
   بقى خطوة 23 وحواف البند ٨ خطوة 24 (كانوا مكتوبين 21 و22
   قبل ما القفل والمخزون يدخلوا القائمة).
4. كل ملف: افتح رابطه، انسخ النص كله، الصقه في SQL Editor،
   دوس Run، واستنى النتيجة قبل اللي بعده. صوّر نتيجة كل
   خطوة وابعتها.
5. لو أي خطوة طلعت خطأ: وقف، ما تكملش اللي بعدها، وابعت
   صورة الخطأ. كل ملف شغال جوه معاملة واحدة
   (Transaction)
   فالخطأ بيلغي الملف كله وما بيسيبش نصه متطبق.
6. ما تشغّلش أي ملف من دول على الأصلية. نقل أي حاجة
   للأصلية له خطة منفصلة: `docs/MIGRATION-TO-ORIGINAL-PLAN.md`.

## القائمة بالترتيب

### خطوة 19 — تقوية الثغرات الخمس

`band-five-vulns-hardening.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-five-vulns-hardening.txt

- بيعمل إيه: مساعدات قيود المحاسبة ما تردش غير على عضو له
  صلاحية (قفل IDOR)، وسعر طلب الاشتراك بيتلقط من السيرفر
  مش من العميل، وحدود معدل لطلبات الاشتراك والدعم والتقييم
  والنسخ الاحتياطي.
- النتيجة المتوقعة: صف واحد فيه
  `band_five_vulns_hardening_ready = true`
- تحقق سريع: اطلب اشتراك تجريبي من نسخة التجربة؛ الطلب
  يظهر في لوحة الإدارة بسعره من الباقة.
- إعادة التشغيل آمنة لو احتجتها.
- لو طلع خطأ `journal_entries` غير موجود أو
  `BAND_STEP19_PREREQUISITE_MISSING`: الجدول ده بيتنشأ في
  خطوة 16 (`band-phases2-10`)، فمعناه إن خطوة سابقة ما
  اتشغلتش على المشروع ده أو إنك على مشروع غير «التجربه».
  وقف واتأكد إن رابط الصفحة فيه `xiftdvnqpasdclnvnkmh`،
  وشغّل الاستعلام التشخيصي ده وابعت نتيجته قبل أي حاجة:
  `select to_regclass('public.journal_entries') as journal_entries, to_regclass('public.band_phase_versions') as phase_versions, to_regclass('public.organizations') as organizations;`
  لو `organizations` موجود و`journal_entries` فاضي: خطوة 16
  هي الناقصة وتتشغل قبل 19. لو الكل فاضي: ده مش مشروع
  «التجربه» المفعّل، ما تشغّلش حاجة وابعت صورة.

### خطوة 20 — تقوية OWASP 2025

`band-owasp2025-hardening.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-owasp2025-hardening.txt

- بيعمل إيه: حد حجم ونوع لملفات مستندات المحاسبة (10 ميجا)،
  وكود التجربة الجديد لازم 12 حرف على الأقل مع حد لمحاولات
  التخمين، ودوال داخلية ما تتندهش من العميل.
- النتيجة المتوقعة: صف واحد فيه
  `band_owasp2025_hardening_ready = true`
- ملحوظة: الكود الحالي القصير يفضل شغال زي ما هو؛ الشرط
  بيطبق بس لما تيجي تغيّره، وساعتها الجديد لازم 12+.
- تحقق سريع: من لوحة الإدارة جرّب تحفظ كود تجربة قصير؛
  لازم يترفض وما يتغيرش الكود الحالي.
- إعادة التشغيل آمنة لو احتجتها.

### خطوة 21 — قفل الشخص برقم سري

`band-person-lock.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-person-lock.txt

- بيعمل إيه: جداول قفل الشخص وفتحه على الجهاز ده بس،
  والرقم السري متخزن مجزّأ، و5 محاولات غلط تقفل 15 دقيقة،
  والفتح بيقفل بعد 15 دقيقة خمول، واسترجاع الرقم المنسي
  بكلمة سر الحساب على نفس الجهاز بس. الشخص المقفول بياناته
  مخفية على مستوى قاعدة البيانات لحد ما يتفتح.
- النتيجة المتوقعة: `band_person_lock_ready = true`
  (أو رسالة نجاح من غير صفوف حسب عرض المحرر).
- تحقق سريع: على شخص تجريبي حط رقم سري، اقفل وافتح بيه،
  وجرّب رقم غلط؛ وافتح من متصفح تاني وتأكد إنه لسه مقفول
  هناك.
- ما تعيدش تشغيله من نفسك؛ لو احتجت إعادة اسأل الأول.

### خطوة 22 — المخزون الاختياري لكل شخص

`band-inventory.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory.txt

- بيعمل إيه: جداول أصناف وحركات المخزون، والتكلفة بمتوسط
  مرجح من قاعدة البيانات، وبيع فوق الموجود يترفض، وتكرار
  نفس الإرسال ما يخصمش مرتين، والمتابع قراءة فقط، وقفل
  الشخص (خطوة 21) بيغطي المخزون من أول إنشائه.
- النتيجة المتوقعة: `band_inventory_ready = true`
  (أو رسالة نجاح من غير صفوف حسب عرض المحرر).
- تحقق سريع: على شخص تجريبي ضيف صنف، اشتري كمية، بيع
  جزء، وجرّب تبيع أكتر من الموجود؛ لازم يترفض والمخزون
  ما يتغيرش.
- ما تعيدش تشغيله من نفسك؛ لو احتجت إعادة اسأل الأول.

### خطوة 23 — فرض الاشتراكات في قاعدة البيانات

`band-subscription-enforcement.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-subscription-enforcement.txt

- بيعمل إيه: لما مفتاحا الاشتراكات والإلزام يكونوا
  مفعّلين من لوحة الإدارة، المنتهي اشتراكه ما يكتبش في
  بياناته (والمخزون وملفات الفواتير/المستندات داخلين)،
  والقراءة والمتابع يفضلوا شغالين، وطلب الاشتراك والدعم
  يفضلوا مفتوحين.
- النتيجة المتوقعة: صف فيه
  `band_subscription_enforcement_ready = true`
  و
  `persons_write_guard_ready = true`
- مهم: تشغيل الملف لوحده ما بيغيّرش سلوك أي مستخدم؛
  الفرض بيبدأ بس لما تفعّل المفتاحين من لوحة الإدارة،
  وإطفاء أي واحد فيهم بيرجع السلوك الحالي فورًا.
- تحقق سريع: سيب المفتاحين مطفيين وتأكد إن الكتابة شغالة
  عادي. تجربة الفرض نفسه بمستخدم منتهي خطوة منفصلة
  بموافقتك، مش ضمن تشغيل الملف.
- إعادة التشغيل آمنة لو احتجتها.

### خطوة 24 — حواف البند ٨

`band-edge-cases-item8.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-edge-cases-item8.txt

- بيعمل إيه: حذف مستخدم عنده ملفات فواتير أو مستندات
  يترفض صراحة قبل أي حذف، واسترجاع فاتورة ملفها اتمسح
  يرجعها من غير ملف لو فيها مبلغ ويترفض لو صورة فقط.
  بييجي أخيرًا عشان حذف المستخدم يشمل جداول القفل
  والمخزون اللي اتعملت في 21 و22.
- النتيجة المتوقعة: نجاح من غير صف نتيجة
  (Success. No rows returned)
- تحقق سريع: احذف فاتورة تجريبية بمبلغ واسترجعها من
  المحذوفات؛ ترجع عادي.
- ما تعيدش تشغيله من نفسك؛ لو احتجت إعادة اسأل الأول.

### خطوة 25 — بند وكمية وسعر حركة بيع المخزون

`band-inventory.txt` (نفس ملف خطوة 22 بعد تحديثه)
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory.txt

- بيعمل إيه: إعادة تشغيل آمنة لملف المخزون المحدّث مرة
  واحدة. حركة البيع الجديدة تتسجل في بند «مبيعات المخزن»
  زي ما الشراء في «مشتريات المخزن»، والوصف يبقى فيه الكمية
  وسعر الوحدة، والحركات القديمة المرتبطة بحركة مخزون تتعبى
  بنفس البيانات من غير ما ملاحظاتك تتمسح.
- النتيجة المتوقعة: `band_inventory_ready = true`
- تحقق سريع: افتح حساب صيدليه؛ حركة بيع بنادول بندها
  «مبيعات المخزن» ووصفها فيه الكمية × سعر الوحدة.
- إعادة التشغيل آمنة؛ لو شغلته تاني ما بيكررش البند ولا
  الوصف.


### خطوة 26 — تصحيح حدود الباقات المعكوسة

`band-plans-limits-fix.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-plans-limits-fix.txt

- بيعمل إيه: الباقة المجانية كانت متأسسة بلا حدود
  والاحترافية بحدود. الملف بيخلي المجانية صغيرة
  (3 حسابات، 20 فاتورة، 50 MB) والاحترافية بلا حدود،
  وسعر الاحترافية يفضل زي ما هو عشان تظبطه بنفسك من
  لوحة الإدارة (قسم «الباقات والحدود»: السعر والمدة
  وحد الحسابات والفواتير والمساحة، والحد الفارغ = بلا حد).
- النتيجة المتوقعة: صفين free وpro بالحدود الصح، وبعده
  `band_plans_limits_fix_ready = true`
- تحقق سريع: افتح الباقات في البرنامج؛ المجانية حدودها
  صغيرة والاحترافية «بلا حد»، وعدّل سعر الاحترافية من
  لوحة الإدارة واتأكد إنه ظهر في البرنامج.
- إعادة التشغيل آمنة؛ ما بيكتبش فوق تعديلاتك من اللوحة.


### خطوة 27 — دفعات المخزون بتاريخها وسعرها وهامشها

`band-inventory.txt` (نفس ملف خطوة 22/25 بعد تحديثه للدفعات)
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory.txt

- بيعمل إيه: كل شراء يبقى دفعة مستقلة بتاريخها وسعر شرائها
  وهامش ربحها وسعر بيعها، والمخزون الموجود قبل الدفعات يبقى
  دفعة افتتاحية واحدة بتاريخ إنشاء الصنف. البيع يخصم من
  الأقدم أولًا، وتقدر تختار دفعة معينة (والباقي يكمل من
  الدفعات اللي بعدها) أو تبيع بسعر موحّد لكل الدفعات.
  التكلفة والمكسب بيتحسبوا من الدفعات اللي اتخصمت فعلًا.
- النتيجة المتوقعة: `band_inventory_ready = true`
- تحقق سريع: اشتري دفعة جديدة بسعر مختلف؛ تظهر تحت الدفعة
  القديمة بتاريخها وباقيها وهامشها وسعر بيعها، وبع كمية
  صغيرة واتأكد إن الباقي نقص من الأقدم.
- إعادة التشغيل آمنة؛ ما بيكررش الدفعات الافتتاحية.

### خطوة 28 — فتح قفل الشخص بالبصمة (وش/صباع) اختياريًا

جزأين، الاتنين على مشروع «التجربه» بس، والرقم السري يفضل
شغال كبديل قبلهم وبعدهم:

أ) قاعدة البيانات:

`band-webauthn.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-webauthn.txt

- بيعمل إيه: جداول المفاتيح العامة للأجهزة المفعّلة
  والتحديات المؤقتة (5 دقائق، مرة واحدة)، مقفولة عن أي
  وصول مباشر من المتصفح. صورة البصمة نفسها ما بتتخزنش.
  تغيير الرقم السري أو استرجاعه أو إلغاء القفل بيلغي كل
  البصمات المفعّلة تلقائيًا.
- النتيجة المتوقعة: `band_webauthn_ready = true`
- إعادة التشغيل آمنة.

ب) دالة التحقق على السيرفر (Edge Function):

الكود في `supabase/functions/band-webauthn/index.ts` ويتنشر
من لوحة Supabase (Edge Functions → Deploy a new function →
اسمها `band-webauthn` → لصق الكود) أو بسطر الأوامر:

`supabase functions deploy band-webauthn --project-ref xiftdvnqpasdclnvnkmh`

- المفتاح السري بتاع السيرفر بيوصله Supabase لوحده؛ ما
  يتحطش في الواجهة ولا يتبعت في الشات أبدًا.
- مهم عند النشر من اللوحة: اقفل خيار
  «Verify JWT with legacy secret» للدالة دي. الدالة نفسها
  بتتحقق من جلسة الدخول وصاحب الشخص قبل أي حاجة، والتحقق
  القديم على البوابة ممكن يرفض جلسة سليمة قبل ما الكود يشتغل.
  (النشر بسطر الأوامر بيقرأ نفس الإعداد من
  `supabase/config.toml` تلقائيًا.)
- لو اتعدّل كود الدالة أو ملف `band-webauthn.txt` بعد أول
  تشغيل: أعد نشر الدالة بنفس الطريقة، وأعد تشغيل ملف SQL
  (آمن)، الاتنين على «التجربه» بس. الواجهة بتعرض كود الخطأ
  ومرحلته تحت كل رسالة بصمة عشان الصورة تحدد السبب.
- اختياري: سر `BAND_WEBAUTHN_ORIGINS` بقائمة العناوين
  المسموحة مفصولة بفواصل. الافتراضي بيغطي رابط المعاينة
  وGitHub Pages.
- تحقق سريع: افتح شخص مقفول، ادخل إعدادات القفل، اكتب
  الرقم السري الحالي وفعّل البصمة على الجهاز، اقفل
  الشخص وافتحه بالبصمة. جرّب كمان إن الرقم السري لسه
  بيفتح، وإن إلغاء الجهاز من القائمة بيوقف بصمته.
- تنبيه: البصمة بتتربط بعنوان الموقع اللي اتفعّلت عليه.
  التفعيل على رابط المعاينة للتجربة بس، وعلى العنوان
  النهائي يتعاد التفعيل من الأول.

### خطوة 29 — إصلاحات شراء وبيع المخزون الستة

`band-inventory-fixes.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes.txt

- لو نسخ الملف كله مرة واحدة ما نفعش: الملف متقسم 17 جزء
  صغير (`band-inventory-fixes-part-00.txt` لحد
  `band-inventory-fixes-part-16.txt`، كل جزء حوالي 5 كيلوبايت).
  افتح استعلام جديد فاضي في محرر SQL على «التجربه» بس، وانسخ
  كل جزء والصقه تحت اللي قبله بنفس الترتيب من 00 لحد 16 في
  نفس الاستعلام. ما تشغّلش أي جزء لوحده؛ التشغيل مرة واحدة
  بس بعد لصق الجزء الأخير، ولازم آخر سطر يبقى
  `select true as band_inventory_fixes_ready;`
  الأجزاء مجتمعة هي نفس الملف بالحرف، وفيه فحص دائم في
  الاختبارات بيأكد ده.
- روابط الأجزاء:
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-00.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-01.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-02.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-03.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-04.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-05.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-06.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-07.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-08.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-09.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-10.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-11.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-12.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-13.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-14.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-15.txt
  https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-inventory-fixes-part-16.txt

- بيعمل إيه: النسخة الاحتياطية تشمل المخزون والاستعادة تقبله،
  عكس ومرتجع حركة مخزون، منع تعديل/حذف فلوس المخزون من الدفتر،
  فحص القفل والأرشفة جوه دالة الحركة، الكمية بالجرد بس،
  حدود معقولة، آجل (مدفوع/مستحق)، فاتورة متعددة الأصناف،
  تاريخ انتهاء للدفعات ووحدات طن/علبة/كرتونة/شريط.
- النتيجة المتوقعة: `band_inventory_fixes_ready = true`
- إعادة التشغيل آمنة.
- تحقق سريع: بيع جزء آجل، اعمل مرتجع جزء منه، واعكس حركة
  شراء، واتأكد إن الكمية والفلوس رجعوا.


### خطوة 30 — حد إنذار نقص المخزون في الحساب

`band-low-stock-threshold.txt`
https://raw.githubusercontent.com/mosabry10/band/experiment-edits/sql/band-low-stock-threshold.txt

- بيعمل إيه: بيضيف لجدول إعدادات المستخدم مفتاح إنذار نقص
  المخزون وحد الإنذار الافتراضي، فالإعداد يتحفظ في الحساب
  ويظهر على أي جهاز، مش على الجهاز اللي اتضبط منه بس.
  قواعد حماية الجدول الحالية بتخلي كل مستخدم يشوف ويعدّل
  إعداداته هو بس.
- النتيجة المتوقعة: `band_low_stock_threshold_ready = true`
- تحقق سريع: من الإعدادات غيّر حد الإنذار، وبعدين افتح
  نسخة التجربة من متصفح أو جهاز تاني بنفس الحساب؛ لازم
  تلاقي نفس الحد.
- إعادة التشغيل آمنة.

## بعد ما تخلص خطوة 29

1. ابعت صورة النتيجة أو قول «نجحت» لو ظهر
   `band_plans_limits_fix_ready = true` وخطوة 27 ظهر فيها
   `band_inventory_ready = true` وخطوة 28 ظهر فيها
   `band_webauthn_ready = true` والبصمة فتحت فعليًا،
   وخطوة 29 ظهر فيها `band_inventory_fixes_ready = true`.
2. ساعتها يتحدث سجل الهجرات
   (`docs/SQL-MIGRATION-REGISTRY.md`)
   بتاريخ إعادة التشغيل في كوميت واحد.
3. مشروع «التجربه» مؤقت للاختبار ويُحذف بعد انتهاء
   المراجعة؛ حذفه قرار منفصل من محمد، مش ضمن القائمة دي.
