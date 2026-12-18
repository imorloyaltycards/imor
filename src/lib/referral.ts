import "server-only";
import crypto from "node:crypto";
import { one, q, type Q } from "./db";
import type { Business, Card } from "./store";
import { issueReward, rewardSettings, type Reward } from "./rewards";
import { hasFeature } from "./plan";

/**
 * Refer a friend.
 * - Every customer has a personal invite link: imor.co.uk/<shop>?r=<ref_code>. The ref code is NOT the card's scan
 *   code, so sharing the link never lets anyone collect stamps on the sharer's card.
 * - Joining through the link rewards nobody. Both people get the owner's reward only when the friend's card is
 *   scanned at the till for the first time (a real visit).
 * - Checks: the owner's switch; no referring yourself (the same phone can't join twice, and a card made on the same
 *   phone as the referrer's doesn't count); the referrer must have visited at least once; at most N rewarded
 *   referrals per referrer per month (owner sets N).
 */

const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
const newRefCode = () => Array.from(crypto.randomBytes(8), (x) => ABC[x % ABC.length]).join("");

/** The card's invite code, made the first time it's needed. */
export async function refCodeFor(c: Pick<Card, "id" | "ref_code">): Promise<string> {
  if (c.ref_code) return c.ref_code;
  for (let i = 0; i < 3; i++) {
    const code = newRefCode();
    const r = await one<{ ref_code: string }>(
      "update cards set ref_code = coalesce(ref_code, $2) where id = $1 returning ref_code",
      [c.id, code],
    ).catch(() => null); // unique clash: try another
    if (r) return r.ref_code;
  }
  throw new Error("could not make a referral code");
}

export async function findReferrer(b: Business, code: unknown) {
  if (typeof code !== "string" || !/^[a-z2-9]{8}$/.test(code)) return null;
  return one<Card>("select * from cards where business_id = $1 and ref_code = $2", [b.id, code]);
}

export const referralsOn = (b: Business) => hasFeature(b, "referrals") && rewardSettings(b).referral.enabled;

/** Decide at join time whether a referral can count later. */
export function referralAtJoin(b: Business, referrer: Card | null, deviceId: string | null): { referredBy: string | null; state: string | null } {
  if (!referrer || !referralsOn(b)) return { referredBy: null, state: null };
  if (deviceId && referrer.device_id && deviceId === referrer.device_id) return { referredBy: referrer.id, state: "refused:same_phone" };
  return { referredBy: referrer.id, state: "pending" };
}

export type ReferralOutcome = { friendReward: Reward; referrerReward: Reward; referrer: Card } | null;

/**
 * Called inside the stamp transaction for a real visit, before total_visits goes up.
 * Gives both people the reward on the friend's first visit, if every check passes.
 */
export async function rewardReferralOnFirstVisit(t: Q, b: Business, friend: Card, staffId: string | null): Promise<ReferralOutcome> {
  if (friend.total_visits !== 0 || !friend.referred_by || friend.referral_state !== "pending") return null;
  const refuse = async (why: string) => {
    await t("update cards set referral_state = $2 where id = $1", [friend.id, `refused:${why}`]);
    return null;
  };
  if (!referralsOn(b)) return refuse("off");
  const [referrer] = await t<Card>("select * from cards where id = $1 and business_id = $2 for update", [friend.referred_by, b.id]);
  if (!referrer || referrer.id === friend.id) return refuse("no_referrer");
  if (referrer.total_visits < 1) return refuse("referrer_never_visited");
  if (referrer.device_id && friend.device_id && referrer.device_id === friend.device_id) return refuse("same_phone");
  const s = rewardSettings(b).referral;
  const [{ n }] = await t<{ n: number }>(
    `select count(*)::int as n from rewards where card_id = $1 and source = 'referral' and idem_key like 'ref:%:referrer'
        and issued_at >= date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London'`,
    [referrer.id],
  );
  if (n >= s.monthlyCap) return refuse("monthly_cap");

  const actor = { staffId, owner: staffId == null };
  const friendReward = await issueReward(
    b,
    { cardId: friend.id, source: "referral", title: s.reward, message: `Thanks for joining through ${referrer.first_name}!`, expiresInDays: 30, idemKey: `ref:${friend.id}:friend` },
    actor,
    t,
  );
  const referrerReward = await issueReward(
    b,
    { cardId: referrer.id, source: "referral", title: s.reward, message: `${friend.first_name} came in. Thanks for recommending us!`, expiresInDays: 30, idemKey: `ref:${friend.id}:referrer` },
    actor,
    t,
  );
  await t("update cards set referral_state = 'rewarded' where id = $1", [friend.id]);
  if (!friendReward || !referrerReward) return null;
  return { friendReward, referrerReward, referrer };
}

export type ReferralStats = { joined: number; rewarded: number; pending: number; refused: number };

export async function referralStats(businessId: string): Promise<ReferralStats> {
  const r = await one<ReferralStats>(
    `select count(*)::int as joined,
            count(*) filter (where referral_state = 'rewarded')::int as rewarded,
            count(*) filter (where referral_state = 'pending')::int as pending,
            count(*) filter (where referral_state like 'refused:%')::int as refused
       from cards where business_id = $1 and referred_by is not null`,
    [businessId],
  );
  return r!;
}

/** Who a customer invited, for their profile. */
export const invitedBy = (cardId: string) =>
  q<{ id: string; first_name: string; referral_state: string | null; created_at: string }>(
    "select id, first_name, referral_state, created_at from cards where referred_by = $1 order by created_at desc limit 20",
    [cardId],
  );

export const REFUSED_LABEL: Record<string, string> = {
  "refused:off": "refer a friend was off",
  "refused:no_referrer": "inviter's card not found",
  "refused:referrer_never_visited": "inviter had never visited",
  "refused:same_phone": "same phone as the inviter",
  "refused:monthly_cap": "inviter reached the monthly limit",
};
