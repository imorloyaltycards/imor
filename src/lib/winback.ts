import "server-only";
import { one, q, tx } from "./db";
import { activeOffer, getCard, type Business, type Card } from "./store";
import { onCardChanged, sendWalletMessage } from "./wallet";
import { sendEmail } from "./email";
import { appUrl } from "./url";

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
            case when c.total_visits >= 2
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

export function offerLabel(o: Offer) {
  return o.kind === "bonus" ? "+1 bonus stamp" : o.kind === "item" ? o.text : null;
}

const personalise = (text: string, name: string) => text.replaceAll("{name}", name).trim();

export async function sendWinback(b: Business, cardIds: string[], message: string, offer: Offer, days: number) {
  const ids = [...new Set(cardIds)].slice(0, 2000);
  const label = offerLabel(offer);
  const expires = label ? new Date(Date.now() + days * 86_400_000) : null;

  const { campaignId, cards, skipped } = await tx(async (t) => {
    const eligible = await t<Card>(
      `select * from cards c
        where c.business_id = $1 and c.id = any($2::uuid[]) and not c.messages_opt_out
          and not exists (select 1 from campaign_recipients r where r.card_id = c.id
                           and r.sent_at > now() - make_interval(days => $3))`,
      [b.id, ids, MESSAGE_GAP_DAYS],
    );
    const [camp] = await t<{ id: string }>(
      `insert into campaigns (business_id, message, offer_text, offer_bonus, offer_expires_at, sent)
       values ($1,$2,$3,$4,$5,$6) returning id`,
      [b.id, message, label, offer.kind === "bonus" ? 1 : 0, expires, eligible.length],
    );
    const updated: Card[] = [];
    for (const c of eligible) {
      const [u] = await t<Card>(
        `update cards set message = $2,
            offer_text = coalesce($3, offer_text), offer_bonus = case when $3::text is null then offer_bonus else $4 end,
            offer_expires_at = coalesce($5, offer_expires_at), offer_campaign_id = case when $3::text is null then offer_campaign_id else $6::uuid end
          where id = $1 returning *`,
        [c.id, personalise(message, c.first_name), label, offer.kind === "bonus" ? 1 : 0, expires, camp.id],
      );
      await t("insert into campaign_recipients (campaign_id, card_id) values ($1,$2)", [camp.id, c.id]);
      updated.push(u);
    }
    return { campaignId: camp.id, cards: updated, skipped: ids.length - eligible.length };
  });

  // Deliver: Wallet pass update (Apple shows the note on the lock screen; Google gets a message), plus email if we have one.
  for (const c of cards) {
    await onCardChanged(b, c);
    try {
      if (c.wallet === "google") await sendWalletMessage(b, c, b.name, c.message!);
      if (c.email && c.email_verified) {
        const o = activeOffer(c);
        await sendEmail(
          c.email,
          `${b.name}: ${c.message!.split(/[.!?]/)[0].slice(0, 60)}`,
          [
            c.message,
            o ? `\nYour offer: ${o.text}. Valid until ${o.expires.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. Just show your card at the counter.` : "",
            `\nYour card: ${appUrl()}/c/${c.id}`,
            `\nDon't want messages like this? Open your card and tap "Stop messages".`,
          ].join("\n"),
        );
      }
    } catch (e) {
      console.error("[winback] delivery failed", c.id, e);
    }
  }
  return { campaignId, sent: cards.length, skipped };
}

/** Staff hand over a "free item" offer at the till. */
export async function giveOffer(b: Business, cardId: string) {
  const c = await one<Card>(
    `update cards set offer_text = null, offer_bonus = 0, offer_expires_at = null
      where id = $1 and business_id = $2 and offer_text is not null and offer_expires_at > now()
      returning *`,
    [cardId, b.id],
  );
  if (!c) return null;
  await q(
    `update campaign_recipients set offer_used_at = now()
      where card_id = $1 and offer_used_at is null and campaign_id = (select offer_campaign_id from cards where id = $1)`,
    [cardId],
  );
  await onCardChanged(b, c);
  return c;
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
  came_back: number;
  offers_used: number;
};

export async function campaignResults(businessId: string, limit = 10) {
  return q<CampaignResult>(
    `select c.id, c.created_at, c.message, c.offer_text, c.sent,
            (select count(*)::int from campaign_recipients r where r.campaign_id = c.id and r.came_back_at is not null) as came_back,
            (select count(*)::int from campaign_recipients r where r.campaign_id = c.id and r.offer_used_at is not null) as offers_used
       from campaigns c where c.business_id = $1 order by c.created_at desc limit $2`,
    [businessId, limit],
  );
}
