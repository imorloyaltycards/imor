import "server-only";
import crypto from "node:crypto";
import { one, q, tx, type Q } from "./db";
import type { Business, Card } from "./store";
import { issueReward, rewardSettings, type Reward } from "./rewards";
import { hasFeature } from "./plan";
import { phoneVerification } from "./platform";

/**
 * Refer a friend (Asif, 18 Dec 2026): optional, Premium, off by default.
 *
 * 1. Every customer has a personal invite link: imor.co.uk/<shop>?r=<ref_code>. The ref code is NOT the card's scan
 *    code, so sharing the link never lets anyone collect stamps on the sharer's card.
 * 2. Joining through the link gives nobody anything.
 * 3. Once the friend has made the owner's number of qualifying visits (real till scans, each on a different UK day;
 *    welcome stamps, "+1 extra" stamps and reward redemptions don't count), the reward is given to the referrer
 *    (or both, if the owner chose that). Automatically, or after the owner approves it.
 *
 * Safeguards, using what iMor knows about a customer (first name, optional verified email, the phone that joined):
 * - Only a brand-new card can be referred (a phone that already has a card here goes straight to it).
 * - No referring yourself: same phone, or the same first name as the referrer, doesn't count.
 * - A card can only ever have one referrer.
 * - If the friend later verifies an email that another card here already uses, it doesn't count (existing customer).
 * - The referrer must have visited at least once, and gets at most N referral rewards a month (owner sets N).
 * - Lots of joins through one link get flagged to the owner.
 * - The friend's mobile can't match the referrer's or any existing card here (unverified, so a soft check only).
 * - Once mobile verification is switched on (platform), rewards wait until both numbers are verified.
 * Honest limit: without the till, iMor can't tell a brand-new customer from a regular who never had a card.
 */

const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
const newRefCode = () => Array.from(crypto.randomBytes(8), (x) => ABC[x % ABC.length]).join("");

/** The card's invite code, made the first time it's needed. */
export async function refCodeFor(c: Pick<Card, "id" | "ref_code">): Promise<string> {
  if (c.ref_code) return c.ref_code;
  for (let i = 0; i < 3; i++) {
    const r = await one<{ ref_code: string }>("update cards set ref_code = coalesce(ref_code, $2) where id = $1 returning ref_code", [
      c.id,
      newRefCode(),
    ]).catch(() => null); // unique clash: try another
    if (r) return r.ref_code;
  }
  throw new Error("could not make a referral code");
}

export async function findReferrer(b: Business, code: unknown) {
  if (typeof code !== "string" || !/^[a-z2-9]{8}$/.test(code)) return null;
  return one<Card>("select * from cards where business_id = $1 and ref_code = $2", [b.id, code]);
}

export const referralsOn = (b: Business) => hasFeature(b, "referrals") && rewardSettings(b).referral.enabled;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Decide at join time whether this referral can count later. */
export function referralAtJoin(b: Business, referrer: Card | null, deviceId: string | null, friendName: string, phoneTaken = false, phone: string | null = null) {
  if (!referrer || !referralsOn(b)) return { referredBy: null, state: null };
  if (phone && referrer.phone === phone) return { referredBy: referrer.id, state: "refused:same_phone" };
  if (phoneTaken) return { referredBy: referrer.id, state: "refused:existing_customer" };
  if (deviceId && referrer.device_id && deviceId === referrer.device_id) return { referredBy: referrer.id, state: "refused:same_phone" };
  if (sameName(friendName, referrer.first_name)) return { referredBy: referrer.id, state: "refused:same_name" };
  return { referredBy: referrer.id, state: "pending" };
}

/** Flag a link that's bringing in a lot of joins (could be one person making cards). */
export async function flagBusyLink(b: Business, referrer: Card) {
  const s = rewardSettings(b).referral;
  const [r] = await q<{ n: number; month: string }>(
    `select count(*)::int as n, to_char(now() at time zone 'Europe/London', 'YYYY-MM') as month from cards
      where referred_by = $1 and created_at >= date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London'`,
    [referrer.id],
  );
  if (r.n < s.monthlyCap + 2) return;
  await q(
    `insert into alerts (business_id, kind, key, card_id, detail) values ($1, 'referral_many', $2, $3, $4)
     on conflict (business_id, key) do update set detail = excluded.detail`,
    [b.id, `referral_many:${referrer.id}:${r.month}`, referrer.id, `${r.n} people joined through ${referrer.first_name}'s invite link this month.`],
  );
}

/** Distinct UK days with a qualifying visit, counting today's visit that is being recorded right now. */
async function visitDays(t: Q, cardId: string) {
  const [r] = await t<{ n: number }>(
    `select count(distinct d)::int as n from (
       select (created_at at time zone 'Europe/London')::date as d from events
        where card_id = $1 and kind = 'stamp' and not undone and coalesce(note, '') not in ('welcome bonus', 'extra stamp')
       union select (now() at time zone 'Europe/London')::date) x`,
    [cardId],
  );
  return r.n;
}

async function rewardedThisMonth(t: Q, referrerId: string) {
  const [r] = await t<{ n: number }>(
    `select count(*)::int as n from rewards where card_id = $1 and source = 'referral' and idem_key like 'ref:%:referrer'
        and issued_at >= date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London'`,
    [referrerId],
  );
  return r.n;
}

export type ReferralOutcome = { referrer: Card; referrerReward: Reward; friendReward: Reward | null } | null;

async function give(t: Q, b: Business, friend: Card, referrer: Card, actor: { staffId: string | null; owner: boolean }): Promise<ReferralOutcome> {
  const s = rewardSettings(b).referral;
  // Once mobile verification is switched on, referral rewards wait until both numbers are verified.
  if ((await phoneVerification(t)).enabled && !(friend.phone_verified && referrer.phone_verified)) return null;
  if ((await rewardedThisMonth(t, referrer.id)) >= s.monthlyCap) {
    await t("update cards set referral_state = 'refused:monthly_cap' where id = $1", [friend.id]);
    return null;
  }
  const referrerReward = await issueReward(
    b,
    { cardId: referrer.id, source: "referral", title: s.reward, message: `Thanks for recommending us to ${friend.first_name}!`, expiresInDays: 30, idemKey: `ref:${friend.id}:referrer` },
    actor,
    t,
  );
  const friendReward =
    s.whoGets === "both"
      ? await issueReward(
          b,
          { cardId: friend.id, source: "referral", title: s.reward, message: `Thanks for being a regular, from ${referrer.first_name} and us!`, expiresInDays: 30, idemKey: `ref:${friend.id}:friend` },
          actor,
          t,
        )
      : null;
  await t("update cards set referral_state = 'rewarded' where id = $1", [friend.id]);
  return referrerReward ? { referrer, referrerReward, friendReward } : null;
}

/**
 * Called inside the stamp transaction for every real visit (not "+1 extra").
 * When the friend reaches the visit target: reward now (auto) or wait for the owner (manual).
 */
export async function rewardReferralOnVisit(t: Q, b: Business, friend: Card, staffId: string | null): Promise<ReferralOutcome> {
  if (!friend.referred_by || friend.referral_state !== "pending") return null;
  const refuse = async (why: string) => {
    await t("update cards set referral_state = $2 where id = $1", [friend.id, `refused:${why}`]);
    return null;
  };
  if (!referralsOn(b)) return null; // stays pending; counts again if the owner switches it back on
  const s = rewardSettings(b).referral;
  if ((await visitDays(t, friend.id)) < s.visitsRequired) return null;
  const [referrer] = await t<Card>("select * from cards where id = $1 and business_id = $2 for update", [friend.referred_by, b.id]);
  if (!referrer || referrer.id === friend.id) return refuse("no_referrer");
  if (referrer.total_visits < 1) return refuse("referrer_never_visited");
  if (s.approval === "manual") {
    await t("update cards set referral_state = 'awaiting_approval' where id = $1", [friend.id]);
    return null;
  }
  return give(t, b, friend, referrer, { staffId, owner: staffId == null });
}

/** Owner approves or declines a referral waiting for approval. */
export async function decideReferral(b: Business, friendId: string, approve: boolean): Promise<ReferralOutcome> {
  return tx(async (t) => {
    const [friend] = await t<Card>("select * from cards where id = $1 and business_id = $2 and referral_state = 'awaiting_approval' for update", [
      friendId,
      b.id,
    ]);
    if (!friend?.referred_by) return null;
    if (!approve) {
      await t("update cards set referral_state = 'refused:declined' where id = $1", [friend.id]);
      return null;
    }
    const [referrer] = await t<Card>("select * from cards where id = $1 and business_id = $2 for update", [friend.referred_by, b.id]);
    if (!referrer) return null;
    return give(t, b, friend, referrer, { staffId: null, owner: true });
  });
}

/** Friend verified an email another card here already has: they were an existing customer. */
export async function checkExistingByEmail(businessId: string, cardId: string, email: string) {
  await q(
    `update cards set referral_state = 'refused:existing_customer'
      where id = $1 and referral_state in ('pending', 'awaiting_approval')
        and exists (select 1 from cards o where o.business_id = $2 and o.id <> $1 and o.email_verified and lower(o.email) = lower($3))`,
    [cardId, businessId, email],
  );
}

export type ReferralRow = { id: string; first_name: string; referrer_name: string; referral_state: string; created_at: string; days: number };

export async function referralList(businessId: string) {
  return q<ReferralRow>(
    `select f.id, f.first_name, r.first_name as referrer_name, f.referral_state, f.created_at,
            (select count(distinct (e.created_at at time zone 'Europe/London')::date)::int from events e
              where e.card_id = f.id and e.kind = 'stamp' and not e.undone and coalesce(e.note, '') not in ('welcome bonus', 'extra stamp')) as days
       from cards f join cards r on r.id = f.referred_by
      where f.business_id = $1 order by (f.referral_state = 'awaiting_approval') desc, f.created_at desc limit 50`,
    [businessId],
  );
}

export const REFERRAL_STATE_LABEL: Record<string, string> = {
  pending: "Visiting",
  awaiting_approval: "Waiting for you",
  rewarded: "Rewarded",
  "refused:declined": "You declined",
  "refused:no_referrer": "Inviter's card gone",
  "refused:referrer_never_visited": "Inviter never visited",
  "refused:same_phone": "Same phone as the inviter",
  "refused:same_name": "Same name as the inviter",
  "refused:monthly_cap": "Inviter hit the monthly limit",
  "refused:existing_customer": "Already a customer (same mobile or email)",
};
