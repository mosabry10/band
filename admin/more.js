"use strict";
function renderAdminExtras(suite, tab) {
  const activeBtn = document.querySelector("[data-admin-tab-btn].active");
  const onlyTab = tab || (activeBtn && activeBtn.dataset.adminTabBtn) || null;
  const showTabExtras = name => !onlyTab || onlyTab === name;
  if (showTabExtras("overview")) { const alerts = (suite.alerts && (Array.isArray(suite.alerts.unconfirmed) || Array.isArray(suite.alerts.inactive_30d)))
    ? suite.alerts
    : (typeof deriveAdminAlerts === "function" && adminUsersComplete ? deriveAdminAlerts(adminUsers) : suite.alerts || {});
  const alertList = (title, items, dateKey, help, filter, action) => `<div class="admin-item"><h4>${title} (${(items||[]).length.toLocaleString(adminLocale())})</h4><p class="admin-help">${help}</p><div class="admin-controls"><button type="button" data-alert-filter="${filter}">${action}</button></div>` +
    ((items||[]).length ? items.slice(0,5).map(u=>`<div class="overview-activity-row"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u[dateKey])}</span></div>`).join("") : '<p class="muted">لا يوجد.</p>') + `</div>`;
  el("adminAlerts").innerHTML =
    alertList("سجل ولم يؤكد البريد", alerts.unconfirmed, "created_at", "هؤلاء عملوا حساب ولم ضغطوجه رابط تأكيد البريد، فممكن ما يمكنهوجه يدخلوا.", "unconfirmed", "عرض غير المؤكدين في المستخدمين") +
    alertList("خامل ٣٠ يومًا أو أكثر", alerts.inactive_30d, "last_sign_in_at", "هؤلاء لم يدخلوا بند من شهر أو أكثر، أو لم يسجل لهم دخول معروف.", "inactive", "عرض الخاملين في المستخدمين"); }
  if (showTabExtras("more")) { const h = suite.health || {};
  const bytes = Number(h.storage_bytes)||0;
  el("healthStatus").innerHTML = `<div class="kpis">
    <div class="kpi health-card health-db"><span class="health-icon" aria-hidden="true">▦</span><div class="muted">قاعدة البيانات</div><div class="v">${h.database_ok?"تعمل":"غير معروفة"}</div>${cardHelp("مكان حسابات المستخدمين وبيانات بند الأساسية.")}</div>
    <div class="kpi health-card health-storage"><span class="health-icon" aria-hidden="true">▤</span><div class="muted">تخزين الفواتير الخاص</div><div class="v">${h.storage_bucket_ready==null?"غير معروف":h.storage_bucket_ready?"جاهز":"غير جاهز"}</div>${cardHelp("مكان صور وملفات الفواتير، وغير مفتوح للعامة.")}</div>
    <div class="kpi"><div class="muted">ملفات الفواتير</div><div class="v num">${statValue(h.storage_files)}</div>${cardHelp("عدد ملفات الفواتير المحفوظة لكل المستخدمين.")}</div>
    <div class="kpi"><div class="muted">حجم الملفات</div><div class="v num">${h.storage_bytes==null?"—":(bytes/1048576).toLocaleString(adminLocale(),{maximumFractionDigits:2})+" MB"}</div>${cardHelp("المساحة الذي ملفات الفواتير واخداها.")}</div>
    <div class="kpi health-card health-error"><span class="health-icon" aria-hidden="true">!</span><div class="muted">أخطاء اليوم</div><div class="v num">${statDate(h.last_error_at)}</div>${cardHelp("وقت أحدث خطأ واجهة اتسجل؛ افتح قسم الأخطاء للتفاصيل.")}<div class="admin-controls"><button type="button" data-admin-jump="errorsSection">فتح الأخطاء</button></div></div>
    <div class="kpi"><div class="muted">آخر فحص</div><div class="v num">${statDate(h.checked_at)}</div>${cardHelp("وقت آخر مرة اللوحة فحصت الحالة هذه.")}<div class="admin-controls"><button type="button" data-refresh-admin>فحص الآن</button></div></div>
    <div class="kpi"><div class="muted">سعة التخزين</div><div class="v num">${h.storage_limit_bytes?Math.min(100,bytes/Number(h.storage_limit_bytes)*100).toLocaleString(adminLocale(),{maximumFractionDigits:1})+"%":"غير معروفة"}</div>${cardHelp(h.storage_limit_bytes?"نسبة امتلاء تخزين الفواتير.":"حد السعة غير مرسل من الخادم؛ راجع خطة Supabase قبل الامتلاء.")}</div>
    <div class="kpi"><div class="muted">البيئة والنسخة</div><div class="v" data-no-translate>${esc(h.environment||(location.hostname.includes("githack")?"تجربة":"أساسي"))}</div>${cardHelp("ختم يفرق نسخة التجربة عن الأساسي.")}</div>
    <div class="kpi"><div class="muted">طابور البريد والإشعارات</div><div class="v num">${h.notification_queue_pending==null?"غير معروف":statValue(h.notification_queue_pending)}</div>${cardHelp("عدد الرسائل المنتظرة؛ غير معروف أي الخادم لم يرسل العدد بعد.")}</div>
    <div class="kpi health-card health-backup"><span class="health-icon" aria-hidden="true">▦</span><div class="muted">آخر نسخة احتياطية</div><div class="v num">${h.last_backup_at?statDate(h.last_backup_at):"غير معروف"}</div>${cardHelp("آخر نسخ معروف وآخر اختبار استرجاع يظهران هنا عند توفرهما من الخادم.")}</div>
    <div class="kpi"><div class="muted">أحداث الأمان</div><div class="v num">${statValue((suite.audit_log||[]).filter(a=>/mfa|lock|login|security/i.test(String(a.action||""))).length)}</div>${cardHelp("أحداث الدخول والقفل والتحقق في السجل الظاهر.")}<div class="admin-controls"><button type="button" data-admin-jump="auditSection">فتح سجل الإجراءات</button></div></div>
  </div>`;
  const toolNames={invoices:"الفواتير",scan:"المسح",excel:"جدول",print:"الطباعة",search:"البحث"};
  const toolRows = Object.keys(toolNames).map(tool => (suite.tool_stats||[]).find(t=>t.tool===tool) || {tool,total:suite.tool_stats?0:null,last_7d:suite.tool_stats?0:null,last_30d:suite.tool_stats?0:null,users:suite.tool_stats?0:null});
  el("toolStats").innerHTML = `<div class="table-wrap admin-table-wrap"><table class="admin-tools-table"><thead><tr><th>الأداة</th><th>الإجمالي</th><th>٧ أيام</th><th>٣٠ يومًا</th><th>مستخدمون</th></tr></thead><tbody>${
      toolRows.map(t=>`<tr><td>${toolNames[t.tool]||esc(t.tool)}</td><td class="num">${statValue(t.total)}</td><td class="num">${statValue(t.last_7d)}</td><td class="num">${statValue(t.last_30d)}</td><td class="num">${statValue(t.users)}</td></tr>`).join("")}</tbody></table></div>` +
      ((suite.tool_stats||[]).length ? "" : '<p class="muted">لا توجد أحداث استخدام أدوات بعد؛ يبدأ العد بعد استخدام الأدوات.</p>');
  el("governorateStats").innerHTML = (suite.governorates||[]).length
    ? suite.governorates.map(g=>`<div class="row spread"><span data-no-translate>${esc(g.governorate)}</span><b class="num">${statValue(g.users)}</b></div>`).join("")
    : '<p class="muted">لم يكتب أي مستخدم محافظته بعد.</p>'; }

  if (showTabExtras("promos")) { el("sourcesList").innerHTML = (suite.signup_sources||[]).map(src=>{
    const link = location.origin + location.pathname.replace(/admin\.html$/,"") + "?src=" + encodeURIComponent(src.code);
    return `<div class="admin-item"><div class="row spread"><b data-no-translate>${esc(src.label)}</b><span>${src.is_active?"مفعّل":"⏸ موقوف"} · تسجيلات: <b class="num">${statValue(src.registrations)}</b></span></div>
      ${cardHelp("انشر الرابط هذا في مكانه، وكل تسجيل يأتي منه يُحسب هنا.")}
      <p dir="ltr" data-no-translate style="text-align:left;overflow-wrap:anywhere">${esc(link)}</p>
      <div class="admin-item-actions"><button type="button" data-copy-source="${esc(link)}">نسخ الرابط</button><button type="button" data-source-edit="${esc(src.code)}">تعديل المصدر</button><button type="button" data-source-toggle="${esc(src.code)}">${src.is_active?"إيقاف المصدر":"تفعيل المصدر"}</button></div></div>`;
  }).join("") || '<p class="muted">لا توجد مصادر تسجيل بعد.</p>'; }

  if (showTabExtras("overview")) { const weekly = suite.weekly_report || {};
  el("weeklyReport").innerHTML = `<div class="kpis overview-weekly">
    ${[["مستخدمون جدد",weekly.new_users,"سجلوا خلال آخر ٧ أيام."],["نشطون",weekly.active_users,"دخلوا بند خلال آخر ٧ أيام."],["دعم مفتوح",weekly.support_open,"طلبات لم اتقفلتش وتحتاج رد أو متابعة."],
       ["أخطاء مفتوحة",weekly.errors_open,"أخطاء لم وُسمتش كمحلولة."],["تقييمات",weekly.feedback_count,"نجوم واقتراحات وصلت خلال الأسبوع."],
       ["متوسط التقييم",weekly.average_rating,"متوسط النجوم من واحد لخمسة."],["استخدام أدوات",weekly.tool_events,"مرات استخدام الفواتير والمسح وجدول والطباعة والبحث."],["فتح صفحات",weekly.page_events,"مرات فتح صفحات بند الأساسية."]]
      .map(([label,value,help])=>`<div class="kpi"><div class="muted">${label}</div><div class="v num">${value==null?"—":statValue(value)}</div>${cardHelp(help)}</div>`).join("")}
  </div><p class="muted num">${statDate(weekly.from)} — ${statDate(weekly.to)}</p>`; }
  if (showTabExtras("more")) { document.querySelectorAll("[data-support-filter]").forEach(b => b.classList.toggle("active", b.dataset.supportFilter === supportFilter));
  const visibleSupport = (suite.support||[]).filter(t => supportFilter === "all" || t.status === supportFilter);
  el("supportList").innerHTML = visibleSupport.length ? visibleSupport.map(t=>`
    <div class="card" style="margin-top:10px" data-support-card="${esc(t.status)}">
      <div class="row spread"><b data-no-translate>${esc(t.subject)}</b><span>${{open:"مفتوح",in_progress:"قيد المعالجة",closed:"مغلق"}[t.status]||esc(t.status)}</span></div>
      <p class="muted"><span dir="ltr" data-no-translate>${esc(t.user_email)}</span> · <span class="num">${statDate(t.updated_at)}</span></p>
      ${(t.messages||[]).map(m=>`<p><b>${m.sender_role==="admin"?"المالك":"المستخدم"}:</b> <span data-no-translate>${esc(m.body)}</span></p>`).join("")}
      ${cardHelp("اكتب الرد واضغط إرسال الرد، وبعد حل المشكلة غيّر الحالة لمغلق.")}
      <div class="row"><input data-support-reply="${esc(t.id)}" placeholder="اكتب الرد" style="flex:1">
      <button type="button" data-support-send="${esc(t.id)}">إرسال الرد</button>
      <select data-support-status="${esc(t.id)}">
        <option value="open" ${t.status==="open"?"selected":""}>مفتوح</option>
        <option value="in_progress" ${t.status==="in_progress"?"selected":""}>قيد المعالجة</option>
        <option value="closed" ${t.status==="closed"?"selected":""}>مغلق</option>
      </select></div>
    </div>`).join("") : '<p class="muted">لا توجد طلبات دعم في هذا الاختيار.</p>';
  const fs = suite.feedback_summary || {};
  el("feedbackList").innerHTML = `<p>عدد التقييمات والاقتراحات: <b class="num">${statValue(fs.count)}</b> · متوسط النجوم: <b class="num">${fs.average_rating==null?"—":statValue(fs.average_rating)}</b></p>${cardHelp("العدد كل التقييمات والاقتراحات، والمتوسط من النجوم فقط.")}` +
    ((suite.feedback||[]).length ? suite.feedback.map(f=>`<div class="card" style="margin-top:8px"><b>${f.rating?"★".repeat(f.rating):`<span data-no-translate>${esc(f.category)}</span>`}</b> <span dir="ltr" data-no-translate>${esc(f.user_email||"")}</span><p data-no-translate>${esc(f.body||"")}</p><small class="muted num">${statDate(f.created_at)}</small>${cardHelp("هذا رأي المستخدم كما بعته؛ يمكنك تنزله مع كل التقييمات من زر ملف بيانات، أو تحذفه من السجل.")}${f.id?`<div class="admin-item-actions"><button type="button" class="danger" data-feedback-delete="${esc(f.id)}">حذف التقييم</button></div>`:""}</div>`).join("") : '<p class="muted">لا توجد تقييمات بعد.</p>');
  const pageNames={home:"الرئيسية",person:"حساب شخص",category:"بند",reports:"التقارير",invoices:"الفواتير",support:"الدعم"};
  const pageRows = Object.keys(pageNames).map(page => (suite.page_stats||[]).find(p=>p.page===page) || {page,total:suite.page_stats?0:null,last_7d:suite.page_stats?0:null,users:suite.page_stats?0:null});
  el("pageStats").innerHTML = pageRows.map(p=>`<div class="admin-item"><div class="row spread"><span>${pageNames[p.page]||esc(p.page)}</span><span class="num">الإجمالي ${statValue(p.total)} · ٧ أيام ${statValue(p.last_7d)} · مستخدمون ${statValue(p.users)}</span></div>${cardHelp("الإجمالي كل مرات الفتح، و٧ أيام الفتح الحديث، ومستخدمون عدد الناس المختلفة.")}</div>`).join("") +
    ((suite.page_stats||[]).length ? "" : '<p class="muted">لا توجد إحصاءات صفحات بعد.</p>'); }
  if (showTabExtras("packages")) { const settings = suite.settings || {};
  const settingsKnown = "maintenance_enabled" in settings || "trial_days" in settings;
  if (!settingsKnown) {
    if (!el("maintenanceMessage").value) el("maintenanceMessage").value = "بند في صيانة مؤقتة، حاول بعد قليل.";
    if (!el("maintenanceMessageEn").value) el("maintenanceMessageEn").value = "Band is temporarily under maintenance. Please try again shortly.";
    el("maintenanceStatus").textContent = "حالة الصيانة غير معروفة الآن لأن إعدادات الإدارة لم تصل. حدّث اللوحة قبل تغيير الصيانة.";
    updateMaintenanceButtons(settings);
    bindSubscriptionsEnabled(settings);
    renderSubscriptionRequests(suite.subscription_requests || []);
  } else {
  el("maintenanceEnabled").checked = !!settings.maintenance_enabled;
  el("maintenanceMessage").value = settings.maintenance_message || "بند في صيانة مؤقتة، حاول بعد قليل.";
  el("maintenanceMessageEn").value = settings.maintenance_message_en || "Band is temporarily under maintenance. Please try again shortly.";
  const localInput = value => { if(!value) return ""; const d=new Date(value); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); };
  el("maintenanceStarts").value = localInput(settings.maintenance_starts_at);
  el("maintenanceEnds").value = localInput(settings.maintenance_ends_at);
  const now = Date.now(), starts = settings.maintenance_starts_at ? Date.parse(settings.maintenance_starts_at) : null, ends = settings.maintenance_ends_at ? Date.parse(settings.maintenance_ends_at) : null;
  el("maintenanceStatus").textContent = !settings.maintenance_enabled ? "الصيانة موقوفة الآن، والمستخدمون يدخلون كالمعتاد." : starts && starts > now ? "الصيانة مجدولة ولم بدأتش؛ المستخدمون يدخلون لحد وقت البدء." : ends && ends <= now ? "وقت الصيانة انتهى؛ المستخدمون يدخلون كالمعتاد." : "الصيانة تعمل الآن: المستخدم العادي يرى رسالة الصيانة ومش يدخل حساباته، والمالك والمساعدون والدعم شغالين.";
  updateMaintenanceButtons(settings);
  bindSubscriptionsEnabled(settings);
  el("trialDays").value = settings.trial_days ?? 14;
  el("trialPlanCode").value = settings.trial_plan_code || "pro";
  el("requireSubscription").checked = !!settings.require_subscription;
  el("paymentInstapayDestination").value = settings.payment_instapay_destination || "";
  el("paymentVodafoneDestination").value = settings.payment_vodafone_cash_destination || "";
  el("paymentInstructions").value = settings.payment_instructions || "";
  el("paymentInstructionsEn").value = settings.payment_instructions_en || "";
  renderSubscriptionRequests(suite.subscription_requests || []); } }
  if (showTabExtras("more")) { el("assistantsList").innerHTML = (suite.assistants||[]).length ? (suite.assistants||[]).map(a=>`<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(a.email)}</span><b>${{owner:"مالك كامل",user_manager:"مدير مستخدمين",viewer_stats:"مشاهد إحصاءات"}[a.role]||esc(a.role)}</b></div>${cardHelp(a.role==="owner"?"يمكنه إدارة اللوحة كلها.":a.role==="user_manager"?"يمكنه إدارة المستخدمين والاشتراكات.":"يرى الإحصاءات فقط دون تحكم في المستخدمين.")}<div class="admin-item-actions"><button type="button" data-assistant-edit="${esc(a.email)}" data-assistant-role="${esc(a.role)}">تعديل الصلاحية</button>${currentUser && a.email.toLowerCase()===String(currentUser.email||"").toLowerCase() ? cardHelp("هذه صلاحيتك الحالية ومحمية من الإزالة هنا.") : `<button type="button" class="danger" data-assistant-remove="${esc(a.email)}">إزالة الصلاحية</button>`}</div></div>`).join("") : '<p class="muted">لا يوجد مساعدون معروضون الآن. حدّث اللوحة لعرض أصحاب الصلاحيات.</p>'; }
  if (showTabExtras("features")) { el("flagsList").innerHTML = (suite.feature_flags||[]).map(f=>`<div class="admin-item"><div class="row spread"><span><b data-no-translate>${esc(f.name)}</b> <span dir="ltr" data-no-translate>(${esc(f.key)})</span></span><span>${f.is_enabled?"مفعّلة":"⏸ موقوفة"} · ${f.beta_only?"تجريبي فقط":"إطلاق تدريجي "+statValue(f.rollout_percent)+"%"}</span></div>${cardHelp(f.beta_only?"الميزة هذه للمجموعة التجريبية فقط.":"الميزة هذه بتتفتح تدريجيًا حسب النسبة المكتوبة.")}<div class="admin-item-actions"><button type="button" data-flag-edit="${esc(f.key)}">تعديل الميزة</button><button type="button" data-flag-toggle="${esc(f.key)}">${f.is_enabled?"إيقاف الميزة":"تفعيل الميزة"}</button></div></div>`).join("");
  el("betaUsersList").innerHTML = (suite.beta_users||[]).length
    ? suite.beta_users.map(u=>`<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u.created_at)}</span></div>${cardHelp("المستخدم هذا يمكنه يرى الميزات التجريبية المفعّلة للمجموعة.")}<div class="admin-item-actions"><button type="button" data-beta-remove="${esc(u.email)}">إزالة من التجربة</button></div></div>`).join("")
    : '<p class="muted">لا يوجد مستخدمون تجريبيون بعد.</p>';
  if (suite.beta_join_code) {
    betaLinkValue = location.origin + location.pathname.replace(/admin\.html$/,"") + "?beta=" + encodeURIComponent(suite.beta_join_code);
    el("betaJoinCode").value = suite.beta_join_code;
    el("betaLink").textContent = betaLinkValue;
    el("betaCodeStatus").textContent = "كود رابط التجربة مفعّل الآن. من يفتح الرابط وهو مسجل يدخل مجموعة التجربة.";
    el("copyBetaLinkBtn").disabled = false;
    el("deleteBetaCodeBtn").disabled = false;
  } else if (suite.beta_join_code_set) {
    betaLinkValue = "";
    el("betaLink").textContent = "في كود رابط تجريبي محفوظ، لكنه مخفي لحمايته. اكتب كودًا جديدًا واحفظه إن أردت رابطًا جديدًا يلغي القديم.";
    el("betaCodeStatus").textContent = "كود رابط التجربة مفعّل الآن.";
    el("copyBetaLinkBtn").disabled = true;
    el("deleteBetaCodeBtn").disabled = false;
  } else {
    betaLinkValue = "";
    el("betaJoinCode").value = "";
    el("betaLink").textContent = "";
    el("betaCodeStatus").textContent = "⏸ لا يوجد كود رابط تجربة الآن؛ الرابط القديم محذوف ولا يعمل.";
    el("copyBetaLinkBtn").disabled = true;
    el("deleteBetaCodeBtn").disabled = true;
  } }
  if (showTabExtras("more")) {
    el("auditLog").innerHTML = (suite.audit_log || []).length
      ? suite.audit_log.map(a => {
          const lines = auditDetailsSummary(a.details);
          return `<div class="admin-item"><div class="row spread"><span><span>${esc(auditActionLabel(a.action))}</span> · <span dir="ltr" data-no-translate>${esc(a.admin_email || "")}</span>${a.target_email ? ` ← <span dir="ltr" data-no-translate>${esc(a.target_email)}</span>` : ""}</span><span class="num">${statDate(a.created_at)}</span></div>${lines.length ? `<details><summary>التفاصيل</summary><p class="muted" data-no-translate>${lines.map(esc).join("<br>")}</p></details>` : ""}</div>`;
        }).join("")
      : '<p class="muted">لا توجد إجراءات إدارية مسجلة بعد.</p>';
  }
}

function maintenanceState(settings) {
  const now = Date.now();
  const starts = settings && settings.maintenance_starts_at ? Date.parse(settings.maintenance_starts_at) : null;
  const ends = settings && settings.maintenance_ends_at ? Date.parse(settings.maintenance_ends_at) : null;
  if (!settings || !settings.maintenance_enabled) return "off";
  if (starts && starts > now) return "scheduled";
  if (ends && ends <= now) return "ended";
  return "active";
}
function updateMaintenanceButtons(settings) {
  const state = maintenanceState(settings || (adminSuite && adminSuite.settings) || {});
  const owner = canAdmin("owner");
  const startBtn = el("startMaintenanceNowBtn");
  const stopBtn = el("stopMaintenanceBtn");
  if (startBtn) startBtn.disabled = !owner || state === "active";
  if (stopBtn) stopBtn.disabled = !owner || state === "off" || state === "ended";
  const preview = el("maintenancePreview");
  if (preview) {
    const message = el("maintenanceMessage") ? el("maintenanceMessage").value.trim() : "";
    const messageEn = el("maintenanceMessageEn") ? el("maintenanceMessageEn").value.trim() : "";
    const labels = { off: "موقوفة الآن", scheduled: "مجدولة ولم تبدأ بعد", active: "تعمل الآن", ended: "انتهى وقتها" };
    preview.textContent = "حالة الصيانة: " + labels[state] +
      "\nرسالة المستخدم بالعربي: " + (message || "بند في صيانة مؤقتة، حاول بعد قليل.") +
      "\nرسالة المستخدم بالإنجليزية: " + (messageEn || "ستظهر الرسالة الافتراضية بالإنجليزية.");
  }
  return state;
}
