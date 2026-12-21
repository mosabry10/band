"use strict";
(function () {
  const dict = {
    "بند": "Band",
    "بند Band": "Band",
    "لوحة إدارة بند Band": "Band Admin Dashboard",
    "برنامج بند": "Band app",
    "تسجيل الخروج": "Log out",
    "لوحة إدارة": "Band admin",
    "سجّل دخولك بحساب صاحب البرنامج فقط.": "Sign in with the program owner's account only.",
    "البريد الإلكتروني": "Email",
    "كلمة المرور": "Password",
    "تسجيل الدخول": "Log in",
    "غير مسموح": "Access denied",
    "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض إحصاءات الإدارة.": "This account is not the program owner's account and cannot view admin statistics.",
    "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض قائمة المستخدمين.": "This account is not the program owner's account and cannot view the users list.",
    "تسجيل الخروج وتجربة حساب آخر": "Log out and try another account",
    "لوحة إدارة البرنامج": "Program admin dashboard",
    "↻ تحديث": "↻ Refresh",
    "تحديث": "Refresh",
    "إحصاءات وأعداد استخدام فقط، دون مبالغ أو أسماء حسابات أو محتوى حركات وفواتير.": "Usage statistics and counts only, with no amounts, account names, or transaction and invoice contents.",
    "التسجيلات والدخول آخر ٣٠ يومًا": "Registrations and sign-ins in the last 30 days",
    "رسم التسجيلات والدخول اليومي": "Daily registrations and sign-ins chart",
    "المستخدمون المسجلون": "Registered users",
    "ابحث بالبريد الإلكتروني": "Search by email",
    "ترتيب المستخدمين": "Sort users",
    "الأحدث تسجيلًا": "Newest registration",
    "الأقدم تسجيلًا": "Oldest registration",
    "الأحدث دخولًا": "Most recent sign-in",
    "البريد من أ إلى ي": "Email A to Z",
    "المؤكدون أولًا": "Confirmed first",
    "تصفية المستخدمين": "Filter users",
    "كل المستخدمين": "All users",
    "نشطون اليوم": "Active today",
    "نشطون آخر ٧ أيام": "Active in the last 7 days",
    "نشطون آخر ٣٠ يومًا": "Active in the last 30 days",
    "خاملون": "Inactive",
    "مؤكدون": "Confirmed",
    "غير مؤكدين": "Unconfirmed",
    "موقوفون": "Disabled",
    "التسجيل": "Registered",
    "آخر دخول": "Last sign-in",
    "الحالة": "Status",
    "حسابات": "Accounts",
    "بنود": "Categories",
    "حركات": "Transactions",
    "فواتير": "Invoices",
    "متابعون": "Followers",
    "المحافظة والجهاز": "Governorate and device",
    "الباقة والحدود": "Plan and limits",
    "مصدر التسجيل": "Signup source",
    "إجراءات": "Actions",
    "تنبيهات المستخدمين": "User alerts",
    "حالة البرنامج": "Program status",
    "تنزيل نسخة إدارية فورية": "Download instant admin backup",
    "النسخة الفورية بيانات إدارية وأعداد فقط، بلا كلمات سر أو مبالغ أو محتوى حسابات وفواتير. النسخ المجدول الكامل لقاعدة البيانات لا يمكن تشغيله بأمان من واجهة المتصفح؛ يفعّل من إعدادات Supabase Backup/PITR حسب الخطة، أو مهمة خارجية آمنة خارج المتصفح.": "The instant backup contains admin data and counts only, with no passwords, amounts, or account and invoice contents. A full scheduled database backup cannot be run safely from the browser interface; enable it in Supabase Backup/PITR settings according to your plan, or use a secure external task outside the browser.",
    "استخدام الأدوات": "Tool usage",
    "المحافظات": "Governorates",
    "الباقات والحدود": "Plans and limits",
    "الكود بالإنجليزية": "Code in English",
    "اسم الباقة": "Plan name",
    "حد الحسابات (فارغ = بلا حد)": "Accounts limit (blank = unlimited)",
    "حد الفواتير (فارغ = بلا حد)": "Invoices limit (blank = unlimited)",
    "السعر المستقبلي": "Future price",
    "مدة الاشتراك بالأيام": "Subscription length in days",
    "مساحة MB": "Storage MB",
    "مدفوعة": "Paid",
    "مفعّلة": "Enabled",
    "حفظ الباقة": "Save plan",
    "أكواد وروابط مصدر التسجيل": "Signup source codes and links",
    "الكود مثل facebook": "Code, e.g. facebook",
    "الوصف": "Description",
    "مفعّل": "Enabled",
    "حفظ المصدر": "Save source",
    "سجل الإجراءات الإدارية": "Admin activity log",
    "التقرير الأسبوعي": "Weekly report",
    "تنزيل التقرير": "Download report",
    "التقرير جاهز داخل اللوحة للتنزيل. إرساله مجدولًا بالبريد يحتاج مهمة خارجية آمنة أو خدمة بريد؛ لا يُرسل تلقائيًا من المتصفح.": "The report is ready to download from the dashboard. Sending it on a schedule by email requires a secure external task or email service; it is not sent automatically from the browser.",
    "دعم المستخدمين": "User support",
    "التقييم والاقتراحات": "Ratings and suggestions",
    "إحصاءات الصفحات": "Page statistics",
    "وضع الصيانة والاشتراكات": "Maintenance mode and subscriptions",
    "تفعيل الصيانة (المالك والمساعدون يدخلون)": "Enable maintenance (owner and assistants can still sign in)",
    "رسالة الصيانة": "Maintenance message",
    "تبدأ في": "Starts at",
    "تنتهي في": "Ends at",
    "حفظ الصيانة": "Save maintenance",
    "تفعيل حدود الاشتراكات مستقبلًا (موقوف افتراضيًا حتى لا يُقفل الحاليون)": "Enable subscription limits in the future (off by default so current users are not locked out)",
    "حفظ حالة الاشتراكات": "Save subscription status",
    "الدفع يدوي فقط الآن من زر «الاشتراك» بجانب كل مستخدم؛ لا توجد بوابة دفع.": "Payment is manual only for now, using the Subscription button beside each user; there is no payment gateway.",
    "مساعدو لوحة الإدارة": "Admin dashboard assistants",
    "بريد المساعد": "Assistant email",
    "مشاهد إحصاءات فقط": "Statistics viewer only",
    "مدير مستخدمين": "User manager",
    "مالك كامل": "Full owner",
    "إزالة الصلاحية": "Remove access",
    "حفظ الصلاحية": "Save access",
    "اختبار نسخة جديدة": "Test a new version",
    "مفتاح الميزة": "Feature key",
    "اسم الميزة": "Feature name",
    "معاينة النسخة الجديدة": "New version preview",
    "نسبة الإطلاق": "Rollout percentage",
    "للمجموعة التجريبية فقط": "Beta group only",
    "حفظ الميزة": "Save feature",
    "بريد مستخدم تجريبي": "Beta user email",
    "إضافة للتجربة": "Add to beta",
    "إزالة من التجربة": "Remove from beta",
    "كود رابط تجريبي جديد": "New beta link code",
    "حفظ كود الرابط": "Save link code",
    "إشعار لكل المستخدمين": "Announcement for all users",
    "العنوان": "Title",
    "النص": "Body",
    "يبدأ في (اختياري)": "Starts at (optional)",
    "ينتهي في (اختياري)": "Ends at (optional)",
    "حفظ الإشعار": "Save announcement",
    "جديد": "New",
    "الأخطاء والمشاكل": "Errors and issues",
    "جارٍ التحميل": "Loading",
    "عدد المستخدمين المسجلين": "Registered users",
    "حسابات مؤكدة البريد": "Email-confirmed accounts",
    "حسابات غير مؤكدة البريد": "Unconfirmed email accounts",
    "مستخدمون جدد اليوم": "New users today",
    "مستخدمون جدد في آخر ٧ أيام": "New users in the last 7 days",
    "مستخدمون جدد في آخر ٣٠ يومًا": "New users in the last 30 days",
    "نشطون في آخر ٧ أيام": "Active in the last 7 days",
    "نشطون في آخر ٣٠ يومًا": "Active in the last 30 days",
    "أحدث تسجيل": "Latest registration",
    "أحدث تسجيل دخول": "Latest sign-in",
    "وقت تحديث الإحصاءات": "Statistics updated at",
    "⛔ موقوف": "⛔ Disabled",
    "🟢 نشط اليوم": "🟢 Active today",
    "🟢 نشط آخر ٧ أيام": "🟢 Active in the last 7 days",
    "🟡 نشط آخر ٣٠ يومًا": "🟡 Active in the last 30 days",
    "⚪ خامل": "⚪ Inactive",
    "✅ مؤكد": "✅ Confirmed",
    "⏳ غير مؤكد": "⏳ Unconfirmed",
    "مؤكد": "Confirmed",
    "غير مؤكد": "Unconfirmed",
    "جهاز غير مسجل": "No device recorded",
    "بلا حد": "Unlimited",
    "حساب المالك محمي": "Owner account is protected",
    "تفعيل": "Enable",
    "إيقاف": "Disable",
    "الاشتراك": "Subscription",
    "الحدود": "Limits",
    "حذف": "Delete",
    "لا توجد نتائج.": "No results.",
    "جارٍ تحميل المستخدمين…": "Loading users…",
    "قائمة المستخدمين غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.": "The users list is not enabled yet. Run sql/band-admin-suite.sql once in Supabase with the program owner's approval.",
    "تعذر تحميل قائمة المستخدمين الآن. تحقق من الاتصال وحاول مرة أخرى.": "Could not load the users list right now. Check your connection and try again.",
    "أحدث التسجيلات": "Latest registrations",
    "لا توجد تسجيلات بعد.": "No registrations yet.",
    "الأخضر تسجيلات، والذهبي مستخدمون دخلوا فعليًا في اليوم.": "Green is registrations, and gold is users who actually signed in that day.",
    "لا توجد أحداث دخول يومية محفوظة بعد؛ الذهبي يوضح آخر دخول معروف لكل مستخدم، وسيبدأ العد الفعلي بعد تشغيل SQL وفتح المستخدمين لبند.": "No daily sign-in events are saved yet; gold shows each user's latest known sign-in, and actual counting will start after the SQL is run and users open Band.",
    "✅ مفعّل": "✅ Enabled",
    "⏸ موقوف": "⏸ Disabled",
    "تعديل": "Edit",
    "لا توجد إشعارات بعد.": "No announcements yet.",
    "🔴 مفتوح": "🔴 Open",
    "✅ محلول": "✅ Resolved",
    "مستخدم محذوف": "Deleted user",
    "التفاصيل": "Details",
    "تعليم كمحلول": "Mark as resolved",
    "إعادة فتح": "Reopen",
    "لا توجد أخطاء مسجلة.": "No errors recorded.",
    "لا يوجد.": "None.",
    "قاعدة البيانات": "Database",
    "✅ تعمل": "✅ Working",
    "⚠️ غير معروفة": "⚠️ Unknown",
    "تخزين الفواتير الخاص": "Private invoice storage",
    "✅ جاهز": "✅ Ready",
    "⚠️ غير جاهز": "⚠️ Not ready",
    "ملفات الفواتير": "Invoice files",
    "حجم الملفات": "File size",
    "آخر خطأ": "Latest error",
    "آخر فحص": "Latest check",
    "الفواتير": "Invoices",
    "المسح": "Scan",
    "الطباعة": "Print",
    "البحث": "Search",
    "الأداة": "Tool",
    "الإجمالي": "Total",
    "٧ أيام": "7 days",
    "٣٠ يومًا": "30 days",
    "مستخدمون": "Users",
    "لا توجد أحداث استخدام أدوات بعد؛ يبدأ العد بعد تشغيل SQL واستخدام الأدوات.": "No tool usage events yet; counting starts after the SQL is run and the tools are used.",
    "لم يكتب أي مستخدم محافظته بعد.": "No user has entered their governorate yet.",
    "لا توجد باقات.": "No plans.",
    "نسخ الرابط": "Copy link",
    "نُسخ ✅": "Copied ✅",
    "لا توجد مصادر تسجيل بعد.": "No signup sources yet.",
    "مستخدمون جدد": "New users",
    "نشطون": "Active users",
    "دعم مفتوح": "Open support",
    "أخطاء مفتوحة": "Open errors",
    "تقييمات": "Ratings",
    "متوسط التقييم": "Average rating",
    "استخدام أدوات": "Tool usage",
    "فتح صفحات": "Page opens",
    "🔴 مفتوح ": "🔴 Open",
    "🟡 قيد المعالجة": "🟡 In progress",
    "✅ مغلق": "✅ Closed",
    "المالك": "Owner",
    "المستخدم": "User",
    "اكتب الرد": "Write a reply",
    "إرسال الرد": "Send reply",
    "مفتوح": "Open",
    "قيد المعالجة": "In progress",
    "مغلق": "Closed",
    "لا توجد طلبات دعم بعد.": "No support requests yet.",
    "لا توجد تقييمات بعد.": "No ratings yet.",
    "الرئيسية": "Home",
    "حساب شخص": "Person account",
    "التقارير": "Reports",
    "الدعم": "Support",
    "لا توجد إحصاءات صفحات بعد.": "No page statistics yet.",
    "مشاهد إحصاءات": "Statistics viewer",
    "✅ مفعّلة": "✅ Enabled",
    "⏸ موقوفة": "⏸ Disabled",
    "تجريبي فقط": "Beta only",
    "لا يوجد مستخدمون تجريبيون بعد.": "No beta users yet.",
    "لا توجد إجراءات إدارية مسجلة بعد.": "No admin actions recorded yet.",
    "أدوات الإدارة الجديدة غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.": "The new admin tools are not enabled yet. Run sql/band-admin-suite.sql once in Supabase with the program owner's approval.",
    "تعذر تحميل أدوات الإدارة الآن.": "Could not load the admin tools right now.",
    "تاريخ التسجيل": "Registration date",
    "النشاط": "Activity",
    "تأكيد البريد": "Email confirmation",
    "المحافظة": "Governorate",
    "آخر جهاز": "Latest device",
    "الباقة": "Plan",
    "المستخدمون": "Users",
    "لوحة الإدارة غير مفعّلة بعد في قاعدة البيانات. يلزم تشغيل ملف sql/band-admin-stats.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.": "The admin dashboard is not enabled in the database yet. Run sql/band-admin-stats.sql once in Supabase with the program owner's approval.",
    "تعذر تحميل إحصاءات الإدارة الآن. تحقق من الاتصال وحاول مرة أخرى.": "Could not load admin statistics right now. Check your connection and try again.",
    "تعذر التحقق من الجلسة الآن. تحقق من الاتصال وحاول مرة أخرى.": "Could not verify the session right now. Check your connection and try again.",
    "جارٍ تسجيل الدخول…": "Signing in…",
    "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد.": "The email or password is incorrect, or your email has not been confirmed yet.",
    "كود الباقة:": "Plan code:",
    "الحالة: free / trial / active / past_due / cancelled / expired": "Status: free / trial / active / past_due / cancelled / expired",
    "مدة الاشتراك بالأيام من اليوم (فارغ = بلا تاريخ انتهاء):": "Subscription length in days from today (blank = no end date):",
    "ملاحظة دفع يدوية (اختيارية):": "Manual payment note (optional):",
    "حد الحسابات الخاص (اتركه فارغًا لاستخدام حد الباقة):": "Custom accounts limit (leave blank to use the plan limit):",
    "حد الفواتير الخاص (اتركه فارغًا لاستخدام حد الباقة):": "Custom invoices limit (leave blank to use the plan limit):",
    "الحدود يجب أن تكون أرقامًا صحيحة غير سالبة أو فارغة.": "Limits must be non-negative whole numbers or blank.",
    "إيقاف هذا المستخدم ومنعه من دخول بند؟": "Disable this user and prevent them from entering Band?",
    "تفعيل هذا المستخدم مرة أخرى؟": "Enable this user again?",
    "سيُحذف المستخدم وكل بياناته نهائيًا. اكتب بريده للتأكيد:": "The user and all their data will be permanently deleted. Type their email to confirm:",
    "لم يُحذف المستخدم؛ البريد المكتوب لا يطابق بريده.": "The user was not deleted; the typed email does not match their email.",
    "حساب المالك محمي ولا يمكن إيقافه أو حذفه.": "The owner account is protected and cannot be disabled or deleted.",
    "تعذر تنفيذ الإجراء الآن.": "Could not complete the action right now.",
    "حُفظ الإشعار.": "Announcement saved.",
    "يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase أولًا.": "Run sql/band-admin-suite.sql in Supabase first.",
    "تعذر حفظ الإشعار الآن.": "Could not save the announcement right now.",
    "حذف هذا الإشعار؟": "Delete this announcement?",
    "حذف هذا الخطأ من السجل؟": "Delete this error from the log?",
    "نزلت النسخة الإدارية الفورية.": "Instant admin backup downloaded.",
    "تعذر تنزيل النسخة الآن.": "Could not download the backup right now.",
    "حُفظت الباقة.": "Plan saved.",
    "تعذر حفظ الباقة؛ راجع الكود والحدود.": "Could not save the plan; check the code and limits.",
    "حُفظ مصدر التسجيل.": "Signup source saved.",
    "تعذر حفظ المصدر؛ راجع الكود.": "Could not save the source; check the code.",
    "انسخ الرابط:": "Copy the link:",
    "تقرير بند الأسبوعي": "Band weekly report",
    "تعذر إرسال الرد.": "Could not send the reply.",
    "تعذر تغيير الحالة.": "Could not change the status.",
    "حُفظ وضع الصيانة.": "Maintenance mode saved.",
    "تعذر حفظ الصيانة.": "Could not save maintenance mode.",
    "تفعيل حدود الاشتراكات قد يمنع إضافة حسابات/فواتير فوق حدود الباقات. هل تؤكد؟": "Enabling subscription limits may prevent adding accounts or invoices above plan limits. Do you confirm?",
    "حُفظت حالة الاشتراكات.": "Subscription status saved.",
    "تعذر حفظ حالة الاشتراكات.": "Could not save the subscription status.",
    "حُفظت الصلاحية.": "Access saved.",
    "تعذر حفظ الصلاحية؛ تأكد أن المساعد سجل في بند أولًا.": "Could not save access; make sure the assistant has registered in Band first.",
    "حُفظت الميزة.": "Feature saved.",
    "تعذر حفظ الميزة.": "Could not save the feature.",
    "حُدثت المجموعة التجريبية.": "Beta group updated.",
    "تعذر تحديث المجموعة التجريبية؛ تأكد أن المستخدم سجل أولًا.": "Could not update the beta group; make sure the user has registered first.",
    "تعذر حفظ كود الرابط.": "Could not save the link code.",
    "حُفظ كود الرابط التجريبي.": "Beta link code saved.",
    "دي بوابة اللوحة: الدخول بحساب المالك أو مساعد له صلاحية، وبعدها تظهر الإحصاءات وأزرار التحكم.": "This is the dashboard entrance: sign in as the owner or an authorized assistant, then statistics and controls appear.",
    "الرسالة دي معناها إن الحساب الحالي مالوش صلاحية إدارة. اخرج وجرّب حساب المالك.": "This means the current account has no admin access. Log out and try the owner account.",
    "أزرار التحكم السريعة": "Quick control buttons",
    "كل زر من دول يوديك للقسم اللي فيه الشرح وأزرار التحكم بتاعته.": "Each button takes you to the section with its explanation and controls.",
    "الإحصاءات": "Statistics",
    "التنبيهات": "Alerts",
    "الاستخدام": "Usage",
    "الباقات": "Plans",
    "الصيانة والاشتراكات": "Maintenance and subscriptions",
    "المساعدون": "Assistants",
    "البيتا": "Beta",
    "الإشعارات": "Announcements",
    "الأخطاء": "Errors",
    "النسخ وسلة المهملات": "Backups and trash",
    "الإحصاءات العامة": "General statistics",
    "↻ تحديث الإحصاءات": "↻ Refresh statistics",
    "دي أرقام سريعة عن عدد المستخدمين ونشاطهم. كل بطاقة تحتها شرحها، وزر التحديث يجيب أحدث أرقام من قاعدة البيانات.": "These are quick numbers about users and activity. Each card has an explanation, and Refresh loads the latest numbers from the database.",
    "فتح تحكم المستخدمين": "Open user controls",
    "فتح التنبيهات": "Open alerts",
    "تنزيل الإحصاءات CSV": "Download statistics CSV",
    "الرسم بيوريك النمو يوم بيوم: الأخضر ناس سجلت، والذهبي ناس دخلت. اختر اللي عاوز تشوفه أو نزّل الأرقام.": "The chart shows daily growth: green is registrations and gold is sign-ins. Choose what to view or download the numbers.",
    "التسجيلات والدخول": "Registrations and sign-ins",
    "التسجيلات فقط": "Registrations only",
    "الدخول فقط": "Sign-ins only",
    "تنزيل بيانات الرسم CSV": "Download chart data CSV",
    "تحديث الرسم": "Refresh chart",
    "هنا تشوف كل مستخدم وعدد حساباته وبنوده وحركاته وفواتيره ومتابعيه، من غير مبالغ أو محتوى. أزرار كل مستخدم للإيقاف أو التفعيل والاشتراك والحدود والحذف.": "See each user and their counts of accounts, categories, transactions, invoices, and followers, with no amounts or contents. Each user's buttons control disabling, subscription, limits, and deletion.",
    "مسح البحث والفلاتر": "Clear search and filters",
    "تحديث المستخدمين": "Refresh users",
    "الحسابات يعني عدد الأشخاص اللي المستخدم عاملهم، والبنود يعني التصنيفات، والحركات يعني المصروفات والعُهد المسجلة، والمتابعون يعني اللي بيشوفوا حساباته للمتابعة فقط.": "Accounts are people the user created, categories are expense groups, transactions are recorded expenses and cash advances, and followers can only view shared accounts.",
    "تحديث التنبيهات": "Refresh alerts",
    "دي قائمة اللي محتاجين متابعة: سجل ولسه ما أكدش بريده، أو خامل من ٣٠ يوم. كل مجموعة فيها زر يفلتر جدول المستخدمين عليها.": "These users need follow-up: registered without confirming email, or inactive for 30 days. Each group has a button that filters the users table.",
    "دي صحة بند من جوه: قاعدة البيانات، مكان ملفات الفواتير الخاص، عدد الملفات وحجمها، وآخر خطأ وآخر فحص. كل بطاقة تحتها شرحها.": "This is Band's internal health: database, private invoice file storage, file count and size, latest error, and latest check. Each card has an explanation.",
    "إعادة فحص الحالة": "Check status again",
    "فتح الأخطاء والمشاكل": "Open errors and issues",
    "فتح النسخ وسلة المهملات": "Open backups and trash",
    "تحديث الاستخدام": "Refresh usage",
    "الجدول بيقول كل أداة اتستخدمت كام مرة وإمتى وكام مستخدم استخدمها، من غير ما يوريك محتوى أي حساب.": "The table shows how often each tool was used, when, and by how many users, without showing account contents.",
    "تنزيل استخدام الأدوات CSV": "Download tool usage CSV",
    "دي المحافظات اللي المستخدمون كتبوها بنفسهم في حسابهم، وعدد المستخدمين في كل محافظة. مفيش تتبع مكان.": "These are governorates users entered themselves, with the user count in each. There is no location tracking.",
    "تنزيل المحافظات CSV": "Download governorates CSV",
    "فتح المستخدمين": "Open users",
    "هنا تجهز الباقة المجانية والمدفوعة: سعرها ومدتها وحد الحسابات والفواتير والمساحة. الحفظ هنا لا يقفل على حد طول ما حدود الاشتراكات موقوفة.": "Prepare free and paid plans here: price, duration, account and invoice limits, and storage. Saving does not lock anyone out while subscription limits are off.",
    "باقة جديدة / مسح الحقول": "New plan / clear fields",
    "الكود اسم قصير بالإنجليزية مثل free أو pro، والحد الفارغ معناه بلا حد. زر تعديل بجانب أي باقة يملأ الحقول دي عشان تغيرها.": "The code is a short English name such as free or pro, and a blank limit means unlimited. A plan's Edit button fills these fields so you can change it.",
    "اعمل رابطًا لكل مكان تنشر فيه بند، مثل فيسبوك أو واتساب، عشان تعرف التسجيلات جت منين. انسخ الرابط وانشره كما هو.": "Create a link for each place you share Band, such as Facebook or WhatsApp, to see where registrations came from. Copy and publish the link as-is.",
    "مصدر جديد / مسح الحقول": "New source / clear fields",
    "تحديث السجل": "Refresh log",
    "ده سجل مين عمل إيه في الإدارة وإمتى، عشان أي تغيير مهم يبقى معروف صاحبه ووقته.": "This records who did what in admin and when, so important changes have an owner and time.",
    "تنزيل سجل الإجراءات CSV": "Download activity log CSV",
    "ملخص آخر ٧ أيام: مستخدمون جدد ونشاط ودعم وأخطاء وتقييمات واستخدام. كل بطاقة تحتها شرحها.": "A summary of the last 7 days: new users, activity, support, errors, ratings, and usage. Each card has an explanation.",
    "نسخ ملخص التقرير": "Copy report summary",
    "تحديث التقرير": "Refresh report",
    "تحديث الدعم": "Refresh support",
    "هنا رسائل المستخدمين اللي طلبوا مساعدة. اكتب الرد واضغط إرسال، وغيّر الحالة لمفتوح أو قيد المعالجة أو مغلق.": "These are messages from users asking for help. Write a reply, send it, and set the status to open, in progress, or closed.",
    "كل طلبات الدعم": "All support requests",
    "المفتوح فقط": "Open only",
    "المغلق": "Closed",
    "تحديث التقييمات": "Refresh ratings",
    "النجوم والاقتراحات اللي المستخدمون بعتوها، ومتوسط النجوم. دي آراءهم كما كتبوها، لا تتترجم.": "Stars and suggestions sent by users, plus the average rating. Their words stay as written and are not translated.",
    "تنزيل التقييمات CSV": "Download ratings CSV",
    "كل صفحة في بند اتفتحت كام مرة وكام مستخدم فتحها، أعداد فقط من غير محتوى الحسابات.": "How many times each Band page was opened and by how many users, counts only with no account contents.",
    "تنزيل إحصاءات الصفحات CSV": "Download page statistics CSV",
    "الصيانة توقف دخول المستخدمين مؤقتًا برسالة ووقت بداية ونهاية، والمالك والمساعدون والدعم يفضلوا شغالين. حدود الاشتراكات لو اتفعلت تطبق حدود الباقات.": "Maintenance temporarily stops user sign-in with a message and start/end times, while the owner, assistants, and support keep working. Enabling subscription limits applies plan limits.",
    "إيقاف الصيانة الآن": "Stop maintenance now",
    "فتح الباقات والحدود": "Open plans and limits",
    "فتح اشتراكات المستخدمين": "Open user subscriptions",
    "ادي صلاحية لشخص مسجل في بند: مشاهد إحصاءات فقط، أو مدير مستخدمين، أو مالك كامل. إزالة الصلاحية ترجعه مستخدمًا عاديًا.": "Give access to a registered Band user: statistics viewer only, user manager, or full owner. Removing access makes them a normal user again.",
    "مسح الحقول": "Clear fields",
    "البيتا يعني تجربة ميزة جديدة على ناس قليلة قبل الكل. اختر الميزة ونسبة الإطلاق أو المجموعة التجريبية فقط، ثم احفظ.": "Beta means testing a new feature with a few people before everyone. Choose the feature and rollout percentage or beta group only, then save.",
    "ميزة جديدة / مسح الحقول": "New feature / clear fields",
    "نسبة الإطلاق من صفر لمية. لو اخترت للمجموعة التجريبية فقط، الميزة توصل للي تضيفهم تحت أو يدخلوا بكود الرابط.": "Rollout is from zero to one hundred. With beta group only, the feature reaches people you add below or who join with the link code.",
    "المستخدم التجريبي لازم يكون مسجلًا في بند الأول. زر الإزالة بجانب كل اسم تحت يشيله من التجربة.": "A beta user must already be registered in Band. The remove button beside each name below removes them from beta.",
    "نسخ رابط التجربة": "Copy beta link",
    "كود الرابط يخلي اللي يفتح رابط التجربة يدخل المجموعة التجريبية. غيّر الكود لو عاوز توقف الرابط القديم.": "The link code lets anyone opening the beta link join the beta group. Change the code to stop the old link.",
    "اكتب إعلانًا يظهر جوه بند لكل المستخدمين، وحدد يبدأ وينتهي إمتى. ده مش إيميل ومش رسالة واتساب.": "Write an announcement shown inside Band to all users, with start and end times. This is not an email or WhatsApp message.",
    "إشعار جديد / مسح الحقول": "New announcement / clear fields",
    "زر تعديل بجانب إشعار قديم يملأ الحقول دي، وزر إيقاف يخفيه من غير حذف، وحذف يمسحه نهائيًا.": "Edit fills these fields from an old announcement, Disable hides it without deleting, and Delete removes it permanently.",
    "دي أخطاء الواجهة اللي حصلت عند المستخدمين. افتح التفاصيل لو محتاجها، وعلّم الخطأ كمحلول بعد إصلاحه أو احذفه من السجل.": "These are interface errors users hit. Open details if needed, mark an error resolved after fixing it, or delete it from the log.",
    "كل الأخطاء": "All errors",
    "المفتوحة فقط": "Open only",
    "المحلولة فقط": "Resolved only",
    "حذف الأخطاء المحلولة": "Delete resolved errors",
    "تحديث الأخطاء": "Refresh errors",
    "النسخ الاحتياطي وسلة المهملات": "Backups and trash",
    "النسخة الإدارية الفورية تنزّل بيانات الإدارة والأعداد فقط. أما نسخ كل مستخدم وسلة مهملاته فهي داخل حسابه في برنامج بند تحت «نسخي والمحذوفات»، ويقدر يسترجع منها بنفسه خلال ٣٠ يومًا.": "The instant admin backup downloads admin data and counts only. Each user's backups and trash are inside their Band account under My backups and deleted items, and they can restore within 30 days.",
    "تنزيل النسخة الإدارية الفورية": "Download instant admin backup",
    "فتح برنامج بند لنسخي والمحذوفات": "Open Band for my backups and deleted items",
    "تحديث حالة النسخ والتخزين": "Refresh backup and storage status",
    "فتح حالة البرنامج": "Open program status",
    "الاستعادة من سلة المهملات ترجع العنصر المحذوف لصاحبه. الحذف النهائي من داخل حساب المستخدم لا يمكن التراجع عنه.": "Restoring from trash returns the deleted item to its owner. Permanent deletion inside a user account cannot be undone.",
    "أقسام لوحة الإدارة": "Admin dashboard sections",
    "التحكم في الرسم": "Chart controls",
    "تصفية الدعم": "Filter support",
    "تصفية الأخطاء": "Filter errors",
    "كل الحسابات المسجلة في بند من أول يوم.": "All accounts registered in Band since day one.",
    "ناس أكدت بريدها وتقدر تدخل بند.": "People who confirmed their email and can enter Band.",
    "سجلوا ولسه ما أكدوش البريد؛ دول في التنبيهات.": "Registered but have not confirmed email yet; they appear in alerts.",
    "تسجيلات جديدة من بداية اليوم.": "New registrations since the start of today.",
    "نمو التسجيلات خلال أسبوع.": "Registration growth during one week.",
    "نمو التسجيلات خلال شهر.": "Registration growth during one month.",
    "دخلوا بند مرة على الأقل خلال أسبوع.": "Entered Band at least once during one week.",
    "دخلوا بند مرة على الأقل خلال شهر.": "Entered Band at least once during one month.",
    "وقت آخر حساب جديد اتعمل.": "When the newest account was created.",
    "فتح أحدث المستخدمين": "Open newest users",
    "وقت آخر دخول معروف لأي مستخدم.": "The latest known sign-in time for any user.",
    "فتح الأحدث دخولًا": "Open most recent sign-ins",
    "الوقت اللي الأرقام دي اتحسبت فيه.": "When these numbers were calculated.",
    "تحديث الآن": "Refresh now",
    "لا يمكن إيقاف المالك أو حذفه من اللوحة.": "The owner cannot be disabled or deleted from the dashboard.",
    "إيقاف يمنع الدخول، والاشتراك يغير الباقة، والحدود تخصص السعة، وحذف يمسح المستخدم وبياناته نهائيًا.": "Disable blocks sign-in, Subscription changes the plan, Limits customize capacity, and Delete permanently removes the user and their data.",
    "دول سجلوا بعد آخر مرة فتحت فيها اللوحة. افتح جدول المستخدمين لو عاوز تتحكم في حساب أي واحد منهم.": "These registered after your last dashboard visit. Open the users table to control any of their accounts.",
    "تحديث التسجيلات": "Refresh registrations",
    "آخر ناس عملت حساب في بند ووقت تسجيل كل واحد. التحكم فيهم من جدول المستخدمين.": "The newest Band accounts and when each registered. Control them from the users table.",
    "الإشعار ده ظاهر للمستخدمين داخل بند في وقته.": "This announcement is visible to users inside Band at its scheduled time.",
    "الإشعار ده موقوف ومش ظاهر للمستخدمين.": "This announcement is disabled and not visible to users.",
    "لا توجد أخطاء في هذا الاختيار.": "No errors in this selection.",
    "الخطأ ده لسه محتاج إصلاح أو متابعة.": "This error still needs a fix or follow-up.",
    "الخطأ ده اتعلم كمحلول؛ تقدر تعيد فتحه لو رجع.": "This error is marked resolved; reopen it if it returns.",
    "دول عملوا حساب ولسه ما ضغطوش رابط تأكيد البريد، فممكن ما يقدروش يدخلوا.": "These created an account but have not clicked the email confirmation link, so they may not be able to sign in.",
    "عرض غير المؤكدين في المستخدمين": "Show unconfirmed users",
    "دول ما دخلوش بند من شهر أو أكثر، أو لم يسجل لهم دخول معروف.": "These have not entered Band for a month or more, or have no known sign-in.",
    "عرض الخاملين في المستخدمين": "Show inactive users",
    "مكان حسابات المستخدمين وبيانات بند الأساسية.": "Where user accounts and Band's core data live.",
    "مكان صور وملفات الفواتير، ومش مفتوح للعامة.": "Where invoice images and files live, not open to the public.",
    "عدد ملفات الفواتير المحفوظة لكل المستخدمين.": "Number of invoice files saved for all users.",
    "المساحة اللي ملفات الفواتير واخداها.": "Storage space used by invoice files.",
    "وقت أحدث خطأ واجهة اتسجل؛ افتح قسم الأخطاء للتفاصيل.": "When the newest interface error was recorded; open Errors for details.",
    "فتح الأخطاء": "Open errors",
    "وقت آخر مرة اللوحة فحصت الحالة دي.": "When the dashboard last checked this status.",
    "فحص الآن": "Check now",
    "باقة مدفوعة مجهزة للاشتراكات المستقبلية.": "A paid plan prepared for future subscriptions.",
    "باقة مجانية للمستخدمين الحاليين والجدد.": "A free plan for current and new users.",
    "تعديل الباقة": "Edit plan",
    "إيقاف الباقة": "Disable plan",
    "تفعيل الباقة": "Enable plan",
    "تعيينها لمستخدم": "Assign to a user",
    "انشر الرابط ده في مكانه، وكل تسجيل ييجي منه يتحسب هنا.": "Publish this link in its place, and every registration from it is counted here.",
    "تعديل المصدر": "Edit source",
    "إيقاف المصدر": "Disable source",
    "تفعيل المصدر": "Enable source",
    "سجلوا خلال آخر ٧ أيام.": "Registered during the last 7 days.",
    "دخلوا بند خلال آخر ٧ أيام.": "Entered Band during the last 7 days.",
    "طلبات لسه ما اتقفلتش ومحتاجة رد أو متابعة.": "Requests not closed yet that need a reply or follow-up.",
    "أخطاء لسه ما اتعلمتش كمحلولة.": "Errors not marked resolved yet.",
    "نجوم واقتراحات وصلت خلال الأسبوع.": "Stars and suggestions received during the week.",
    "متوسط النجوم من واحد لخمسة.": "Average stars from one to five.",
    "مرات استخدام الفواتير والمسح وExcel والطباعة والبحث.": "Uses of invoices, scan, Excel, print, and search.",
    "مرات فتح صفحات بند الأساسية.": "Opens of Band's main pages.",
    "اكتب الرد واضغط إرسال الرد، وبعد حل المشكلة غيّر الحالة لمغلق.": "Write the reply and press Send reply; after solving the issue, set the status to Closed.",
    "لا توجد طلبات دعم في هذا الاختيار.": "No support requests in this selection.",
    "العدد كل التقييمات والاقتراحات، والمتوسط من النجوم فقط.": "The count includes all ratings and suggestions; the average uses stars only.",
    "ده رأي المستخدم كما بعته؛ تقدر تنزله مع كل التقييمات من زر CSV.": "This is the user's opinion as sent; download it with all ratings using the CSV button.",
    "الإجمالي كل مرات الفتح، و٧ أيام الفتح الحديث، ومستخدمون عدد الناس المختلفة.": "Total is all opens, 7 days is recent opens, and Users is distinct people.",
    "يقدر يدير اللوحة كلها.": "Can manage the whole dashboard.",
    "يقدر يدير المستخدمين والاشتراكات.": "Can manage users and subscriptions.",
    "يشوف الإحصاءات فقط من غير تحكم في المستخدمين.": "Sees statistics only, with no user controls.",
    "تعديل الصلاحية": "Edit access",
    "دي صلاحيتك الحالية ومحمية من الإزالة هنا.": "This is your current access and is protected from removal here.",
    "الميزة دي للمجموعة التجريبية فقط.": "This feature is for the beta group only.",
    "الميزة دي بتتفتح تدريجيًا حسب النسبة المكتوبة.": "This feature opens gradually according to the written percentage.",
    "تعديل الميزة": "Edit feature",
    "إيقاف الميزة": "Disable feature",
    "تفعيل الميزة": "Enable feature",
    "المستخدم ده يقدر يشوف الميزات التجريبية المفعّلة للمجموعة.": "This user can see beta features enabled for the group.",
    "إجراء إداري اتسجل بوقته وصاحبه، والمستخدم المتأثر لو موجود.": "An admin action recorded with its time, owner, and affected user if any.",
    "انسخ النص:": "Copy the text:",
    "تعذر تغيير حالة الباقة.": "Could not change the plan status.",
    "تعذر تغيير حالة المصدر.": "Could not change the source status.",
    "إزالة صلاحية الإدارة من هذا الحساب؟": "Remove admin access from this account?",
    "تعذر إزالة الصلاحية.": "Could not remove access.",
    "تعذر تغيير حالة الميزة.": "Could not change the feature status.",
    "تعذر إزالة المستخدم من التجربة.": "Could not remove the user from beta.",
    "البند": "Item",
    "القيمة": "Value",
    "اليوم": "Day",
    "التسجيلات": "Registrations",
    "الدخول": "Sign-ins",
    "الإجراء": "Action",
    "المسؤول": "Admin",
    "المستخدم المتأثر": "Affected user",
    "الوقت": "Time",
    "التقييم": "Rating",
    "النوع": "Type",
    "الصفحة": "Page",
    "اكتب كود رابط واحفظه الأول، وبعدين انسخ الرابط.": "Write and save a link code first, then copy the link.",
    "نُسخ رابط التجربة.": "Beta link copied.",
    "لا توجد أخطاء محلولة لحذفها.": "No resolved errors to delete.",
    "حذف كل الأخطاء المحلولة من السجل؟": "Delete all resolved errors from the log?",
    "تعذر حذف كل الأخطاء المحلولة.": "Could not delete all resolved errors.",
    "فتح برنامج بند": "Open Band app",
    "المستخدم:": "User:",
    "المالك:": "Owner:",
  };

  const patterns = [
    [/^🔔\s*([\d٠-٩,٬.]+)\s+مستخدم جديد منذ آخر زيارة$/, "🔔 $1 new users since your last visit"],
    [/^([\d٠-٩,٬.]+)\s+مستخدم$/, "$1 users"],
    [/^([\d٠-٩,٬.]+)\s+مفتوح$/, "$1 open"],
    [/^⏳ سجل ولم يؤكد البريد\s*\(([\d٠-٩,٬.]+)\)$/, "⏳ Registered but email not confirmed ($1)"],
    [/^⚪ خامل ٣٠ يومًا أو أكثر\s*\(([\d٠-٩,٬.]+)\)$/, "⚪ Inactive for 30 days or more ($1)"],
    [/^ينتهي\s+(.+)$/, "Ends $1"],
    [/^حسابات:\s*(.+?)\s*·\s*فواتير:\s*(.+)$/, "Accounts: $1 · Invoices: $2"],
    [/^✅ مفعّل\s*·\s*تسجيلات:\s*$/, "✅ Enabled · Registrations: "],
    [/^⏸ موقوف\s*·\s*تسجيلات:\s*$/, "⏸ Disabled · Registrations: "],
    [/^عدد التقييمات والاقتراحات:\s*$/, "Ratings and suggestions: "],
    [/^\s*·\s*متوسط النجوم:\s*$/, " · Average stars: "],
    [/^الإجمالي\s+([\d٠-٩,٬.]+)\s*·\s*٧ أيام\s+([\d٠-٩,٬.]+)\s*·\s*مستخدمون\s+([\d٠-٩,٬.]+)$/, "Total $1 · 7 days $2 · Users $3"],
    [/^✅ مفعّلة\s*·\s*تجريبي فقط$/, "✅ Enabled · Beta only"],
    [/^⏸ موقوفة\s*·\s*تجريبي فقط$/, "⏸ Disabled · Beta only"],
    [/^✅ مفعّلة\s*·\s*إطلاق تدريجي\s+([\d٠-٩,٬.]+)%$/, "✅ Enabled · Gradual rollout $1%"],
    [/^⏸ موقوفة\s*·\s*إطلاق تدريجي\s+([\d٠-٩,٬.]+)%$/, "⏸ Disabled · Gradual rollout $1%"],
    [/^(.+?)\s+—\s+تسجيلات\s+([\d٠-٩,٬.]+)،\s*دخول\s+([\d٠-٩,٬.]+)$/, "$1 — Registrations $2, sign-ins $3"],
    [/^تأكيد أخير: حذف\s+(.+?)\s+وكل بياناته نهائيًا؟$/, "Final confirmation: permanently delete $1 and all their data?"],
    [/^مستخدمون جدد:\s*(.+)$/, "New users: $1"],
    [/^نشطون:\s*(.+)$/, "Active users: $1"],
    [/^دعم مفتوح:\s*(.+)$/, "Open support: $1"],
    [/^أخطاء مفتوحة:\s*(.+)$/, "Open errors: $1"],
    [/^تقييمات:\s*(.+)$/, "Ratings: $1"],
    [/^متوسط التقييم:\s*(.+)$/, "Average rating: $1"],
    [/^استخدام أدوات:\s*(.+)$/, "Tool usage: $1"],
    [/^فتح صفحات:\s*(.+)$/, "Page opens: $1"]
  ];

  let lang = "ar";
  try { lang = localStorage.getItem("band-lang") === "en" ? "en" : "ar"; } catch (e) {}

  function latinDigits(value) {
    return String(value).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/٬/g, ",");
  }

  function translateString(value) {
    if (lang !== "en" || value == null) return value;
    const text = String(value);
    const trimmed = text.trim();
    if (!trimmed) return value;
    let translated = dict[trimmed];
    if (translated == null) {
      for (const [pattern, replacement] of patterns) {
        if (pattern.test(trimmed)) { translated = trimmed.replace(pattern, replacement); break; }
      }
    }
    if (translated == null) return value;
    const lead = text.match(/^\s*/)[0];
    const tail = text.match(/\s*$/)[0];
    return lead + latinDigits(translated).replace(/بلا حد/g, "Unlimited") + tail;
  }

  const textState = new WeakMap();
  const attrState = new WeakMap();
  const attrs = ["placeholder", "aria-label", "title", "alt"];

  function isProtected(node) {
    const element = node.nodeType === 1 ? node : node.parentElement;
    return !!(element && element.closest && element.closest("[data-no-translate]"));
  }

  function translateTextNode(node) {
    if (isProtected(node)) return;
    let state = textState.get(node);
    if (!state || (node.nodeValue !== state.original && node.nodeValue !== state.applied)) {
      state = { original: node.nodeValue, applied: node.nodeValue };
      textState.set(node, state);
    }
    const next = lang === "en" ? translateString(state.original) : state.original;
    if (node.nodeValue !== next) node.nodeValue = next;
    state.applied = next;
  }

  function translateElementAttrs(element) {
    if (isProtected(element)) return;
    let state = attrState.get(element);
    if (!state) { state = {}; attrState.set(element, state); }
    for (const attr of attrs) {
      if (!element.hasAttribute || !element.hasAttribute(attr)) continue;
      const current = element.getAttribute(attr);
      if (!state[attr] || (current !== state[attr].original && current !== state[attr].applied)) {
        state[attr] = { original: current, applied: current };
      }
      const next = lang === "en" ? translateString(state[attr].original) : state[attr].original;
      if (current !== next) element.setAttribute(attr, next);
      state[attr].applied = next;
    }
  }

  function translateNode(node) {
    if (!node || isProtected(node)) return;
    if (node.nodeType === 3) { translateTextNode(node); return; }
    if (node.nodeType !== 1) return;
    translateElementAttrs(node);
    node.childNodes.forEach(translateNode);
  }

  function apply(root) {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    document.title = lang === "en" ? "Band Admin Dashboard" : "لوحة إدارة بند Band";
    const btn = document.getElementById("adminLangBtn");
    if (btn) {
      btn.textContent = lang === "en" ? "عربي" : "English";
      btn.title = lang === "en" ? "التبديل إلى العربية" : "Switch to English";
      btn.setAttribute("aria-label", btn.title);
    }
    const flagName = document.getElementById("flagName");
    if (flagName && ["معاينة النسخة الجديدة", "New version preview"].includes(flagName.value)) {
      flagName.value = lang === "en" ? "New version preview" : "معاينة النسخة الجديدة";
    }
    translateNode(root || document.body);
  }

  let observer = null;
  function observe() {
    if (observer || !document.body) return;
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") translateNode(record.target);
        if (record.type === "attributes") translateNode(record.target);
        record.addedNodes && record.addedNodes.forEach(translateNode);
      }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: attrs });
  }

  function setLang(next) {
    lang = next === "en" ? "en" : "ar";
    try { localStorage.setItem("band-lang", lang); } catch (e) {}
    apply(document.body);
    document.dispatchEvent(new CustomEvent("band-admin-langchange", { detail: { lang } }));
    return lang;
  }

  window.BandAdminI18n = {
    get lang() { return lang; },
    get locale() { return lang === "en" ? "en-US" : "ar-EG"; },
    translateString,
    apply,
    observe,
    setLang
  };

  const btn = document.getElementById("adminLangBtn");
  if (btn) btn.addEventListener("click", () => setLang(lang === "en" ? "ar" : "en"));
  apply(document.body);
  observe();
})();
