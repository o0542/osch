import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";
import { signInSchema, type AppSession, SESSION_ABSOLUTE_SECONDS } from "./auth-contract";
import { ServiceError } from "./api-contract";
import { ipAllowed } from "./auth-policy";

export const getAuthSession = createServerFn({ method: "GET" }).handler(async (): Promise<AppSession | null> => {
  const { readServerAuth } = await import("./auth-session.server");
  try {
    const { userId, profile } = await readServerAuth();
    return { user: { id: userId, email: profile.email } };
  } catch (error) {
    if (error instanceof ServiceError && (error.code === "UNAUTHENTICATED" || error.code === "FORBIDDEN")) return null;
    throw error;
  }
});

export const signIn = createServerFn({ method: "POST" }).inputValidator((input: unknown) => signInSchema.parse(input)).handler(async ({ data }): Promise<AppSession> => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { createDatabaseClient } = await import("./database.server");
  const { openAuthSession, sessionHash, authSecurityPolicy } = await import("./auth-session.server");
  const policy = await authSecurityPolicy();
  const ip = getRequestIP() ?? "unknown";
  // HMAC prevents enumeration of account/IP hashes from stored counters.
  const secret = process.env['APP_SESSION_SECRET'];
  if (!secret) throw new ServiceError("UNAVAILABLE", "Authentication is temporarily unavailable.");
  const hmac = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  for (const [dimension, limit] of [[`account:${data.email.toLowerCase()}`, policy.max_login_attempts], [`network:${ip}`, 60]] as const) {
    const digest = await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(dimension));
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    const { data: allowed, error } = await supabaseAdmin.rpc("claim_app_auth_attempt_v1", { _key_hash: hash, _limit: limit, _window_minutes: policy.lockout_duration });
    if (error) throw new ServiceError("UNAVAILABLE", "Could not verify sign-in limits.");
    if (!allowed) throw new ServiceError("FORBIDDEN", "Too many sign-in attempts. Please try again later.");
  }
  if (!ipAllowed(policy.allowed_ips, ip)) throw new ServiceError("FORBIDDEN", "Sign-in is not permitted from this network.");
  const provider = createDatabaseClient(process.env['SUPABASE_URL'], process.env['SUPABASE_PUBLISHABLE_KEY']);
  const result = await provider.auth.signInWithPassword(data);
  const authenticated = result.data.session;
  if (result.error || !authenticated) throw new ServiceError("UNAUTHENTICATED", "Invalid login credentials");
  const userClient = createDatabaseClient(process.env['SUPABASE_URL'], process.env['SUPABASE_PUBLISHABLE_KEY'], authenticated.access_token);
  const { data: roles, error: roleError } = await userClient.from("user_roles").select("role").eq("user_id", authenticated.user.id).limit(20);
  if (roleError || !roles?.length) throw new ServiceError("FORBIDDEN", "Could not verify account permissions.");
  const session = await openAuthSession();
  // Rotate application identity on every login; revoke any prior cookie identity.
  if (session.data.sessionId) {
    const { error } = await supabaseAdmin.from("app_auth_sessions").update({ revoked_at: new Date().toISOString() }).eq("session_hash", await sessionHash(session.data.sessionId));
    if (error) throw new ServiceError("UNAVAILABLE", "Could not rotate your session.");
  }
  await session.clear();
  const sessionId = crypto.randomUUID();
  const issuedAt = Date.now();
  const expiry = new Date(issuedAt + Math.min(policy.session_timeout * 60, SESSION_ABSOLUTE_SECONDS) * 1000).toISOString();
  const { data: registered, error } = await supabaseAdmin.rpc("register_app_auth_session", { _hash: await sessionHash(sessionId), _user_id: authenticated.user.id, _expires_at: expiry, _max_sessions: policy.max_concurrent_sessions });
  if (error) throw new ServiceError("UNAVAILABLE", "Could not create your session.");
  if (!registered) throw new ServiceError("FORBIDDEN", "Account inactive or session limit reached. Sign out another session or contact an administrator.");
  await session.update({ sessionId, userId: authenticated.user.id, accessToken: authenticated.access_token, refreshToken: authenticated.refresh_token, issuedAt, tokenExpiresAt: authenticated.expires_at ?? 0 });
  return { user: { id: authenticated.user.id, email: authenticated.user.email ?? null } };
});

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { openAuthSession, sessionHash } = await import("./auth-session.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const session = await openAuthSession();
  if (session.data.sessionId) {
    const { error } = await supabaseAdmin.from("app_auth_sessions").update({ revoked_at: new Date().toISOString() }).eq("session_hash", await sessionHash(session.data.sessionId));
    if (error) throw new ServiceError("UNAVAILABLE", "Could not securely sign out. Please try again.");
  }
  await session.clear();
  return { ok: true };
});