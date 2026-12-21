# اختبارات بند Band

```bash
npm install
npm test
npm run test:dom
```

- `npm test`: اختبارات Node.
- `npm run test:dom`: تسعة اختبارات DOM باستخدام jsdom.
- `band-strict-readonly-viewer-tests.sql`: اختبار محلي على PostgreSQL يحاكي Supabase وRLS؛ ليس بديلًا عن اختبار ثلاثة حسابات حقيقية.
- `dom-invoices.js`: فاتورة بصورة فقط دون مبلغ، فاتورة كاملة مرتبطة بمصروف، بحث وطباعة، ومتابع للقراءة فقط.
- `band-invoices-tests.sql`: اختبار محلي بعد `sql/band-invoices.sql`؛ المالك يدير الفواتير والملفات الخاصة، والمتابع يقرأ المشترك فقط.
- `band-admin-stats-tests.sql`: اختبار محلي بعد `sql/band-admin-stats.sql` و`sql/band-admin-users.sql`؛ المالك يقرأ الإحصاءات وقائمة البريد، والمستخدم العادي والمتابع وanon مرفوضون.
- `band-admin-suite-tests.sql`: اختبار PostgreSQL محلي بعد `band-admin-stats.sql` و`band-admin-suite.sql`؛ أدوار المساعدين، الدعم، الاشتراك اليدوي، النسخ، المحذوفات، ورفض المستخدم العادي وanon.
- `band-owasp-top10-2025-tests.sql`: اختبار PostgreSQL محلي بعد `sql/band-admin-suite.sql` و`sql/band-owasp-top10-2025.sql`؛ كود بيتا قصير مرفوض، ١٠ تخمينات فاشلة تقفل المحاولة وتُسجل، وإنشاء روابط الدعوة محدود والرابط لحساب غيرك مرفوض.
