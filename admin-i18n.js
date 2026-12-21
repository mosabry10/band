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
    "حُفظ كود الرابط التجريبي.": "Beta link code saved."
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
