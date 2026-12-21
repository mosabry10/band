# مكتبات الواجهة المثبتة محليًا — بند

لا تُحمّل مكتبات JavaScript من CDN في الصفحات. كل مكتبة هنا نسخة
مثبتة الإصدار من مصدرها الرسمي على npm، وبصمتها مسجلة وتتحقق منها
الاختبارات (`tests/run-tests.js` — `OWASP_TOP10_2025_OK`). أي تحديث
يكون باستبدال الملف وتحديث الإصدار والبصمة هنا في نفس التعديل، بعد
مراجعة مصدر المكتبة وناشرها.

| الملف | الحزمة والإصدار | SHA-256 |
|---|---|---|
| `supabase.min.js` | `@supabase/supabase-js@2.120.1` | `d009205e0636290a7e9a40f40b9f68f915a445da46c51e58ea3fce6cd5527c7c` |
| `tesseract.min.js` | `tesseract.js@5.1.1` (`dist/tesseract.min.js`) | `a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8` |
| `worker.min.js` | `tesseract.js@5.1.1` (`dist/worker.min.js`) | `aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc` |

ملحوظة صادقة: محرك Tesseract الأساسي (WASM من `tesseract.js-core`)
وملفات اللغة (`@tesseract.js-data`) ما زالت تُجلب وقت المسح من
jsDelivr بإصدارات مثبتة داخل `worker.min.js` نفسه، لأن حجمها كبير،
ولذلك ما زال `cdn.jsdelivr.net` مسموحًا في CSP. المسح لا يرفع صورة
الورقة لأي خادم؛ الجلب لملفات المحرك واللغة فقط.
