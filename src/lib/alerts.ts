import { inRange } from "./date-range";
import "server-only";
import { one, q } from "./db";
import type { Business } from "./store";
import { hasFeature } from "./plan";
import { background } from "./background";
import { sendEmail } from "./email";
import { appUrl } from "./url";

/**
 * Unusual activity checks, run after each scan or undo (a few small queries).
 * They never block a stamp; they only flag things for the owner to look at in Staff.
 * Each flag is stored once per thing per day, and the owner gets at most one email a day about them.
 */
export const LIMITS = {
  cardStamps24h: 5, // one card getting this many stamps in 24 hours
  blockedScansToday: 3, // a card scanned this many times today when it couldn't get a stamp
  staffStamps5min: 12, // one person giving this many stamps in 5 minutes
  staffUndos24h: 5, // one person undoing this many times in 24 hours
  extrasWeek: 10, // "+1 extra" stamps in 7 days by one person...
  extrasShare: 0.4, // ...making up this share of their stamps
};

export const ALERT_LABEL: Record<string, string> = {
  card_burst: "Lots of visits on one card",
  blocked_repeat: "Repeated scans that were blocked",
  staff_rapid: "Very fast stamping",
  undo_many: "Lots of undos",
  extras_high: "Lots of extra purchases added",
  referral_many: "Lots of joins through one invite link",
  phone_duplicate: "Same mobile number on two cards",
};

export type Alert = {
  id: string;
  kind: string;
  detail: string;
  staff_id: string | null;
  card_id: string | null;
  staff_name: string | null;
  created_at: string;
  dismissed_at: string | null;
};

const STAMP_SQL = "kind = 'stamp' and not undone and coalesce(note, '') <> 'welcome bonus'";

export async function checkSuspicious(b: Business, at: { cardId: string | null; staffId: string | null }) {
  if (!hasFeature(b, "staff_insights")) return;
  const u = b.mode === "points" ? "points" : "stamps";
  try {
    const r = await one<{
      day: string;
      hour: string;
      week: string;
      card_name: string | null;
      card_stamps: number;
      card_blocked: number;
      staff_name: string | null;
      staff_5min: number;
      staff_undos: number;
      staff_week: number;
      staff_extras: number;
    }>(
      `select to_char(now() at time zone 'Europe/London', 'YYYY-MM-DD') as day,
              to_char(now() at time zone 'Europe/London', 'YYYY-MM-DD"T"HH24') as hour,
              to_char(now() at time zone 'Europe/London', 'IYYY-IW') as week,
              (select first_name from cards where id = $2) as card_name,
              (select count(*)::int from events where card_id = $2 and ${STAMP_SQL} and created_at > now() - interval '24 hours') as card_stamps,
              (select count(*)::int from metrics where card_id = $2 and kind = 'scan_failed' and detail in ('too_soon', 'already_today')
                  and (created_at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date) as card_blocked,
              (select name from staff where id = $3) as staff_name,
              (select count(*)::int from events where business_id = $1 and staff_id = $3 and ${STAMP_SQL} and created_at > now() - interval '5 minutes') as staff_5min,
              (select count(*)::int from events where business_id = $1 and staff_id = $3 and kind = 'undo' and created_at > now() - interval '24 hours') as staff_undos,
              (select count(*)::int from events where business_id = $1 and staff_id = $3 and ${STAMP_SQL} and created_at > now() - interval '7 days') as staff_week,
              (select count(*)::int from events where business_id = $1 and staff_id = $3 and ${STAMP_SQL} and note = 'extra stamp' and created_at > now() - interval '7 days') as staff_extras`,
      [b.id, at.cardId, at.staffId],
    );
    if (!r) return;
    const flags: { kind: string; key: string; detail: string; staff?: boolean; card?: boolean }[] = [];
    const who = r.staff_name ?? "Someone";
    if (at.cardId && r.card_stamps >= LIMITS.cardStamps24h)
      flags.push({ kind: "card_burst", key: `card_burst:${at.cardId}:${r.day}`, detail: `${r.card_name}'s card got ${u} ${r.card_stamps} times in 24 hours.`, card: true, staff: true });
    if (at.cardId && r.card_blocked >= LIMITS.blockedScansToday)
      flags.push({
        kind: "blocked_repeat",
        key: `blocked_repeat:${at.cardId}:${r.day}`,
        detail: `${r.card_name}'s card was scanned ${r.card_blocked} times today when it couldn't get ${u} (too soon or daily limit).`,
        card: true,
        staff: true,
      });
    if (at.staffId && r.staff_5min >= LIMITS.staffStamps5min)
      flags.push({ kind: "staff_rapid", key: `staff_rapid:${at.staffId}:${r.hour}`, detail: `${who} gave ${u} ${r.staff_5min} times in 5 minutes.`, staff: true });
    if (at.staffId && r.staff_undos >= LIMITS.staffUndos24h)
      flags.push({ kind: "undo_many", key: `undo_many:${at.staffId}:${r.day}`, detail: `${who} undid ${r.staff_undos} ${u} or rewards in 24 hours.`, staff: true });
    if (at.staffId && r.staff_extras >= LIMITS.extrasWeek && r.staff_extras >= r.staff_week * LIMITS.extrasShare)
      flags.push({
        kind: "extras_high",
        key: `extras_high:${at.staffId}:${r.week}`,
        detail: `${who} added ${r.staff_extras} extra purchases out of ${r.staff_week} visits this week.`,
        staff: true,
      });
    const fresh: string[] = [];
    for (const f of flags) {
      const [row] = await q<{ detail: string }>(
        `insert into alerts (business_id, kind, key, staff_id, card_id, detail) values ($1,$2,$3,$4,$5,$6)
         on conflict (business_id, key) do nothing returning detail`,
        [b.id, f.kind, f.key, f.staff ? at.staffId : null, f.card ? at.cardId : null, f.detail],
      );
      if (row) fresh.push(row.detail);
    }
    if (fresh.length) background(() => emailOwner(b, fresh));
  } catch (e) {
    console.error("[alerts]", e);
  }
}

/** At most one email a day. */
async function emailOwner(b: Business, details: string[]) {
  const o = await one<{ id: string; email: string }>(
    `update owners set alerts_emailed_at = now()
      where id = (select id from owners where business_id = $1 order by created_at limit 1)
        and (alerts_emailed_at is null or alerts_emailed_at < now() - interval '24 hours')
      returning id, email`,
    [b.id],
  );
  if (!o) return;
  await sendEmail(
    o.email,
    `${b.name}: something to check on the loyalty card`,
    [
      `Hi,`,
      ``,
      `iMor spotted something unusual at ${b.name}:`,
      ...details.map((d) => `- ${d}`),
      ``,
      `It may be nothing (a busy rush, or a mis-tap), but it's worth a quick look.`,
      `See it and reverse anything wrong here: ${appUrl()}/portal/staff`,
      ``,
      `iMor`,
    ].join("\n"),
  ).catch((e) => console.error("[alerts] email", e));
}

export const openAlerts = (businessId: string, limit = 20) =>
  q<Alert>(
    `select a.*, s.name as staff_name from alerts a left join staff s on s.id = a.staff_id
      where a.business_id = $1 and a.dismissed_at is null and a.created_at > now() - interval '30 days'
      order by a.created_at desc limit $2`,
    [businessId, limit],
  );

export async function dismissAlert(businessId: string, id: string) {
  await q("update alerts set dismissed_at = now() where id = $1 and business_id = $2", [id, businessId]);
}

/** Alert history for a date range (open and dismissed), newest first, paged. */
export const alertsIn = (businessId: string, from: string, to: string, limit = 25, offset = 0) =>
  q<Alert>(
    `select a.*, s.name as staff_name from alerts a left join staff s on s.id = a.staff_id
      where a.business_id = $1 and ${inRange("a.created_at", 2, 3)}
      order by a.created_at desc limit $4 offset $5`,
    [businessId, from, to, limit, offset],
  );
