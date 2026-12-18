/**
 * Plans (Asif, 18 Dec 2026). Everything is checked on the server.
 *
 * Standard: loyalty cards, Apple & Google Wallet, business dashboard, retention numbers, "We miss you" (incl. offers).
 * Premium:  + personal treats, surprise rewards, birthday rewards, double-stamp promotions, monthly performance email.
 *
 * Shops on their free trial (status 'trial' and before trial_ends_at, set per shop in super-admin) get Premium,
 * so pilot shops can try everything. Super-admin can also grant Premium free until a date (premium_until).
 *
 * Downgrade-safe: losing Premium only stops NEW premium actions (sending a treat, the monthly email).
 * Treats already on a customer's card can still be used, and settings are kept for if they upgrade again.
 */
export type Plan = "standard" | "premium";
export type PremiumFeature = "treats" | "surprise" | "birthday" | "double_stamps" | "monthly_report" | "referrals" | "staff_insights" | "second_visit" | "comparisons" | "broadcasts" | "scheduled_messages";

/**
 * Which plan each feature needs. Staff activity/fraud checks: plan not decided yet, so Standard (everyone) for now.
 */
export const FEATURE_PLAN: Record<PremiumFeature, Plan> = {
  treats: "premium",
  surprise: "premium",
  birthday: "premium",
  double_stamps: "premium",
  monthly_report: "premium",
  referrals: "premium", // Asif 18 Dec: optional Premium, off by default
  staff_insights: "standard", // Asif 18 Dec: Standard (decided)
  second_visit: "standard", // Asif 18 Dec: Standard
  comparisons: "premium", // Asif 18 Dec (date-range brief): period-on-period comparison is Premium; history itself is Standard
  broadcasts: "premium", // Asif 18 Dec: messages to groups/segments are Premium; one customer + We miss you stay Standard
  scheduled_messages: "premium", // Asif 18 Dec
};

type PlanFields = { plan?: string | null; status: string; trial_ends_at: string | Date; premium_until?: string | Date | null };

export const PLAN_LABEL: Record<Plan, string> = { standard: "Standard", premium: "Premium" };
export const FEATURE_LABEL: Record<PremiumFeature, string> = {
  treats: "Personal treats",
  surprise: "Surprise rewards",
  birthday: "Birthday rewards",
  double_stamps: "Double-stamp promotions",
  monthly_report: "Monthly performance email",
  referrals: "Refer a friend",
  staff_insights: "Staff activity and fraud checks",
  second_visit: "Second-visit reward",
  comparisons: "Period comparisons",
  broadcasts: "Group messages and promotions",
  scheduled_messages: "Scheduled messages",
};

export const planOf = (b: PlanFields): Plan => (b.plan === "premium" ? "premium" : "standard");
export const onTrial = (b: PlanFields, now = Date.now()) => b.status === "trial" && new Date(b.trial_ends_at).getTime() > now;

/** Super-admin gave this shop Premium free until a date (whatever plan and price they're on). */
export const premiumGranted = (b: PlanFields, now = Date.now()) => b.premium_until != null && new Date(b.premium_until).getTime() > now;

/** Does this shop get a Premium feature right now? */
export function hasFeature(b: PlanFields, f: PremiumFeature, now = Date.now()): boolean {
  if (FEATURE_PLAN[f] === "standard") return true;
  if (b.status === "restricted") return false;
  return planOf(b) === "premium" || onTrial(b, now) || premiumGranted(b, now);
}
