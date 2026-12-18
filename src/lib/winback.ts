import "server-only";
import { inRange } from "./date-range";
import { one, q, tx } from "./db";
import { getCard, type Business, type Card } from "./store";
import { issueReward, type Reward } from "./rewards";
import { notifyCustomer } from "./notify";

/**
 * "We miss you": find customers who haven't been back, send them a friendly note
 * (optionally with an offer) through free channels only: their Wallet pass and email.
 */

/** A customer gets at most one "we miss you" in this many days. */
export const MESSAGE_GAP_DAYS = 14;

export type Lapsed = {
  id: string;
  first_name: string;
  days_away: number;
  usual_gap: number | null; // their own average days between visits
  total_visits: number;
  reachable: boolean; // has the card in a Wallet or a verified email
  opted_out: boolean;
  recently_messaged: boolean;
};

/** Every customer who has visited at least once, with how long they've been away. The page filters. */
export async function customersByAbsence(businessId: string): Promise<Lapsed[]> {
  const rows = await q<{
    id: string;
    first_name: string;
    days_away: number;
    usual_gap: number | null;
    total_visits: number;
    wallet: string | null;
    email_verified: boolean;
    messages_opt_out: boolean;
    recently_messaged: boolean;
  }>(
    `select c.id, c.first_name, c.total_visits, c.wallet, c.email_verified, c.messages_opt_out,
            (extract(epoch from now() - c.last_visit_at) / 86400)::float8 as days_away,
            case when c.total_visits >= 3
                 then (extract(epoch from c.last_visit_at - c.created_at) / 86400 / (c.total_visits - 1))::float8 end as usual_gap,
            exists (select 1 from campaign_recipients r where r.card_id = c.id
                     and r.sent_at > now() - make_interval(days => $2)) as recently_messaged
       from cards c
      where c.business_id = $1 and c.last_visit_at is not null
      order by c.last_visit_at desc`,
    [businessId, MESSAGE_GAP_DAYS],
  );
  return rows.map((r) => ({
    id: r.id,
    first_name: r.first_name,
    days_away: Number(r.days_away),
    usual_gap: r.usual_gap == null ? null : Number(r.usual_gap),
    total_visits: r.total_visits,
    reachable: Boolean(r.wallet) || r.email_verified,
    opted_out: r.messages_opt_out,
    recently_messaged: r.recently_messaged,
  }));
}

export { isOverdue } from "./absence";

export type Offer = { kind: "none" } | { kind: "bonus" } | { kind: "item"; text: string };

/** "+1 bonus stamp" on stamp cards, "+10 bonus points" on points cards (one extra visit's worth). */
export function bonusLabel(b: { mode: string; points_per_visit: number; stamps_per_visit?: number }) {
  const spv = Math.max(1, b.stamps_per_visit ?? 1);
  return b.mode === "points" ? `+${Math.max(1, b.points_per_visit)} bonus points` : spv > 1 ? `+${spv} bonus stamps` : "+1 bonus stamp";
}

export function offerLabel(o: Offer, b: { mode: string; points_per_visit: number; stamps_per_visit?: number }) {
  return o.kind === "bonus" ? bonusLabel(b) : o.kind === "item" ? o.text : null;
}

const personalise = (text: string, name: string) => text.replaceAll("{name}", name).trim();

export async function sendWinback(b: Business, cardIds: string[], message: string, offer: Offer, days: number) {
  const ids = [...new Set(cardIds)].slice(0, 2000);
  const label = offerLabel(offer, b);

  const { campaignId, sent, skipped } = await tx(async (t) => {
    const eligible = await t<Card>(
      `select * from cards c
        where c.business_id = $1 and c.id = any($2::uuid[]) and not c.messages_opt_out
          and not exists (select 1 from campaign_recipients r where r.card_id = c.id
                           and r.sent_at > now() - make_interval(days => $3))`,
      [b.id, ids, MESSAGE_GAP_DAYS],
    );
    const [camp] = await t<{ id: string }>(
      `insert into campaigns (business_id, message, offer_text, offer_bonus, sent) values ($1,$2,$3,$4,$5) returning id`,
      [b.id, message, label, offer.kind === "bonus" ? 1 : 0, eligible.length],
    );
    const sent: { card: Card; reward: Reward | null }[] = [];
    for (const c of eligible) {
      const [u] = await t<Card>("update cards set message = $2 where id = $1 returning *", [c.id, personalise(message, c.first_name)]);
      await t("insert into campaign_recipients (campaign_id, card_id) values ($1,$2)", [camp.id, c.id]);
      const reward = label
        ? await issueReward(
            b,
            {
              cardId: c.id,
              source: "welcome_back",
              title: label,
              bonusStamps: offer.kind === "bonus" ? 1 : 0,
              expiresInDays: days,
              campaignId: camp.id,
              idemKey: `wb:${camp.id}:${c.id}`,
            },
            { staffId: null, owner: true },
            t,
          )
        : null;
      sent.push({ card: u, reward });
    }
    return { campaignId: camp.id, sent, skipped: ids.length - eligible.length };
  });

  for (const { card, reward } of sent) await notifyCustomer(b, card, card.message!, reward);
  return { campaignId, sent: sent.length, skipped };
}

export async function setOptOut(cardId: string, optOut: boolean) {
  const c = await one<Card>("update cards set messages_opt_out = $2 where id = $1 returning *", [cardId, optOut]);
  return c ?? (await getCard(cardId));
}

export type CampaignResult = {
  id: string;
  created_at: string | Date;
  message: string;
  offer_text: string | null;
  sent: number;
  /** Recorded a visit within 14 days of the message (not proof the message caused it). */
  came_back: number;
  offers_used: number;
  /** The 14-day window hasn't finished yet. */
  counting: boolean;
};

/** How long after a message a visit still counts in the results. */
export const RESULT_WINDOW_DAYS = 14;

export async function campaignResults(businessId: string, range?: { from: string; to: string }, limit = 25) {
  return q<CampaignResult>(
    `select c.id, c.created_at, c.message, c.offer_text, c.sent,
            (select count(*)::int from campaign_recipients r where r.campaign_id = c.id and r.came_back_at is not null
                and r.came_back_at <= r.sent_at + make_interval(days => $3)) as came_back,
            c.created_at > now() - make_interval(days => $3) as counting,
            (select count(*)::int from campaign_recipients r where r.campaign_id = c.id and r.offer_used_at is not null) as offers_used
       from campaigns c where c.business_id = $1 ${range ? `and ${inRange("c.created_at", 4, 5)}` : ""}
      order by c.created_at desc limit $2`,
    range ? [businessId, limit, RESULT_WINDOW_DAYS, range.from, range.to] : [businessId, limit, RESULT_WINDOW_DAYS],
  );
}
