/**
 * Pure loyalty rules. No database here, so these are easy to test.
 *
 * Fixed rule agreed with Asif: a rule change never takes away progress a
 * customer has already earned.
 */

export type Rules = {
  mode: "stamps" | "points";
  stamps_required: number;
  /** Stamps per qualifying purchase (default 1). */
  stamps_per_visit?: number;
  points_per_visit: number;
  points_required: number;
  /** 0 = no daily limit. */
  max_stamps_per_day: number;
  /** Minutes a customer must wait between scans (0 = no wait). */
  stamp_gap_minutes: number;
};

export type Progress = {
  stamps: number;
  points: number;
  rewards_available: number;
};

/** Add one visit. Completed cards turn into an available reward straight away. */
export function addVisit(p: Progress, r: Rules): Progress {
  if (r.mode === "stamps") {
    const stamps = p.stamps + Math.max(1, r.stamps_per_visit ?? 1);
    const earned = Math.floor(stamps / r.stamps_required);
    return { ...p, stamps: stamps % r.stamps_required, rewards_available: p.rewards_available + earned };
  }
  const points = p.points + r.points_per_visit;
  const earned = Math.floor(points / r.points_required);
  return { ...p, points: points % r.points_required, rewards_available: p.rewards_available + earned };
}

/**
 * Re-apply progress after the owner changes the rules.
 * - Lower threshold: anyone at/over it gets the reward now, the rest carries over.
 * - Higher threshold: stamps carry over unchanged.
 * - Stamps -> points: stamps become visits (stamps / stamps_per_visit), each visit worth points_per_visit points.
 * - Points -> stamps: points become visits (points / points_per_visit), each worth stamps_per_visit stamps.
 * Both round UP so nobody loses anything.
 * Rewards already earned are never removed.
 */
export function applyRuleChange(p: Progress, from: Rules, to: Rules): Progress {
  let stamps = p.stamps;
  let points = p.points;

  if (from.mode === "stamps" && to.mode === "points") {
    points = points + Math.ceil((stamps * to.points_per_visit) / Math.max(1, from.stamps_per_visit ?? 1));
    stamps = 0;
  } else if (from.mode === "points" && to.mode === "stamps") {
    stamps = stamps + Math.ceil(points / Math.max(1, from.points_per_visit)) * Math.max(1, to.stamps_per_visit ?? 1);
    points = 0;
  }

  let rewards = p.rewards_available;
  if (to.mode === "stamps") {
    rewards += Math.floor(stamps / to.stamps_required);
    stamps = stamps % to.stamps_required;
  } else {
    rewards += Math.floor(points / to.points_required);
    points = points % to.points_required;
  }
  return { stamps, points, rewards_available: rewards };
}

/** Visits counted "today" use UK local time, so the day resets at midnight in Aldershot, not UTC. */
export function ukDayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export type StampCheck = { ok: true } | { ok: false; reason: "daily_max" } | { ok: false; reason: "too_soon"; minutesLeft: number };

/**
 * Can this card get another stamp right now?
 * - Daily cap (UK day), 0 = no cap.
 * - Wait between scans, so one purchase can't be scanned twice. Skipped when staff
 *   add extra stamps for the same purchase (e.g. coffees for friends); those still count toward the cap.
 */
/** A second scan of the same card this soon is treated as a duplicate. */
export const DUPLICATE_SCAN_MINUTES = 1;

export function checkStamp(stampsToday: number, minutesSinceLast: number | null, r: Rules, opts: { sameVisit?: boolean } = {}): StampCheck {
  if (r.max_stamps_per_day > 0 && stampsToday >= r.max_stamps_per_day) return { ok: false, reason: "daily_max" };
  // Accidental double scan (or a double tap) of the same card: never a second stamp within a minute, whatever the
  // owner's limits. More than one purchase goes through "Add another stamp" (sameVisit), which this doesn't block.
  if (!opts.sameVisit && minutesSinceLast != null && minutesSinceLast < DUPLICATE_SCAN_MINUTES) {
    return { ok: false, reason: "too_soon", minutesLeft: 1 };
  }
  if (!opts.sameVisit && r.stamp_gap_minutes > 0 && minutesSinceLast != null && minutesSinceLast < r.stamp_gap_minutes) {
    return { ok: false, reason: "too_soon", minutesLeft: Math.max(1, Math.ceil(r.stamp_gap_minutes - minutesSinceLast)) };
  }
  return { ok: true };
}

export function canStampNow(stampsToday: number, r: Rules): boolean {
  return checkStamp(stampsToday, null, r).ok;
}

/** The three choices owners see. */
export type StampFrequency = "daily" | "purchase" | "unlimited";
export function frequencyOf(r: Pick<Rules, "max_stamps_per_day" | "stamp_gap_minutes">): StampFrequency {
  if (r.max_stamps_per_day === 1) return "daily";
  if (r.max_stamps_per_day === 0 && r.stamp_gap_minutes === 0) return "unlimited";
  return "purchase";
}

/** Text shown on the pass and the web card, e.g. "7 of 10" or "70 / 100 pts". */
export function progressLabel(p: Progress, r: Rules): string {
  return r.mode === "stamps" ? `${p.stamps} of ${r.stamps_required}` : `${p.points} / ${r.points_required} pts`;
}

export function visitsToGo(p: Progress, r: Rules): number {
  return r.mode === "stamps"
    ? Math.ceil((r.stamps_required - p.stamps) / Math.max(1, r.stamps_per_visit ?? 1))
    : Math.ceil((r.points_required - p.points) / Math.max(1, r.points_per_visit));
}
