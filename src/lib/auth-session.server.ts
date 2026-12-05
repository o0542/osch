import { getRequestIP, getRequestUrl, useSession } from "@tanstack/react-start/server";
import { createDatabaseClient } from "./database.server";
import { ServiceError } from "./api-contract";
import { SESSION_ABSOLUTE_SECONDS, sessionExpired } from "./auth-contract";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ipAllowed } from "./auth-policy";

type PrivateSession = { sessionId: string; userId: string; accessToken: string; refreshToken: string; issuedAt: number; tokenExpiresAt: number };
export function openAuthSession() {
  const password = process.env['APP_SESSION_SECRET'];
  if (!password || password.length < 64) throw new ServiceError("UNAVAILABLE", "The authentication service is temporarily unavailable.");
  const local = ["localhost", "127.0.0.1"].includes(getRequestUrl().hostname);
  return useSession<PrivateSession>({ password, name: "school-session", maxAge: SESSION_ABSOLUTE_SECONDS, sessionHeader: false, cookie: { httpOnly: true, secure: !local, sameSite: "lax", path: "/" } });
}
export async function sessionHash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function authSecurityPolicy() {
  const { data, error } = await supabaseAdmin.from("security_settings").select("allowed_ips,max_login_attempts,lockout_duration,session_timeout,max_concurrent_sessions").limit(1).maybeSingle();
  if (error) throw new ServiceError("UNAVAILABLE", "Could not verify security settings.");
  return data ?? { allowed_ips: "", max_login_attempts: 5, lockout_duration: 15, session_timeout: 30, max_concurrent_sessions: 3 };
}

/** Authoritative cookie + durable revocation + provider verification; no browser tokens. */
export async function readServerAuth() {
  const session = await openAuthSession();
  const { sessionId, userId, accessToken, refreshToken, issuedAt, tokenExpiresAt } = session.data;
  if (!sessionId || !userId || !accessToken || !refreshToken || issuedAt === undefined || tokenExpiresAt === undefined) throw new ServiceError("UNAUTHENTICATED", "Unauthorized: Sign in to continue.");
  const hash = await sessionHash(sessionId);
  const { data: record, error } = await supabaseAdmin.from("app_auth_sessions").select("user_id,expires_at,revoked_at").eq("session_hash", hash).maybeSingle();
  if (error) throw new ServiceError("UNAVAILABLE", "Could not verify your session.");
  if (!record || record.user_id !== userId || record.revoked_at || sessionExpired(issuedAt, record.expires_at, Date.now())) {
    await session.clear();
    throw new ServiceError("UNAUTHENTICATED", "Unauthorized: Your session has expired. Sign in again.");
  }
  const policy = await authSecurityPolicy();
  if (!ipAllowed(policy.allowed_ips, getRequestIP())) throw new ServiceError("FORBIDDEN", "Access is not permitted from this network.");
  let token = accessToken;
  if (tokenExpiresAt * 1000 <= Date.now() + 30_000) {
    const provider = createDatabaseClient(process.env['SUPABASE_URL'], process.env['SUPABASE_PUBLISHABLE_KEY']);
    const refreshed = await provider.auth.refreshSession({ refresh_token: refreshToken });
    const next = refreshed.data.session;
    if (refreshed.error || !next || next.user.id !== userId) {
      await session.clear();
      throw new ServiceError("UNAUTHENTICATED", "Unauthorized: Sign in again.");
    }
    token = next.access_token;
    await session.update({ accessToken: token, refreshToken: next.refresh_token, tokenExpiresAt: next.expires_at ?? 0 });
  }
  const supabase = createDatabaseClient(process.env['SUPABASE_URL'], process.env['SUPABASE_PUBLISHABLE_KEY'], token);
  const { data, error: claimsError } = await supabase.auth.getClaims(token);
  if (claimsError || data?.claims.sub !== userId) throw new ServiceError("UNAUTHENTICATED", "Unauthorized: Sign in again.");
  const { data: profile, error: profileError } = await supabase.from("profiles").select("id,email,status,force_password_change").eq("id", userId).maybeSingle();
  if (profileError) throw new ServiceError("UNAVAILABLE", "Could not verify account access.");
  if (!profile || profile.status !== "active") throw new ServiceError("FORBIDDEN", "This account is not active. Contact an administrator.");
  const nextExpiry = new Date(Math.min(issuedAt + SESSION_ABSOLUTE_SECONDS * 1000, Date.now() + policy.session_timeout * 60_000)).toISOString();
  const { data: touched, error: touchError } = await supabaseAdmin.from("app_auth_sessions").update({ expires_at: nextExpiry }).eq("session_hash", hash).is("revoked_at", null).gt("expires_at", new Date().toISOString()).select("session_hash").maybeSingle();
  if (touchError) throw new ServiceError("UNAVAILABLE", "Could not verify your session.");
  if (!touched) throw new ServiceError("UNAUTHENTICATED", "Unauthorized: Sign in again.");
  return { supabase, userId, claims: data.claims, profile };
}