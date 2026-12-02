/* ------------------------------------------------------------------ *
 * One payment path for student fee records. Fees & Invoicing and
 * Invoices both record payments on student_fees, so they share these
 * rules: calendar lock, void/overpayment checks, payment methods and
 * income categories from Financial Configuration.
 * ------------------------------------------------------------------ */
import { logAudit } from "@/lib/admin.server";
import { assertPeriodOpen } from "@/lib/academic-calendar.server";
import { periodOfLabel } from "@/lib/academic-calendar";
import { calculatePaymentStatus } from "@/lib/fees-invoicing";
import { DEFAULT_LISTS } from "@/lib/finance-config";
import { resolveProvisionedSchool } from "@/lib/school.server";

/** Active codes of a Financial Configuration list; the shipped defaults until the school has its own. */
export async function activeFinanceCodes(supabase: any, listKey: string): Promise<{ code: string; name: string }[]> {
  const school = await resolveProvisionedSchool(supabase);
  if (school) {
    const { data, error } = await supabase
      .from("finance_reference_items")
      .select("code, name, active")
      .eq("school_id", school.id)
      .eq("list_key", listKey)
      .order("sort_order");
    if (error) throw new Error("Could not read the financial configuration.");
    if ((data ?? []).length > 0) return (data ?? []).filter((i: { active: boolean }) => i.active);
  }
  return (DEFAULT_LISTS[listKey] ?? []).map((i) => ({ code: i.code, name: i.name }));
}

/** The configured payment method for a submitted code, or an error naming the allowed ones. */
export function resolvePaymentMethod(methods: { code: string; name: string }[], submitted: string) {
  const wanted = submitted.trim().toLowerCase();
  const found = methods.find((m) => m.code.toLowerCase() === wanted || m.name.toLowerCase() === wanted);
  if (!found) {
    throw new Error(
      `"${submitted}" is not an active payment method. Choose one set in Financial Configuration: ${methods.map((m) => m.name).join(", ") || "none configured"}.`,
    );
  }
  return found;
}

/** Why a payment cannot be taken on a fee record, or null. */
export function paymentBlockReason(fee: { status: string; amount_due: number; amount_paid: number }, amount: number) {
  if (fee.status === "void") return "Cannot record payment against a voided invoice.";
  const balance = Math.max(0, Number(fee.amount_due ?? 0) - Number(fee.amount_paid ?? 0));
  if (amount > balance + 0.0001) return `Payment amount exceeds remaining balance of ${balance}.`;
  return null;
}

export async function recordStudentFeePayment(
  supabase: any,
  userId: string,
  input: {
    feeId: string;
    amountPaid: number;
    paymentMethod: string;
    reference?: string | undefined;
    entryDate: string;
    postToIncome: boolean;
    source: "fee" | "invoice";
  },
) {
  const { data: fee, error: fetchErr } = await supabase
    .from("student_fees")
    .select("*, admissions(student_name, admission_number)")
    .eq("id", input.feeId)
    .single();
  if (fetchErr || !fee) throw new Error(input.source === "invoice" ? "Invoice record not found." : "Student fee record not found.");

  const blocked = paymentBlockReason(fee, input.amountPaid);
  if (blocked) throw new Error(blocked);
  await assertPeriodOpen(supabase, { period: periodOfLabel(String(fee.term ?? "")) });
  await assertPeriodOpen(supabase, { date: input.entryDate });
  const method = resolvePaymentMethod(await activeFinanceCodes(supabase, "payment-methods"), input.paymentMethod);

  const amountDue = Number(fee.amount_due ?? 0);
  const newTotalPaid = Number(fee.amount_paid ?? 0) + input.amountPaid;
  const nextStatus = calculatePaymentStatus(newTotalPaid, amountDue, fee.due_date, input.entryDate);

  const { error: updateErr } = await supabase
    .from("student_fees")
    .update({ amount_paid: newTotalPaid, status: nextStatus === "partially_paid" ? "pending" : nextStatus })
    .eq("id", input.feeId);
  if (updateErr) throw new Error(updateErr.message);

  if (input.postToIncome) {
    // Fee income posts under the configured fee-income category (first active one).
    const category = (await activeFinanceCodes(supabase, "income-categories"))[0]?.code;
    if (!category) throw new Error("No income category is active in Financial Configuration.");
    const studentInfo = fee.admissions
      ? `${fee.admissions.student_name} (${fee.admissions.admission_number})`
      : "Student";
    const label = input.source === "invoice" ? "Invoice payment" : "Fee payment";
    const { error: incomeErr } = await supabase.from("finance_income").insert({
      entry_date: input.entryDate,
      description: `${label} [${method.name}] for ${studentInfo} — ${fee.term}`,
      category,
      amount: input.amountPaid,
      status: "received",
      created_by: userId,
    });
    if (incomeErr) throw new Error(incomeErr.message);
  }

  await logAudit(supabase, userId, {
    action: input.source === "invoice" ? "invoice_payment_recorded" : "fee_payment_recorded",
    description: `Recorded ${input.source} payment of ${input.amountPaid} for record ${input.feeId}`,
    details: {
      fee_id: input.feeId,
      amount_paid: input.amountPaid,
      method: method.code,
      reference: input.reference ?? "",
      new_total_paid: newTotalPaid,
      next_status: nextStatus,
    },
  });

  return { ok: true, newTotalPaid, nextStatus };
}

/** Period lock for a change to an existing fee record. */
export async function assertFeePeriodOpen(supabase: any, term: string | null | undefined) {
  if (term) await assertPeriodOpen(supabase, { period: periodOfLabel(term) });
}
