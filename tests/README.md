# اختبارات بند Band

```bash
npm install
npm test
npm run test:dom
```

- `npm test`: اختبارات Node.
- `npm run test:dom`: ثمانية اختبارات DOM باستخدام jsdom.
- `band-strict-readonly-viewer-tests.sql`: اختبار محلي على PostgreSQL يحاكي Supabase وRLS؛ ليس بديلًا عن اختبار ثلاثة حسابات حقيقية.
- `band-admin-stats-tests.sql`: اختبار محلي بعد `sql/band-admin-stats.sql`؛ المالك يقرأ إحصاءات مجمعة فقط، والمستخدم العادي والمتابع وanon مرفوضون.
