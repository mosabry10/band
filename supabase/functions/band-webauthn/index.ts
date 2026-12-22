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
// Optional secrets (defaults cover the experiment preview + Pages):
//   BAND_WEBAUTHN_ORIGINS=https://raw.githack.com,https://mosabry10.github.io
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// Never put the service-role key in the frontend or in chat.
import { createClient } from "npm:@supabase/supabase-js@2";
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
const allowedOrigins = (Deno.env.get("BAND_WEBAUTHN_ORIGINS") || "")
  .split(",").map((s) => s.trim()).filter(Boolean);
const ORIGINS = allowedOrigins.length ? allowedOrigins : DEFAULT_ORIGINS;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin)
      ? origin
      : ORIGINS[0],
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function json(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}
function fail(origin: string | null, code: string, status = 400) {
  return json(origin, { error: code }, status);
}
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_")
    .replace(/=+$/, "");
const fromB64url = (s: string) => {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
};
const uuidBytes = (uuid: string) =>
  Uint8Array.from(uuid.replace(/-/g, "").match(/../g)!.map((h) =>
    parseInt(h, 16)
  ));

async function requireOwner(req: Request, personId: string) {
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  let sessionId: string | null = null;
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    sessionId = typeof payload.session_id === "string"
      ? payload.session_id
      : null;
  } catch { /* session stays null; unlock then fails closed */ }
  const { data: person } = await supabase.from("persons")
    .select("id, owner_user_id, name").eq("id", personId).maybeSingle();
  if (!person || person.owner_user_id !== data.user.id) return null;
  const { data: lock } = await supabase.from("band_person_locks")
    .select("person_id").eq("person_id", personId).maybeSingle();
  if (!lock) return null;
  return { user: data.user, sessionId, person };
}

async function storeChallenge(
  personId: string,
  ownerId: string,
  kind: string,
  challenge: string,
  rpId: string,
  origin: string,
) {
  await supabase.from("band_webauthn_challenges").delete()
    .lt("expires_at", new Date().toISOString());
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabase.from("band_webauthn_challenges")
    .select("id", { count: "exact", head: true })
    .eq("person_id", personId).gte("created_at", since);
  if ((count || 0) >= 30) return null;
  const { data, error } = await supabase.from("band_webauthn_challenges")
    .insert({
      person_id: personId,
      owner_user_id: ownerId,
      kind,
      challenge,
      rp_id: rpId,
      origin,
    }).select("id").single();
  if (error || !data) return null;
  return data.id as string;
}

async function takeChallenge(
  challengeId: string,
  personId: string,
  ownerId: string,
  kind: string,
) {
  const { data } = await supabase.from("band_webauthn_challenges")
    .select("*").eq("id", challengeId).eq("person_id", personId)
    .eq("owner_user_id", ownerId).eq("kind", kind).maybeSingle();
  if (!data) return null;
  // Single-use: burn it whether verification passes or not.
  await supabase.from("band_webauthn_challenges").delete()
    .eq("id", challengeId);
  if (new Date(data.expires_at).getTime() < Date.now()) return null;
  return data;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return fail(origin, "method_not_allowed", 405);
  if (!origin || !ORIGINS.includes(origin)) {
    return fail(origin, "origin_not_allowed", 403);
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

  const ctx = await requireOwner(req, personId);
  if (!ctx) return fail(origin, "not_owner", 403);
  const ownerId = ctx.user.id;

  try {
    if (action === "register-options") {
      const pin = String(body.pin || "");
      const { data: verdict, error } = await supabase.rpc(
        "band_webauthn_verify_pin",
        { p_person_id: personId, p_owner_user_id: ownerId, p_pin: pin },
      );
      if (error) return fail(origin, "not_activated", 503);
      if (verdict !== "ok") return fail(origin, String(verdict), 403);
      const { data: existing } = await supabase
        .from("band_webauthn_credentials")
        .select("credential_id, transports")
        .eq("person_id", personId).eq("owner_user_id", ownerId);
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
      const challengeId = await storeChallenge(
        personId, ownerId, "register", options.challenge, rpId, origin,
      );
      if (!challengeId) return fail(origin, "rate_limited", 429);
      return json(origin, { options, challengeId });
    }

    if (action === "register-verify") {
      const challenge = await takeChallenge(
        String(body.challengeId || ""), personId, ownerId, "register",
      );
      if (!challenge || challenge.rp_id !== rpId || challenge.origin !== origin) {
        return fail(origin, "challenge_expired", 403);
      }
      const verification = await verifyRegistrationResponse({
        response: body.response as never,
        expectedChallenge: challenge.challenge,
        expectedOrigin: origin,
        expectedRPID: rpId,
        requireUserVerification: true,
      });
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
          transports: cred.transports || [],
          device_label: label,
          rp_id: rpId,
          last_used_at: null,
        }, { onConflict: "person_id,credential_id" });
      if (error) return fail(origin, "store_failed", 500);
      return json(origin, { ok: true });
    }

    if (action === "auth-options") {
      const { data: creds } = await supabase
        .from("band_webauthn_credentials")
        .select("credential_id, transports")
        .eq("person_id", personId).eq("owner_user_id", ownerId)
        .eq("rp_id", rpId);
      if (!creds || !creds.length) return fail(origin, "no_credentials", 404);
      const options = await generateAuthenticationOptions({
        rpID: rpId,
        userVerification: "required",
        allowCredentials: creds.map((c) => ({
          id: c.credential_id,
          transports: c.transports || [],
        })),
      });
      const challengeId = await storeChallenge(
        personId, ownerId, "authenticate", options.challenge, rpId, origin,
      );
      if (!challengeId) return fail(origin, "rate_limited", 429);
      return json(origin, { options, challengeId });
    }

    if (action === "auth-verify") {
      if (!ctx.sessionId) return fail(origin, "session_required", 403);
      const challenge = await takeChallenge(
        String(body.challengeId || ""), personId, ownerId, "authenticate",
      );
      if (!challenge || challenge.rp_id !== rpId || challenge.origin !== origin) {
        return fail(origin, "challenge_expired", 403);
      }
      const response = body.response as { id?: string };
      const { data: cred } = await supabase
        .from("band_webauthn_credentials")
        .select("*")
        .eq("person_id", personId).eq("owner_user_id", ownerId)
        .eq("rp_id", rpId).eq("credential_id", String(response?.id || ""))
        .maybeSingle();
      if (!cred) return fail(origin, "unknown_credential", 403);
      const verification = await verifyAuthenticationResponse({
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
      if (!verification.verified) {
        return fail(origin, "verification_failed", 403);
      }
      await supabase.from("band_webauthn_credentials")
        .update({
          counter: verification.authenticationInfo.newCounter,
          last_used_at: new Date().toISOString(),
        }).eq("id", cred.id);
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
    return fail(origin, "verification_failed", 403);
  }
});
