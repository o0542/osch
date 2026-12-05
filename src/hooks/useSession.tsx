import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AppSession as Session } from "@/lib/auth-contract";
import { authService } from "@/lib/auth-service";
import type { AccessLevel, Role } from "@/lib/access";
import { useServerFn } from "@tanstack/react-start";
import { getMyPortalProfile } from "@/lib/role-governance.functions";

export interface PortalProfile {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  access_level: AccessLevel;
  status: string;
  force_password_change: boolean;
  avatar_url?: string | null;
}

interface SessionState {
  session: Session | null;
  profile: PortalProfile | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionState>({
  session: null,
  profile: null,
  loading: true,
  error: null,
  refresh: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const fetchProfile = useServerFn(getMyPortalProfile);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<PortalProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);

  const loadProfile = async (userId: string | undefined) => {
    const current = ++generation.current;
    setError(null);
    if (!userId) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchProfile();
      if (current !== generation.current) return;
      setProfile((data as PortalProfile | null) ?? null);
      if (!data) setError("Your account setup is incomplete. Contact an administrator.");
    } catch {
      if (current !== generation.current) return;
      setProfile(null);
      setError("Could not load your account. Please try again.");
    } finally {
      if (current === generation.current) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const { data: sub } = authService.onAuthStateChange((event, next) => {
      if (!active) return;
      setSession(next);
      if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
      // Invalidate old reads immediately, including those finishing after sign-out.
      generation.current++;
      setProfile(null);
      setLoading(!!next);
      // Defer profile reads so identity transitions finish before new requests.
      setTimeout(() => {
        if (!active) return;
        void loadProfile(next?.user.id);
      }, 0);
    });

    const initialGeneration = generation.current;
    void authService.getSession().then(async ({ data }) => {
      if (!active || initialGeneration !== generation.current) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
    }).catch(() => {
      if (!active || initialGeneration !== generation.current) return;
      setError("Could not verify your session. Please try again.");
      setLoading(false);
    });

    return () => {
      active = false;
      generation.current++;
      sub.subscription.unsubscribe();
    };
  }, []);

  const refresh = async () => {
    const { data } = await authService.getSession();
    setSession(data.session);
    await loadProfile(data.session?.user.id);
  };

  return (
    <SessionContext.Provider value={{ session, profile, loading, error, refresh }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
