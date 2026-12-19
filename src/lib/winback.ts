import "server-only";
import { one } from "./db";
import { getCard, type Business, type Card } from "./store";
import { recipientsFor } from "./messages";
import { closuresFor } from "./settings";
import { localDate, tradingDaysBetween } from "./trading";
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
  // Counted in trading days: only days the business was open (opening days, minus closed dates).
  const [all, closures] = await Promise.all([recipientsFor(b), closuresFor(b.id)]);
  const now = Date.now();
  const tz = b.timezone || "Europe/London";
  const open = b.open_days ?? 127;
  const today = localDate(now, tz);
  return all
    .filter((r) => r.last_visit_at)
    .map((r) => {
      const last = localDate(r.last_visit_at!, tz);
      const first = localDate(r.created_at, tz);
      return {
        ...r,
        days_away: tradingDaysBetween(last, today, open, closures),
        usual_gap: r.total_visits >= 3 ? tradingDaysBetween(first, last, open, closures) / (r.total_visits - 1) : null,
        reachable: Boolean(r.wallet) || r.email_ok,
        recently_messaged: !eligibility(r, "winback", now, b.winback_cooldown_days ?? WINBACK_GAP_DAYS).ok && !r.opted_out,
      };
    });
}

export { isOverdue } from "./absence";

export { bonusLabel, offerLabel, type Offer } from "./message-rules";

export async function setOptOut(cardId: string, optOut: boolean) {
  const c = await one<Card>("update cards set messages_opt_out = $2 where id = $1 returning *", [cardId, optOut]);
  return c ?? (await getCard(cardId));
}

