import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Browser code reaches authentication and records only through app services.
const CLIENT_DIRS = ["src/components", "src/routes", "src/hooks"];
const DIRECT_DB = /supabase\s*\.\s*(from|rpc|storage|channel|schema)\s*\(/;

function files(dir: string, includeServer = false): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p, includeServer);
    return /\.(ts|tsx)$/.test(name) && (includeServer || !/\.server\.ts$/.test(name)) ? [p] : [];
  });
}

describe("frontend → backend → database flow", () => {
  it("no browser code queries the database directly", () => {
    const offenders = CLIENT_DIRS.flatMap(files).filter((f) => DIRECT_DB.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
  it("browser surfaces have no direct provider SDK or client imports", () => {
    const offenders = CLIENT_DIRS.flatMap(files).filter((f) => /from\s+["'](?:@supabase\/|@\/integrations\/supabase\/client["'])/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
  it("server database clients are constructed only in the shared adapter", () => {
    const allowed = new Set(["src/lib/database.server.ts", "src/integrations/supabase/client.ts", "src/integrations/supabase/types.ts"]);
    const paths = [...files("src/lib", true), ...files("src/integrations", true)];
    const offenders = paths.filter((f) => !allowed.has(f) && /\bcreateClient(?:<[^>]+>)?\s*\(/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
