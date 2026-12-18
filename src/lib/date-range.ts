/**
 * One date-range engine for every iMor page (brief: "Global Date Range Filtering", Asif 18 Dec 2026).
 *
 * - A range is two inclusive UK calendar dates (YYYY-MM-DD). "To 18 Dec" includes everything up to 23:59:59 on 18 Dec.
 * - Timestamps stay in UTC in the database; SQL turns the UK dates into exact UTC instants with
 *   `at time zone 'Europe/London'`, so British Summer Time changes are handled by Postgres.
 * - Ranges are validated here (server side): no future dates, From before To, nothing before 2020.
 * - Pure (no server imports), so the picker uses the same option list.
 */

export const RANGE_KEYS = [
  "today",
  "yesterday",
  "7d",
  "30d",
  "this_month",
  "last_month",
  "3m",
  "6m",
  "this_year",
  "last_year",
  "all",
  "custom",
] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export const RANGE_LABEL: Record<RangeKey, string> = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  this_month: "This month",
  last_month: "Last month",
  "3m": "Last 3 months",
  "6m": "Last 6 months",
  this_year: "This year",
  last_year: "Last year",
  all: "All time",
  custom: "Custom date range",
};

export type DateRange = {
  key: RangeKey;
  /** Inclusive UK dates */
  from: string;
  to: string;
  label: string;
  /** Set when a custom range had to be corrected */
  error?: string;
};

const EARLIEST = "2020-01-01";
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in the UK, as YYYY-MM-DD. */
export function ukToday(now = new Date()) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}

/** Calendar arithmetic on YYYY-MM-DD (no time zones involved). */
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
};
const addMonths = (s: string, n: number) => {
  const d = toDate(s);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fmt(d);
};
const monthStart = (s: string) => `${s.slice(0, 7)}-01`;
const yearStart = (s: string) => `${s.slice(0, 4)}-01-01`;
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
const valid = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(toDate(s).getTime()) && fmt(toDate(s)) === s;

export function presetRange(key: Exclude<RangeKey, "custom">, today: string, earliest = EARLIEST): DateRange {
  const r = (from: string, to: string): DateRange => ({ key, from, to, label: RANGE_LABEL[key] });
  switch (key) {
    case "today":
      return r(today, today);
    case "yesterday":
      return r(addDays(today, -1), addDays(today, -1));
    case "7d":
      return r(addDays(today, -6), today);
    case "30d":
      return r(addDays(today, -29), today);
    case "this_month":
      return r(monthStart(today), today);
    case "last_month": {
      const s = addMonths(monthStart(today), -1);
      return r(s, addDays(monthStart(today), -1));
    }
    case "3m":
      return r(addDays(addMonths(today, -3), 1), today);
    case "6m":
      return r(addDays(addMonths(today, -6), 1), today);
    case "this_year":
      return r(yearStart(today), today);
    case "last_year": {
      const y = Number(today.slice(0, 4)) - 1;
      return r(`${y}-01-01`, `${y}-12-31`);
    }
    case "all":
      return r(earliest < today ? earliest : today, today);
  }
}

/** UK format DD/MM/YYYY */
export const ukDate = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const short = ukDate;
export const rangeText = (r: { from: string; to: string }) => (r.from === r.to ? short(r.from) : `${short(r.from)} – ${short(r.to)}`);

/**
 * Read ?range=…&from=…&to=… safely. Anything invalid falls back to the default (or is clamped),
 * so a hand-edited URL can never produce a future or inverted range.
 * `earliest` is the business's first day, used for "All time".
 */
export function parseRange(
  sp: Record<string, string | string[] | undefined>,
  opts: { fallback?: Exclude<RangeKey, "custom">; earliest?: string; today?: string } = {},
): DateRange {
  const today = opts.today ?? ukToday();
  const earliest = opts.earliest && valid(opts.earliest) ? opts.earliest : EARLIEST;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const key = one("range") as RangeKey | undefined;
  const fallback = presetRange(opts.fallback ?? "30d", today, earliest);
  if (!key || !RANGE_KEYS.includes(key)) return fallback;
  if (key !== "custom") return presetRange(key, today, earliest);

  let from = one("from");
  let to = one("to");
  if (!valid(from) || !valid(to)) return { ...fallback, error: "Pick a From and a To date." };
  let error: string | undefined;
  if (from > to) [from, to] = [to, from];
  if (to > today) {
    to = today;
    error = "Dates in the future aren't available, so the range ends today.";
  }
  if (from > today) from = today;
  if (from < EARLIEST) from = EARLIEST;
  return { key, from, to, label: rangeText({ from, to }), error };
}

/** The same number of days immediately before (e.g. last 30 days vs the 30 days before that). */
export function previousPeriod(r: { key?: RangeKey; from: string; to: string }) {
  // Whole calendar months compare with the month(s) before.
  if (r.key === "last_month") {
    const s = addMonths(r.from, -1);
    return { from: s, to: addDays(r.from, -1) };
  }
  if (r.key === "last_year") return { from: addMonths(r.from, -12), to: addDays(r.from, -1) };
  const len = daysBetween(r.from, r.to) + 1;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}

/** Same dates one year earlier (e.g. this December vs last December). */
export function sameTimeLastYear(r: { from: string; to: string }) {
  return { from: addMonths(r.from, -12), to: addMonths(r.to, -12) };
}

/**
 * SQL condition for a UTC timestamp column inside the UK date range.
 * Usage: `where ${inRange("e.created_at", 2, 3)}` with params [..., range.from, range.to].
 */
export const inRange = (col: string, fromParam: number, toParam: number) =>
  `${col} >= ($${fromParam}::date::timestamp at time zone 'Europe/London') and ${col} < (($${toParam}::date + 1)::timestamp at time zone 'Europe/London')`;

/** Build a link for the same page with a new range, keeping other query values. */
export function rangeHref(path: string, current: Record<string, string | undefined>, r: { key: RangeKey; from?: string; to?: string }) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(current)) if (v != null && !["range", "from", "to", "page"].includes(k)) qs.set(k, v);
  qs.set("range", r.key);
  if (r.key === "custom" && r.from && r.to) {
    qs.set("from", r.from);
    qs.set("to", r.to);
  }
  return `${path}?${qs.toString()}`;
}
