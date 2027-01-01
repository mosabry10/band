import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const DEFAULT_ORIGINS = [
  "https://raw.githack.com",
  "https://mosabry10.github.io",
];
const configured = (Deno.env.get("BAND_EMPLOYEE_ORIGINS") || "")
  .split(",").map((s) => s.trim()).filter(Boolean);
const ORIGINS = configured.length ? configured : DEFAULT_ORIGINS;
const url = Deno.env.get("SUPABASE_URL")!;
function keysFromJsonEnv(name: string) {
  try {
    const parsed = JSON.parse(Deno.env.get(name) || "{}");
    return Object.values(parsed).filter((v): v is string =>
      typeof v === "string" && !!v
    );
  } catch {
    return [];
  }
}
const serviceKeys = [...new Set([
  ...keysFromJsonEnv("SUPABASE_SECRET_KEYS"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
].filter(Boolean))];
const anonKeys = [...new Set([
  ...keysFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS"),
  Deno.env.get("SUPABASE_ANON_KEY") || "",
].filter(Boolean))];
const serviceKey = serviceKeys[0] || "";
const anonKey = anonKeys[0] || "";
const FUNCTION_VERSION = "2026-12-25-employee-owner-6";
let admin = createClient(url, serviceKey, {
  auth: { persistSession: false },
});
let adminReadyUntil = 0;
let adminErrorCode = "";
async function ensureAdmin() {
  if (Date.now() < adminReadyUntil) return true;
  if (!serviceKeys.length) {
    adminErrorCode = "server_not_configured";
    return false;
  }
  for (const key of serviceKeys) {
    const candidate = createClient(url, key, {
      auth: { persistSession: false },
    });
    const { error } = await candidate.from("band_employees").select("id")
      .limit(1);
    if (!error) {
      admin = candidate;
      adminReadyUntil = Date.now() + 5 * 60000;
      adminErrorCode = "";
      return true;
    }
    adminErrorCode = String(error.code || error.message || "lookup_error")
      .replace(/[^a-z0-9_]/gi, "").slice(0, 40);
    console.error("band-employee-auth server key rejected", adminErrorCode);
  }
  return false;
}

function cors(origin: string | null, echo = false) {
  return {
    "Access-Control-Allow-Origin": origin && (echo || ORIGINS.includes(origin))
      ? origin
      : ORIGINS[0],
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Expose-Headers": "x-band-employee-auth-version",
    "x-band-employee-auth-version": FUNCTION_VERSION,
    "Vary": "Origin",
  };
}
function json(
  origin: string | null,
  body: unknown,
  status = 200,
  echo = false,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin, echo), "Content-Type": "application/json" },
  });
}
const fail = (
  origin: string | null,
  code: string,
  status = 400,
  echo = false,
) => json(origin, { error: code }, status, echo);
const usernameOf = (value: unknown) => String(value || "").trim().toLowerCase();
const validUsername = (value: string) =>
  /^[a-z0-9][a-z0-9._-]{2,39}$/.test(value);
const validPassword = (value: string) =>
  value.length >= 8 && value.length <= 128;

async function ownerFromRequest(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(
    /^Bearer\s+/i,
    "",
  );
  if (!token) return null;
  for (const key of anonKeys.length ? anonKeys : [serviceKey]) {
    const verifier = createClient(url, key, {
      auth: { persistSession: false },
    });
    const { data, error } = await verifier.auth.getUser(token);
    if (!error && data.user) return data.user;
    if (error) console.error("band-employee-auth owner check", error.message);
  }
  return null;
}
async function employeeForOwner(ownerId: string, employeeId: string) {
  if (!(await ensureAdmin())) {
    console.error("band-employee-auth no working server key", adminErrorCode);
    return {
      data: null,
      error: new Error(
        adminErrorCode === "server_not_configured"
          ? "server_not_configured"
          : "employee_lookup_failed:" + adminErrorCode,
      ),
    };
  }
  let result = await admin.from("band_employees").select("*")
    .eq("id", employeeId).eq("owner_user_id", ownerId).maybeSingle();
  if (result.error) {
    adminReadyUntil = 0;
    if (await ensureAdmin()) {
      result = await admin.from("band_employees").select("*")
        .eq("id", employeeId).eq("owner_user_id", ownerId).maybeSingle();
    }
  }
  const { data, error } = result;
  if (error) console.error("band-employee-auth employee lookup", error.message);
  if (!error && !data) {
    const probe = await admin.from("band_employees").select("id,owner_user_id")
      .eq("id", employeeId).maybeSingle();
    if (probe.error) {
      console.error("band-employee-auth employee probe", probe.error.message);
      return { data: null, error: probe.error };
    }
    console.error(
      "band-employee-auth employee mismatch",
      probe.data ? "owner_mismatch" : "employee_missing",
    );
  }
  return { data, error };
}
async function log(
  employee: any,
  action: string,
  details: Record<string, unknown> = {},
) {
  await admin.from("band_employee_activity_log").insert({
    owner_user_id: employee.owner_user_id,
    employee_id: employee.id,
    actor_user_id: employee.employee_user_id || null,
    action,
    resource_type: "employee",
    resource_id: employee.id,
    details,
  });
}
function controls(employee: any) {
  return employee.controls && typeof employee.controls === "object"
    ? employee.controls
    : {};
}
function validityExpired(employee: any) {
  const c = controls(employee);
  if (c.validity_mode === "date" && c.valid_until) {
    return new Date(c.valid_until).getTime() <= Date.now();
  }
  if (c.validity_mode === "days" && Number(c.validity_days) > 0) {
    const start = new Date(employee.claimed_at || employee.created_at)
      .getTime();
    return start + Number(c.validity_days) * 86400000 <= Date.now();
  }
  return false;
}
function loginWindowClosed(employee: any) {
  const c = controls(employee);
  const days = Array.isArray(c.login_days) ? c.login_days.map(Number) : [];
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    weekday: "short",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const weekday = parts.find((p) => p.type === "weekday")?.value || "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    weekday,
  );
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0);
  if (days.length && !days.includes(day)) return true;
  const from = c.login_from_hour == null ? null : Number(c.login_from_hour);
  const to = c.login_to_hour == null ? null : Number(c.login_to_hour);
  if (from != null && to != null && from !== to) {
    return from < to ? hour < from || hour >= to : hour < from && hour >= to;
  }
  return false;
}
async function sha256(text: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors(origin, true) });
  }
  if (req.method !== "POST") return fail(origin, "method_not_allowed", 405);
  if (!origin || !ORIGINS.includes(origin)) {
    return fail(origin, "origin_not_allowed", 403, true);
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(origin, "bad_request");
  }
  const action = String(body.action || "");

  try {
    await ensureAdmin();
    if (action === "login") {
      const username = usernameOf(body.username);
      const password = String(body.password || "");
      const deviceId = String(body.deviceId || "").slice(0, 200);
      if ((!validUsername(username) && !/^\+?[0-9 ()-]{7,20}$/.test(username)) || !password) {
        return fail(origin, "invalid_credentials", 401);
      }
      const phoneDigits = username.replace(/\D/g, "");
      if (/^\+?[0-9 ()-]+$/.test(username) && phoneDigits.length >= 7) {
        const local = phoneDigits.startsWith("20") ? "0" + phoneDigits.slice(2) : phoneDigits;
        const intl = local.startsWith("0") ? "20" + local.slice(1) : phoneDigits;
        const variants = [...new Set([username, phoneDigits, local, intl, "+" + intl])];
        const { data: profiles } = await admin.from("band_user_profiles")
          .select("user_id,phone").in("phone", variants).limit(2);
        if (!profiles || profiles.length !== 1) {
          return fail(origin, "invalid_credentials", 401);
        }
        const { data: authUser } = await admin.auth.admin.getUserById(profiles[0].user_id);
        const email = authUser?.user?.email;
        if (!email) return fail(origin, "invalid_credentials", 401);
        const guardKey = "phone:" + await sha256(local);
        const guard = await admin.rpc("band_admin_guard_status", { p_keys: [guardKey] });
        if (guard.data?.locked) return fail(origin, "login_locked", 423);
        const client = createClient(url, anonKey, { auth: { persistSession: false } });
        const { data, error: signError } = await client.auth.signInWithPassword({ email, password });
        if (signError || !data.session) {
          const failed = await admin.rpc("band_admin_guard_failure", { p_keys: [guardKey] });
          return fail(origin, failed.data?.locked ? "login_locked" : "invalid_credentials", failed.data?.locked ? 423 : 401);
        }
        await admin.rpc("band_admin_guard_clear", { p_keys: [guardKey] });
        return json(origin, { session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } });
      }
      const { data: employee, error } = await admin.from("band_employees")
        .select("*")
        .ilike("username", username).maybeSingle();
      if (error || !employee || !employee.employee_user_id) {
        return fail(origin, "invalid_credentials", 401);
      }
      const c = controls(employee);
      if (
        employee.status !== "active" || validityExpired(employee) ||
        loginWindowClosed(employee)
      ) {
        return fail(origin, "invalid_credentials", 401);
      }
      if (
        employee.login_locked_until &&
        new Date(employee.login_locked_until).getTime() > Date.now()
      ) {
        return fail(origin, "login_locked", 423);
      }
      const deviceHash = deviceId ? await sha256(deviceId) : "";
      if (
        c.one_device && employee.device_hash && (!deviceHash ||
        employee.device_hash !== deviceHash)
      ) {
        await log(employee, "employee_new_device_blocked");
        return fail(origin, "invalid_credentials", 401);
      }
      const { data: authUser, error: authError } = await admin.auth.admin
        .getUserById(employee.employee_user_id);
      const email = authUser?.user?.email;
      if (authError || !email) return fail(origin, "invalid_credentials", 401);
      const client = createClient(url, anonKey, {
        auth: { persistSession: false },
      });
      const { data, error: signError } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (signError || !data.session) {
        const max = Number(c.max_failed_attempts) > 0 ? Number(c.max_failed_attempts) : 5;
        let locked = false;
        const { data: lockState, error: lockError } = await admin.rpc(
          "band_employee_record_login_failure",
          { p_employee_id: employee.id, p_max_attempts: max },
        );
        if (!lockError && lockState) {
          locked = lockState.locked === true;
        } else {
          const failures = Number(employee.login_failed_count || 0) + 1;
          locked = failures >= max;
          await admin.from("band_employees").update({
            login_failed_count: locked ? 0 : failures,
            login_locked_until: locked
              ? new Date(Date.now() + 15 * 60000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          }).eq("id", employee.id);
        }
        await log(
          employee,
          locked ? "employee_login_locked" : "employee_login_failed",
        );
        return fail(
          origin,
          locked ? "login_locked" : "invalid_credentials",
          locked ? 423 : 401,
        );
      }
      const newDevice = !!deviceHash && !!employee.device_hash &&
        employee.device_hash !== deviceHash;
      await admin.from("band_employees").update({
        login_failed_count: 0,
        login_locked_until: null,
        last_login_at: new Date().toISOString(),
        device_hash: c.one_device && !employee.device_hash
          ? deviceHash
          : employee.device_hash,
        updated_at: new Date().toISOString(),
      }).eq("id", employee.id);
      await log(
        employee,
        newDevice ? "employee_login_new_device" : "employee_login",
      );
      return json(origin, {
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
        employee: {
          id: employee.id,
          username: employee.username,
          display_name: employee.display_name,
        },
      });
    }

    const owner = await ownerFromRequest(req);
    if (!owner) return fail(origin, "session_required", 403);
    const employeeId = String(body.employeeId || "");
    if (!/^[0-9a-f-]{36}$/i.test(employeeId)) {
      return fail(origin, "bad_request");
    }
    const { data: employee, error: employeeError } = await employeeForOwner(
      owner.id,
      employeeId,
    );
    if (employeeError) {
      const code = employeeError.message === "server_not_configured"
        ? "server_not_configured"
        : employeeError.message.startsWith("employee_lookup_failed:")
        ? employeeError.message
        : "employee_lookup_failed:" +
          String((employeeError as any).code || "lookup_error")
            .replace(/[^a-z0-9_]/gi, "").slice(0, 40);
      return fail(origin, code, 500);
    }
    if (!employee) return fail(origin, "not_owner", 403);

    if (
      action === "create-account" || action === "reset-password" ||
      action === "change-username"
    ) {
      const username = action === "reset-password"
        ? employee.username
        : usernameOf(body.username);
      const password = String(body.password || "");
      if (!username || !validUsername(username)) {
        return fail(origin, "username_invalid");
      }
      if (action !== "change-username" && !validPassword(password)) {
        return fail(origin, "password_invalid");
      }
      const { data: taken } = await admin.from("band_employees").select("id")
        .ilike("username", username).neq("id", employee.id).maybeSingle();
      if (taken) return fail(origin, "username_taken", 409);
      let userId = employee.employee_user_id;
      if (!userId) {
        if (action !== "create-account") {
          return fail(origin, "account_missing", 409);
        }
        const internalEmail = `employee-${employee.id}@employees.mosabry10.github.io`;
        const { data, error } = await admin.auth.admin.createUser({
          email: internalEmail,
          password,
          email_confirm: true,
          user_metadata: {
            band_employee_id: employee.id,
            band_username: username,
          },
        });
        if (error || !data.user) {
          console.error("band-employee-auth create user", error?.code, error?.message);
          if (error?.code === "weak_password") {
            return fail(origin, "password_weak", 422);
          }
          if (error?.code === "email_exists" || error?.code === "user_already_exists") {
            const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
            const existing = list?.users?.find((u) => u.email === internalEmail || u.email === `employee-${employee.id}@employees.band.invalid`);
            if (!existing) return fail(origin, "account_create_failed", 500);
            const { error: pwError } = await admin.auth.admin.updateUserById(existing.id, { password });
            if (pwError) {
              console.error("band-employee-auth reuse user", pwError.code, pwError.message);
              return fail(origin, pwError.code === "weak_password" ? "password_weak" : "account_create_failed", pwError.code === "weak_password" ? 422 : 500);
            }
            userId = existing.id;
          } else {
            return fail(origin, "account_create_failed:" + String(error?.code || "unknown").replace(/[^a-z0-9_]/gi, ""), 500);
          }
        } else {
          userId = data.user.id;
        }
      } else if (action !== "change-username") {
        const { error } = await admin.auth.admin.updateUserById(userId, {
          password,
        });
        if (error) {
          console.error("band-employee-auth reset password", error.code, error.message);
          return fail(origin, error.code === "weak_password" ? "password_weak" : "password_reset_failed", error.code === "weak_password" ? 422 : 500);
        }
      }
      const { data: updated, error: updateError } = await admin.from(
        "band_employees",
      ).update({
        username,
        employee_user_id: userId,
        status: employee.status === "revoked" ? "revoked" : "active",
        claimed_at: employee.claimed_at || new Date().toISOString(),
        login_failed_count: 0,
        login_locked_until: null,
        updated_at: new Date().toISOString(),
      }).eq("id", employee.id).eq("owner_user_id", owner.id).select("*")
        .single();
      if (updateError || !updated) {
        console.error("band-employee-auth save account", updateError?.code, updateError?.message);
        return fail(origin, "account_save_failed", 500);
      }
      await log(
        updated,
        action === "create-account"
          ? "employee_account_created"
          : action === "reset-password"
          ? "employee_password_reset"
          : "employee_username_changed",
        { username },
      );
      return json(origin, { ok: true, username, status: updated.status });
    }

    if (action === "delete-employee") {
      if (employee.status !== "suspended" && employee.status !== "revoked") {
        return fail(origin, "delete_not_allowed", 409);
      }
      const confirmName = String(body.confirmName || "").trim();
      const expectedName = String(employee.display_name || "").trim() ||
        employee.username || employee.email || "موظف";
      if (confirmName !== expectedName) {
        return fail(origin, "delete_confirm_mismatch", 422);
      }
      const employeeUserId = employee.employee_user_id;
      if (employeeUserId) {
        const { error: banError } = await admin.auth.admin.updateUserById(
          employeeUserId,
          { ban_duration: "876000h" },
        );
        if (banError) {
          console.error("band-employee-auth delete ban", banError.code, banError.message);
          return fail(origin, "employee_delete_failed", 500);
        }
      }
      const token = (req.headers.get("Authorization") || "").replace(
        /^Bearer\s+/i,
        "",
      );
      const ownerClient = createClient(url, anonKey, {
        auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data: deleted, error: deleteError } = await ownerClient.rpc(
        "band_owner_delete_employee",
        { p_employee_id: employee.id, p_confirm_name: confirmName },
      );
      if (deleteError || !deleted?.deleted) {
        console.error(
          "band-employee-auth delete rpc",
          deleteError?.code,
          deleteError?.message,
        );
        return fail(origin, "employee_delete_failed", 500);
      }
      if (employeeUserId) {
        const { error: authDeleteError } = await admin.auth.admin.deleteUser(
          employeeUserId,
        );
        if (authDeleteError) {
          console.error(
            "band-employee-auth delete auth user",
            authDeleteError.code,
            authDeleteError.message,
          );
          return json(origin, {
            ok: true,
            deleted: true,
            auth_user_deleted: false,
            auth_user_banned: true,
          });
        }
      }
      return json(origin, {
        ok: true,
        deleted: true,
        auth_user_deleted: !!employeeUserId,
      });
    }

    if (action === "sync-status") {
      if (employee.employee_user_id) {
        const banned = employee.status !== "active";
        await admin.auth.admin.updateUserById(employee.employee_user_id, {
          ban_duration: banned ? "876000h" : "none",
        });
      }
      return json(origin, { ok: true, status: employee.status });
    }
    return fail(origin, "unknown_action");
  } catch (error) {
    console.error("band-employee-auth", action, error);
    return fail(origin, "server_error", 500);
  }
});
