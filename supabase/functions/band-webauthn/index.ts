// Band person-lock biometrics (WebAuthn) — experiment/trial project ONLY.
//
// Real server-side verification: the browser can never mark itself
// unlocked. A verified assertion creates the same device-bound unlock
// session as the PIN (15 minutes, heartbeat-renewed). The PIN remains
// the always-available fallback; a PIN temp-lock does not block
// biometrics (a fingerprint cannot be guessed like a PIN), but
// challenge creation is rate-limited below.
//
// Deploy (trial project «التجربه» only):
//   supabase functions deploy band-webauthn --project-ref xiftdvnqpasdclnvnkmh
// Gateway JWT verification must be OFF for this function
// (supabase/config.toml: verify_jwt = false; in the dashboard turn
// OFF "Verify JWT with legacy secret"). This function does its own
// auth on every action: origin allowlist + supabase.auth.getUser +
// person-owner check below, so the legacy-secret gateway check only
// risks rejecting valid user sessions before the code runs.
// Optional secrets (defaults cover the experiment preview + Pages):
//   BAND_WEBAUTHN_ORIGINS=https://raw.githack.com,https://mosabry10.github.io
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// Never put the service-role key in the frontend or in chat.
import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@13.3.3";

const DEFAULT_ORIGINS = [
  "https://raw.githack.com",
  "https://mosabry10.github.io",
];
const configuredOrigins = (Deno.env.get("BAND_WEBAUTHN_ORIGINS") || "")
  .split(",").map((s) => s.trim()).filter(Boolean);
// Always keep the two experiment hosts allowlisted. A stale dashboard
// secret naming only the old raw.githack host must not lock out the
// current GitHub Pages host (same RP hostname: mosabry10.github.io).
const ORIGINS = [...new Set([...DEFAULT_ORIGINS, ...configuredOrigins])];
const FUNCTION_VERSION = "2027-01-01-webauthn-pages2";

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
// Newer Supabase projects expose secret keys via SUPABASE_SECRET_KEYS;
// the legacy service-role env may be absent or revoked. The other
// Band functions already select a working key this way — this one
// only read the legacy env, so every DB call could fail server-side
// (generic server_error in the UI) while auth still looked fine.
const serviceKeys = [...new Set([
  ...keysFromJsonEnv("SUPABASE_SECRET_KEYS"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
].filter(Boolean))];
// Session verification must use a publishable/anon key as apikey, the
// same pattern as band-employee-auth. A new sb_secret_ key is for
// server data access and can be rejected by the Auth endpoint, which
// previously collapsed into a generic failure for the user.
const anonKeys = [...new Set([
  ...keysFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS"),
  Deno.env.get("SUPABASE_ANON_KEY") || "",
].filter(Boolean))];
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
let supabase = createClient(supabaseUrl, serviceKeys[0] || "", {
  auth: { persistSession: false },
});
let supabaseReadyUntil = 0;
async function ensureSupabase(): Promise<string> {
  if (Date.now() < supabaseReadyUntil) return "";
  for (const key of serviceKeys) {
    const candidate = createClient(supabaseUrl, key, {
      auth: { persistSession: false },
    });
    const { error } = await candidate.from("band_person_locks")
      .select("person_id").limit(1);
    if (!error) {
      supabase = candidate;
      supabaseReadyUntil = Date.now() + 5 * 60000;
      return "";
    }
    console.error(
      "band-webauthn server key rejected",
      String(error.code || "lookup_error").slice(0, 40),
    );
  }
  console.error("band-webauthn no working server key");
  return "server_key_error";
}

function corsHeaders(origin: string | null, echoOrigin = false) {
  return {
    // Normally only allowlisted origins may read responses. The two
    // exceptions (OPTIONS preflight, origin_not_allowed error) echo
    // the caller's origin so the browser lets the UI read that one
    // error code; they return no data and perform no action, and
    // every real action still requires an allowlisted origin plus
    // the owner checks below. Auth is a bearer header, not cookies.
    "Access-Control-Allow-Origin": origin &&
        (echoOrigin || ORIGINS.includes(origin))
      ? origin
      : ORIGINS[0],
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Expose-Headers": "x-band-webauthn-version",
    "x-band-webauthn-version": FUNCTION_VERSION,
    "Vary": "Origin",
  };
}
function json(
  origin: string | null,
  body: unknown,
  status = 200,
  echoOrigin = false,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin, echoOrigin),
      "Content-Type": "application/json",
    },
  });
}
function fail(
  origin: string | null,
  code: string,
  status = 400,
  echoOrigin = false,
) {
  return json(origin, { error: code }, status, echoOrigin);
}
const b64url = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_")
    .replace(/=+$/, "");
};
const fromB64url = (s: string) => {
  const clean = s.replace(/=+$/, "");
  const b64 = clean.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (clean.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
};
const uuidBytes = (uuid: string) =>
  Uint8Array.from(uuid.replace(/-/g, "").match(/../g)!.map((h) =>
    parseInt(h, 16)
  ));

async function requireOwner(
  req: Request,
  personId: string,
): Promise<
  | { error: string }
  // deno-lint-ignore no-explicit-any
  | { user: any; sessionId: string | null; person: any }
> {
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return { error: "session_required" as const };
  let user = null;
  for (const key of anonKeys.length ? anonKeys : serviceKeys) {
    const verifier = createClient(supabaseUrl, key, {
      auth: { persistSession: false },
    });
    const { data, error } = await verifier.auth.getUser(token);
    if (!error && data.user) { user = data.user; break; }
    if (error) console.error("band-webauthn session check", error.message);
  }
  if (!user) return { error: "session_required" as const };
  const data = { user };
  let sessionId: string | null = null;
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    sessionId = typeof payload.session_id === "string"
      ? payload.session_id
      : null;
  } catch { /* session stays null; unlock then fails closed */ }
  const { data: person, error: personError } = await supabase.from("persons")
    .select("id, owner_user_id, name").eq("id", personId).maybeSingle();
  if (personError) {
    console.error("band-webauthn person lookup", personError.code || "error");
    return { error: "person_lookup_failed" as const };
  }
  if (!person || person.owner_user_id !== data.user.id) {
    return { error: "not_owner" as const };
  }
  const { data: lock, error: lockError } = await supabase
    .from("band_person_locks")
    .select("person_id").eq("person_id", personId).maybeSingle();
  if (lockError) {
    console.error("band-webauthn lock lookup", lockError.code || "error");
    return { error: "lock_lookup_failed" as const };
  }
  if (!lock) return { error: "no_lock" as const };
  return { user: data.user, sessionId, person };
}

async function storeChallenge(
  personId: string,
  ownerId: string,
  kind: string,
  challenge: string,
  rpId: string,
  origin: string,
): Promise<{ id: string } | { error: string }> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from("band_webauthn_challenges")
    .select("id", { count: "exact", head: true })
    .eq("person_id", personId).gte("created_at", since);
  if (countError) { console.error("band-webauthn challenge count", countError.code || "error"); return { error: "challenge_store_failed" as const }; }
  if ((count || 0) >= 30) return { error: "rate_limited" as const };
  await supabase.from("band_webauthn_challenges").delete()
    .lt("expires_at", new Date().toISOString());
  const { data, error } = await supabase.from("band_webauthn_challenges")
    .insert({
      person_id: personId,
      owner_user_id: ownerId,
      kind,
      challenge,
      rp_id: rpId,
      origin,
    }).select("id").single();
  if (error || !data) { console.error("band-webauthn challenge store", error?.code || "error"); return { error: "challenge_store_failed" as const }; }
  return { id: data.id as string };
}

async function takeChallenge(
  challengeId: string,
  personId: string,
  ownerId: string,
  kind: string,
): Promise<
  // deno-lint-ignore no-explicit-any
  { challenge: any } | { error: string }
> {
  const { data, error } = await supabase.from("band_webauthn_challenges")
    .select("*").eq("id", challengeId).eq("person_id", personId)
    .eq("owner_user_id", ownerId).eq("kind", kind).maybeSingle();
  if (error) { console.error("band-webauthn challenge lookup", error.code || "error"); return { error: "challenge_store_failed" as const }; }
  if (!data) return { error: "challenge_expired" as const };
  // Single-use: burn it whether verification passes or not.
  await supabase.from("band_webauthn_challenges").delete()
    .eq("id", challengeId);
  if (new Date(data.expires_at).getTime() < Date.now()) {
    return { error: "challenge_expired" as const };
  }
  return { challenge: data };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin, true) });
  }
  if (req.method !== "POST") return fail(origin, "method_not_allowed", 405);
  if (!origin || !ORIGINS.includes(origin)) {
    return fail(origin, "origin_not_allowed", 403, true);
  }
  const rpId = new URL(origin).hostname;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(origin, "bad_request");
  }
  const action = String(body.action || "");
  const personId = String(body.personId || "");
  if (!/^[0-9a-f-]{36}$/i.test(personId)) return fail(origin, "bad_request");

  const keyError = await ensureSupabase();
  if (keyError) return fail(origin, keyError, 500);
  const ctx = await requireOwner(req, personId);
  if ("error" in ctx) {
    return fail(origin, ctx.error, ctx.error.endsWith("_failed") ? 500 : 403);
  }
  const ownerId = ctx.user.id;

  try {
    if (action === "register-options") {
      const pin = String(body.pin || "");
      const { data: verdict, error } = await supabase.rpc(
        "band_webauthn_verify_pin",
        { p_person_id: personId, p_owner_user_id: ownerId, p_pin: pin },
      );
      if (error) { console.error("band-webauthn pin check", error.code || "error"); return fail(origin, "pin_check_failed", 500); }
      if (verdict !== "ok") return fail(origin, String(verdict), 403);
      // Credentials are bound to the RP/origin they were created on:
      // only this origin's credentials belong in excludeCredentials
      // and in the per-origin device cap.
      const { data: existing, error: existingError } = await supabase
        .from("band_webauthn_credentials")
        .select("credential_id, transports")
        .eq("person_id", personId).eq("owner_user_id", ownerId)
        .eq("rp_id", rpId);
      if (existingError) { console.error("band-webauthn credentials lookup", existingError.code || "error"); return fail(origin, "credentials_lookup_failed", 500); }
      if ((existing || []).length >= 10) {
        return fail(origin, "too_many_devices", 403);
      }
      const options = await generateRegistrationOptions({
        rpName: "Band",
        rpID: rpId,
        userName: ctx.user.email || "band",
        userDisplayName: "Band",
        userID: uuidBytes(ownerId),
        attestationType: "none",
        excludeCredentials: (existing || []).map((c) => ({
          id: c.credential_id,
          transports: c.transports || [],
        })),
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          residentKey: "discouraged",
          userVerification: "required",
        },
        supportedAlgorithmIDs: [-7, -257],
      });
      const stored = await storeChallenge(
        personId, ownerId, "register", options.challenge, rpId, origin,
      );
      if ("error" in stored) {
        return fail(origin, stored.error, stored.error === "rate_limited" ? 429 : 500);
      }
      return json(origin, { options, challengeId: stored.id });
    }

    if (action === "register-verify") {
      const taken = await takeChallenge(
        String(body.challengeId || ""), personId, ownerId, "register",
      );
      if ("error" in taken) {
        return fail(origin, taken.error, taken.error.endsWith("_failed") ? 500 : 403);
      }
      const challenge = taken.challenge;
      if (challenge.rp_id !== rpId || challenge.origin !== origin) {
        return fail(origin, "challenge_expired", 403);
      }
      // SimpleWebAuthn throws on challenge/origin/RP/UV mismatch;
      // that is a verification failure, not a server error.
      let verification;
      try {
        verification = await verifyRegistrationResponse({
          response: body.response as never,
          expectedChallenge: challenge.challenge,
          expectedOrigin: origin,
          expectedRPID: rpId,
          requireUserVerification: true,
        });
      } catch (e) {
        console.error("band-webauthn register-verify", e);
        return fail(origin, "verification_failed", 403);
      }
      if (!verification.verified || !verification.registrationInfo) {
        return fail(origin, "verification_failed", 403);
      }
      const cred = verification.registrationInfo.credential;
      const label = String(body.deviceLabel || "جهاز").slice(0, 60);
      const { error } = await supabase.from("band_webauthn_credentials")
        .upsert({
          person_id: personId,
          owner_user_id: ownerId,
          credential_id: cred.id,
          public_key: b64url(cred.publicKey),
          counter: cred.counter,
          transports: cred.transports ||
            ((body.response as { response?: { transports?: string[] } })
              ?.response?.transports || []),
          device_label: label,
          rp_id: rpId,
          last_used_at: null,
        }, { onConflict: "person_id,credential_id" });
      if (error) return fail(origin, "store_failed", 500);
      return json(origin, { ok: true });
    }

    if (action === "auth-options") {
      const { data: creds, error: credsError } = await supabase
        .from("band_webauthn_credentials")
        .select("credential_id, transports")
        .eq("person_id", personId).eq("owner_user_id", ownerId)
        .eq("rp_id", rpId);
      if (credsError) { console.error("band-webauthn credentials lookup", credsError.code || "error"); return fail(origin, "credentials_lookup_failed", 500); }
      if (!creds || !creds.length) return fail(origin, "no_credentials", 404);
      const options = await generateAuthenticationOptions({
        rpID: rpId,
        userVerification: "required",
        allowCredentials: creds.map((c) => ({
          id: c.credential_id,
          transports: c.transports || [],
        })),
      });
      const stored = await storeChallenge(
        personId, ownerId, "authenticate", options.challenge, rpId, origin,
      );
      if ("error" in stored) {
        return fail(origin, stored.error, stored.error === "rate_limited" ? 429 : 500);
      }
      return json(origin, { options, challengeId: stored.id });
    }

    if (action === "auth-verify") {
      if (!ctx.sessionId) return fail(origin, "session_required", 403);
      const taken = await takeChallenge(
        String(body.challengeId || ""), personId, ownerId, "authenticate",
      );
      if ("error" in taken) {
        return fail(origin, taken.error, taken.error.endsWith("_failed") ? 500 : 403);
      }
      const challenge = taken.challenge;
      if (challenge.rp_id !== rpId || challenge.origin !== origin) {
        return fail(origin, "challenge_expired", 403);
      }
      const response = body.response as { id?: string };
      const { data: cred, error: credError } = await supabase
        .from("band_webauthn_credentials")
        .select("*")
        .eq("person_id", personId).eq("owner_user_id", ownerId)
        .eq("rp_id", rpId).eq("credential_id", String(response?.id || ""))
        .maybeSingle();
      if (credError) { console.error("band-webauthn credential lookup", credError.code || "error"); return fail(origin, "credentials_lookup_failed", 500); }
      if (!cred) return fail(origin, "unknown_credential", 403);
      let verification;
      try {
        verification = await verifyAuthenticationResponse({
          response: body.response as never,
          expectedChallenge: challenge.challenge,
          expectedOrigin: origin,
          expectedRPID: rpId,
          requireUserVerification: true,
          credential: {
            id: cred.credential_id,
            publicKey: fromB64url(cred.public_key),
            counter: Number(cred.counter),
            transports: cred.transports || [],
          },
        });
      } catch (e) {
        console.error("band-webauthn auth-verify", e);
        return fail(origin, "verification_failed", 403);
      }
      if (!verification.verified) {
        return fail(origin, "verification_failed", 403);
      }
      const { error: counterError } = await supabase
        .from("band_webauthn_credentials")
        .update({
          counter: verification.authenticationInfo.newCounter,
          last_used_at: new Date().toISOString(),
        }).eq("id", cred.id);
      if (counterError) return fail(origin, "unlock_failed", 500);
      const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const { error } = await supabase.from("band_person_unlock_sessions")
        .upsert({
          person_id: personId,
          user_id: ownerId,
          session_id: ctx.sessionId,
          expires_at: expires,
        }, { onConflict: "person_id,user_id,session_id" });
      if (error) return fail(origin, "unlock_failed", 500);
      return json(origin, { ok: true });
    }

    return fail(origin, "unknown_action");
  } catch (e) {
    console.error("band-webauthn", action, e);
    return fail(origin, "server_error", 500);
  }
});
