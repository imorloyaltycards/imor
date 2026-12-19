/**
 * Trading days (A1, 19 Dec 2026): "not been back for 7 days" counts the days the business was open,
 * not calendar days. A day is open when its weekday is ticked in Opening days and it isn't inside a
 * closure (holiday, refit…). Pure, so the server, the page and the tests agree.
 *
 * Dates are calendar dates in the business's own time zone ("YYYY-MM-DD").
 */

export type Closure = { start_date: string; end_date: string };

/** Mon=bit 0 … Sun=bit 6. 127 = open every day. */
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const ALL_DAYS = 127;

const toUtc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);
const DAY = 86_400_000;

/** 0 = Monday … 6 = Sunday. */
export const weekdayIndex = (d: string) => (new Date(toUtc(d)).getUTCDay() + 6) % 7;

export const openOnWeekday = (openDays: number, i: number) => (openDays & (1 << i)) !== 0;

/** Normalise a closure list once: sorted, as numbers. */
function ranges(closures: Closure[]) {
  return closures.map((c) => [toUtc(String(c.start_date).slice(0, 10)), toUtc(String(c.end_date).slice(0, 10))] as const);
}

export function isOpen(date: string, openDays: number, closures: Closure[] = []) {
  if (!openOnWeekday(openDays || ALL_DAYS, weekdayIndex(date))) return false;
  const t = toUtc(date);
  return !ranges(closures).some(([a, b]) => t >= a && t <= b);
}

/**
 * Open days after `from` up to and including `to`. Example: last visit Monday, today Friday,
 * open every day → 4. Closed Wednesdays → 3. Never negative. Looks back at most 10 years.
 */
export function tradingDaysBetween(from: string, to: string, openDays: number, closures: Closure[] = []) {
  const a = toUtc(from);
  const b = toUtc(to);
  if (b <= a) return 0;
  const mask = openDays || ALL_DAYS;
  const rs = ranges(closures);
  let n = 0;
  const start = Math.max(a + DAY, b - 3660 * DAY);
  for (let t = start; t <= b; t += DAY) {
    if (!openOnWeekday(mask, (new Date(t).getUTCDay() + 6) % 7)) continue;
    if (rs.some(([x, y]) => t >= x && t <= y)) continue;
    n++;
  }
  return n;
}

/** Calendar date of an instant in a time zone (default Europe/London, which handles BST). */
export function localDate(at: Date | string | number, timeZone = "Europe/London") {
  return new Date(at).toLocaleDateString("en-CA", { timeZone });
}

export const addDaysTo = (d: string, n: number) => fromUtc(toUtc(d) + n * DAY);

/** "Mon–Fri", "Every day", "Tue–Sat", "Mon, Wed, Fri". */
export function openDaysText(openDays: number) {
  const mask = openDays || ALL_DAYS;
  if (mask === ALL_DAYS) return "Every day";
  const on = DAY_NAMES.map((_, i) => openOnWeekday(mask, i));
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (first >= 0 && on.slice(first, last + 1).every(Boolean) && last - first >= 2) return `${DAY_NAMES[first]}–${DAY_NAMES[last]}`;
  return DAY_NAMES.filter((_, i) => on[i]).join(", ") || "Closed every day";
}
