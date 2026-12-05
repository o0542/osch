import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSession as Session } from "@/lib/auth-contract";
import { SessionProvider, useSession } from "@/hooks/useSession";

const auth = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: Session | null) => void),
  locked: false,
  profile: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => auth.profile }));
vi.mock("@/lib/role-governance.functions", () => ({ getMyPortalProfile: vi.fn() }));
vi.mock("@/lib/auth-service", () => ({ authService: {
  getSession: vi.fn(async () => ({ data: { session: null } })),
  onAuthStateChange: (listener: typeof auth.listener) => {
    auth.listener = listener;
    return { data: { sub: undefined, subscription: { unsubscribe: vi.fn() } } };
  },
} }));

const session: Session = { user: { id: "manager", email: null } };
const profile = { id: "manager", role: "school_manager", status: "active", access_level: "administrator" };
let current: ReturnType<typeof useSession>;
function Probe() { current = useSession(); return null; }
const mount = () => render(<SessionProvider><Probe /></SessionProvider>);
function notify(event: string, value: Session | null) {
  act(() => {
    auth.locked = true;
    auth.listener?.(event, value);
    auth.locked = false;
  });
}
beforeEach(() => { auth.profile.mockReset(); auth.listener = null; auth.locked = false; });
afterEach(cleanup);

describe("Session identity recovery", () => {
  it("loads the school manager profile only after the auth lock releases", async () => {
    auth.profile.mockImplementation(async () => {
      if (auth.locked) throw new Error("Auth lock held");
      return profile;
    });
    mount();
    await waitFor(() => expect(current.loading).toBe(false));
    notify("SIGNED_IN", session);
    expect(auth.profile).not.toHaveBeenCalled();
    await waitFor(() => expect(current.profile?.role).toBe("school_manager"));
    expect(current.error).toBeNull();
  });

  it("does not restore a profile when an old read finishes after logout", async () => {
    let finish: ((value: typeof profile) => void) | undefined;
    auth.profile.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    mount();
    await waitFor(() => expect(current.loading).toBe(false));
    notify("SIGNED_IN", session);
    await waitFor(() => expect(auth.profile).toHaveBeenCalledTimes(1));
    notify("SIGNED_OUT", null);
    await act(async () => { finish?.(profile); });
    expect(current.profile).toBeNull();
    expect(current.session).toBeNull();
  });

  it("exposes a failed account read and recovers on retry", async () => {
    auth.profile.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValue(profile);
    mount();
    await waitFor(() => expect(current.loading).toBe(false));
    notify("SIGNED_IN", session);
    await waitFor(() => expect(current.error).not.toBeNull());
    expect(current.loading).toBe(false);
    notify("USER_UPDATED", session);
    await waitFor(() => expect(current.profile?.id).toBe("manager"));
    expect(current.error).toBeNull();
  });

  it("does not reload profiles just because a token refreshed", async () => {
    mount();
    await waitFor(() => expect(current.loading).toBe(false));
    notify("TOKEN_REFRESHED", session);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(auth.profile).not.toHaveBeenCalled();
  });
});