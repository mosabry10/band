# ملفات SQL لبند Band

الملفات 1–5 شُغّلت في Supabase الإنتاجي بنجاح في 2026-12-20 بالترتيب التاريخي الموثق في `docs/PRE-RELEASE-CHECKLIST.md`. ملف 6 جهّز في 2026-12-21 ولم يُشغّل إنتاجيًا بعد؛ يحتاج موافقة محمد الصريحة. لا تعيد تشغيل أي ملف على الإنتاج دون نسخة احتياطية وموافقة صريحة ومراجعة الحالة الحالية.

1. `band-audit-fixes.sql`
2. `band-hardening.sql`
3. `band-invite-links.sql`
4. `band-invite-links-fix.sql`
5. `band-strict-readonly-viewer.sql`
6. `band-admin-stats.sql` — إحصاءات مجمعة للوحة الإدارة المنفصلة `admin.html` لصاحب البرنامج فقط؛ لم يُشغّل إنتاجيًا بعد.

`archive/band-viewer-permissions-fix.sql` مستبدل ولا يُشغّل.
