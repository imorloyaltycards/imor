import { MIN_VISITS_FOR_PATTERN } from "./winback-copy";

/**
 * "Later than usual": away for much longer than this customer usually leaves between visits.
 * Only for customers with enough history (3+ visits) to have a pattern. Pure, used by the page too.
 */
export function isOverdue(c: { days_away: number; usual_gap: number | null; total_visits?: number }) {
  if (c.usual_gap == null) return false;
  if (c.total_visits != null && c.total_visits < MIN_VISITS_FOR_PATTERN) return false;
  return c.days_away >= Math.max(c.usual_gap * 2, c.usual_gap + 2);
}
