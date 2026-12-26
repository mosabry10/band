import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import webpush from "npm:web-push@3.6.7";

const ORIGINS = (Deno.env.get("BAND_NOTIFICATIONS_ORIGINS") ||
  "https://raw.githack.com,https://mosabry10.github.io")
  .split(",").map((s) => s.trim()).filter(Boolean);
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
function keysFromJsonEnv(name: string) {
  try {
    const parsed = JSON.parse(Deno.env.get(name) || "{}");
    return Object.values(parsed).filter((v): v is string =>
      typeof v === "string" && !!v
    );
  } catch { return []; }
}
const serviceKeys = [...new Set([
  ...keysFromJsonEnv("SUPABASE_SECRET_KEYS"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
].filter(Boolean))];
const anonKeys = [...new Set([
  ...keysFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS"),
  Deno.env.get("SUPABASE_ANON_KEY") || "",
].filter(Boolean))];
const admin = createClient(SUPABASE_URL, serviceKeys[0] || "", {
  auth: { persistSession: false },
});
const VERSION = "2026-12-26-notifications-1";

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin)
      ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-band-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Expose-Headers": "x-band-notifications-version",
    "x-band-notifications-version": VERSION,
    "Vary": "Origin",
  };
}
function json(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" },
  });
}
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const emailProvider = () =>
  (Deno.env.get("BAND_EMAIL_PROVIDER") || "").trim().toLowerCase();
const emailFrom = () => (Deno.env.get("BAND_EMAIL_FROM") || "").trim();
function emailConfigured() {
  if (!emailFrom()) return false;
  if (emailProvider() === "resend") return !!Deno.env.get("RESEND_API_KEY");
  if (emailProvider() === "smtp") {
    return !!(Deno.env.get("SMTP_HOST") && Deno.env.get("SMTP_USERNAME") &&
      Deno.env.get("SMTP_PASSWORD"));
  }
  return false;
}
function pushConfigured() {
  return !!(Deno.env.get("VAPID_PUBLIC_KEY") &&
    Deno.env.get("VAPID_PRIVATE_KEY") && Deno.env.get("VAPID_SUBJECT"));
}
async function userFromRequest(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  for (const key of anonKeys.length ? anonKeys : serviceKeys) {
    const verifier = createClient(SUPABASE_URL, key, {
      auth: { persistSession: false },
    });
    const { data, error } = await verifier.auth.getUser(token);
    if (!error && data.user) return data.user;
  }
  return null;
}
function isCron(req: Request) {
  const expected = Deno.env.get("BAND_NOTIFICATIONS_CRON_SECRET") || "";
  const supplied = req.headers.get("x-band-cron-secret") || "";
  return !!expected && supplied === expected;
}
function template(row: any) {
  const p = row.payload || {};
  if (row.template === "invite") {
    const account = String(p.account_name || "حسابك");
    const url = String(p.invite_url || "");
    return {
      subject: `دعوة لمتابعة حساب «${account}» على بند`,
      text: `مرحبًا،\n\nأدعوك إلى متابعة حساب «${account}» على بند من خلال هذا الرابط:\n${url}\n\nسجّل ببريدك الشخصي هذا، أو سجّل الدخول إن كان لديك حساب، ثم أكّد بريدك. ستتمكن من مشاهدة المستلم والمصروفات والباقي والحركات الجديدة، للمتابعة فقط.\n\nإن واجهت مشكلة، تواصل مع صاحب الحساب.`,
      html: `<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;line-height:1.9;color:#17231e"><h2>دعوة لمتابعة حساب «${esc(account)}» على بند</h2><p>مرحبًا،</p><p>أدعوك إلى متابعة هذا الحساب للقراءة فقط. سجّل ببريدك الشخصي هذا، أو سجّل الدخول إن كان لديك حساب، ثم أكّد بريدك.</p><p><a href="${esc(url)}" style="display:inline-block;background:#176b4d;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px">فتح الدعوة</a></p><p>إن لم يعمل الزر، انسخ الرابط الآتي:<br><span dir="ltr">${esc(url)}</span></p><p>إن واجهت مشكلة، تواصل مع صاحب الحساب.</p></div>`,
    };
  }
  const title = String(p.title || "إشعار من بند");
  const body = String(p.body || "لديك إشعار جديد في بند.");
  return {
    subject: title,
    text: `${title}\n\n${body}\n\nافتح بند لمراجعة التفاصيل.`,
    html: `<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;line-height:1.9;color:#17231e"><h2>${esc(title)}</h2><p>${esc(body)}</p><p>افتح بند لمراجعة التفاصيل.</p></div>`,
  };
}
async function sendWithResend(row: any) {
  const msg = template(row);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      "Idempotency-Key": row.id,
    },
    body: JSON.stringify({
      from: emailFrom(),
      to: [row.recipient_email],
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`resend_${res.status}`);
  return String(data.id || "");
}
async function sendWithSmtp(row: any) {
  const msg = template(row);
  const { SMTPClient } = await import(
    "https://deno.land/x/denomailer@1.6.0/mod.ts"
  );
  const client = new SMTPClient({
    connection: {
      hostname: Deno.env.get("SMTP_HOST")!,
      port: Number(Deno.env.get("SMTP_PORT") || "465"),
      tls: (Deno.env.get("SMTP_SECURE") || "true") !== "false",
      auth: {
        username: Deno.env.get("SMTP_USERNAME")!,
        password: Deno.env.get("SMTP_PASSWORD")!,
      },
    },
  });
  try {
    await client.send({
      from: emailFrom(),
      to: row.recipient_email,
      subject: msg.subject,
      content: msg.text,
      html: msg.html,
    });
  } finally {
    try { await client.close(); } catch {}
  }
  return "";
}
async function processEmail(outboxId: string | null, limit = 20) {
  if (!emailConfigured()) {
    return { configured: false, queued: true, sent: 0, failed: 0 };
  }
  let query = admin.from("band_email_outbox").select("*")
    .in("status", ["queued", "failed"]).lt("attempts", 5)
    .lte("next_attempt_at", new Date().toISOString())
    .order("created_at", { ascending: true }).limit(limit);
  if (outboxId) query = admin.from("band_email_outbox").select("*").eq("id", outboxId).limit(1);
  const { data: rows, error } = await query;
  if (error) throw error;
  let sent = 0, failed = 0;
  for (const row of rows || []) {
    if (row.status === "sent" || Number(row.attempts || 0) >= 5) { if (row.status === "sent") sent++; continue; }
    const claim = await admin.from("band_email_outbox")
      .update({ status: "sending", claimed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", row.id).in("status", ["queued", "failed"]).lt("attempts", 5).select("id");
    if (claim.error || !claim.data?.length) continue;
    try {
      const providerId = emailProvider() === "resend"
        ? await sendWithResend(row) : await sendWithSmtp(row);
      await admin.from("band_email_outbox").update({
        status: "sent", sent_at: new Date().toISOString(),
        provider_message_id: providerId || null, last_error: "",
        attempts: Number(row.attempts || 0) + 1,
        updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      sent++;
    } catch (e) {
      const attempts = Number(row.attempts || 0) + 1;
      await admin.from("band_email_outbox").update({
        status: "failed", attempts,
        last_error: String((e as Error)?.message || "send_failed").slice(0, 500),
        next_attempt_at: new Date(Date.now() + Math.min(60, attempts * 5) * 60000).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      failed++;
    }
  }
  return { configured: true, queued: sent === 0 && failed === 0, sent, failed };
}
async function processPush(notificationId: string | null, userId: string | null, limit = 50) {
  if (!pushConfigured()) return { configured: false, sent: 0, failed: 0 };
  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT")!,
    Deno.env.get("VAPID_PUBLIC_KEY")!,
    Deno.env.get("VAPID_PRIVATE_KEY")!,
  );
  let query = admin.from("band_notifications").select("*")
    .is("push_sent_at", null).order("created_at", { ascending: true }).limit(limit);
  if (notificationId) query = admin.from("band_notifications").select("*").eq("id", notificationId).limit(1);
  if (userId) query = query.eq("user_id", userId);
  const { data: notes, error } = await query;
  if (error) throw error;
  let sent = 0, failed = 0;
  for (const note of notes || []) {
    const { data: prefs } = await admin.from("band_notification_preferences")
      .select("push_enabled").eq("user_id", note.user_id).maybeSingle();
    if (prefs && prefs.push_enabled === false) continue;
    const { data: subs } = await admin.from("band_push_subscriptions")
      .select("*").eq("user_id", note.user_id).eq("enabled", true);
    let delivered = 0;
    for (const sub of subs || []) {
      try {
        await webpush.sendNotification({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth_secret },
        }, JSON.stringify({
          title: note.title, body: note.body, tag: `band-${note.id}`,
          url: "index.html",
        }), { TTL: 86400 });
        delivered++;
        await admin.from("band_push_subscriptions").update({
          failure_count: 0, last_seen_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", sub.id);
      } catch (e: any) {
        failed++;
        const gone = e?.statusCode === 404 || e?.statusCode === 410;
        await admin.from("band_push_subscriptions").update({
          enabled: !gone,
          failure_count: Number(sub.failure_count || 0) + 1,
          updated_at: new Date().toISOString(),
        }).eq("id", sub.id);
      }
    }
    if (delivered) {
      sent++;
      await admin.from("band_notifications").update({
        push_sent_at: new Date().toISOString(),
      }).eq("id", note.id);
    }
  }
  return { configured: true, sent, failed };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
  if (req.method !== "POST") return json(origin, { error: "method_not_allowed" }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { return json(origin, { error: "invalid_json" }, 400); }
  const action = String(body.action || "");
  const cron = isCron(req);
  const user = cron ? null : await userFromRequest(req);
  if (!cron && !user) return json(origin, { error: "login_required" }, 401);
  if (!serviceKeys.length) return json(origin, { error: "server_not_configured" }, 503);
  try {
    if (action === "status") {
      return json(origin, {
        email_configured: emailConfigured(),
        email_provider: emailConfigured() ? emailProvider() : null,
        push_configured: pushConfigured(),
        version: VERSION,
      });
    }
    if (action === "process_email") {
      const outboxId = body.outbox_id ? String(body.outbox_id) : null;
      if (!cron && outboxId) {
        const { data } = await admin.from("band_email_outbox")
          .select("id,requested_by,status").eq("id", outboxId).maybeSingle();
        if (!data || data.requested_by !== user!.id) {
          return json(origin, { error: "not_found" }, 404);
        }
      }
      if (!cron && !outboxId) return json(origin, { error: "outbox_id_required" }, 400);
      return json(origin, await processEmail(outboxId, cron ? 50 : 1));
    }
    if (action === "process_push") {
      const notificationId = body.notification_id ? String(body.notification_id) : null;
      return json(origin, await processPush(notificationId, cron ? null : user!.id, cron ? 100 : 10));
    }
    if (action === "process_all" && cron) {
      const email = await processEmail(null, 50);
      const push = await processPush(null, null, 100);
      return json(origin, { email, push });
    }
    return json(origin, { error: "unknown_action" }, 400);
  } catch (e) {
    console.error("band-notifications failed", action, (e as Error)?.message);
    return json(origin, { error: "processing_failed" }, 500);
  }
});
