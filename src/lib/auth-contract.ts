import { z } from "zod";

export type AppSession = { user: { id: string; email: string | null } };
export type AuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "USER_UPDATED" | "TOKEN_REFRESHED" | "INITIAL_SESSION";
export const signInSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200) }).strict();
export const SESSION_ABSOLUTE_SECONDS = 8 * 60 * 60;
export function sessionExpired(issuedAt: number, expiresAt: string, now: number) {
  return !Number.isFinite(issuedAt) || issuedAt > now || now >= issuedAt + SESSION_ABSOLUTE_SECONDS * 1000 || !Number.isFinite(Date.parse(expiresAt)) || now >= Date.parse(expiresAt);
}