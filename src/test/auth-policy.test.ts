import { describe, expect, it } from "vitest";
import { ipAllowed, passwordRotationAllows } from "@/lib/auth-policy";
import { sessionExpired, signInSchema } from "@/lib/auth-contract";

describe("private authentication policies", () => {
  it("validates credentials on the server without rejecting existing password formats", () => {
    expect(signInSchema.safeParse({ email: "manager@example.com", password: "existing-password" }).success).toBe(true);
    expect(signInSchema.safeParse({ email: "not-an-email", password: "existing-password" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "manager@example.com", password: "", userId: "victim" }).success).toBe(false);
  });
  it("enforces exact addresses and CIDR ranges and fails closed when identity is unknown", () => {
    expect(ipAllowed("192.0.2.0/24\n2001:db8::/32", "192.0.2.20")).toBe(true);
    expect(ipAllowed("192.0.2.0/24", "192.0.3.20")).toBe(false);
    expect(ipAllowed("2001:db8::/32", "2001:db8::1")).toBe(true);
    expect(ipAllowed("192.0.2.20", undefined)).toBe(false);
    expect(ipAllowed("invalid-rule", "192.0.2.20")).toBe(false);
    expect(ipAllowed("", undefined)).toBe(true);
  });
  it("requires first-password rotation before module writes while permitting recovery", () => {
    expect(passwordRotationAllows(true, "admin:changeOwnPassword")).toBe(true);
    expect(passwordRotationAllows(true, "role-governance:getMyPortalProfile")).toBe(true);
    expect(passwordRotationAllows(true, "finance:addIncome")).toBe(false);
    expect(passwordRotationAllows(true, null)).toBe(false);
    expect(passwordRotationAllows(false, "finance:addIncome")).toBe(true);
  });
  it("enforces both configured expiry and the eight-hour absolute cap", () => {
    const issued = Date.parse("2026-12-04T08:00:00Z");
    expect(sessionExpired(issued, "2026-12-04T08:30:00Z", issued + 29 * 60_000)).toBe(false);
    expect(sessionExpired(issued, "2026-12-04T08:30:00Z", issued + 30 * 60_000)).toBe(true);
    expect(sessionExpired(issued, "2026-12-05T08:30:00Z", issued + 8 * 60 * 60_000)).toBe(true);
    expect(sessionExpired(issued, "invalid", issued)).toBe(true);
  });
});