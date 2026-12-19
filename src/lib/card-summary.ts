/** Plain-English card summary, e.g. "Buy 9, get your 10th coffee free." Pure, safe on client and server. */
type S = { mode: string; stamps_required: number; stamps_per_visit?: number | null; points_required: number; points_per_visit: number; reward_text: string };

export function ordinal(n: number) {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** Purchases needed before the reward (stamps per purchase taken into account). */
export const paidVisits = (s: S) => Math.ceil(s.stamps_required / Math.max(1, s.stamps_per_visit ?? 1));

export function cardSummary(s: S): string {
  const reward = s.reward_text.trim() || "reward";
  if (s.mode === "points") {
    const visits = Math.ceil(s.points_required / Math.max(1, s.points_per_visit));
    return `Earn ${s.points_per_visit} points a visit. ${s.points_required} points (about ${visits} visit${visits === 1 ? "" : "s"}) = ${reward}.`;
  }
  const n = paidVisits(s);
  const free = /^free\s+/i.exec(reward);
  if (free) return `Buy ${n}, get your ${ordinal(n + 1)} ${reward.slice(free[0].length)} free.`;
  if (/\b(free|on us|off|discount|half price)\b/i.test(reward)) return `Buy ${n}, then: ${reward}.`;
  return `Buy ${n}, get your ${ordinal(n + 1)} ${reward} free.`;
}

/** "3 of 9 stamps · 6 to go" for the sample customer in previews. */
export function sampleProgress(s: S, filled: number, points: number) {
  if (s.mode === "points") return `${points} of ${s.points_required} points · ${Math.max(0, s.points_required - points)} to go`;
  return `${filled} of ${s.stamps_required} stamps · ${Math.max(0, s.stamps_required - filled)} to go`;
}
