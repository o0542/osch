import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { readBranding, type Branding } from "./branding.server";

export const DEFAULT_SCHOOL_NAME = "School Management Portal";
export type PublicBranding = Branding;

/** Public: only name, tagline and logo — nothing else from the school record. */
export const getPublicBranding = createServerFn({ method: "GET" }).handler(async (): Promise<PublicBranding> => {
  const { createDatabaseClient } = await import("./database.server");
  const client = createDatabaseClient(process.env["SUPABASE_URL"], process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]);
  return readBranding(client);
});

export const brandingQueryOptions = queryOptions({
  queryKey: ["branding"],
  queryFn: () => getPublicBranding(),
  staleTime: 5 * 60_000,
});

/** Builds a page title from the router context's branding. */
export function brandTitle(page: string, ctx: { branding?: PublicBranding | undefined } | undefined) {
  return `${page} — ${ctx?.branding?.name || DEFAULT_SCHOOL_NAME}`;
}
