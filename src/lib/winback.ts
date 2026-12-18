import "server-only";
import { one } from "./db";
import { getCard, type Business, type Card } from "./store";
import { recipientsFor } from "./messages";
import { eligibility, WINBACK_GAP_DAYS, type RecipientRow } from "./message-rules";

/**
 * "We miss you": find customers who haven't been back, send them a friendly note
 * (optionally with an offer) through free channels only: their Wallet pass and email.
 */

/** A customer gets at most one "we miss you" in this many days. */
export const MESSAGE_GAP_DAYS = WINBACK_GAP_DAYS;

export type Lapsed = RecipientRow & {
  days_away: number;
  usual_gap: number | null; // their own average days between visits
  reachable: boolean; // has the card in a Wallet or a verified email
  recently_messaged: boolean;
};

/** Every customer who has visited at least once, with how long they've been away. The page filters. */
export async function customersByAbsence(b: Business): Promise<Lapsed[]> {
  const all = await recipientsFor(b);
  const now = Date.now();
  return all
    .filter((r) => r.last_visit_at)
    .map((r) => {
      const last = new Date(r.last_visit_at!).getTime();
      const first = new Date(r.created_at).getTime();
      return {
        ...r,
        days_away: (now - last) / 86_400_000,
        usual_gap: r.total_visits >= 3 ? (last - first) / 86_400_000 / (r.total_visits - 1) : null,
        reachable: Boolean(r.wallet) || r.email_ok,
        recently_messaged: !eligibility(r, "winback", now).ok && !r.opted_out,
      };
    });
}

export { isOverdue } from "./absence";

export { bonusLabel, offerLabel, type Offer } from "./message-rules";

export async function setOptOut(cardId: string, optOut: boolean) {
  const c = await one<Card>("update cards set messages_opt_out = $2 where id = $1 returning *", [cardId, optOut]);
  return c ?? (await getCard(cardId));
}

