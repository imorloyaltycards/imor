/** "Overdue for them": away for much longer than this customer usually leaves between visits (pure, used by the page too). */
export function isOverdue(c: { days_away: number; usual_gap: number | null }) {
  if (c.usual_gap == null) return false;
  return c.days_away >= Math.max(c.usual_gap * 2, c.usual_gap + 2);
}
