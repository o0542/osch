import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Browser code must reach data only through server functions; the browser
// Supabase client is limited to sign-in/session calls (supabase.auth.*).
const CLIENT_DIRS = ["src/components", "src/routes", "src/hooks"];
const DIRECT_DB = /supabase\s*\.\s*(from|rpc|storage|channel|schema)\s*\(/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.server\.ts$/.test(name) ? [p] : [];
  });
}

describe("frontend → backend → database flow", () => {
  it("no browser code queries the database directly", () => {
    const offenders = CLIENT_DIRS.flatMap(files).filter((f) => DIRECT_DB.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
