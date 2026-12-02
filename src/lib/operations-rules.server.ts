import { OPS_FEATURE_KEY, opsValue, parseOpsRules, type OpsRules, type OpsSection } from "@/lib/operations-rules";
import { readSchoolSettings } from "@/lib/school.server";

/** The signed-in school's operations rules (defaults when none saved) — the one server reader. */
export async function loadOpsRules(supabase: any): Promise<OpsRules> {
  const data = await readSchoolSettings(supabase);
  return parseOpsRules(data?.features?.[OPS_FEATURE_KEY]);
}

/**
 * Expiry for a published item: the chosen date, else publish date plus the
 * configured number of days; null when the rule is deleted (never expires).
 */
export function expiryFromRule(
  rules: OpsRules,
  section: OpsSection,
  key: string,
  publishAt: string,
  chosen: string | null | undefined,
): string | null {
  if (chosen) return chosen;
  const days = opsValue(rules, section, key);
  const start = new Date(publishAt);
  if (typeof days !== "number" || Number.isNaN(start.getTime())) return null;
  return new Date(start.getTime() + days * 86_400_000).toISOString();
}
