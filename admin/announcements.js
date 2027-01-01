"use strict";
function announcementState(a) {
  const now = Date.now();
  const starts = a.starts_at ? new Date(a.starts_at).getTime() : 0;
  const ends = a.ends_at ? new Date(a.ends_at).getTime() : Infinity;
  if (String(a.status || "").toLowerCase() === "draft") return ["مسودة", "هذه مسودة محفوظة ولا تظهر للمستخدمين حتى تنشرها."];
  if (!a.is_active) return ["⏸ موقوف", "الإشعار هذا موقوف وغير ظاهر للمستخدمين."];
  if (starts > now) return ["🕒 مجدول", "الإشعار هذا لم ظهرش؛ سيظهر أعلى بند في وقت البدء."];
  if (ends <= now) return ["⌛ منتهي", "الإشعار هذا انتهى وغير ظاهر للمستخدمين؛ عدّل وقت الانتهاء أو أنشئ إشعار جديد."];
  return ["ظاهر الآن", "الإشعار هذا ظاهر الآن أعلى برنامج بند لكل المستخدمين، وكل مستخدم يمكنه يقفله من عنده."];
}
function localDateTimeValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function renderAnnouncements(items) {
  if (typeof renderControlAnnouncements === "function") { renderControlAnnouncements(); return; }
  if (!el("announcementsList")) return;
  el("announcementsList").innerHTML = items.length ? items.map(a => {
    const state = announcementState(a);
    return `<div class="card" style="margin-top:10px"><div class="row spread"><strong data-no-translate>${esc(a.title)}</strong><span>${state[0]}</span></div><p data-no-translate>${esc(a.body)}</p>${a.title_en ? `<p dir="ltr" data-no-translate><strong>${esc(a.title_en)}</strong><br>${esc(a.body_en || "")}</p>` : ""}<p class="muted num">يبدأ ${statDate(a.starts_at)}${a.ends_at ? " — ينتهي " + statDate(a.ends_at) : " — بدون وقت انتهاء"}</p>${cardHelp(state[1])}</div>`;
  }).join("") : '<p class="muted">لا توجد إعلانات بعد.</p>';
}

function renderErrors(items, openCount) {
  if (el("errorsMsg") && /تعذر تحميل أدوات الإدارة|أدوات الإدارة الجديدة غير مفعّلة/.test(el("errorsMsg").textContent)) el("errorsMsg").textContent = "";
  document.querySelectorAll("[data-errors-filter]").forEach(b => b.classList.toggle("active", b.dataset.errorsFilter === errorsFilter));
  const visible = errorsFilter === "all" ? items : items.filter(e => e.status === errorsFilter);
  if (!el("errorsList")) return;
  if (el("errorsCount")) el("errorsCount").textContent = Number(openCount||0).toLocaleString(adminLocale()) + " مفتوح";
  el("errorsList").innerHTML = visible.length ? visible.map(e => `
    <div class="card" style="margin-top:10px">
      <div class="row spread"><strong>${e.status === "open" ? "مفتوح" : "محلول"}</strong><span class="num">${statDate(e.created_at)}</span></div>
      <p data-no-translate>${esc(e.message)}</p>
      <p class="muted"><span data-no-translate>${esc(e.source || "app")} · ${esc(e.page_path || "")}</span> · ${e.user_email?`<span dir="ltr" data-no-translate>${esc(e.user_email)}</span>`:"مستخدم محذوف"}</p>
      ${e.stack ? `<details><summary>التفاصيل</summary><pre dir="ltr" data-no-translate style="white-space:pre-wrap;overflow:auto">${esc(e.stack)}</pre></details>` : ""}
      ${cardHelp(e.status === "open" ? "الخطأ هذا ما زال يحتاج إصلاح أو متابعة." : "الخطأ هذا وُسم كمحلول؛ يمكنك تعيد فتحه إذا عاد.")}
      <div class="row">
        <button type="button" data-error-toggle="${esc(e.id)}" data-status="${esc(e.status)}">${e.status === "open" ? "تعليم كمحلول" : "إعادة فتح"}</button>
        <button type="button" class="danger" data-error-delete="${esc(e.id)}">حذف</button>
      </div>
    </div>`).join("") : '<p class="muted">لا توجد أخطاء في هذا الاختيار.</p>';
}


