import type { Rules } from "../loyalty";
export { progressLabel, visitsToGo } from "../loyalty";

export const rulesOf = (b: Rules): Rules => ({
  mode: b.mode,
  stamps_required: b.stamps_required,
  points_per_visit: b.points_per_visit,
  points_required: b.points_required,
  max_stamps_per_day: b.max_stamps_per_day,
  stamp_gap_minutes: b.stamp_gap_minutes,
});
