export const REVIEW_PERIODS = ["monthly", "quarterly", "annual"];

export const RATINGS = [
  { value: "excellent", label: "Excellent (5)", score: 5 },
  { value: "good", label: "Good (4)", score: 4 },
  { value: "satisfactory", label: "Satisfactory (3)", score: 3 },
  { value: "needs-improvement", label: "Needs Improvement (2)", score: 2 },
  { value: "unsatisfactory", label: "Unsatisfactory (1)", score: 1 },
] as const;

export const OFFER_STATUSES = ["pending", "approved", "rejected"];

export function ratingScore(value: string) {
  return RATINGS.find((r) => r.value === value)?.score ?? 3;
}

