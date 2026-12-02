/* ------------------------------------------------------------------ *
 * Parent Communication rules (pure). The hub owns no data: it reads
 * guardians from Students, announcements from Messaging and circulars
 * from Publicity, and checks them against People/Operations settings.
 * ------------------------------------------------------------------ */

/**
 * Audiences (from Operations Configuration) a parent-facing feed shows.
 * Staff see every configured audience; guardians see only those addressed
 * to parents/guardians or to everyone — never staff- or student-only ones.
 */
export function parentFacingAudiences(configured: string[], staff: boolean) {
  if (staff) return configured;
  return configured.filter((a) => /parent|guardian|everyone|all\b/i.test(a));
}

/** What is missing or off-configuration on a guardian contact. */
export function contactGaps(
  contact: {
    guardianName?: string | null;
    guardianEmail?: string | null;
    guardianPhone?: string | null;
    relationship?: string | null;
  },
  rules: { relationships: string[]; primaryRequired: boolean },
): string[] {
  const gaps: string[] = [];
  const has = (v?: string | null) => !!v && v.trim().length > 0;
  if (rules.primaryRequired && !has(contact.guardianName)) gaps.push("No primary contact");
  if (rules.primaryRequired && !has(contact.guardianPhone) && !has(contact.guardianEmail)) {
    gaps.push("No phone or email");
  }
  if (
    has(contact.relationship) &&
    !rules.relationships.some((r) => r.toLowerCase() === contact.relationship!.trim().toLowerCase())
  ) {
    gaps.push("Relationship not in People Configuration");
  }
  return gaps;
}
