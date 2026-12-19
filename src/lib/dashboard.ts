import "server-only";
import { one, q } from "./db";
import type { Business, Card } from "./store";
import { KINDS, type Kind } from "./presets";
import { MESSAGE_GAP_DAYS } from "./winback";
import { rewardSettings } from "./rewards";
import { hasFeature } from "./plan";
import { previousPeriod, sameTimeLastYear, type RangeKey } from "./date-range";

/**
 * Business dashboard numbers (brief: "iMor Business Dashboard Development Brief", 18 Dec 2026).
 * All periods are UK time (Europe/London). Comparisons use a matched length of time:
 * "this week so far" is compared with "last week up to the same point".
 * Never invent a percentage: no earlier data, or an earlier count of 0, means "Not enough data yet".
 */

export type Period = { key: RangeKey; from: string; to: string; label: string };
export type CompareTo = "previous" | "last_year";
export const COMPARE_TEXT: Record<CompareTo, string> = { previous: "the period before", last_year: "the same dates last year" };

/** A recorded visit: a real till scan. Not the welcome stamps, not a "+1 extra" in the same visit, not undone. */
export const visitSql = (a: string) =>
  `${a}.kind = 'stamp' and not ${a}.undone and coalesce(${a}.note, '') not in ('welcome bonus', 'extra stamp')`;

/** "Regular" for reminders: at least this many visits before going quiet. */
export const REGULAR_MIN_VISITS = 2;

type Win = { s: Date; e: Date; ps: Date; pe: Date };

/**
 * The chosen range as exact UTC instants [s, e) (e is "now" while the range runs to today), and the
 * comparison window [ps, pe) of the same elapsed length: the period before, or the same dates a year earlier.
 * UK dates are turned into instants by Postgres, so BST changes are handled.
 */
async function windows(p: Period, cmp: CompareTo = "previous"): Promise<Win> {
  const prev = cmp === "last_year" ? sameTimeLastYear(p) : previousPeriod(p);
  const r = await one<Win>(
    `with x as (select ($1::date::timestamp at time zone 'Europe/London') as s,
                       least(now(), ($2::date + 1)::timestamp at time zone 'Europe/London') as e,
                       ($3::date::timestamp at time zone 'Europe/London') as ps,
                       (($4::date + 1)::timestamp at time zone 'Europe/London') as pend)
     select s, e, ps, least(pend, ps + (e - s)) as pe from x`,
    [p.from, p.to, prev.from, prev.to],
  );
  return r!;
}

export type Counts = {
  visits: number;
  new_customers: number;
  customers: number; // members at the end of the window
  returning: number;
  stamp_rewards: number; // standard loyalty rewards (full card)
  treats: number; // personal treats + We miss you offers handed over
  offer_returns: number;
};

/** Every count for one window. */
export async function countsBetween(businessId: string, s: Date, e: Date): Promise<Counts> {
  const r = await one<Counts>(
    `select
       (select count(*)::int from events v where v.business_id = $1 and ${visitSql("v")} and v.created_at >= $2 and v.created_at < $3) as visits,
       (select count(*)::int from cards where business_id = $1 and created_at >= $2 and created_at < $3) as new_customers,
       (select count(*)::int from cards where business_id = $1 and created_at < $3) as customers,
       (select count(distinct v.card_id)::int from events v
         where v.business_id = $1 and ${visitSql("v")} and v.created_at >= $2 and v.created_at < $3
           and exists (select 1 from events p where p.card_id = v.card_id and ${visitSql("p")} and p.created_at < v.created_at)) as returning,
       (select count(*)::int from events where business_id = $1 and kind = 'redeem' and not undone and created_at >= $2 and created_at < $3) as stamp_rewards,
       (select count(*)::int from rewards where business_id = $1 and state = 'redeemed' and redeemed_at >= $2 and redeemed_at < $3) as treats,
       (select count(distinct r.card_id)::int from campaign_recipients r join campaigns c on c.id = r.campaign_id
         where c.business_id = $1 and (c.offer_text is not null or c.offer_bonus > 0)
           and r.came_back_at >= $2 and r.came_back_at < $3) as offer_returns`,
    [businessId, s, e],
  );
  return r!;
}

export type Change = { kind: "none" } | { kind: "pct"; pct: number; prev: number };
export function compare(cur: number, prev: number, enoughHistory: boolean): Change {
  if (!enoughHistory || prev <= 0) return { kind: "none" };
  return { kind: "pct", pct: Math.round(((cur - prev) / prev) * 100), prev };
}

export const missDaysOf = (b: Business) => KINDS[b.kind as Kind]?.missDays ?? 30;

export type Glance = {
  period: Period;
  compareTo: CompareTo;
  cur: Counts;
  prev: Counts;
  /** false when the shop didn't exist yet at the start of the comparison period */
  history: boolean;
  needReminder: number;
  missDays: number;
  /** First visit in this period, and how many of them came back on a later day (so far). */
  firstTimers: number;
  cameBackSecond: number;
};

export async function atAGlance(b: Business, p: Period, cmp: CompareTo = "previous"): Promise<Glance> {
  const w = await windows(p, cmp);
  const missDays = missDaysOf(b);
  const [cur, prev, rem, ft] = await Promise.all([
    countsBetween(b.id, w.s, w.e),
    countsBetween(b.id, w.ps, w.pe),
    one<{ n: number }>(
      `select count(*)::int as n from cards
        where business_id = $1 and total_visits >= $2 and last_visit_at < now() - make_interval(days => $3)`,
      [b.id, REGULAR_MIN_VISITS, missDays],
    ),
    one<{ first: number; back: number }>(
      `with firsts as (
         select v.card_id, min(v.created_at) as first_at from events v
          where v.business_id = $1 and ${visitSql("v")} group by v.card_id
         having min(v.created_at) >= $2 and min(v.created_at) < $3)
       select count(*)::int as first,
              count(*) filter (where exists (
                select 1 from events v2 where v2.card_id = f.card_id and ${visitSql("v2")}
                   and (v2.created_at at time zone 'Europe/London')::date > (f.first_at at time zone 'Europe/London')::date))::int as back
         from firsts f`,
      [b.id, w.s, w.e],
    ),
  ]);
  return {
    period: p,
    compareTo: cmp,
    cur,
    prev,
    history: new Date(b.created_at) <= new Date(w.ps),
    needReminder: rem!.n,
    missDays,
    firstTimers: ft!.first,
    cameBackSecond: ft!.back,
  };
}

/* ---------- Lists behind each card ---------- */

export const LISTS = {
  new: "Joined",
  visited: "Visited",
  returning: "Came back",
  rewarded: "Got a reward",
  offer: "Came back after an offer",
  nearly: "One visit from a reward",
  regulars: "Your best regulars lately",
  second: "First visit, then came back",
} as const;
export type ListKind = keyof typeof LISTS;
export const listOf = (v: unknown): ListKind | null => (typeof v === "string" && v in LISTS ? (v as ListKind) : null);

export async function customersFor(b: Business, list: ListKind, p: Period, page = { limit: 300, offset: 0 }): Promise<Card[]> {
  const w = await windows(p);
  const inWin = (col: string) => `${col} >= $2 and ${col} < $3`;
  const where: Record<ListKind, string> = {
    new: inWin("c.created_at"),
    visited: `exists (select 1 from events v where v.card_id = c.id and ${visitSql("v")} and ${inWin("v.created_at")})`,
    returning: `exists (select 1 from events v where v.card_id = c.id and ${visitSql("v")} and ${inWin("v.created_at")}
                  and exists (select 1 from events p where p.card_id = c.id and ${visitSql("p")} and p.created_at < v.created_at))`,
    rewarded: `(exists (select 1 from events e where e.card_id = c.id and e.kind = 'redeem' and not e.undone and ${inWin("e.created_at")})
                or exists (select 1 from rewards r where r.card_id = c.id and r.state = 'redeemed' and ${inWin("r.redeemed_at")}))`,
    offer: `exists (select 1 from campaign_recipients r join campaigns k on k.id = r.campaign_id
                    where r.card_id = c.id and (k.offer_text is not null or k.offer_bonus > 0) and ${inWin("r.came_back_at")})`,
    nearly: `${nearlySql(b)} and $2::timestamptz is not null and $3::timestamptz is not null`,
    regulars: `${regularsSql()} and $2::timestamptz is not null and $3::timestamptz is not null`,
    second: `(select min(v.created_at) from events v where v.card_id = c.id and ${visitSql("v")}) >= $2
             and (select min(v.created_at) from events v where v.card_id = c.id and ${visitSql("v")}) < $3
             and (select count(distinct (v.created_at at time zone 'Europe/London')::date) from events v where v.card_id = c.id and ${visitSql("v")}) >= 2`,
  };
  return q<Card>(
    `select c.* from cards c where c.business_id = $1 and ${where[list]}
      order by ${list === "regulars" ? "c.total_visits desc" : "coalesce(c.last_visit_at, c.created_at) desc"}, c.id limit $4 offset $5`,
    [b.id, w.s, w.e, page.limit, page.offset],
  );
}

/** One visit away from the full-card reward, and seen in the last 30 days. */
function nearlySql(b: Business) {
  const close =
    b.mode === "stamps"
      ? `c.stamps = ${Math.max(0, b.stamps_required - 1)}`
      : `c.points < ${b.points_required} and c.points >= ${Math.max(0, b.points_required - b.points_per_visit)}`;
  return `${close} and c.last_visit_at > now() - interval '30 days'`;
}

/** Loyal and recently active, and not given a treat in the last 30 days. */
function regularsSql() {
  return `c.total_visits >= 5 and c.last_visit_at > now() - interval '30 days'
          and not exists (select 1 from rewards r where r.card_id = c.id and r.issued_at > now() - interval '30 days')`;
}

/* ---------- Opportunities ---------- */

/** premium: only offered when the plan (or trial) includes it; shown with a Premium tag during the trial. */
export type Opportunity = { id: string; icon: string; title: string; why: string; cta: string; href: string; count: number; premium?: boolean };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** At most three. Nothing is ever sent from here: each one opens a screen where the owner decides. */
export async function opportunities(b: Business): Promise<Opportunity[]> {
  const missDays = missDaysOf(b);
  const r = await one<{ due: number; bring_back: number; nearly: number; regulars: number }>(
    `select
       (select count(*)::int from cards c
         where c.business_id = $1 and c.total_visits >= $2 and c.last_visit_at < now() - make_interval(days => $3)) as due,
       (select count(*)::int from cards c
         where c.business_id = $1 and c.total_visits >= $2 and c.last_visit_at < now() - make_interval(days => $3)
           and not c.messages_opt_out and (c.wallet is not null or c.email_verified)
           and not exists (select 1 from campaign_recipients r where r.card_id = c.id and r.sent_at > now() - make_interval(days => $4))) as bring_back,
       (select count(*)::int from cards c where c.business_id = $1 and ${nearlySql(b)}) as nearly,
       (select count(*)::int from cards c where c.business_id = $1 and ${regularsSql()}) as regulars`,
    [b.id, REGULAR_MIN_VISITS, missDays, MESSAGE_GAP_DAYS],
  );
  const out: Opportunity[] = [];
  // Same count as the "Due a reminder" figure, so the two always agree; the note says how many can get a message now.
  if (r!.due > 0)
    out.push({
      id: "bring-back",
      icon: "💌",
      title: `${plural(r!.due, "regular hasn't", "regulars haven't")} been in for ${missDays}+ days`,
      why:
        r!.bring_back === r!.due
          ? `They've visited at least ${REGULAR_MIN_VISITS} times. Review them and choose whether to send a We miss you message.`
          : `${r!.bring_back} of them can get a message now. The others have no Wallet card or verified email, opted out, or had a message in the last ${MESSAGE_GAP_DAYS} days.`,
      cta: "Review customers",
      href: "/portal/winback",
      count: r!.due,
    });
  if (r!.nearly > 0)
    out.push({
      id: "nearly",
      icon: "🎯",
      title: `${plural(r!.nearly, "customer is", "customers are")} one visit from a ${b.reward_text.toLowerCase()}`,
      why: "They were in during the last 30 days. Staff could mention it next time they're in.",
      cta: "See who",
      href: "/portal/customers?show=nearly",
      count: r!.nearly,
    });
  if (r!.regulars > 0 && hasFeature(b, "treats")) {
    const on = rewardSettings(b).personal.enabled;
    out.push({
      id: "regulars",
      icon: "🎁",
      title: `Make someone's day: ${plural(r!.regulars, "loyal regular", "loyal regulars")}`,
      why: "5+ visits, in during the last 30 days, and no treat from you in that time.",
      cta: on ? "Pick someone" : "Turn on treats",
      href: on ? "/portal/customers?show=regulars" : "/portal/rewards",
      count: r!.regulars,
      premium: true,
    });
  }
  return out.slice(0, 3);
}

/* ---------- Charts ---------- */

/** Members at the end of each of the last 6 months (this month = so far). */
export async function growth(businessId: string) {
  return q<{ month: string; members: number; joined: number }>(
    `select to_char(m, 'YYYY-MM') as month,
            (select count(*)::int from cards where business_id = $1
               and created_at < least((m + interval '1 month') at time zone 'Europe/London', now())) as members,
            (select count(*)::int from cards where business_id = $1
               and created_at >= m at time zone 'Europe/London' and created_at < (m + interval '1 month') at time zone 'Europe/London') as joined
       from generate_series(date_trunc('month', now() at time zone 'Europe/London') - interval '5 months',
                            date_trunc('month', now() at time zone 'Europe/London'), interval '1 month') m
      order by m`,
    [businessId],
  );
}

export const WEEKDAY_WEEKS = 8;
export const WEEKDAY_MIN_VISITS = 30;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];

/** Loyalty visits by weekday over the last 8 weeks, plus the busiest and quietest open day when there's enough data. */
export async function byWeekday(businessId: string) {
  const rows = await q<{ dow: number; n: number }>(
    `select extract(isodow from v.created_at at time zone 'Europe/London')::int as dow, count(*)::int as n
       from events v where v.business_id = $1 and ${visitSql("v")} and v.created_at >= now() - make_interval(days => $2)
      group by 1`,
    [businessId, WEEKDAY_WEEKS * 7],
  );
  const days = DAYS.map((label, i) => ({ label, name: DAY_NAMES[i], visits: rows.find((r) => r.dow === i + 1)?.n ?? 0 }));
  const total = days.reduce((a, d) => a + d.visits, 0);
  const open = days.filter((d) => d.visits > 0);
  const enough = total >= WEEKDAY_MIN_VISITS && open.length >= 2;
  const busiest = enough ? open.reduce((a, d) => (d.visits > a.visits ? d : a)) : null;
  const quietest = enough ? open.reduce((a, d) => (d.visits < a.visits ? d : a)) : null;
  return { days, total, enough, busiest: busiest?.name ?? null, quietest: quietest?.name ?? null };
}

/* ---------- Monthly report ---------- */

export type MonthlyReport = {
  month: string; // '2026-11'
  monthName: string; // 'November'
  prevName: string;
  cur: Counts;
  prev: Counts;
  history: boolean;
  needReminder: number;
  nearly: number;
  subject: string;
  text: string;
};

const monthName = (ym: string) =>
  new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "Europe/London" });

/** The last full calendar month in UK time, e.g. '2026-11' on any day in December. */
export async function lastMonth(): Promise<string> {
  const r = await one<{ m: string }>(
    `select to_char(date_trunc('month', now() at time zone 'Europe/London') - interval '1 month', 'YYYY-MM') as m`,
  );
  return r!.m;
}

export async function monthlyReport(b: Business, ownerName: string, dashboardUrl: string, month?: string): Promise<MonthlyReport> {
  const ym = month ?? (await lastMonth());
  const w = (await one<Win>(
    `with m as (select ($1 || '-01')::timestamp as l)
     select l at time zone 'Europe/London' as s, (l + interval '1 month') at time zone 'Europe/London' as e,
            (l - interval '1 month') at time zone 'Europe/London' as ps, l at time zone 'Europe/London' as pe from m`,
    [ym],
  ))!;
  const missDays = missDaysOf(b);
  const [cur, prev, extra] = await Promise.all([
    countsBetween(b.id, w.s, w.e),
    countsBetween(b.id, w.ps, w.pe),
    one<{ rem: number; nearly: number }>(
      `select (select count(*)::int from cards where business_id = $1 and total_visits >= $2
                and last_visit_at < now() - make_interval(days => $3)) as rem,
              (select count(*)::int from cards c where c.business_id = $1 and ${nearlySql(b)}) as nearly`,
      [b.id, REGULAR_MIN_VISITS, missDays],
    ),
  ]);
  const history = new Date(b.created_at) <= new Date(w.ps);
  const name = monthName(ym);
  const prevName = monthName(new Date(new Date(`${ym}-15T12:00:00Z`).getTime() - 30 * 86_400_000).toISOString().slice(0, 7));
  const first = ownerName.trim().split(/\s+/)[0] || "there";

  const vs = (c: number, p: number) => {
    const ch = compare(c, p, history);
    if (ch.kind === "none") return "";
    if (ch.pct === 0) return ` (${prevName}: ${p}, the same)`;
    return ` (${prevName}: ${p}, ${ch.pct > 0 ? "up" : "down"} ${Math.abs(ch.pct)}%)`;
  };

  const vc = compare(cur.visits, prev.visits, history);
  const trend =
    vc.kind === "none"
      ? cur.visits === 0
        ? `No loyalty visits were recorded in ${name}.`
        : `There isn't a full month before ${name} to compare with yet.`
      : Math.abs(vc.pct) < 5
        ? `Loyalty visits were about the same as ${prevName}.`
        : vc.pct > 0
          ? `Loyalty visits were up on ${prevName}.`
          : `Loyalty visits were down on ${prevName}. Months go up and down for lots of reasons (weather, holidays, people forgetting their card), so it's worth keeping an eye on rather than worrying about.`;

  const idea =
    extra!.rem > 0
      ? `${plural(extra!.rem, "regular hasn't", "regulars haven't")} been in for ${missDays}+ days. You could send them a friendly "We miss you" from your dashboard.`
      : cur.new_customers < 5
        ? "Put your QR poster where people queue or wait, and ask staff to mention the card when people pay."
        : extra!.nearly > 0
          ? `${plural(extra!.nearly, "customer is", "customers are")} one visit from a reward. Staff could mention it next time they're in.`
          : "Thank one of your regulars with a treat. A small surprise goes a long way.";

  const rewards = cur.stamp_rewards + cur.treats;
  const text = [
    `Hi ${first},`,
    ``,
    `Here's how ${b.name}'s loyalty card did in ${name}.`,
    ``,
    `Loyalty visits: ${cur.visits}${vs(cur.visits, prev.visits)}`,
    `New customers: ${cur.new_customers}${vs(cur.new_customers, prev.new_customers)}`,
    `Returning customers: ${cur.returning}${vs(cur.returning, prev.returning)}`,
    `Rewards redeemed: ${rewards}${rewards ? ` (${b.mode === "points" ? plural(cur.stamp_rewards, "points reward", "points rewards") : plural(cur.stamp_rewards, "full card", "full cards")}, ${plural(cur.treats, "treat", "treats")})` : ""}`,
    ...(cur.offer_returns ? [`Came back after a We miss you offer: ${cur.offer_returns}`] : []),
    `Customers on your loyalty card: ${cur.customers}`,
    ``,
    trend,
    ``,
    `One idea for this month: ${idea}`,
    ``,
    `See more on your dashboard: ${dashboardUrl}`,
    ``,
    `These numbers are loyalty card scans only, not your till sales. A customer coming back after an offer doesn't prove the offer brought them in.`,
    `Don't want this email? Switch it off here: ${dashboardUrl}/report`,
    ``,
    `iMor`,
  ].join("\n");

  return {
    month: ym,
    monthName: name,
    prevName,
    cur,
    prev,
    history,
    needReminder: extra!.rem,
    nearly: extra!.nearly,
    subject: `${b.name}: your loyalty card in ${name}`,
    text,
  };
}
