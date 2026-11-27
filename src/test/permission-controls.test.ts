import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { moduleControlAllowed, type PermissionProjection } from "@/lib/permission-controls";
import type { AccessOperation } from "@/lib/role-governance";

const tier = (actions: AccessOperation[]): PermissionProjection => [{ moduleId: "library", actions }];
const allowed = (p: PermissionProjection, op?: AccessOperation) => moduleControlAllowed(p, "library", op);

describe("module control tiers", () => {
  it("View only disables Add, Edit, Delete, Export and Import", () => {
    const p = tier(["read"]);
    expect(allowed(p)).toBe(true);
    for (const op of ["create", "update", "delete", "export", "import"] as const) expect(allowed(p, op)).toBe(false);
  });
  it("View, Add, Edit disables Delete, Export and Import", () => {
    const p = tier(["read", "create", "update"]);
    expect(allowed(p, "create")).toBe(true);
    expect(allowed(p, "update")).toBe(true);
    for (const op of ["delete", "export", "import"] as const) expect(allowed(p, op)).toBe(false);
  });
  it("View, Add, Edit, Delete disables Export and Import", () => {
    const p = tier(["read", "create", "update", "delete"]);
    expect(allowed(p, "delete")).toBe(true);
    expect(allowed(p, "export")).toBe(false);
    expect(allowed(p, "import")).toBe(false);
  });
  it("disables every control, neutral ones included, without View", () => {
    expect(allowed(tier(["create"]))).toBe(false);
    expect(allowed(tier(["create"]), "create")).toBe(false);
  });
});

/** Every add/edit/delete/export/import button in a module must declare its operation. */
describe("module buttons declare their operation", () => {
  const files: string[] = [];
  const walk = (dir: string) => readdirSync(dir).forEach((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".tsx")) files.push(p);
  });
  walk(resolve(__dirname, "../components/modules"));
  walk(resolve(__dirname, "../components/portal"));
  const ICONS = /<(Trash2|Ban|Download|Printer|Pencil|Edit|Edit2|Plus|PlusCircle|UserPlus|FolderPlus)\b/;
  it("tags operation icons with a permission", () => {
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/<Button\b([^>]*)>([\s\S]*?)<\/Button>/g)) {
        const [, attrs = "", body = ""] = m;
        if (ICONS.test(body.split("<Button")[0] ?? "") && !/permission=/.test(attrs) && !/asChild/.test(attrs) && !/(editing|editingId|form\.id|isEditingBook) \?/.test(body))
          missing.push(`${f}:${src.slice(0, m.index).split("\n").length}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
