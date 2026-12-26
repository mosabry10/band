# بند — فحص السبع قواعد (نسخة التجربة فقط)

المصدر الذي أرسله محمد 2026-12-26: https://www.facebook.com/share/v/1FcDwEqSZQ/?mibextid=wwXIfr
الإنتاج لم يُلمس. SQL خطوة 49 جاهزة ولم تُشغّل بعد على «التجربه» من هذا الفحص.

| # | القاعدة | الحالة | الدليل |
|---|---|---|---|
| 1 | RLS deny-by-default | جزئي -> إصلاح جاهز | 74 جدولًا في SQL، 42 تفعيل RLS صريح والباقي ديناميكي/ضمني؛ خطوة 49 تفعّل RLS على كل جداول public وتسحب كل وصول anon، والنتيجة band_seven_rules_ready |
| 2 | لا مفاتيح سرية في المتصفح | موجود | فحص كل JS/HTML الجذرية: لا sb_secret/sk-/private key/Resend/VAPID private؛ experiment-config فيه publishableKey وvapidPublicKey فقط، والأسرار Deno.env في Edge Functions |
| 3 | صلاحيات على الخادم | موجود | RLS/RPC في PostgreSQL، band_assert_admin في دوال الإدارة، Edge Functions تتحقق getUser/Origin، والموظف عبر RPC مقيدة |
| 4 | مصادقة الإدارة/الداخلي | جزئي | دخول Supabase + band_admins بأدوار owner/user_manager/viewer_stats + قفل واجهة 5/15؛ لا MFA مؤكد ولا قفل خادمي على Free |
| 5 | فصل وصول الوكيل عن الإنتاج + نسخ | جزئي | تجربة منفصلة بمشروع Supabase منفصل وفرع experiment-edits؛ سكربت نسخ مشفر واسترجاع مجرب محليًا، لكن لا نسخ مجدول فعلي ولا backups على Free |
| 6 | حدود معدل وإنفاق | جزئي -> تحسين | حدود DB للدعوات/الأكواد/البيتا/قفل الشخص/WebAuthn؛ خطوة 49 تضيف سقف بريد 50/يوم لكل طالب و5 محاولات، والعامل يتوقف عند 5. لا حد IP عام على الاستضافة |
| 7 | حقن البرومبت | لا ينطبق داخل بند | بحث الكود: لا OpenAI/chatbot/system prompt/Gemini/Anthropic في بند؛ أي AI مستقبلي يحتاج فصل تعليمات النظام عن بيانات المستخدم وصلاحيات أدوات مقيدة |

اختبارات: npm test نجح مرتين وفيه SEVEN_RULES_OK.
المتبقي قبل ادعاء الاكتمال: تشغيل SQL 49 على «التجربه» فقط والتحقق true، إعادة نشر band-notifications، MFA/rate limits من لوحة Supabase، نسخ مجدول فعلي، حد IP على الاستضافة النهائية.
