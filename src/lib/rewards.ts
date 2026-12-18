import "server-only";
import { inRange } from "./date-range";
import { currentDeviceId } from "./actor";
import { q, tx, type Q } from "./db";
import type { Business } from "./store";
import { BIRTHDAY_PRESETS, REWARD_PRESETS, REFERRAL_PRESETS, SECOND_VISIT_PRESETS } from "./presets";

/**
 * Treats: one shared record for every reward a customer is given, whatever the reason
 * (personal treat from the shop, We miss you offer, later surprise or birthday treats).
 * Treats sit beside the stamp card and never change stamps, except "bonus stamp" treats,
 * which are added automatically at the customer's next scan.
 *
 * Safety: every write checks business_id (one shop can never touch another shop's treats),
 * issuing takes an idempotency key (a double tap issues once), and redeeming is a single
 * conditional update (a treat can only ever be used once, and never after it expires).
 */

export type RewardSource = "personal" | "welcome_back" | "surprise" | "birthday" | "referral" | "second_visit";

export type Reward = {
  id: string;
  business_id: string;
  card_id: string;
  source: RewardSource;
  title: string;
  message: string | null;
  terms: string | null;
  bonus_stamps: number;
  campaign_id: string | null;
  issued_at: string | Date;
  issued_by_staff: string | null;
  issued_by_owner: boolean;
  expires_at: string | Date | null;
  state: "available" | "redeemed" | "cancelled";
  redeemed_at: string | Date | null;
  usable_from: string | Date | null;
};

/** Who is acting: a staff member on the till, or the owner (staffId null). */
export type Actor = { staffId: string | null; owner: boolean };

export type RewardSettings = {
  personal: {
    enabled: boolean;
    /** Owner only, or owner and staff on the till. Custom treats are always owner only. */
    staffCanSend: boolean;
    presets: string[];
  };
  /** Surprise rewards (phase 2): random treats for regulars, from the treat list. */
  surprise: {
    enabled: boolean;
    minVisits: number;
    chancePct: number;
    cooldownDays: number;
    monthlyCap: number;
  };
  /** Second-visit reward (Standard): after the first visit, a treat for coming back within `days`. */
  secondVisit: { enabled: boolean; reward: string; days: number };
  /** Birthday treat (Premium): day + month only; once a year; valid for `validDays` from the birthday. */
  birthday: { enabled: boolean; reward: string; validDays: number };
  /** Refer a friend (Premium, off by default). Rewards only after the friend's visits on separate days. */
  referral: {
    enabled: boolean;
    reward: string;
    /** Qualifying visits the friend must make, each on a different day. */
    visitsRequired: number;
    /** Who gets the reward. */
    whoGets: "referrer" | "both";
    /** auto = given straight away; manual = owner approves each one. */
    approval: "auto" | "manual";
    /** Most rewarded referrals per customer per calendar month. */
    monthlyCap: number;
  };
};

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);

export function rewardSettings(b: Pick<Business, "kind"> & { rewards_settings?: unknown }): RewardSettings {
  let raw = (b.rewards_settings ?? {}) as Partial<RewardSettings> | string;
  if (typeof raw === "string") raw = JSON.parse(raw) as Partial<RewardSettings>; // tolerate drivers that hand jsonb back as text
  const presets = REWARD_PRESETS[b.kind as keyof typeof REWARD_PRESETS] ?? REWARD_PRESETS.other;
  return {
    personal: {
      enabled: raw.personal?.enabled ?? false,
      staffCanSend: raw.personal?.staffCanSend ?? false,
      presets: raw.personal?.presets?.length ? raw.personal.presets : [...presets],
    },
    surprise: {
      enabled: raw.surprise?.enabled ?? false,
      minVisits: clamp(raw.surprise?.minVisits, 3, 100, 10),
      chancePct: clamp(raw.surprise?.chancePct, 1, 100, 10),
      cooldownDays: clamp(raw.surprise?.cooldownDays, 7, 365, 60),
      monthlyCap: clamp(raw.surprise?.monthlyCap, 1, 200, 10),
    },
    secondVisit: {
      enabled: raw.secondVisit?.enabled ?? false,
      reward: raw.secondVisit?.reward?.trim() || SECOND_VISIT_PRESETS[b.kind as keyof typeof SECOND_VISIT_PRESETS] || SECOND_VISIT_PRESETS.other,
      days: [3, 7, 14].includes(raw.secondVisit?.days as number) ? (raw.secondVisit!.days as number) : 7,
    },
    birthday: {
      enabled: raw.birthday?.enabled ?? false,
      reward: raw.birthday?.reward?.trim() || BIRTHDAY_PRESETS[b.kind as keyof typeof BIRTHDAY_PRESETS] || BIRTHDAY_PRESETS.other,
      validDays: [7, 14, 30].includes(raw.birthday?.validDays as number) ? (raw.birthday!.validDays as number) : 14,
    },
    referral: {
      enabled: raw.referral?.enabled ?? false,
      reward: raw.referral?.reward?.trim() || REFERRAL_PRESETS[b.kind as keyof typeof REFERRAL_PRESETS] || REFERRAL_PRESETS.other,
      visitsRequired: clamp(raw.referral?.visitsRequired, 1, 20, 5),
      whoGets: raw.referral?.whoGets === "both" ? "both" : "referrer",
      approval: raw.referral?.approval === "manual" ? "manual" : "auto",
      monthlyCap: clamp(raw.referral?.monthlyCap, 1, 20, 3),
    },
  };
}

export async function saveRewardSettings(businessId: string, s: RewardSettings) {
  await q("update businesses set rewards_settings = ($2::text)::jsonb where id = $1", [businessId, JSON.stringify(s)]);
}

/** Can this person send a treat from the till right now? */
export function canSendTreat(s: RewardSettings, actor: Actor) {
  return s.personal.enabled && (actor.owner || s.personal.staffCanSend);
}

const AVAILABLE = "state = 'available' and (expires_at is null or expires_at > now())";
/** Available AND usable today (second-visit treats only work from the next day). */
const USABLE = `${AVAILABLE} and (usable_from is null or usable_from <= now())`;

/** Treats a customer can use now, oldest first. */
export async function availableRewards(cardId: string, t: Q = q, opts: { usableNow?: boolean } = {}) {
  return t<Reward>(`select * from rewards where card_id = $1 and ${opts.usableNow ? USABLE : AVAILABLE} order by issued_at`, [cardId]);
}

/** End of the day N days from now, in UK time (so "1 week" means until closing that day, not a random hour). */
const EXPIRY_SQL = `case when $1::int < 0 then null
  else ((now() at time zone 'Europe/London')::date + $1::int + 1)::timestamp at time zone 'Europe/London' - interval '1 second' end`;

export type IssueInput = {
  cardId: string;
  source: RewardSource;
  title: string;
  message?: string | null;
  terms?: string | null;
  bonusStamps?: number;
  expiresInDays?: number | null; // null = no expiry
  campaignId?: string | null;
  idemKey?: string | null;
  /** Only usable from the next UK day (second-visit treat: needs a later visit). */
  fromTomorrow?: boolean;
};

/** Issue a treat. Returns the treat, or the existing one if this idempotency key was already used. */
export async function issueReward(b: Business, input: IssueInput, actor: Actor, t?: Q): Promise<Reward | null> {
  const run = async (tt: Q) => {
    const [card] = await tt<{ id: string }>("select id from cards where id = $1 and business_id = $2", [input.cardId, b.id]);
    if (!card) return null;
    if (input.idemKey) {
      const [dup] = await tt<Reward>("select * from rewards where idem_key = $1 and business_id = $2", [input.idemKey, b.id]);
      if (dup) return dup;
    }
    const days = input.expiresInDays;
    const [r] = await tt<Reward>(
      `insert into rewards (business_id, card_id, source, title, message, terms, bonus_stamps, campaign_id, idem_key,
                            issued_by_staff, issued_by_owner, expires_at, usable_from, issued_by_device)
       values ($2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, ${EXPIRY_SQL},
               case when $13::boolean then ((now() at time zone 'Europe/London')::date + 1)::timestamp at time zone 'Europe/London' end, $14)
       on conflict (idem_key) do nothing
       returning *`,
      [
        days == null ? -1 : days,
        b.id,
        input.cardId,
        input.source,
        input.title.trim().slice(0, 60),
        input.message?.trim().slice(0, 300) || null,
        input.terms?.trim().slice(0, 200) || null,
        input.bonusStamps ?? 0,
        input.campaignId ?? null,
        input.idemKey ?? null,
        actor.staffId,
        actor.owner,
        Boolean(input.fromTomorrow),
        actor.owner ? null : currentDeviceId(),
      ],
    );
    if (!r && input.idemKey) {
      const [dup] = await tt<Reward>("select * from rewards where idem_key = $1 and business_id = $2", [input.idemKey, b.id]);
      return dup ?? null;
    }
    return r ?? null;
  };
  return t ? run(t) : tx(run);
}

/** Mark one treat used. Only works once, only before it expires, only for this shop. */
export async function redeemReward(b: Business, rewardId: string, actor: Actor) {
  return tx(async (t) => {
    const [r] = await t<Reward>(
      `update rewards set state = 'redeemed', redeemed_at = now(), redeemed_by_staff = $3, redeemed_by_owner = $4, redeemed_by_device = $5
        where id = $1 and business_id = $2 and ${USABLE}
        returning *`,
      [rewardId, b.id, actor.staffId, actor.owner, currentDeviceId()],
    );
    if (r?.campaign_id) {
      await t("update campaign_recipients set offer_used_at = now() where campaign_id = $1 and card_id = $2 and offer_used_at is null", [
        r.campaign_id,
        r.card_id,
      ]);
    }
    return r ?? null;
  });
}

/** Owner correction: withdraw a treat given by mistake. Kept in the record, never deleted. */
export async function cancelReward(b: Business, rewardId: string, note: string) {
  const [r] = await q<Reward>(
    `update rewards set state = 'cancelled', cancelled_at = now(), cancel_note = $3
      where id = $1 and business_id = $2 and state = 'available' returning *`,
    [rewardId, b.id, note.slice(0, 200) || "Withdrawn by owner"],
  );
  return r ?? null;
}

/** At a scan: use any "bonus stamp" treats (inside the stamp transaction). Returns how many stamps to add. */
export async function takeBonusRewards(t: Q, b: Business, cardId: string, actor: Actor) {
  const rows = await t<Reward>(
    `update rewards set state = 'redeemed', redeemed_at = now(), redeemed_by_staff = $3, redeemed_by_owner = $4, redeemed_by_device = $5
      where card_id = $1 and business_id = $2 and bonus_stamps > 0 and ${AVAILABLE}
      returning *`,
    [cardId, b.id, actor.staffId, actor.owner, currentDeviceId()],
  );
  for (const r of rows) {
    if (r.campaign_id) {
      await t("update campaign_recipients set offer_used_at = now() where campaign_id = $1 and card_id = $2 and offer_used_at is null", [
        r.campaign_id,
        r.card_id,
      ]);
    }
  }
  return { stamps: rows.reduce((n, r) => n + r.bonus_stamps, 0), titles: rows.map((r) => r.title) };
}

export const SOURCE_LABEL: Record<string, string> = {
  personal: "Personal treats",
  surprise: "Surprise rewards",
  birthday: "Birthday rewards",
  second_visit: "Second-visit rewards",
  welcome_back: "We miss you offers",
  referral: "Refer a friend",
};

/**
 * Reward counts for the owner over a UK date range. "Waiting" and "expired unused" are as of now.
 * Full-card loyalty rewards come from redeem events (not undone); treats from the rewards table.
 */
export async function rewardStats(businessId: string, from: string, to: string) {
  const [s] = await q<{ issued: number; available: number; redeemed: number; expired: number; full_cards: number }>(
    `select
       count(*) filter (where ${inRange("issued_at", 2, 3)})::int as issued,
       count(*) filter (where ${AVAILABLE})::int as available,
       count(*) filter (where state = 'redeemed' and ${inRange("redeemed_at", 2, 3)})::int as redeemed,
       count(*) filter (where state = 'available' and expires_at <= now())::int as expired,
       (select count(*)::int from events e where e.business_id = $1 and e.kind = 'redeem' and not e.undone and ${inRange("e.created_at", 2, 3)}) as full_cards
     from rewards where business_id = $1`,
    [businessId, from, to],
  );
  const bySource = await q<{ source: string; issued: number; redeemed: number }>(
    `select source,
            count(*) filter (where ${inRange("issued_at", 2, 3)})::int as issued,
            count(*) filter (where state = 'redeemed' and ${inRange("redeemed_at", 2, 3)})::int as redeemed
       from rewards where business_id = $1 group by source order by source`,
    [businessId, from, to],
  );
  return { ...s, bySource: bySource.filter((r) => r.issued + r.redeemed > 0) };
}

/** Text for wallet passes and the card page: "Free cookie · until 24 Dec". */
export function rewardLine(r: Pick<Reward, "title" | "expires_at">) {
  if (!r.expires_at) return r.title;
  return `${r.title} · until ${new Date(r.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}`;
}
