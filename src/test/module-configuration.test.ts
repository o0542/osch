import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  assessmentTypeFor,
  defaultOutOf,
  defaultPassMark,
  defaultRules,
  timetableShape,
} from "@/lib/academic-rules";
import { assertInOpsList, defaultOpsRules, opsFlag, opsNumber } from "@/lib/operations-rules";
import { defaultPeopleRules } from "@/lib/people-rules";
import { evaluateStudentLifecycle } from "@/lib/students";
import { generatePrincipalRemark } from "@/lib/results";
import { paymentBlockReason, resolvePaymentMethod } from "@/lib/fee-payments.server";
import { resolveApplicableFees } from "@/lib/fees-invoicing";
import { contactGaps, parentFacingAudiences } from "@/lib/parent-communication";
import { formatGenderAggregation } from "@/lib/performance-tracker";

const without = <T extends { key: string }>(rules: T[], key: string) => rules.filter((r) => r.key !== key);

describe("modules follow Academic Configuration", () => {
  it("pass mark and score defaults come from the rules", () => {
    const r = defaultRules();
    r.assessment = r.assessment.map((x) => (x.key === "pass-mark" ? { ...x, value: 40 } : x));
    expect(defaultPassMark(r, 50)).toBe(20);
    expect(defaultOutOf(r)).toBe(100);
    r.assessment = without(r.assessment, "pass-mark");
    expect(defaultPassMark(r, 50)).toBe(0);
  });
  it("exam and quiz scores record only under an active configured type", () => {
    const r = defaultRules();
    expect(assessmentTypeFor(r, "quiz")).toBe("Quiz");
    r.assessmentTypes = r.assessmentTypes.map((t) => (t.name === "Quiz" ? { ...t, active: false } : t));
    expect(assessmentTypeFor(r, "quiz")).toBe("Homework");
    r.assessmentTypes = r.assessmentTypes.map((t) => ({ ...t, active: false }));
    expect(assessmentTypeFor(r, "exam")).toBeNull();
  });
  it("the timetable starts at the configured time", () => {
    const r = defaultRules();
    r.timetable = r.timetable.map((x) => (x.key === "day-start" ? { ...x, value: "09:15" } : x));
    expect(timetableShape(r).dayStart).toBe("09:15");
  });
  it("result remarks follow the configured grade bands and pass mark", () => {
    const r = defaultRules();
    r.gradeBands = [
      { min: 75, grade: "A", level: "Top" },
      { min: 0, grade: "B", level: "Rest" },
    ];
    expect(generatePrincipalRemark(76, r)).toContain("outstanding");
    expect(generatePrincipalRemark(30, r)).toContain("Below expectations");
  });
  it("gender proficiency uses the configured pass mark", () => {
    const students = [1, 2, 3].map((n) => ({ admissionId: `s${n}`, gender: "Female" })) as any;
    const risks = [45, 55, 65].map((s, i) => ({ admissionId: `s${i + 1}`, overallScore: s, attendanceRate: 90, riskSeverity: "none" })) as any;
    expect(formatGenderAggregation("Female", students, risks, [], 3, 60).proficiencyRate).toBe(33);
    expect(formatGenderAggregation("Female", students, risks, [], 3, null).proficiencyRate).toBeNull();
  });
});

describe("modules follow Operations and People Configuration", () => {
  it("rejects audiences and channels that are not configured", () => {
    const r = defaultOpsRules();
    expect(() => assertInOpsList(r, "audiences", ["parents"], "audience")).not.toThrow();
    expect(() => assertInOpsList(r, "messagingChannels", ["Fax"], "channel")).toThrow(/not a configured channel/);
  });
  it("a zero rule is kept and a deleted switch is off", () => {
    const r = defaultOpsRules();
    r.library = r.library.map((x) => (x.key === "fine-per-day" ? { ...x, value: 0 } : x));
    expect(opsNumber(r, "library", "fine-per-day")).toBe(0);
    r.messaging = without(r.messaging, "direct-messages");
    expect(opsFlag(r, "messaging", "direct-messages")).toBe(false);
  });
  it("deleted student lifecycle rules are not applied", () => {
    const r = defaultPeopleRules();
    expect(evaluateStudentLifecycle(40, 100, false, r).withdrawalEligible).toBe(false);
    r.studentLifecycle = [];
    const open = evaluateStudentLifecycle(40, 100, false, r);
    expect(open.promotionEligible && open.transferEligible && open.withdrawalEligible).toBe(true);
  });
  it("the parent hub hides staff-only audiences from guardians and flags contact gaps", () => {
    const audiences = ["Everyone", "Staff", "Parents", "Students"];
    expect(parentFacingAudiences(audiences, false)).toEqual(["Everyone", "Parents"]);
    expect(parentFacingAudiences(audiences, true)).toEqual(audiences);
    const rules = { relationships: ["Mother", "Father"], primaryRequired: true };
    expect(contactGaps({ guardianName: "Ama", guardianPhone: "024", relationship: "mother" }, rules)).toEqual([]);
    expect(contactGaps({ guardianName: "", relationship: "Neighbour" }, rules)).toHaveLength(3);
    expect(contactGaps({ guardianName: "" }, { ...rules, primaryRequired: false })).toEqual([]);
  });
});

describe("Fees & Invoicing and Invoices share one payment rule set", () => {
  const methods = [{ code: "momo", name: "Mobile Money" }];
  it("accepts only payment methods active in Financial Configuration", () => {
    expect(resolvePaymentMethod(methods, "MOMO").code).toBe("momo");
    expect(() => resolvePaymentMethod(methods, "cash")).toThrow(/not an active payment method/);
  });
  it("blocks voided invoices and overpayments on both paths", () => {
    expect(paymentBlockReason({ status: "void", amount_due: 100, amount_paid: 0 }, 10)).toMatch(/voided/);
    expect(paymentBlockReason({ status: "pending", amount_due: 100, amount_paid: 80 }, 30)).toMatch(/exceeds/);
    expect(paymentBlockReason({ status: "pending", amount_due: 100, amount_paid: 80 }, 20)).toBeNull();
  });
  it("a period-only fee with no period chosen is not billed", () => {
    const fee = { id: "1", name: "Trip", fee_category: "other", amount: 50, class_name: "", scope: "period", period: "", levels: "" } as any;
    expect(resolveApplicableFees([fee], "Class 1", "", "Term 1").totalDue).toBe(0);
  });
});

describe("no fixed values in the audited modules", () => {
  const files = [
    "PublicityManagement", "LibraryManagement", "MessagingManagement", "LessonsManagement", "AssignmentManagement",
    "ExamsQuizzes", "ResultsManagement", "TimetableManagement", "PerformanceTrackerManagement", "StudentsManagement",
    "StaffManagement", "ParentCommunication", "FeesInvoicingManagement", "InvoicesManagement",
  ];
  const banned = [
    /GHS|₵|cedis/, /["'`>]Term [123]["'`<]/, /(First|Second|Third) Term/, /["'>]20\d\d\/20\d\d["'<]/,
    /value="(Primary|JHS|SHS)( \d)?"/, /value="(Male|Female)"/, /value="(cash|bank-transfer|mobile-money|cheque|card)"/,
    /window\.print\(/,
  ];
  it.each(files)("%s reads terms, years, classes, genders, currency and payment methods from configuration", (name) => {
    const src = readFileSync(`src/components/modules/${name}.tsx`, "utf8");
    for (const pattern of banned) expect(src, `${name} matches ${pattern}`).not.toMatch(pattern);
  });
});
