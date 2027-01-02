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
const VERSION = "2027-01-02-notifications-push2";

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
type VapidConfig = { publicKey: string; privateKey: string; subject: string };
let vapidCache: VapidConfig | null = null;
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlDecode = (value: string) => {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
async function ensureVapid(): Promise<VapidConfig | null> {
  if (vapidCache) return vapidCache;
  const envPublic = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const envPrivate = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  if (envPublic && envPrivate) {
    vapidCache = {
      publicKey: envPublic,
      privateKey: envPrivate,
      subject: Deno.env.get("VAPID_SUBJECT") ||
        "https://mosabry10.github.io/band-experiment/",
    };
    return vapidCache;
  }
  const { data: row, error } = await admin.from("band_push_config")
    .select("vapid_public_key,vapid_private_key,vapid_subject").eq("id", true)
    .maybeSingle();
  if (error) return null;
  if (row?.vapid_public_key && row?.vapid_private_key) {
    vapidCache = {
      publicKey: row.vapid_public_key,
      privateKey: row.vapid_private_key,
      subject: row.vapid_subject || "https://mosabry10.github.io/band-experiment/",
    };
    return vapidCache;
  }
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
  ) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  if (!jwk.x || !jwk.y || !jwk.d) return null;
  const publicBytes = new Uint8Array(65);
  publicBytes[0] = 4;
  publicBytes.set(b64urlDecode(jwk.x), 1);
  publicBytes.set(b64urlDecode(jwk.y), 33);
  const generated: VapidConfig = {
    publicKey: b64url(publicBytes),
    privateKey: jwk.d,
    subject: row?.vapid_subject || "https://mosabry10.github.io/band-experiment/",
  };
  const { data: saved, error: saveError } = await admin.from("band_push_config")
    .update({
      vapid_public_key: generated.publicKey,
      vapid_private_key: generated.privateKey,
      vapid_subject: generated.subject,
      updated_at: new Date().toISOString(),
    }).eq("id", true).is("vapid_public_key", null)
    .select("vapid_public_key,vapid_private_key,vapid_subject").maybeSingle();
  if (saveError) return null;
  if (saved?.vapid_public_key && saved?.vapid_private_key) {
    vapidCache = {
      publicKey: saved.vapid_public_key,
      privateKey: saved.vapid_private_key,
      subject: saved.vapid_subject || generated.subject,
    };
    return vapidCache;
  }
  const { data: winner } = await admin.from("band_push_config")
    .select("vapid_public_key,vapid_private_key,vapid_subject").eq("id", true)
    .maybeSingle();
  if (!winner?.vapid_public_key || !winner?.vapid_private_key) return null;
  vapidCache = {
    publicKey: winner.vapid_public_key,
    privateKey: winner.vapid_private_key,
    subject: winner.vapid_subject || generated.subject,
  };
  return vapidCache;
}
async function pushConfigured() {
  return !!(await ensureVapid());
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
async function isCron(req: Request) {
  const supplied = req.headers.get("x-band-cron-secret") || "";
  if (!supplied) return false;
  const expected = Deno.env.get("BAND_NOTIFICATIONS_CRON_SECRET") || "";
  if (expected && supplied === expected) return true;
  const { data } = await admin.from("band_push_config")
    .select("cron_secret").eq("id", true).maybeSingle();
  return !!data?.cron_secret && supplied === data.cron_secret;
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
function notificationUrl(note: any) {
  const view = String(note.action_view || "notifications");
  const allowed = new Set([
    "home", "employees", "invoicesHub", "inventoryHub", "followers",
    "subscription", "movements", "invoices", "myaccount", "more",
    "notifications",
  ]);
  const params = new URLSearchParams({ band_view: allowed.has(view) ? view : "notifications" });
  if (typeof note.kind === "string" && /^[a-z_]{2,40}$/.test(note.kind)) {
    params.set("band_kind", note.kind);
  }
  const ids: Record<string, unknown> = {
    band_person: note.action_params?.person_id,
    band_invoice: note.action_params?.invoice_id,
    band_request: note.action_params?.request_id,
    band_item: note.action_params?.item_id,
    band_share: note.action_params?.share_id,
  };
  for (const [key, value] of Object.entries(ids)) {
    if (typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)) {
      params.set(key, value);
    }
  }
  return "index.html?" + params.toString();
}
async function processPush(notificationId: string | null, userId: string | null, limit = 50) {
  const vapid = await ensureVapid();
  if (!vapid) return { configured: false, sent: 0, failed: 0, no_devices: 0 };
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  let query = admin.from("band_notifications").select("*")
    .is("push_sent_at", null).order("created_at", { ascending: true }).limit(limit);
  if (notificationId) query = admin.from("band_notifications").select("*").eq("id", notificationId).limit(1);
  if (userId) query = query.eq("user_id", userId);
  const { data: notes, error } = await query;
  if (error) throw error;
  let sent = 0, failed = 0, noDevices = 0, skipped = 0;
  for (const note of notes || []) {
    if (note.push_sent_at) { sent++; continue; }
    const staleClaim = new Date(Date.now() - 10 * 60000).toISOString();
    const claim = await admin.from("band_notifications").update({
      push_claimed_at: new Date().toISOString(),
      push_attempts: Number(note.push_attempts || 0) + 1,
    }).eq("id", note.id).is("push_sent_at", null)
      .or(`push_claimed_at.is.null,push_claimed_at.lt.${staleClaim}`)
      .select("id");
    if (claim.error || !claim.data?.length) { skipped++; continue; }
    const release = async (message: string) => {
      await admin.from("band_notifications").update({
        push_claimed_at: null,
        push_last_error: message.slice(0, 500),
      }).eq("id", note.id);
    };
    const { data: prefs } = await admin.from("band_notification_preferences")
      .select("push_enabled").eq("user_id", note.user_id).maybeSingle();
    if (prefs && prefs.push_enabled === false) {
      await admin.from("band_notifications").update({
        push_sent_at: new Date().toISOString(), push_claimed_at: null,
        push_last_error: "push_disabled",
      }).eq("id", note.id);
      skipped++;
      continue;
    }
    const { data: subs } = await admin.from("band_push_subscriptions")
      .select("*").eq("user_id", note.user_id).eq("enabled", true);
    if (!subs?.length) {
      noDevices++;
      await release("no_devices");
      continue;
    }
    let delivered = 0;
    let lastError = "";
    for (const sub of subs) {
      try {
        await webpush.sendNotification({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth_secret },
        }, JSON.stringify({
          title: note.title, body: note.body, tag: `band-${note.id}`,
          url: notificationUrl(note),
        }), { TTL: 86400, urgency: "high" });
        delivered++;
        await admin.from("band_push_subscriptions").update({
          failure_count: 0, last_seen_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", sub.id);
      } catch (e: any) {
        failed++;
        lastError = String(e?.message || e?.statusCode || "send_failed");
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
        push_sent_at: new Date().toISOString(), push_claimed_at: null,
        push_last_error: "",
      }).eq("id", note.id);
    } else {
      await release(lastError || "send_failed");
    }
  }
  return { configured: true, sent, failed, no_devices: noDevices, skipped };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
  if (req.method !== "POST") return json(origin, { error: "method_not_allowed" }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { return json(origin, { error: "invalid_json" }, 400); }
  const action = String(body.action || "");
  const cron = await isCron(req);
  const user = cron ? null : await userFromRequest(req);
  if (!cron && !user) return json(origin, { error: "login_required" }, 401);
  if (!serviceKeys.length) return json(origin, { error: "server_not_configured" }, 503);
  try {
    if (action === "status") {
      return json(origin, {
        email_configured: emailConfigured(),
        email_provider: emailConfigured() ? emailProvider() : null,
        push_configured: !!(await ensureVapid()),
        vapid_public_key: (await ensureVapid())?.publicKey || null,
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
      return json(origin, await processPush(notificationId, cron || notificationId ? null : user!.id, cron ? 100 : 10));
    }
    if (action === "process_all" && cron) {
      await admin.rpc("band_generate_subscription_expiry_notifications");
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
