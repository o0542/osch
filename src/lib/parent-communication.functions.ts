import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasStaffRole } from "@/lib/admin.server";
import { loadOpsRules } from "@/lib/operations-rules.server";
import { opsList } from "@/lib/operations-rules";
import { PEOPLE_FEATURE_KEY, guardianRelationships, parsePeopleRules, peopleFlag, peopleNum } from "@/lib/people-rules";
import { readSchoolSettings } from "@/lib/school.server";
import { contactGaps, parentFacingAudiences } from "@/lib/parent-communication";

const PAGE_SIZE = 25;
const FEED_SIZE = 20;

const hubInput = z.object({
  search: z.string().trim().max(80).default(""),
  className: z.string().trim().max(80).default(""),
  page: z.number().int().min(1).max(10_000).default(1),
});

/**
 * Parent Communication hub: guardian contacts from Students (admissions),
 * parent announcements from Messaging and circulars from Publicity, checked
 * against the guardian rules in People Configuration. Owns no records itself.
 */
export const getParentCommunicationHub = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => hubInput.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const staff = await hasStaffRole(supabase, userId);
    const settings = await readSchoolSettings(supabase);
    const people = parsePeopleRules(settings?.features?.[PEOPLE_FEATURE_KEY]);
    const ops = await loadOpsRules(supabase);
    const relationships = guardianRelationships(people);
    const primaryRequired = peopleFlag(people, "guardian", "primary-required");
    const audiences = parentFacingAudiences(opsList(ops, "audiences"), staff);
    const now = new Date().toISOString();

    let contactsQuery = supabase
      .from("admissions")
      .select(
        "id, student_name, admission_number, class_admitted, parent_name, parent_email, parent_phone, relationship, emergency_name, emergency_phone, emergency_relationship",
        { count: "exact" },
      )
      .order("student_name")
      .range((data.page - 1) * PAGE_SIZE, data.page * PAGE_SIZE - 1);
    // Guardians only ever see their own children.
    if (!staff) contactsQuery = contactsQuery.eq("parent_profile_id", userId);
    if (data.className) contactsQuery = contactsQuery.eq("class_admitted", data.className);
    if (data.search) {
      const term = data.search.replace(/[%,()]/g, " ");
      contactsQuery = contactsQuery.or(`student_name.ilike.%${term}%,parent_name.ilike.%${term}%`);
    }

    let circularsQuery = supabase
      .from("publicity_circulars")
      .select("id, title, summary, reference_number, issue_date, issuing_department, document_url, document_name, visibility")
      .eq("status", "published")
      .order("issue_date", { ascending: false })
      .limit(FEED_SIZE);
    if (!staff) circularsQuery = circularsQuery.eq("visibility", "public");

    const [contactsRes, announcementsRes, circularsRes] = await Promise.all([
      contactsQuery,
      audiences.length
        ? supabase
            .from("messaging_announcements")
            .select("id, title, summary, audience, priority, channels, is_pinned, publish_at, expire_at")
            .eq("status", "published")
            .in("audience", audiences)
            .lte("publish_at", now)
            .or(`expire_at.is.null,expire_at.gt.${now}`)
            .order("is_pinned", { ascending: false })
            .order("publish_at", { ascending: false })
            .limit(FEED_SIZE)
        : Promise.resolve({ data: [], error: null }),
      circularsQuery,
    ]);
    if (contactsRes.error) throw new Error("Could not load guardian contacts.");
    if (announcementsRes.error) throw new Error("Could not load announcements.");
    if (circularsRes.error) throw new Error("Could not load circulars.");

    return {
      canManage: staff,
      rules: {
        relationships,
        maxGuardians: peopleNum(people, "guardian", "max-guardians"),
        primaryRequired,
      },
      audiences,
      contacts: (contactsRes.data ?? []).map((c: any) => ({
        id: c.id as string,
        studentName: c.student_name as string,
        admissionNumber: (c.admission_number ?? "") as string,
        className: (c.class_admitted ?? "") as string,
        guardianName: (c.parent_name ?? "") as string,
        guardianEmail: (c.parent_email ?? "") as string,
        guardianPhone: (c.parent_phone ?? "") as string,
        relationship: (c.relationship ?? "") as string,
        emergencyName: (c.emergency_name ?? "") as string,
        emergencyPhone: (c.emergency_phone ?? "") as string,
        emergencyRelationship: (c.emergency_relationship ?? "") as string,
        gaps: contactGaps(
          {
            guardianName: c.parent_name,
            guardianEmail: c.parent_email,
            guardianPhone: c.parent_phone,
            relationship: c.relationship,
          },
          { relationships, primaryRequired },
        ),
      })),
      totalContacts: contactsRes.count ?? 0,
      page: data.page,
      pageSize: PAGE_SIZE,
      announcements: (announcementsRes.data ?? []).map((a: any) => ({
        id: a.id as string,
        title: a.title as string,
        summary: (a.summary ?? "") as string,
        audience: a.audience as string,
        priority: a.priority as string,
        channels: (a.channels ?? []) as string[],
        pinned: !!a.is_pinned,
        publishAt: a.publish_at as string,
      })),
      circulars: (circularsRes.data ?? []).map((c: any) => ({
        id: c.id as string,
        title: c.title as string,
        summary: (c.summary ?? "") as string,
        reference: (c.reference_number ?? "") as string,
        issueDate: (c.issue_date ?? "") as string,
        department: (c.issuing_department ?? "") as string,
        documentUrl: (c.document_url ?? "") as string,
        documentName: (c.document_name ?? "") as string,
      })),
    };
  });
