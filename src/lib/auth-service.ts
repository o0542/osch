import { getAuthSession, signIn, signOut } from "./auth.functions";
import type { AppSession, AuthEvent } from "./auth-contract";

type Listener = (event: AuthEvent, session: AppSession | null) => void;
const listeners = new Set<Listener>();
function notify(event: AuthEvent, session: AppSession | null) {
  for (const listener of listeners) listener(event, session);
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("school-auth");
    channel.postMessage(event);
    channel.close();
  }
}

/** Browser API owns no credentials or provider SDK; all auth is same-origin RPC. */
export const authService = {
  getSession: async () => ({ data: { session: await getAuthSession() } }),
  getUser: async () => {
    const session = await getAuthSession();
    return { data: { user: session?.user ?? null }, error: null };
  },
  signInWithPassword: async (input: { email: string; password: string }) => {
    try {
      const session = await signIn({ data: input });
      notify("SIGNED_IN", session);
      return { data: { user: session.user }, error: null };
    } catch (error) {
      return { data: { user: null }, error: { message: error instanceof Error ? error.message : "Could not sign in." } };
    }
  },
  signOut: async () => {
    await signOut();
    notify("SIGNED_OUT", null);
  },
  onAuthStateChange: (listener: Listener) => {
    listeners.add(listener);
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("school-auth") : null;
    if (channel) channel.onmessage = () => { void getAuthSession().then((session) => listener(session ? "SIGNED_IN" : "SIGNED_OUT", session)).catch(() => listener("SIGNED_OUT", null)); };
    return { data: { subscription: { unsubscribe: () => { listeners.delete(listener); channel?.close(); } } } };
  },
};