"use strict";
(function(){
const EN={
"بند":"Band","بند Band":"Band","المحاسبة والمصروفات":"Accounting and expenses",
"بند Band — المحاسبة والمصروفات":"Band — Accounting and Expenses",
"بند Band — حسابات نقدية تراكمية ومصروفات وبنود ومسح كشوف ضوئيًا، بحساب خاص لكل مستخدم.":"Band — cumulative cash accounts, expenses, categories and statement scanning, with a private account for each user.",
"المحاسبة والمصروفات — حسابك الخاص وبياناتك معزولة.":"Accounting and expenses — your private account and isolated data.",
"تبديل الأرقام":"Toggle numerals","تبديل الأرقام العربية والإنجليزية":"Toggle Arabic and Latin numerals",
"الوضع الليلي":"Dark mode","تبديل الوضع الليلي والنهاري":"Toggle dark and light mode",
"تسجيل الخروج":"Log out","تسجيل الدخول":"Log in","حساب جديد":"Create account","نسيت كلمة المرور":"Forgot password",
"البريد الإلكتروني":"Email","كلمة المرور":"Password","إنشاء الحساب":"Create account","إرسال رابط الاستعادة":"Send recovery link",
"كلمة مرور جديدة":"New password","كلمة المرور الجديدة":"New password","حفظ كلمة المرور":"Save password",
"جارٍ التحميل":"Loading","نافذة":"Dialog","الرئيسية":"Home","رجوع":"Back",
"رجوع للصفحة السابقة":"Back to the previous page","رجوع للصفحة السابقة داخل بند":"Back to the previous page in Band",
"التقارير والنسخة الاحتياطية":"Reports and backup","النسخة الاحتياطية والتقارير":"Backup and reports",
"إجمالي المستلم":"Total received","إجمالي المصروفات":"Total expenses","المتبقي (فائض)":"Remaining (surplus)",
"العجز":"Deficit","الرصيد (متوازن)":"Balance (balanced)","عجز":"Deficit","متابعة فقط":"View only",
"👁 متابعة فقط":"👁 View only","حساباتي":"My accounts","عدد الأشخاص":"People","المؤرشفون":"Archived",
"+ شخص جديد":"+ New person","+ إضافة أول شخص":"+ Add first person","شخص جديد":"New person","تعديل شخص":"Edit person",
"الاسم":"Name","ملاحظة":"Note","حفظ":"Save","إلغاء":"Cancel","إلغاء الأرشفة":"Unarchive","أرشفة الشخص":"Archive person",
"حذف الشخص وكل حركاته":"Delete person and all transactions","تم الحفظ":"Saved",
"أُعيد الشخص من الأرشيف":"Person restored from archive","أُرشف الشخص":"Person archived",
"سيُحذف الشخص وجميع بنوده وحركاته نهائيًا. هل أنت متأكد؟":"The person and all their categories and transactions will be permanently deleted. Are you sure?",
"لم تضف أي أشخاص بعد. ابدأ بإضافة أول شخص، ثم أضف النقدية المستلمة والمصروفات إلى حسابه التراكمي.":"You have not added anyone yet. Start by adding the first person, then add cash received and expenses to their cumulative account.",
"نشاط الأشهر الستة الأخيرة":"Activity in the last six months","مخطط المستلم والمصروفات في الأشهر الستة الأخيرة":"Chart of cash received and expenses in the last six months",
"أحدث الحركات":"Latest transactions","المستلم":"Received","مصروفات":"Expenses","داخل":"Received",
"يمكنك رؤية كل شيء لحظة بلحظة، دون تعديل أي شيء.":"You can see everything in real time, without editing anything.",
"اضغط لفتح الحساب ←":"Tap to open account →","فتح حساب":"Open account","اضغط لفتح حساب":"Tap to open account",
"👁 حسابات أتابعها":"👁 Accounts I follow","↻ تحديث":"↻ Refresh","تحديث":"Refresh","آخر تحديث":"Last updated","لم يُحدّث بعد":"Not updated yet",
"الكل":"All","اليوم":"Today","أمس":"Yesterday","الأسبوع":"Week","الشهر":"Month","فترة مخصصة":"Custom period",
"بحث في الوصف":"Search descriptions","ابحث بالوصف أو المبلغ أو التاريخ":"Search by description, amount or date",
"بحث في حركات البند":"Search category transactions","مسح البحث":"Clear search","كل الحركات":"All transactions",
"نقدية مستلمة":"Cash received","مصروف":"Expense","الأحدث أولًا":"Newest first","الأقدم أولًا":"Oldest first",
"المبلغ الأكبر":"Largest amount","ترتيب الحركات":"Sort transactions","لا توجد حركات في هذه الفترة.":"No transactions in this period.",
"التاريخ":"Date","النوع":"Type","البند":"Category","الوصف":"Description","المبلغ":"Amount","الرصيد بعد الحركة":"Balance after transaction",
"تعديل":"Edit","حذف":"Delete","عرض المزيد":"Show more","حركة":"transaction","من":"of","عرض":"Showing",
"هل تريد حذف هذه الحركة؟ سيُعدّل الرصيد فورًا.":"Delete this transaction? The balance will update immediately.","حُذفت":"Deleted",
"البنود":"Categories","+ بند جديد":"+ New category","بدون بند":"No category","من المصروفات":"of expenses",
"لا توجد بنود بعد.":"No categories yet.","أضف بندًا مثل «مواد بناء» أو «نقل» أو «أجور».":"Add a category such as “Building materials”, “Transport” or “Wages”.",
"دفتر الحركات":"Transaction ledger","تصدير Excel":"Export Excel","كشف للطباعة / PDF":"Statement for print / PDF",
"تعديل الشخص":"Edit person","📷 مسح كشف ضوئيًا":"📷 Scan statement","+ نقدية مستلمة":"+ Cash received","+ مصروف":"+ Expense",
"📷 مسح ضوئي لهذا البند":"📷 Scan for this category","فتح بند":"Open category",
"تعديل البند":"Edit category","📷 مسح كشف ضوئيًا لهذا البند":"📷 Scan statement for this category",
"🧮 جمع مبالغ قديمة":"🧮 Add old amounts","+ مصروف في هذا البند":"+ Expense in this category",
"👁 للمتابعة فقط، ويظهر كل جديد تلقائيًا.":"👁 View only; new activity appears automatically.",
"إجمالي البند":"Category total","النتائج:":"Results:","مجموع الظاهر:":"Visible total:","(للنتائج فقط)":"(results only)",
"لا توجد نتائج لهذا البحث.":"No results for this search.",
"مشاركة للمتابعة":"Share for viewing","👁 مشاركة للمتابعة":"👁 Share for viewing","دعوة للمتابعة":"Invite to view",
"الدعوة جاهزة للإرسال":"Invitation ready to send","رابط الدعوة":"Invitation link","نص جاهز للإرسال":"Ready-to-send message",
"نسخ رابط الدعوة":"Copy invitation link","نسخ النص":"Copy message","إرسال عبر واتساب":"Send via WhatsApp",
"إلغاء المشاركة":"Revoke sharing","يتابع الآن ✓":"Following now ✓","في انتظار تسجيله ببريده الشخصي":"Waiting for them to register with their personal email",
"لم تشارك هذا الحساب مع أي شخص بعد.":"You have not shared this account with anyone yet.",
"اكتب بريد المتابع الشخصي. سيسجل ببريده هو، وليس ببريدك أنت، وسيتمكن من رؤية حساب":"Enter the viewer's personal email. They will register with their own email, not yours, and will be able to view the account",
"فقط.":"only.","سيسجل المتابع ببريده الشخصي":"The viewer will register with their personal email","، وليس ببريدك أنت.":", not your email.",
"ميزة المشاركة غير مفعّلة بعد في قاعدة البيانات. شغّل ملف":"Sharing is not enabled in the database yet. Run the file",
"في Supabase SQL Editor مرة واحدة، ثم حدّث الصفحة.":"in the Supabase SQL Editor once, then refresh the page.",
"جارٍ إرسال الدعوة…":"Sending invitation…","لم تتم الدعوة:":"Invitation failed:",
"هذا البريد مدعو بالفعل، ورابط الدعوة جاهز في الأسفل":"This email is already invited, and the invitation link is ready below",
"تمت الدعوة؛ انسخ الرابط أو أرسله عبر واتساب":"Invitation created; copy the link or send it via WhatsApp",
"هل تريد إلغاء المشاركة؟ لن يتمكن المتابع من رؤية هذا الحساب مرة أخرى.":"Revoke sharing? The viewer will no longer be able to see this account.",
"أُلغيت المشاركة":"Sharing revoked","تم نسخ رابط الدعوة؛ أرسله إلى المتابع":"Invitation link copied; send it to the viewer",
"تم نسخ نص الدعوة":"Invitation message copied","انسخ الرابط الظاهر يدويًا وأرسله إلى المتابع":"Copy the visible link manually and send it to the viewer",
"اكتب بريد المتابع الشخصي بصورة صحيحة.":"Enter the viewer's personal email correctly.",
"هذا بريدك أنت؛ اكتب بريد المتابع الشخصي، فهو لا علاقة له ببريدك.":"This is your email; enter the viewer's personal email, which is unrelated to yours.",
"هذا بريدك أنت؛ اكتب بريد المتابع الشخصي.":"This is your email; enter the viewer's personal email.",
"دعوة لمتابعة حساب":"Invitation to view account","على بند Band":"on Band",
"افتح الرابط وسجّل ببريدك الإلكتروني الشخصي:":"Open the link and register with your personal email:",
"هذا بريدك أنت، وليس بريد صاحب الحساب. بعد تأكيد البريد ستتمكن من متابعة هذا الحساب فقط، وسيظهر لديك كل جديد.":"This is your email, not the account owner's email. After confirming your email, you will be able to view this account only, and new activity will appear for you.",
"👁 دعوة لمتابعة حساب":"👁 Invitation to view account","مشترك":"shared",
"سجّل ببريدك الإلكتروني الشخصي:":"Register with your personal email:",
"هذا بريدك أنت، وليس بريد صاحب الحساب. إذا كان لديك حساب، فاضغط «تسجيل الدخول» وادخل ببريدك نفسه.":"This is your email, not the account owner's email. If you already have an account, tap “Log in” and sign in with the same email.",
"هذه الدعوة مخصصة لبريد المتابع الشخصي؛ سجّل الخروج وادخل ببريد الدعوة نفسه.":"This invitation is for the viewer's personal email; log out and sign in with the invited email.",
"هذه صفحة المتابعة الخاصة بك؛ ستتمكن من رؤية هذا الحساب فقط، وسيظهر هنا كل جديد.":"This is your viewing page; you can see this account only, and new activity will appear here.",
"تم تفعيل الدعوة؛ اختر الحساب من «حسابات أتابعها».":"Invitation activated; choose the account from “Accounts I follow”.",
"لم تظهر الدعوة بعد؛ تأكد من تأكيد بريدك الشخصي واضغط «تحديث».":"The invitation has not appeared yet; make sure your personal email is confirmed and tap “Refresh”.",
"تم تفعيل الدعوة؛ اختر الحساب من «حسابات أتابعها» في الرئيسية.":"Invitation activated; choose the account from “Accounts I follow” on the home page.",
"لم تظهر الدعوة بعد؛ تأكد من تأكيد بريدك الشخصي واضغط «تحديث» في الرئيسية.":"The invitation has not appeared yet; make sure your personal email is confirmed and tap “Refresh” on the home page.",
"👁 دعوة متابعة":"👁 View invitation",
"جارٍ ربط الدعوة بحسابك. إذا أكّدت بريدك للتو، اضغط تحديث.":"Linking the invitation to your account. If you just confirmed your email, tap Refresh.",
"تم إنشاء الحساب. افتح بريدك الإلكتروني واضغط رابط التأكيد، ثم سجّل دخولك؛ سيظهر لك الحساب المشترك تلقائيًا حتى لو فُتح التأكيد في متصفح آخر.":"Account created. Open your email, tap the confirmation link, then log in; the shared account will appear automatically even if confirmation opened in another browser.",
"أنت تتابع حساب":"You are viewing account",
"للمتابعة فقط: يمكنك رؤية المستلم والمصروفات والمتبقي وكل حركة أولًا بأول، ولا يمكنك إضافة أي شيء أو تعديله أو حذفه. يحدث التحديث تلقائيًا أثناء فتح الصفحة، أو اضغط «تحديث».":"for viewing only: you can see cash received, expenses, the remaining balance and every transaction as it happens, and you cannot add, edit or delete anything. Updates happen automatically while the page is open, or tap “Refresh”.",
"هذا حساب للمتابعة فقط، ولا يمكنك تعديله":"This is a view-only account; you cannot edit it",
"جمع مبالغ قديمة":"Add old amounts","وصف مشترك":"Shared description","مصروفات قديمة":"Old expenses",
"التاريخ المشترك":"Shared date","لصق مبالغ مرة واحدة":"Paste amounts at once","إضافة المبالغ الملصقة":"Add pasted amounts",
"المبلغ (جنيه)":"Amount (EGP)","تاريخ المبلغ":"Amount date","وصف اختياري لهذا المبلغ":"Optional description for this amount",
"+ مبلغ آخر":"+ Another amount","تأكيد حفظ المبالغ":"Confirm saving amounts","حذف الصف":"Delete row",
"عدد المبالغ":"Number of amounts","مجموع المبالغ":"Total amounts","إجمالي البند بعد الحفظ":"Category total after saving",
"المتبقي بعد الحفظ":"Remaining after saving","العجز بعد الحفظ":"Deficit after saving","الرصيد بعد الحفظ (متوازن)":"Balance after saving (balanced)",
"يوجد مبلغ أو أكثر غير مقروء؛ فراجع الصفوف التي يظهر أسفلها «تحقق من الرقم».":"One or more amounts could not be read; review the rows marked “Check the number”.",
"يوجد تاريخ مبلغ غير صحيح؛ فراجع الصفوف المحددة بالأحمر.":"One amount has an invalid date; review the rows marked in red.",
"الحد الأقصى":"Maximum","مبلغ في المرة الواحدة.":"amounts at a time.",
"مجموع المبالغ أكبر من الحد الآمن؛ فقسمه على دفعتين.":"The total exceeds the safe limit; split it into two batches.",
"تأكيد حفظ":"Confirm saving","حركة بمجموع":"transactions totalling",
"الصق المبالغ أولًا في المربع أعلاه.":"Paste the amounts in the box above first.",
"اكتب مبلغًا صحيحًا واحدًا على الأقل قبل الحفظ.":"Enter at least one valid amount before saving.",
"جارٍ الحفظ…":"Saving…","جارٍ حفظ الحركات…":"Saving transactions…",
"لم يُحفظ أي مبلغ؛ فقد رُفض الحفظ الجماعي بالكامل. السبب:":"No amount was saved; the bulk save was rejected completely. Reason:",
"حُفظت":"Saved","حركة بمجموع":"transactions totalling",
"أُرسل طلب حفظ":"Save request sent for","حركة؛ حدّث الصفحة وراجع السجل قبل أي إعادة":"transactions; refresh the page and review the ledger before retrying",
"تعديل بند":"Edit category","بند جديد":"New category","اسم البند":"Category name",
"حذف البند (تبقى المصروفات دون بند)":"Delete category (expenses remain uncategorised)",
"هل تريد حذف البند؟ ستبقى مصروفاته موجودة وتصبح «دون بند».":"Delete this category? Its expenses will remain and become “No category”.",
"تعديل حركة":"Edit transaction","مصروف جديد":"New expense","ملاحظة":"Note",
"📷 مسح كشف ضوئيًا بدلًا من الإدخال":"📷 Scan statement instead of entering manually",
"تحقق من الرقم":"Check the number","المبلغ =":"Amount =",
"تحقق من المبلغ أولًا؛ يجب أن يكون رقمًا أكبر من صفر.":"Check the amount first; it must be greater than zero.",
"تم الحفظ وتحديث الرصيد":"Saved and balance updated","تم تنزيل ملف Excel":"Excel file downloaded",
"بند — كشف حساب":"Band — Account statement","بند Band — كشف بند":"Band — Category statement","كشف حساب":"Account statement","كشف بند":"Category statement","طباعة هذا البند":"Print this category","الحساب:":"Account:","البند:":"Category:","تاريخ الطباعة:":"Print date:","الفترة:":"Period:","بحث:":"Search:","إجمالي البند في الفترة":"Category total for period","عدد حركات الفترة":"Transactions in period","إجمالي البند الكلي":"Overall category total","عدد حركات البند الكلي":"Overall category transactions",
"إجماليات الفترة معروضة في الجدول أدناه، والرصيد الحالي الكلي للحساب منفصل حتى تبقى الأرقام متسقة.":"Period totals are shown in the table below, and the account's current total balance is separate so the figures remain consistent.",
"مستلم الفترة":"Received in period","مصروفات الفترة":"Expenses in period","صافي الفترة":"Net for period",
"الرصيد الحالي الكلي":"Current total balance","عدد البنود":"Categories","ملخص البنود":"Category summary",
"عدد الحركات":"Transactions","الإجمالي":"Total","النسبة":"Percentage","لا توجد بنود":"No categories",
"كشف حساب للطباعة / PDF":"Account statement for print / PDF","الشخص":"Person","من تاريخ":"From date","إلى تاريخ":"To date",
"طباعة / حفظ PDF":"Print / Save PDF","نسخة احتياطية JSON":"JSON backup","تنزيل نسخة احتياطية":"Download backup",
"استعادة نسخة":"Restore backup","لم تُنزّل النسخة الاحتياطية:":"Backup was not downloaded:",
"تم تنزيل النسخة الاحتياطية":"Backup downloaded",
"ملف النسخة أكبر من 25 ميغابايت؛ توقفت الاستعادة.":"The backup file is larger than 25 MB; restore stopped.",
"هذا الملف ليس JSON صالحًا.":"This file is not valid JSON.",
"توقفت الاستعادة وبقيت بياناتك كما هي.":"Restore stopped and your data remains unchanged.",
"بصمة التحقق غير مطابقة؛ فالملف تالف أو تغيّر بعد تنزيله. تكشف البصمة التلف فقط ولا تثبت ملكية الملف. توقفت الاستعادة.":"The checksum does not match; the file is corrupted or changed after download. The checksum detects corruption only and does not prove file ownership. Restore stopped.",
"نسخة v2/v3 بلا بصمة تحقق؛ توقفت الاستعادة حفاظًا على الأمان.":"This v2/v3 backup has no checksum; restore stopped for safety.",
"ملخص النسخة:":"Backup summary:","شخص،":"people,","بند،":"categories,","حركة،":"transactions,","دعوة متابعة.":"view invitations.",
"هذه النسخة من حساب آخر؛ وستُكتب في حسابك الحالي فقط.":"This backup belongs to another account; it will be written only to your current account.",
"قبل الاستعادة ستُنزّل نسخة احتياطية من حالتك الحالية تلقائيًا.":"Before restoring, a backup of your current state will be downloaded automatically.",
"ستستبدل الاستعادة بيانات حسابك الحالي بالكامل في عملية واحدة آمنة. ستُلغى مشاركات المتابعة الحالية، وستعود دعوات النسخة v3 معلقة حتى يدخل المتابع ببريده نفسه؛ أما نسخ v1/v2 فلا تحتوي على دعوات، ولذلك يجب دعوة المتابعين من جديد. هل أنت متأكد؟":"Restore will replace all data in your current account in one safe operation. Current view shares will be revoked, and v3 invitations will return to pending until viewers sign in with their own email; v1/v2 backups contain no invitations, so viewers must be invited again. Are you sure?",
"أُلغيت الاستعادة، وبقيت بياناتك كما هي.":"Restore cancelled; your data remains unchanged.",
"جارٍ تنزيل نسخة من حالتك الحالية قبل الاستعادة…":"Downloading a backup of your current state before restore…",
"تعذر تنزيل نسخة من حالتك الحالية، فتوقفت الاستعادة وبقيت بياناتك كما هي.":"Could not download a backup of your current state, so restore stopped and your data remains unchanged.",
"جارٍ الاستعادة الآمنة…":"Restoring safely…",
"الاستعادة الآمنة غير مفعّلة بعد في قاعدة البيانات. شغّل ملف band-audit-fixes.sql في Supabase SQL Editor مرة واحدة، ثم حاول مرة أخرى. بقيت بياناتك كما هي ولم يُحذف أي شيء.":"Safe restore is not enabled in the database yet. Run band-audit-fixes.sql in the Supabase SQL Editor once, then try again. Your data remains unchanged and nothing was deleted.",
"توقفت الاستعادة وبقيت بياناتك كما هي:":"Restore stopped and your data remains unchanged:",
"تمت الاستعادة بنجاح في حسابك الحالي.":"Restore completed successfully in your current account.","تمت الاستعادة":"Restore completed",
"هذا الملف ليس نسخة احتياطية صالحة.":"This file is not a valid backup.",
"هذا الملف ليس نسخة احتياطية من بند (schema v1/v2/v3).":"This file is not a Band backup (schema v1/v2/v3).",
"نطاق النسخة غير مدعوم.":"Unsupported backup scope.","القسم":"Section","في النسخة تالف.":"in the backup is corrupted.",
"النسخة أكبر من الحد الآمن للاستعادة.":"The backup exceeds the safe restore limit.",
"توجد معرفات مفقودة أو مكررة في النسخة.":"The backup contains missing or duplicate IDs.",
"يوجد شخص بلا اسم في النسخة.":"The backup contains a person without a name.",
"يوجد بند مرتبط بشخص غير موجود أو بلا اسم.":"The backup contains a category linked to a missing person or without a name.",
"توجد مسودة مرتبطة بشخص غير موجود.":"The backup contains a draft linked to a missing person.",
"توجد مسودة مرتبطة ببند يخص شخصًا آخر.":"The backup contains a draft linked to another person's category.",
"بنود إحدى المسودات في النسخة تالفة.":"Items in one backup draft are corrupted.",
"توجد دعوة متابعة تالفة في النسخة.":"The backup contains a corrupted view invitation.",
"توجد دعوة متابعة مكررة في النسخة.":"The backup contains a duplicate view invitation.",
"توجد حركة مرتبطة بشخص غير موجود.":"The backup contains a transaction linked to a missing person.",
"يوجد نوع حركة غير مدعوم في النسخة.":"The backup contains an unsupported transaction type.",
"يوجد مبلغ غير صالح في النسخة.":"The backup contains an invalid amount.",
"يوجد تاريخ حركة غير صالح في النسخة.":"The backup contains an invalid transaction date.",
"نقدية مستلمة مرتبطة ببند في النسخة.":"Cash received is linked to a category in the backup.",
"توجد حركة مرتبطة ببند يخص شخصًا آخر.":"The backup contains a transaction linked to another person's category.",
"توجد حركة مرتبطة بمسودة تخص شخصًا آخر.":"The backup contains a transaction linked to another person's draft.",
"عدد السجلات لا يطابق ملخص النسخة.":"Record counts do not match the backup summary.",
"المسح الضوئي لصاحب الحساب فقط؛ وأنت في وضع المتابعة فقط":"Scanning is for the account owner only; you are in view-only mode",
"مسح كشف ضوئيًا —":"Scan statement —","بند:":"Category:",
"📷 صوّر الورقة الآن":"📷 Photograph the page now","🖼 اختر من الصور (حتى ١٠)":"🖼 Choose from photos (up to 10)",
"اقرأ الصور":"Read photos","إدخال يدوي من الصور":"Enter manually from photos","صورة كشف":"Statement photo",
"رُفضت بعض الصور لأنها ليست صورة أو أكبر من 15 ميغابايت، أو لأن العدد أكثر من 10 صور.":"Some files were rejected because they are not images, are larger than 15 MB, or exceed 10 photos.",
"تم اختيار":"Selected","صورة.":"photos.",
"إدخال يدوي: اكتب البنود من الصور بنفسك، وراجعها، ثم أكّد الحفظ.":"Manual entry: type the items from the photos yourself, review them, then confirm saving.",
"جارٍ تحميل محرك القراءة (المرة الأولى فقط)…":"Loading the reading engine (first time only)…",
"جارٍ قراءة الصورة":"Reading photo","من":"of","محاولة":"attempt",
"لم يُحمّل محرك القراءة. تحقق من الاتصال، أو أدخل البنود يدويًا من الصور.":"The reading engine did not load. Check your connection, or enter the items manually from the photos.",
"لم نجد مبالغ واضحة في الصور بعد تجربة الاتجاهات والمعالجة. صوّر الورقة من مسافة أقرب وبإضاءة أوضح، أو أدخل البنود يدويًا.":"No clear amounts were found after trying orientations and processing. Photograph the page closer with clearer lighting, or enter the items manually.",
"قُرئ":"Read","بند قابل للمراجعة":"reviewable items",
"واستُبعد":"and excluded","سطرًا غير واضح أو بلا مبلغ":"unclear lines or lines without an amount",
"ولم تُقرأ":"and could not read","صورة":"photos",
". البنود غير محددة؛ راجع كل بطاقة وحدّد ما تريد حفظه فقط.":". Items are not selected; review each card and select only what you want to save.",
"حفظ هذا البند":"Save this item","ثقة القراءة":"Reading confidence","يدوي":"Manual","حذف البند":"Delete item",
"مبلغ مشكوك في صحته":"Suspicious amount","يوم/شهر/سنة":"DD/MM/YYYY",
"مجموع كل المقروء":"Total read","مجموع المحدد للحفظ":"Selected total to save","الرصيد الحالي":"Current balance",
"قبل حفظ نتيجة المسح":"Before saving scan","الرصيد بعد حفظ المحدد":"Balance after saving selected",
"حدّد الصحيح كله":"Select all valid","ألغِ التحديد كله":"Clear all selections","+ بند":"+ Item",
"تأكيد وحفظ المحدد":"Confirm and save selected","بند بمبلغ صحيح":"items with a valid amount","بند محدد":"selected items",
"بعد حفظ":"After saving","بند محدد فقط":"selected items only",
"الرصيد الحالي نفسه لأنه لا يوجد بند محدد":"Same as current balance because no item is selected",
"إجمالي المحدد صفر لأنه لا يوجد بند محدد بعد. حدّد البنود الصحيحة أو اضغط «حدّد الصحيح كله»، ولن يُحفظ أي شيء إلا بعد الضغط على «تأكيد».":"The selected total is zero because no item is selected yet. Select the correct items or tap “Select all valid”; nothing will be saved until you tap “Confirm”.",
"توجد بنود محددة شبه مكررة؛ فراجعها قبل الحفظ.":"Some selected items look duplicated; review them before saving.",
"بند من كشف ممسوح":"Item from scanned statement","نقدية مستلمة من كشف ممسوح":"Cash received from scanned statement",
"— راجع الوصف":"— review description",
"تحقق أولًا من المبلغ والتاريخ في البطاقات المحددة بالأحمر. التاريخ بصيغة يوم/شهر/سنة.":"First check the amount and date on cards marked in red. Use DD/MM/YYYY.",
"حدّد بندًا واحدًا على الأقل للحفظ.":"Select at least one item to save.",
"يوجد":"There are","بند يشبه حركة موجودة بالفعل بالوصف والمبلغ والتاريخ أنفسهم. هل تريد الحفظ رغم ذلك؟":"items similar to existing transactions with the same description, amount and date. Save anyway?",
"لم تُحفظ المسودة:":"Draft was not saved:",
"تأكيد المسح الضوئي الآمن غير مفعّل بعد في قاعدة البيانات. شغّل ملف band-audit-fixes.sql في Supabase SQL Editor مرة واحدة، ثم حاول مرة أخرى.":"Safe scan confirmation is not enabled in the database yet. Run band-audit-fixes.sql in the Supabase SQL Editor once, then try again.",
"لم يتم الحفظ:":"Save failed:","حُفظ":"Saved","بند":"items",
"يوجد أكثر من رقم في السطر؛ اخترنا الأكبر احتمالًا، فراجع المبلغ.":"There is more than one number on the line; the largest was chosen as a possibility, so review the amount.",
"يوجد رقمان متساويان في السطر؛ فراجع المبلغ والتاريخ.":"There are two equal numbers on the line; review the amount and date.",
"المبلغ كبير جدًا ومشكوك في صحته؛ فراجعه قبل تحديده.":"The amount is very large and suspicious; review it before selecting it.",
"لم يُقرأ الوصف بوضوح؛ فاكتبه بنفسك قبل تحديد البند.":"The description was not read clearly; type it yourself before selecting the item.",
"ثقة قراءة السطر ضعيفة؛ فراجع الوصف والمبلغ والتاريخ.":"Line-reading confidence is low; review the description, amount and date.",
"الاتجاه الحالي":"Current orientation","تباين أقوى":"Stronger contrast","تدوير ٩٠°":"Rotate 90°","تدوير ٢٧٠°":"Rotate 270°","تدوير ١٨٠°":"Rotate 180°",
"تعذر تحميل محرك القراءة":"Could not load the reading engine","الصورة غير مقروءة":"Image could not be read",
"يجب أن تكون كلمة المرور ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط أو حروف أو رموز أو مزيج منها.":"Password must be at least 8 characters; it may contain digits only, letters, symbols, or a mix.",
"جارٍ التنفيذ…":"Working…",
"انتهت مهلة إنشاء الحساب؛ تحقق من الاتصال وحاول مرة أخرى.":"Account creation timed out; check your connection and try again.",
"تم إنشاء الحساب. جارٍ تحميل بياناتك…":"Account created. Loading your data…",
"تم إنشاء الحساب. افتح بريدك الإلكتروني واضغط رابط التأكيد، ثم سجّل دخولك من هنا.":"Account created. Open your email, tap the confirmation link, then log in here.",
"إذا كان البريد مسجلًا، فسيصلك رابط لاستعادة كلمة المرور. افتحه واكتب كلمة مرور جديدة.":"If the email is registered, you will receive a password recovery link. Open it and enter a new password.",
"انتهت مهلة تسجيل الدخول؛ تحقق من الاتصال وحاول مرة أخرى.":"Login timed out; check your connection and try again.",
"تم تسجيل الدخول. جارٍ تحميل بياناتك…":"Logged in. Loading your data…",
"البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد من رابط التأكيد.":"Email or password is incorrect, or your email has not been confirmed yet.",
"لم تؤكد بريدك الإلكتروني بعد. افتح رابط التأكيد الذي وصلك في البريد أولًا.":"Your email is not confirmed yet. Open the confirmation link sent to your email first.",
"هذا البريد مسجل من قبل. سجّل دخولك أو استعد كلمة المرور.":"This email is already registered. Log in or recover your password.",
"كلمة المرور قصيرة؛ اجعلها":"Password is too short; make it",
"رموز على الأقل. يمكنك كتابة ما تريد: أرقامًا أو حروفًا عربية أو إنجليزية أو رموزًا أو مزيجًا منها، دون أي شروط أخرى.":"characters at least. You may use digits, Arabic or English letters, symbols, or a mix, with no other requirements.",
"محاولات كثيرة في وقت قصير؛ انتظر قليلًا وحاول مرة أخرى.":"Too many attempts in a short time; wait a little and try again.",
"تعذر الوصول إلى الخادم؛ تحقق من اتصال الإنترنت وحاول مرة أخرى.":"Could not reach the server; check your internet connection and try again.",
"حدثت مشكلة:":"Something went wrong:",
"يجب أن تكون كلمة المرور ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط.":"Password must be at least 8 characters; it may contain digits only.",
"تم حفظ كلمة المرور الجديدة":"New password saved",
"لم تُحفظ الإعدادات في الحساب:":"Settings were not saved to the account:",
"الجلسة غير متاحة لتحميل البيانات؛ سجّل دخولك وحاول مرة أخرى.":"Session is unavailable for loading data; log in and try again.",
"انتهت مهلة ربط دعوات المتابعة":"Timed out linking view invitations",
"انتهت مهلة تحميل الإعدادات":"Timed out loading settings",
"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى.":"Data loading timed out; check your connection and try again.",
"تعذر تحميل بياناتك الآن:":"Could not load your data now:","حاول مرة أخرى":"Try again",
"تعذر تحديث البيانات الآن:":"Could not update data now:",
"تعذر تحميل مكتبة الاتصال؛ حدّث الصفحة وحاول مرة أخرى.":"Could not load the connection library; refresh the page and try again.",
"انتهت مهلة التحقق من الجلسة":"Session check timed out",
"تعذر التحقق من الجلسة الآن:":"Could not verify the session now:",
"تحقق من الاتصال":"check your connection",
"— تحقق من الاتصال وسجّل دخولك أو حدّث الصفحة.":"— check your connection and log in or refresh the page.",
"متابعو الحساب":"Account Viewers","المتابعون النشطون":"Active viewers","الدعوات المعلقة":"Pending invitations","روابط الدعوة":"Invitation links","دعوة معلقة":"Pending invitation","لديه وصول للمتابعة فقط":"Has view-only access","إلغاء الوصول":"Revoke access","إلغاء الدعوة":"Revoke invitation","لا يوجد متابعون نشطون بعد.":"No active viewers yet.","لا توجد دعوات معلقة.":"No pending invitations.","لا توجد روابط دعوة بعد.":"No invitation links yet.","روابط الدعوة غير مفعّلة بعد في قاعدة البيانات.":"Invitation links are not enabled in the database yet.","أُنشئ في":"Created on","آخر استخدام":"Last used","إنشاء رابط دعوة":"Create invitation link","دعوة ببريد المتابع":"Invite by viewer email",
"رابط الدعوة جاهز للإرسال":"Invitation link ready to send",
"صالح لمدة ٧ أيام ولاستخدام واحد. سيسجل المتابع ببريده الشخصي.":"Valid for 7 days and one use. The viewer will register with their personal email.",
"رابط دعوة":"Invitation link","أُلغي":"Revoked","استُخدم ✓":"Used ✓","منتهي الصلاحية":"Expired","صالح حتى":"Valid until",
"إلغاء الرابط":"Revoke link","جارٍ إنشاء رابط الدعوة…":"Creating invitation link…",
"تم إنشاء رابط الدعوة؛ انسخه أو أرسله عبر واتساب":"Invitation link created; copy it or send it via WhatsApp",
"لم يُنشأ رابط الدعوة":"Invitation link was not created","لم يُنشأ رابط الدعوة:":"Invitation link was not created:",
"رابط الدعوة غير مفعّل بعد في قاعدة البيانات. شغّل ملف":"Invitation links are not enabled in the database yet. Run the file",
"في Supabase SQL Editor مرة واحدة، ثم حدّث الصفحة.":"in the Supabase SQL Editor once, then refresh the page.",
"هل تريد إلغاء رابط الدعوة؟ لن يتمكن من يفتحه من المتابعة.":"Revoke this invitation link? Anyone opening it will not be able to view the account.",
"أُلغي رابط الدعوة":"Invitation link revoked",
"سجّل ببريدك الإلكتروني الشخصي، أو سجّل دخولك إن كان لديك حساب. بعد تأكيد البريد ستتمكن من متابعة الحساب المشترك فقط.":"Register with your personal email, or log in if you already have an account. After confirming your email, you will be able to view the shared account only.",
"افتح الرابط وسجّل ببريدك الإلكتروني الشخصي، أو سجّل دخولك إن كان لديك حساب. بعد تأكيد البريد ستتمكن من متابعة هذا الحساب فقط، وسيظهر لديك كل جديد.":"Open the link and register with your personal email, or log in if you already have an account. After confirming your email, you will be able to view this account only, and new activity will appear for you.",
"رابط الدعوة غير مفعّل بعد في قاعدة البيانات؛ شغّل ملف band-invite-links.sql مرة واحدة ثم افتح الرابط مرة أخرى.":"Invitation links are not enabled in the database yet; run band-invite-links.sql once, then open the link again.",
"أكّد بريدك الإلكتروني أولًا، ثم افتح رابط الدعوة مرة أخرى.":"Confirm your email first, then open the invitation link again.",
"انتهت صلاحية رابط الدعوة؛ اطلب رابطًا جديدًا.":"The invitation link has expired; request a new link.",
"أُلغي رابط الدعوة؛ اطلب رابطًا جديدًا.":"The invitation link was revoked; request a new link.",
"استُخدم رابط الدعوة بالفعل؛ اطلب رابطًا جديدًا.":"The invitation link has already been used; request a new link.",
"هذا رابط دعوة أنشأته أنت؛ أرسله إلى المتابع ليفتحه من حسابه.":"You created this invitation link; send it to the viewer to open from their account.",
"رابط الدعوة غير صالح؛ اطلب رابطًا جديدًا.":"The invitation link is invalid; request a new link.",
"تفعيل دعوة البريد يحتاج تحديث قاعدة البيانات؛ اطلب من صاحب الحساب رابط دعوة جديدًا أو تحديث البرنامج.":"Activating an email invitation needs a database update; ask the account owner for a new invitation link or a program update.",
"رابط الدعوة القديم لا يحدد الحساب بدقة؛ اطلب رابط دعوة جديدًا لهذا الحساب.":"The old invitation link does not identify the account precisely; request a new invitation link for this account.",
"دعوة هذا الحساب غير متاحة؛ اطلب رابط دعوة جديدًا.":"The invitation for this account is unavailable; request a new invitation link.",
"التقارير":"Reports","الحسابات المشتركة":"Shared accounts",
"👁 متابعة فقط · يمكنك التصفح والبحث والتصفية وعرض التقارير دون تعديل أي بيانات.":"👁 View only · You can browse, search, filter and view reports without editing any data.",
"👁 هذا الحساب للمتابعة فقط · تقارير وبحث وتصفية دون تعديله أو مشاركته. النسخة الاحتياطية والاستعادة أدناه لمساحتك الخاصة فقط ولا تشمل حسابات المتابعة.":"👁 This account is view-only · Reports, search and filtering without editing or sharing it. Backup and restore below apply only to your private workspace and exclude followed accounts.",
"هذا حساب للمتابعة فقط، ولا يمكنك تعديله أو إدارته":"This is a view-only account; you cannot edit or manage it",
"دفتر حركات البند":"Category transaction ledger","— متابعة فقط":"— View only",
"نسخة احتياطية JSON لمساحتك الخاصة":"JSON backup of your private workspace","لا تشمل الحسابات التي تتابعها، ولا تؤثر الاستعادة فيها.":"Followed accounts are excluded, and restore does not affect them.",
"ج.م":"EGP","جنيه":"EGP",
"اكتب كلمة المرور لتسجيل الدخول.":"Enter your password to log in.",
"يجب أن تكون كلمة المرور الجديدة ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط أو حروف أو رموز أو مزيج منها.":"The new password must be at least 8 characters; it may contain only digits, letters, symbols, or a mix.",
"أُلغي الحفظ لمراجعة المبلغ الكبير.":"Saving was cancelled so you can review the large amount.",
"مبلغ كبير جدًا، سيُطلب تأكيد":"very large amount; confirmation will be required",
"مبلغ كبير جدًا ومشكوك فيه، راجعه قبل التحديد":"very large and suspicious amount; review it before selecting it",
};
const keys=Object.keys(EN).sort((a,b)=>b.length-a.length);
let lang="ar";
try{lang=localStorage.getItem("band-lang")==="en"?"en":"ar";}catch(e){}
function translateString(value){
  if(lang!=="en"||value==null)return value;
  let s=String(value);
  if(!/[\u0600-\u06ff]/.test(s))return s;
  const trimmed=s.trim();
  if(EN[trimmed])return s.replace(trimmed,EN[trimmed]);
  for(const k of keys){if(s.includes(k))s=s.split(k).join(EN[k]);}
  return s;
}
const originalText=new WeakMap(),originalAttrs=new WeakMap();
function translateNode(node){
  if(node.nodeType===3){
    if(node.parentElement&&node.parentElement.closest("[data-no-translate]"))return;
    if(!originalText.has(node))originalText.set(node,node.nodeValue);
    const original=originalText.get(node);
    const next=lang==="en"?translateString(original):original;
    if(node.nodeValue!==next)node.nodeValue=next;
    return;
  }
  if(node.nodeType!==1)return;
  if(node.closest&&node.closest("[data-no-translate]"))return;
  for(const attr of ["placeholder","title","aria-label","alt","data-label"]){
    if(!node.hasAttribute||!node.hasAttribute(attr))continue;
    let saved=originalAttrs.get(node);
    if(!saved){saved={};originalAttrs.set(node,saved);}
    if(!(attr in saved))saved[attr]=node.getAttribute(attr);
    const original=saved[attr];
    const next=lang==="en"?translateString(original):original;
    if(node.getAttribute(attr)!==next)node.setAttribute(attr,next);
  }
  node.childNodes.forEach(translateNode);
}
function apply(root){
  document.documentElement.lang=lang;
  document.documentElement.dir=lang==="en"?"ltr":"rtl";
  document.title=lang==="en"?"Band — Accounting and Expenses":"بند Band — المحاسبة والمصروفات";
  const btn=document.getElementById("langBtn");
  if(btn){btn.textContent=lang==="en"?"عربي":"English";btn.title=lang==="en"?"التبديل إلى العربية":"Switch to English";btn.setAttribute("aria-label",btn.title);}
  translateNode(root||document.body);
}
let applying=false;
function observe(){
  const observer=new MutationObserver(records=>{
    if(applying)return;
    applying=true;
    try{
      for(const record of records){
        if(record.type==="characterData")translateNode(record.target);
        record.addedNodes&&record.addedNodes.forEach(translateNode);
        if(record.type==="attributes")translateNode(record.target);
      }
    }finally{applying=false;}
  });
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["placeholder","title","aria-label","alt","data-label"]});
}
function setLang(next){
  lang=next==="en"?"en":"ar";
  try{localStorage.setItem("band-lang",lang);}catch(e){}
  applying=true;
  try{apply(document.body);}finally{applying=false;}
  return lang;
}
window.BandI18n={get lang(){return lang;},translateString,apply,setLang,observe};
document.addEventListener("DOMContentLoaded",()=>{apply(document.body);observe();});
})();
