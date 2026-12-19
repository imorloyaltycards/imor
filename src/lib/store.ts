import "server-only";
import { currentDeviceId } from "./actor";
import { one, q, tx, type Q } from "./db";
import { newCardCode, newTotpSecret, verifyTotp } from "./crypto";
import { addVisit, applyRuleChange, checkStamp, type Progress, type Rules } from "./loyalty";
import { onCardChanged } from "./wallet";
import { RESERVED_SLUGS } from "./presets";
import { track, trackNow } from "./metrics";
import { takeBonusRewards } from "./rewards";
import { rewardReferralOnVisit } from "./referral";
import { maybeSurprise } from "./surprise";
import { issueBirthdayIfDue, maybeSecondVisit } from "./occasions";
import { rewardSettings } from "./rewards";
const rewardSettingsDays = (b: Business) => rewardSettings(b).secondVisit.days;
import { checkSuspicious } from "./alerts";

export type Business = {
  id: string;
  slug: string;
  switch_staff?: boolean;
  name: string;
  kind: string;
  logo_url: string | null;
  brand_color: string;
  accent_color: string;
  reward_text: string;
  mode: "stamps" | "points";
  stamps_required: number;
  approval_mode?: "auto" | "staff";
  qualify_kind?: "any" | "item" | "min_spend";
  qualify_item?: string | null;
  qualify_min_pence?: number | null;
  programme_terms?: string | null;
  open_days?: number;
  timezone?: string;
  winback_cooldown_days?: number;
  points_per_visit: number;
  points_required: number;
  max_stamps_per_day: number;
  stamp_gap_minutes: number;
  welcome_stamps: number;
  welcome_points: number;
  stamps_per_visit: number;
  rewards_settings: unknown;
  name_style: unknown;
  stamp_icon: string | null;
  design_version: number;
  plan: string;
  premium_until: string | Date | null;
  price_locked: boolean;
  report_sent_month: string | null;
  status: "trial" | "active" | "restricted";
  trial_ends_at: string | Date;
  free_customer_cap: number | null;
  price_pence: number;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  created_at: string | Date;
};

export type Card = {
  id: string;
  business_id: string;
  code: string;
  totp_secret: string;
  first_name: string;
  email: string | null;
  email_verified: boolean;
  stamps: number;
  points: number;
  rewards_available: number;
  rewards_redeemed: number;
  total_visits: number;
  last_visit_at: string | Date | null;
  wallet: "google" | "apple" | null;
  apple_auth_token: string | null;
  message: string | null;
  messages_opt_out: boolean;
  message_quiet?: boolean;
  marketing_ok: boolean;
  ref_code: string | null;
  referred_by: string | null;
  referral_state: string | null;
  device_id: string | null;
  phone: string | null;
  phone_verified: boolean;
  phone_verified_at: string | Date | null;
  phone_verify_method: string | null;
  verify_snoozed_until: string | Date | null;
  birthday_day: number | null;
  birthday_month: number | null;
  birthday_set_at: string | Date | null;
  birthday_prompt_done: boolean;
  customer_id: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

export const rulesOf = (b: Business): Rules => ({
  mode: b.mode,
  stamps_required: b.stamps_required,
  stamps_per_visit: b.stamps_per_visit ?? 1,
  points_per_visit: b.points_per_visit,
  points_required: b.points_required,
  max_stamps_per_day: b.max_stamps_per_day,
  stamp_gap_minutes: b.stamp_gap_minutes,
});

const progressOf = (c: Card): Progress => ({
  stamps: c.stamps,
  points: c.points,
  rewards_available: c.rewards_available,
});

// ---------- Businesses ----------

export const getBusinessBySlug = (slug: string) =>
  one<Business>("select * from businesses where slug = $1", [slug.toLowerCase()]);

export const getBusiness = (id: string) => one<Business>("select * from businesses where id = $1", [id]);

export function slugify(name: string) {
  return name
    .normalize("NFKD") // "Café" -> "Cafe" + accent mark, which is then dropped
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export async function uniqueSlug(name: string) {
  const base = slugify(name) || "shop";
  for (let i = 0; i < 50; i++) {
    const s = i === 0 ? base : `${base}-${i + 1}`;
    if (!RESERVED_SLUGS.has(s) && !(await getBusinessBySlug(s))) return s;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Can new customers join right now? Existing cards always keep working. */
export async function joinStatus(b: Business): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (effectiveStatus(b) === "restricted") return { ok: false, reason: "paused" };
  if (b.free_customer_cap != null && b.status !== "active") {
    const n = await customerCount(b.id);
    if (n >= b.free_customer_cap) return { ok: false, reason: "full" };
  }
  return { ok: true };
}

/** A trial that has run out without a subscription counts as restricted. */
export function effectiveStatus(b: Business): Business["status"] {
  if (b.status === "trial" && new Date(b.trial_ends_at).getTime() < Date.now()) return "restricted";
  return b.status;
}

export function trialDaysLeft(b: Business) {
  return Math.max(0, Math.ceil((new Date(b.trial_ends_at).getTime() - Date.now()) / 86_400_000));
}

export async function customerCount(businessId: string) {
  const r = await one<{ n: number }>("select count(*)::int as n from cards where business_id = $1", [businessId]);
  return r?.n ?? 0;
}

// ---------- Cards ----------

export async function createCard(
  b: Business,
  firstName: string,
  opts: { referredBy?: string | null; referralState?: string | null; deviceId?: string | null; phone?: string | null; marketing?: boolean } = {},
): Promise<Card> {
  const name = firstName.trim().replace(/\s+/g, " ").slice(0, 30);
  const card = await tx(async (t) => {
    const [c] = await t<Card>(
      `insert into cards (business_id, code, totp_secret, first_name, referred_by, referral_state, device_id, phone, marketing_ok)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
      [b.id, newCardCode(), newTotpSecret(), name, opts.referredBy ?? null, opts.referralState ?? null, opts.deviceId ?? null, opts.phone ?? null, Boolean(opts.marketing)],
    );
    await t(`insert into events (business_id, card_id, kind) values ($1, $2, 'join')`, [b.id, c.id]);
    const headStart = b.mode === "points" ? (b.welcome_points ?? 0) : 0;
    if (b.mode === "stamps" && b.welcome_stamps > 0 && b.stamps_required > 1) {
      // Free stamps for joining: exactly that many stamps (whatever "stamps per purchase" is).
      let p = progressOf(c);
      // Never a full card on joining: at most one short of the reward.
      const free = Math.min(b.welcome_stamps, Math.max(0, b.stamps_required - 1));
      p = addVisit(p, { ...rulesOf(b), stamps_per_visit: free });
      const [u] = await t<Card>(
        `update cards set stamps=$2, points=$3, rewards_available=$4 where id=$1 returning *`,
        [c.id, p.stamps, p.points, p.rewards_available],
      );
      await t(
        `insert into events (business_id, card_id, kind, stamps_delta, note, unit, units) values ($1,$2,'stamp',$3,'welcome bonus','stamps',$3)`,
        [b.id, c.id, p.stamps],
      );
      return u;
    }
    if (headStart > 0) {
      // Points cards: a head start in points (not counted as visits).
      const pts = Math.min(headStart, Math.max(0, b.points_required - 1));
      const [u] = await t<Card>(`update cards set points=$2 where id=$1 returning *`, [c.id, pts]);
      await t(`insert into events (business_id, card_id, kind, points_delta, note, unit, units) values ($1,$2,'stamp',$3,'welcome bonus','points',$3)`, [b.id, c.id, pts]);
      return u;
    }
    return c;
  });
  return card;
}

export const getCard = (id: string) =>
  /^[0-9a-f-]{36}$/i.test(id) ? one<Card>("select * from cards where id = $1", [id]) : Promise.resolve(null);

export async function setCardWallet(cardId: string, wallet: "google" | "apple") {
  await q("update cards set wallet = $2 where id = $1", [cardId, wallet]);
}

// ---------- Staff actions ----------

export type ScanResult =
  | { ok: true; card: Card; eventId: string; rewardJustEarned: boolean; bonusApplied?: string; referral?: string; surprise?: string; secondVisit?: string; birthday?: string }
  | { ok: false; error: "not_found" | "expired_code" | "already_today" | "too_soon" | "no_recent_visit"; card?: Card; minutesLeft?: number; undoEventId?: string };

/**
 * Parse what the staff scanner read. Formats:
 *   IMOR:<code>:<totp>  (Google Wallet rotating QR)
 *   IMOR:<code>         (Apple Wallet / web card)
 *   <code>              (typed by hand)
 */
export function parseScan(raw: string) {
  const s = raw.trim().toUpperCase();
  const m = s.match(/^(?:IMOR:)?([A-Z2-9]{4}-?[A-Z2-9]{4})(?::(\d{6,8}))?$/);
  if (!m) return null;
  const code = m[1].includes("-") ? m[1] : `${m[1].slice(0, 4)}-${m[1].slice(4)}`;
  return { code, otp: m[2] ?? null };
}

export async function findCardForStaff(businessId: string, raw: string) {
  const parsed = parseScan(raw);
  if (!parsed) return { card: null, otpOk: false };
  const card = await one<Card>("select * from cards where business_id = $1 and code = $2", [businessId, parsed.code]);
  if (!card) return { card: null, otpOk: false };
  // Google cards show a code that changes every 30s; a screenshot of it stops working.
  const otpOk = card.wallet !== "google" || (parsed.otp != null && verifyTotp(card.totp_secret, parsed.otp));
  return { card, otpOk };
}

/** Stamps earned today (UK day) and minutes since the last one, ignoring undone stamps and the welcome bonus. */
async function recentStamps(t: Q, cardId: string) {
  const r = await t<{ n: number; mins: number | null }>(
    `select count(*) filter (where (created_at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date)::int as n,
            (extract(epoch from now() - max(created_at)) / 60)::float8 as mins
       from events
      where card_id = $1 and kind = 'stamp' and not undone and note is distinct from 'welcome bonus'`,
    [cardId],
  );
  return { today: r[0]?.n ?? 0, minutesSinceLast: r[0]?.mins == null ? null : Number(r[0].mins) };
}

/** How long after a scan staff can still tap "+1" for the same purchase. */
const SAME_VISIT_MINUTES = 10;

/** Add one stamp inside a transaction, checking the shop's limits. */
async function addStamp(b: Business, cardId: string, staffId: string | null, sameVisit: boolean, scannedAt?: Date) {
  const res = await tx(async (t) => {
    const [c] = await t<Card>("select * from cards where id = $1 and business_id = $2 for update", [cardId, b.id]);
    if (!c) return { ok: false as const, error: "not_found" as const };
    if (scannedAt) {
      // Staff approval: one confirm per scan. A second tap (or a replayed request) adds nothing.
      const [dup] = await t<{ id: string }>(
        `select id from events where card_id = $1 and kind = 'stamp' and not undone and note is distinct from 'welcome bonus'
           and created_at >= $2 order by created_at desc limit 1`,
        [c.id, scannedAt],
      );
      if (dup) return { ok: false as const, error: "already_today" as const, card: c, undoEventId: dup.id };
    }
    const recent = await recentStamps(t, c.id);
    if (sameVisit && (recent.minutesSinceLast == null || recent.minutesSinceLast > SAME_VISIT_MINUTES)) {
      return { ok: false as const, error: "no_recent_visit" as const, card: c };
    }
    const check = checkStamp(recent.today, recent.minutesSinceLast, rulesOf(b), { sameVisit });
    if (!check.ok) {
      // Still let staff undo the last stamp if it was a mistake (same 15-minute window as undo()).
      const [last] = await t<{ id: string }>(
        `select id from events where card_id = $1 and kind = 'stamp' and not undone and note is distinct from 'welcome bonus'
           and created_at > now() - interval '15 minutes' order by created_at desc limit 1`,
        [c.id],
      );
      return check.reason === "too_soon"
        ? { ok: false as const, error: "too_soon" as const, card: c, minutesLeft: check.minutesLeft, undoEventId: last?.id }
        : { ok: false as const, error: "already_today" as const, card: c, undoEventId: last?.id };
    }
    const before = progressOf(c);
    let after = addVisit(before, rulesOf(b));
    // Treats worth bonus stamps (e.g. a We miss you offer) are used up automatically at the next real visit.
    const bonus = sameVisit ? null : await takeBonusRewards(t, b, c.id, { staffId, owner: staffId == null && currentDeviceId() == null });
    // Refer a friend: reward once the friend has made enough visits on separate days (checks inside).
    const referral = sameVisit ? null : await rewardReferralOnVisit(t, b, c, staffId);
    // Surprise rewards: a random treat for regulars (owner's odds and limits).
    const surprise = sameVisit ? null : await maybeSurprise(t, b, c, staffId);
    // Second-visit reward: after the very first visit (usable from tomorrow).
    const secondVisit = sameVisit ? null : await maybeSecondVisit(t, b, c, staffId);
    // Birthday treat, if it's their birthday window and it wasn't given yet this year.
    const birthday = sameVisit ? null : await issueBirthdayIfDue(b, c, t);
    if (bonus) for (let i = 0; i < bonus.stamps; i++) after = addVisit(after, rulesOf(b));
    const [u] = await t<Card>(
      `update cards set stamps=$2, points=$3, rewards_available=$4, total_visits = total_visits + $5, last_visit_at = now(),
         message = case when $5 = 1 then null else message end
       where id = $1 returning *`,
      [c.id, after.stamps, after.points, after.rewards_available, sameVisit ? 0 : 1],
    );
    if (!sameVisit) {
      // Results for the owner: who came back after a message (within 30 days of it).
      await t(
        `update campaign_recipients set came_back_at = now()
          where card_id = $1 and came_back_at is null and sent_at > now() - interval '30 days'`,
        [c.id],
      );
    }
    const [e] = await t<{ id: string }>(
      `insert into events (business_id, card_id, staff_id, kind, stamps_delta, points_delta, rewards_delta, note, device_id, unit, units)
       values ($1,$2,$3,'stamp',$4,$5,$6,$7,$8,$9,$10) returning id`,
      [
        b.id, c.id, staffId,
        after.stamps - before.stamps, after.points - before.points, after.rewards_available - before.rewards_available,
        sameVisit ? "extra stamp" : null, currentDeviceId(),
        // What was actually awarded, in the card's unit at the time (kept even if the business later switches type).
        b.mode === "points" ? "points" : "stamps",
        b.mode === "points"
          ? after.points - before.points + (after.rewards_available - before.rewards_available) * b.points_required
          : after.stamps - before.stamps + (after.rewards_available - before.rewards_available) * b.stamps_required,
      ],
    );
    return {
      ok: true as const,
      card: u,
      eventId: e.id,
      rewardJustEarned: after.rewards_available > before.rewards_available,
      bonusApplied: bonus?.stamps ? bonus.titles.join(", ") : undefined,
      referral: referral
        ? `${referral.referrerReward.title} for ${referral.referrer.first_name}${referral.friendReward ? ` and ${c.first_name}` : ""}`
        : undefined,
      referralOutcome: referral,
      surprise: surprise?.title,
      secondVisit: secondVisit ? `${secondVisit.title} (from tomorrow, for ${rewardSettingsDays(b)} days)` : undefined,
      birthday: birthday && birthday.issued_at && Date.now() - new Date(birthday.issued_at).getTime() < 60_000 ? birthday.title : undefined,
    };
  });
  if (res.ok) {
    await onCardChanged(b, res.card);
    if (res.referralOutcome) {
      const { notifyCustomer } = await import("./notify");
      const o = res.referralOutcome;
      await notifyCustomer(b, o.referrer, `Thanks for recommending us to ${res.card.first_name}! 🎁`, o.referrerReward);
    }
  } else await trackNow("scan_failed", b.id, "card" in res && res.card ? res.card.id : null, res.error, staffId);
  await checkSuspicious(b, { cardId: "card" in res && res.card ? res.card.id : null, staffId });
  return res as ScanResult;
}

/** Staff tap "+1" after a scan: another stamp for the same purchase (e.g. coffees for friends). */
export async function stampExtra(b: Business, cardId: string, staffId: string | null): Promise<ScanResult> {
  return addStamp(b, cardId, staffId, true);
}

export async function stamp(b: Business, raw: string, staffId: string | null): Promise<ScanResult> {
  const { card, otpOk } = await findCardForStaff(b.id, raw);
  if (!card) {
    track("scan_failed", b.id, null, "not_found", staffId);
    return { ok: false, error: "not_found" };
  }
  if (!otpOk) {
    track("scan_failed", b.id, card.id, "expired_code", staffId);
    return { ok: false, error: "expired_code", card };
  }

  return addStamp(b, card.id, staffId, false);
}

/**
 * Staff approval mode: identify the card and check the limits, but add nothing yet.
 * Staff then see the qualifying terms and tap "Confirm & add". The limits are checked again on confirm.
 */
export async function checkScan(b: Business, raw: string, staffId: string | null): Promise<{ ok: true; card: Card } | Extract<ScanResult, { ok: false }>> {
  const { card, otpOk } = await findCardForStaff(b.id, raw);
  if (!card) {
    track("scan_failed", b.id, null, "not_found", staffId);
    return { ok: false, error: "not_found" };
  }
  if (!otpOk) {
    track("scan_failed", b.id, card.id, "expired_code", staffId);
    return { ok: false, error: "expired_code", card };
  }
  return checkCard(b, card, staffId);
}

/** Can this card take a stamp now? Adds nothing. Used by staff approval and by phone-number lookup. */
export async function checkCard(b: Business, card: Card, staffId: string | null): Promise<{ ok: true; card: Card } | Extract<ScanResult, { ok: false }>> {
  const recent = await recentStamps(q, card.id);
  const check = checkStamp(recent.today, recent.minutesSinceLast, rulesOf(b), { sameVisit: false });
  if (check.ok) return { ok: true, card };
  const [last] = await q<{ id: string }>(
    `select id from events where card_id = $1 and kind = 'stamp' and not undone and note is distinct from 'welcome bonus'
       and created_at > now() - interval '15 minutes' order by created_at desc limit 1`,
    [card.id],
  );
  track("scan_failed", b.id, card.id, check.reason, staffId);
  return check.reason === "too_soon"
    ? { ok: false, error: "too_soon", card, minutesLeft: check.minutesLeft, undoEventId: last?.id }
    : { ok: false, error: "already_today", card, undoEventId: last?.id };
}

/** Staff approval mode: staff confirmed a qualifying purchase for a card they just scanned. */
export async function confirmStamp(b: Business, cardId: string, staffId: string | null, scannedAt: Date): Promise<ScanResult> {
  return addStamp(b, cardId, staffId, false, scannedAt);
}

export async function redeem(b: Business, cardId: string, staffId: string | null) {
  const res = await tx(async (t) => {
    const [c] = await t<Card>("select * from cards where id = $1 and business_id = $2 for update", [cardId, b.id]);
    if (!c || c.rewards_available < 1) return null;
    const [u] = await t<Card>(
      `update cards set rewards_available = rewards_available - 1, rewards_redeemed = rewards_redeemed + 1
       where id = $1 returning *`,
      [c.id],
    );
    const [e] = await t<{ id: string }>(
      `insert into events (business_id, card_id, staff_id, kind, rewards_delta, device_id) values ($1,$2,$3,'redeem',-1,$4) returning id`,
      [b.id, c.id, staffId, currentDeviceId()],
    );
    return { card: u, eventId: e.id };
  });
  if (res) await onCardChanged(b, res.card);
  return res;
}

/**
 * Undo a stamp or redemption. Staff (and the owner on the till) can undo within 15 minutes of a mis-tap.
 * The owner can also reverse one from the last 30 days on the customer's page, with a reason. Both are kept on record.
 */
export async function undo(b: Business, eventId: string, by: { staffId: string | null; owner?: boolean; reason?: string } = { staffId: null }) {
  const window = by.owner && by.reason !== undefined ? "30 days" : "15 minutes";
  const res = await tx(async (t) => {
    const [e] = await t<{ id: string; card_id: string; kind: string; note: string | null; stamps_delta: number; points_delta: number; rewards_delta: number }>(
      `select * from events where id = $1 and business_id = $2 and not undone
         and kind in ('stamp','redeem') and coalesce(note, '') <> 'welcome bonus'
         and created_at > now() - interval '${window}' for update`,
      [eventId, b.id],
    );
    if (!e) return null;
    const [u] = await t<Card>(
      `update cards set stamps = greatest(0, stamps - $2), points = greatest(0, points - $3),
         rewards_available = greatest(0, rewards_available - $4),
         rewards_redeemed = rewards_redeemed - case when $5 = 'redeem' then 1 else 0 end,
         total_visits = total_visits - case when $5 = 'stamp' and $6::text is distinct from 'extra stamp' then 1 else 0 end
       where id = $1 returning *`,
      [e.card_id, e.stamps_delta, e.points_delta, e.rewards_delta, e.kind, e.note],
    );
    await t("update events set undone = true where id = $1", [e.id]);
    await t(`insert into events (business_id, card_id, staff_id, kind, note, by_owner, reason, device_id) values ($1,$2,$3,'undo',$4,$5,$6,$7)`, [
      b.id,
      e.card_id,
      by.staffId,
      e.id,
      Boolean(by.owner),
      by.reason?.trim().slice(0, 200) || null,
      by.owner ? null : currentDeviceId(),
    ]);
    return u;
  });
  if (res) await onCardChanged(b, res);
  if (res && by.staffId) await checkSuspicious(b, { cardId: res.id, staffId: by.staffId });
  return res;
}

// ---------- Owner actions ----------

/** Change the rules and re-apply everyone's progress without taking anything away. */
/** What a rule change would do to existing cards, without changing anything (shown to the owner first). */
export async function previewRuleChange(b: Business, next: Rules) {
  const from = rulesOf(b);
  const cards = await q<Card>("select * from cards where business_id = $1 order by last_visit_at desc nulls last, created_at desc", [b.id]);
  const label = (p: Progress, r: Rules) =>
    (r.mode === "stamps" ? `${p.stamps} of ${r.stamps_required} stamps` : `${p.points} of ${r.points_required} points`) +
    (p.rewards_available ? ` + ${p.rewards_available} reward${p.rewards_available === 1 ? "" : "s"} ready` : "");
  let affected = 0;
  let unlocks = 0;
  const samples: { name: string; before: string; after: string }[] = [];
  for (const c of cards) {
    const before = progressOf(c);
    if (before.stamps === 0 && before.points === 0 && before.rewards_available === 0) continue;
    affected++;
    const after = applyRuleChange(before, from, next);
    unlocks += after.rewards_available - before.rewards_available;
    if (samples.length < 3) samples.push({ name: c.first_name, before: label(before, from), after: label(after, next) });
  }
  const rate =
    from.mode === "stamps" && next.mode === "points"
      ? (from.stamps_per_visit ?? 1) > 1
        ? `Every ${from.stamps_per_visit} stamps become ${next.points_per_visit} points (rounded up)`
        : `Each stamp becomes ${next.points_per_visit} points`
      : from.mode === "points" && next.mode === "stamps"
        ? `Every ${from.points_per_visit} points become ${next.stamps_per_visit ?? 1} stamp${(next.stamps_per_visit ?? 1) === 1 ? "" : "s"} (rounded up)`
        : "";
  return { cards: affected, unlocks, samples, from: from.mode, to: rate };
}

export async function changeRules(b: Business, next: Rules) {
  const from = rulesOf(b);
  const changed: Card[] = [];
  await tx(async (t) => {
    await t(
      `update businesses set mode=$2, stamps_required=$3, points_per_visit=$4, points_required=$5, max_stamps_per_day=$6, stamp_gap_minutes=$7, stamps_per_visit=$8 where id=$1`,
      [b.id, next.mode, next.stamps_required, next.points_per_visit, next.points_required, next.max_stamps_per_day, next.stamp_gap_minutes, next.stamps_per_visit ?? 1],
    );
    const cards = await t<Card>("select * from cards where business_id = $1 for update", [b.id]);
    for (const c of cards) {
      const before = progressOf(c);
      const after = applyRuleChange(before, from, next);
      if (after.stamps === before.stamps && after.points === before.points && after.rewards_available === before.rewards_available) continue;
      const [u] = await t<Card>(
        `update cards set stamps=$2, points=$3, rewards_available=$4 where id=$1 returning *`,
        [c.id, after.stamps, after.points, after.rewards_available],
      );
      await t(
        `insert into events (business_id, card_id, kind, stamps_delta, points_delta, rewards_delta, note)
         values ($1,$2,'rule_change',$3,$4,$5,'rules changed by owner')`,
        [b.id, c.id, after.stamps - before.stamps, after.points - before.points, after.rewards_available - before.rewards_available],
      );
      changed.push(u);
    }
  });
  const fresh = (await getBusiness(b.id))!;
  await Promise.all(changed.map((c) => onCardChanged(fresh, c)));
  return changed.length;
}

export async function dashboardStats(businessId: string) {
  const r = await one<{
    customers: number;
    visits_today: number;
    visits_week: number;
    rewards_week: number;
    returning_30: number;
    new_week: number;
  }>(
    `select
       (select count(*)::int from cards where business_id = $1) as customers,
       (select count(*)::int from events where business_id = $1 and kind='stamp' and not undone
          and (created_at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date) as visits_today,
       (select count(*)::int from events where business_id = $1 and kind='stamp' and not undone and created_at > now() - interval '7 days') as visits_week,
       (select count(*)::int from events where business_id = $1 and kind='redeem' and not undone and created_at > now() - interval '7 days') as rewards_week,
       (select count(*)::int from cards where business_id = $1 and total_visits >= 2 and last_visit_at > now() - interval '30 days') as returning_30,
       (select count(*)::int from cards where business_id = $1 and created_at > now() - interval '7 days') as new_week`,
    [businessId],
  );
  return r!;
}

export const recentCustomers = (businessId: string, limit = 100) =>
  q<Card>(
    `select * from cards where business_id = $1 order by coalesce(last_visit_at, created_at) desc limit $2`,
    [businessId, limit],
  );
