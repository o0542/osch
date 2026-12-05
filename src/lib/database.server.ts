import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ServiceError } from "./api-contract";
import { fetchDatabase } from "./database-transport";
import { logService } from "./service-logging.server";
import { getResponseHeader } from "@tanstack/react-start/server";

/** Single SDK construction/transport adapter; user bearer preserves existing RLS. */
export function createDatabaseClient(url: string | undefined, key: string | undefined, token?: string) {
  if (!url || !key) throw new ServiceError("UNAVAILABLE", "The service is temporarily unavailable.");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        const requestId = String(getResponseHeader("X-Request-ID") ?? crypto.randomUUID());
        return fetchDatabase(input, { ...init, headers }, {
          fetch,
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          onRetry: (attempt, status) => logService({ event: "database.retry", requestId, attempt, ...(status !== undefined ? { status } : {}) }),
        });
      },
    },
  });
}