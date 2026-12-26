import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const ORIGINS = (Deno.env.get("BAND_ADMIN_AUTH_ORIGINS") ||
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
let admin = createClient(SUPABASE_URL, serviceKeys[0] || "", {
  auth: { persistSession: false },
});
let adminReadyUntil = 0;
let adminErrorCode = "";
async function ensureAdmin() {
  if (Date.now() < adminReadyUntil) return true;
  for (const key of serviceKeys) {
    const candidate = createClient(SUPABASE_URL, key, {
      auth: { persistSession: false },
    });
    const { error } = await candidate.rpc("band_admin_guard_status", {
      p_keys: [],
    });
    const probe = error ? null : await candidate.from("band_admins")
      .select("user_id").limit(1);
    if (!error && !probe?.error) {
      admin = candidate;
      adminReadyUntil = Date.now() + 5 * 60000;
      adminErrorCode = "";
      return true;
    }
    adminErrorCode = String(probe?.error?.code || error?.code ||
      "guard_rpc_error")
      .replace(/[^a-z0-9_]/gi, "").slice(0, 40);
  }
  return false;
}
const VERSION = "2026-12-26-admin-mfa-lock-4";

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin)
      ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Expose-Headers": "x-band-admin-auth-version",
    "x-band-admin-auth-version": VERSION,
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
}
function json(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" },
  });
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}
function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  return (forwarded.split(",")[0] ||
    req.headers.get("cf-connecting-ip") || "unknown").trim().slice(0, 80);
}
async function guardKeys(kind: string, identity: string, req: Request) {
  const salt = Deno.env.get("BAND_ADMIN_GUARD_SALT") || serviceKeys[0] || "";
  const ipHash = await sha256(`${salt}|ip|${clientIp(req)}`);
  return {
    keys: [`${kind}:${identity}`, `${kind}ip:${ipHash}`],
    ipHash,
  };
}
async function guardStatus(keys: string[]) {
  const { data, error } = await admin.rpc("band_admin_guard_status", {
    p_keys: keys,
  });
  if (error) throw error;
  return data || { locked: false };
}
async function guardFailure(keys: string[]) {
  const { data, error } = await admin.rpc("band_admin_guard_failure", {
    p_keys: keys,
  });
  if (error) throw error;
  return data || { locked: false };
}
async function guardClear(keys: string[]) {
  try { await admin.rpc("band_admin_guard_clear", { p_keys: keys }); }
  catch { /* non-critical */ }
}
async function securityEvent(
  userId: string | null, event: string, ipHash: string,
) {
  try {
    await admin.rpc("band_admin_security_event", {
      p_user_id: userId, p_event: event, p_ip_hash: ipHash,
    });
  } catch { /* non-critical */ }
}
async function authFetch(path: string, init: RequestInit, token?: string) {
  let last = { ok: false, status: 503, data: {} as any };
  for (const key of anonKeys) {
    const res = await fetch(`${SUPABASE_URL}${path}`, {
      ...init,
      headers: {
        "apikey": key,
        "Content-Type": "application/json",
        ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    last = { ok: res.ok, status: res.status, data };
    const message = String(data?.message || data?.msg || data?.error || "");
    if (!/invalid api key|no api key/i.test(message)) return last;
  }
  return last;
}
async function adminRole(userId: string) {
  const { data, error } = await admin.from("band_admins")
    .select("role").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.role || null;
}
function decodeJwt(token: string) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
  } catch { return {}; }
}
async function userFromToken(token: string) {
  if (!token) return null;
  const verifier = createClient(SUPABASE_URL, anonKeys[0] || serviceKeys[0] || "", {
    auth: { persistSession: false },
  });
  const { data, error } = await verifier.auth.getUser(token);
  return error ? null : data.user;
}
function sessionPayload(data: any) {
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    expires_at: data.expires_at,
    token_type: data.token_type || "bearer",
    user: data.user,
  };
}

async function passwordLogin(origin: string | null, req: Request, body: any) {
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254 ||
      !password || password.length > 128) {
    return json(origin, { error: "invalid_credentials" }, 401);
  }
  const identity = await sha256(`email|${email}`);
  const { keys, ipHash } = await guardKeys("pwd", identity, req);
  const status = await guardStatus(keys);
  if (status.locked) {
    await securityEvent(null, "password_locked", ipHash);
    return json(origin, {
      error: "locked", locked_until: status.locked_until,
    }, 423);
  }
  const result = await authFetch("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (!result.ok || !result.data.access_token || !result.data.user?.id) {
    const failed = await guardFailure(keys);
    await securityEvent(null, "password_failure", ipHash);
    return json(origin, failed.locked
      ? { error: "locked", locked_until: failed.locked_until }
      : { error: "invalid_credentials" }, failed.locked ? 423 : 401);
  }
  const userId = String(result.data.user.id);
  if (!await adminRole(userId)) {
    await authFetch("/auth/v1/logout", { method: "POST", body: "{}" },
      result.data.access_token);
    await guardFailure(keys);
    await securityEvent(userId, "password_failure", ipHash);
    return json(origin, { error: "invalid_credentials" }, 401);
  }
  await guardClear(keys);
  await securityEvent(userId, "password_success", ipHash);
  return json(origin, { session: sessionPayload(result.data) });
}

async function mfaVerify(
  origin: string | null, req: Request, body: any, enroll: boolean,
) {
  const token = (req.headers.get("Authorization") || "")
    .replace(/^Bearer\s+/i, "");
  const user = await userFromToken(token);
  const factorId = String(body.factor_id || "");
  const code = String(body.code || "").replace(/\s/g, "");
  if (!user || !/^[0-9a-f-]{36}$/i.test(factorId) || !/^\d{6}$/.test(code)) {
    return json(origin, { error: "invalid_code" }, 401);
  }
  if (!await adminRole(user.id)) {
    return json(origin, { error: "invalid_code" }, 401);
  }
  const { keys, ipHash } = await guardKeys("mfa", user.id, req);
  const status = await guardStatus(keys);
  if (status.locked) {
    await securityEvent(user.id, "mfa_locked", ipHash);
    return json(origin, {
      error: "locked", locked_until: status.locked_until,
    }, 423);
  }
  const { data: trusted, error: trustedError } = await admin
    .from("band_admin_trusted_factors")
    .select("factor_id").eq("user_id", user.id).maybeSingle();
  if (trustedError) throw trustedError;
  const replacing = enroll && trusted && trusted.factor_id !== factorId;
  if (!enroll && trusted?.factor_id !== factorId) {
    const failed = await guardFailure(keys);
    await securityEvent(user.id, "mfa_failure", ipHash);
    return json(origin, failed.locked
      ? { error: "locked", locked_until: failed.locked_until }
      : { error: "invalid_code" }, failed.locked ? 423 : 401);
  }
  if (replacing) {
    const claims = decodeJwt(token);
    const { data: approved, error: approvedError } = await admin
      .from("band_admin_approved_sessions").select("session_id")
      .eq("session_id", String(claims.session_id || ""))
      .eq("user_id", user.id).gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (approvedError) throw approvedError;
    if (claims.aal !== "aal2" || !approved) {
      return json(origin, { error: "invalid_code" }, 401);
    }
  }
  const challenge = await authFetch(
    `/auth/v1/factors/${factorId}/challenge`,
    { method: "POST", body: "{}" }, token);
  if (!challenge.ok || !challenge.data.id) {
    const failed = await guardFailure(keys);
    await securityEvent(user.id, "mfa_failure", ipHash);
    return json(origin, failed.locked
      ? { error: "locked", locked_until: failed.locked_until }
      : { error: "invalid_code" }, failed.locked ? 423 : 401);
  }
  const verified = await authFetch(
    `/auth/v1/factors/${factorId}/verify`, {
      method: "POST",
      body: JSON.stringify({ challenge_id: challenge.data.id, code }),
    }, token);
  if (!verified.ok || !verified.data.access_token) {
    const failed = await guardFailure(keys);
    await securityEvent(user.id, "mfa_failure", ipHash);
    return json(origin, failed.locked
      ? { error: "locked", locked_until: failed.locked_until }
      : { error: "invalid_code" }, failed.locked ? 423 : 401);
  }
  if (enroll) {
    const { data: trustResult, error } = await admin.rpc(
      "band_admin_trust_factor", {
        p_user_id: user.id, p_factor_id: factorId,
        p_replace: !!replacing,
      });
    if (error) return json(origin, { error: "invalid_code" }, 401);
    await securityEvent(user.id,
      trustResult === "replaced" ? "factor_replaced" : "factor_trusted",
      ipHash);
    if (replacing && trusted?.factor_id) {
      await authFetch(`/auth/v1/factors/${trusted.factor_id}`, {
        method: "DELETE",
      }, verified.data.access_token);
    }
  }
  const claims = decodeJwt(verified.data.access_token);
  if (claims.aal !== "aal2" || !claims.session_id) {
    return json(origin, { error: "invalid_code" }, 401);
  }
  const { error: approveError } = await admin.rpc(
    "band_admin_approve_session", {
      p_user_id: user.id, p_session_id: claims.session_id,
      p_factor_id: factorId,
    });
  if (approveError) return json(origin, { error: "invalid_code" }, 401);
  await guardClear(keys);
  await securityEvent(user.id, "mfa_success", ipHash);
  return json(origin, { session: sessionPayload(verified.data) });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors(origin) });
  }
  if (req.method !== "POST" || !origin || !ORIGINS.includes(origin)) {
    return json(origin, { error: "forbidden" }, 403);
  }
  if (!SUPABASE_URL || !serviceKeys.length || !anonKeys.length ||
      !await ensureAdmin()) {
    return json(origin, {
      error: "unavailable",
      reason: adminErrorCode || "server_not_configured",
    }, 503);
  }
  const text = await req.text();
  if (text.length > 4096) return json(origin, { error: "too_large" }, 413);
  let body: any;
  try { body = JSON.parse(text || "{}"); }
  catch { return json(origin, { error: "bad_request" }, 400); }
  try {
    if (body.action === "password_login") {
      return await passwordLogin(origin, req, body);
    }
    if (body.action === "mfa_verify") {
      return await mfaVerify(origin, req, body, false);
    }
    if (body.action === "enroll_verify") {
      return await mfaVerify(origin, req, body, true);
    }
    return json(origin, { error: "bad_request" }, 400);
  } catch (e) {
    const reason = String((e as any)?.code || (e as any)?.name || "unknown")
      .replace(/[^a-z0-9_]/gi, "").slice(0, 40);
    return json(origin, {
      error: "unavailable", reason, version: "admin-mfa-lock-4",
    }, 503);
  }
});
