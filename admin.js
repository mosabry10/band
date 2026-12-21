"use strict";
const SUPABASE_URL = "https://zasvqsltdanapsktvrrh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_DGHDcX7CTz79yyBL_eJGSQ_JdvTMDHi";

const el = id => window.document.getElementById(id);
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let currentUser = null;
let checking = false;

function show(view) {
  for (const id of ["loginView", "deniedView", "dashboardView"]) {
    el(id).classList.toggle("hidden", id !== view);
  }
  el("loading").classList.add("hidden");
  el("logoutBtn").classList.toggle("hidden", !currentUser);
}

function statValue(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("ar-EG") : "—";
}

function statDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar-EG", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit"
  });
}

function renderStats(stats) {
  const cards = [
    ["عدد المستخدمين المسجلين", stats.total_users],
    ["حسابات مؤكدة البريد", stats.confirmed_users],
    ["حسابات غير مؤكدة البريد", stats.unconfirmed_users],
    ["مستخدمون جدد اليوم", stats.new_users_today],
    ["مستخدمون جدد في آخر ٧ أيام", stats.new_users_7d],
    ["مستخدمون جدد في آخر ٣٠ يومًا", stats.new_users_30d],
    ["نشطون في آخر ٧ أيام", stats.active_users_7d],
    ["نشطون في آخر ٣٠ يومًا", stats.active_users_30d]
  ];
  el("statsCards").innerHTML = cards.map(([label, value]) =>
    `<div class="kpi"><div class="muted">${label}</div><div class="v num">${statValue(value)}</div></div>`
  ).join("");
  const dates = [
    ["أحدث تسجيل", stats.latest_registered_at],
    ["أحدث تسجيل دخول", stats.latest_sign_in_at],
    ["وقت تحديث الإحصاءات", stats.generated_at]
  ];
  el("statsDates").innerHTML = dates.map(([label, value]) =>
    `<div class="card"><h3>${label}</h3><p class="num">${statDate(value)}</p></div>`
  ).join("");
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

async function loadUsers() {
  const msg = el("usersMsg");
  msg.textContent = "جارٍ تحميل المستخدمين…";
  try {
    const { data, error } = await sb.rpc("get_band_admin_users", {
      p_search: el("usersSearch").value.trim(),
      p_sort: el("usersSort").value,
      p_limit: 500,
      p_offset: 0
    });
    if (error) throw error;
    const users = Array.isArray(data) ? data : [];
    el("usersCount").textContent = users.length.toLocaleString("ar-EG") + " مستخدم";
    el("usersRows").innerHTML = users.length ? users.map(u => `<tr>
      <td dir="ltr" style="text-align:left">${esc(u.email)}</td>
      <td class="num">${statDate(u.created_at)}</td>
      <td class="num">${statDate(u.last_sign_in_at)}</td>
      <td>${u.email_confirmed ? "✅ مؤكد" : "⏳ غير مؤكد"}</td>
    </tr>`).join("") : '<tr><td colspan="4">لا توجد نتائج.</td></tr>';
    msg.textContent = "";
    return true;
  } catch (error) {
    el("usersRows").innerHTML = "";
    el("usersCount").textContent = "";
    if (isMissingAdminFunction(error)) {
      msg.textContent = "قائمة المستخدمين غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-users.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.";
    } else if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(String(error && (error.code + " " + error.message) || error))) {
      el("deniedMsg").textContent = "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض قائمة المستخدمين.";
      show("deniedView");
    } else {
      msg.textContent = "تعذر تحميل قائمة المستخدمين الآن. تحقق من الاتصال وحاول مرة أخرى.";
    }
    return false;
  }
}

function isMissingAdminFunction(error) {
  const message = String(error && error.message || error || "");
  return String(error && error.code || "") === "PGRST202" ||
    /schema cache|could not find the function|get_band_admin_(stats|users).*does not exist/i.test(message);
}

async function loadStats() {
  if (!currentUser || checking) return false;
  checking = true;
  el("dashboardMsg").textContent = "";
  try {
    const { data, error } = await sb.rpc("get_band_admin_stats");
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") throw new Error("EMPTY_ADMIN_STATS");
    renderStats(row);
    show("dashboardView");
    await loadUsers();
    return true;
  } catch (error) {
    if (isMissingAdminFunction(error)) {
      el("deniedMsg").textContent = "لوحة الإدارة غير مفعّلة بعد في قاعدة البيانات. يلزم تشغيل ملف sql/band-admin-stats.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.";
    } else if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(String(error && (error.code + " " + error.message) || error))) {
      el("deniedMsg").textContent = "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض إحصاءات الإدارة.";
    } else {
      el("deniedMsg").textContent = "تعذر تحميل إحصاءات الإدارة الآن. تحقق من الاتصال وحاول مرة أخرى.";
    }
    show("deniedView");
    return false;
  } finally {
    checking = false;
  }
}

async function boot() {
  try {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    currentUser = data && data.session ? data.session.user : null;
    if (!currentUser) {
      show("loginView");
      return;
    }
    await loadStats();
  } catch (e) {
    currentUser = null;
    show("loginView");
    el("loginMsg").textContent = "تعذر التحقق من الجلسة الآن. تحقق من الاتصال وحاول مرة أخرى.";
  }
}

el("loginForm").onsubmit = async event => {
  event.preventDefault();
  const submit = el("loginSubmit");
  submit.disabled = true;
  el("loginMsg").textContent = "جارٍ تسجيل الدخول…";
  try {
    const { data, error } = await sb.auth.signInWithPassword({
      email: el("loginEmail").value.trim(),
      password: el("loginPassword").value
    });
    if (error) throw error;
    currentUser = data && data.user;
    el("loginMsg").textContent = "";
    await loadStats();
  } catch (e) {
    el("loginMsg").textContent = "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد.";
  } finally {
    submit.disabled = false;
  }
};

async function logout() {
  currentUser = null;
  await sb.auth.signOut();
  show("loginView");
}

el("logoutBtn").onclick = logout;
el("switchAccountBtn").onclick = logout;
let usersSearchTimer = null;
el("usersSearch").oninput = () => {
  clearTimeout(usersSearchTimer);
  usersSearchTimer = setTimeout(loadUsers, 300);
};
el("usersSort").onchange = loadUsers;
el("refreshStatsBtn").onclick = async () => {
  const button = el("refreshStatsBtn");
  button.disabled = true;
  try { await loadStats(); }
  finally { button.disabled = false; }
};

boot();
