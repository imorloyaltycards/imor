import "server-only";
import { inRange } from "./date-range";
import { one, q, tx } from "./db";
import type { Business, Card } from "./store";
import { getBusiness } from "./store";
import { issueReward, type Reward } from "./rewards";
import { notifyCustomer } from "./notify";
import {
  offerLabel,
  type Offer,
  DIRECT_PER_DAY,
  personalise,
  PROMO_GAP_DAYS,
  WINBACK_GAP_DAYS,
  type MsgKind,
  type RecipientRow,
} from "./message-rules";

/**
 * Messages to customers: "We miss you" and the general "Send a message".
 * Every message is delivered one by one, to one customer at a time (their own Wallet card,
 * and their own email if they said yes), so nobody ever sees who else got it.
 */

const MAX_RECIPIENTS = 2000;

/** Everyone on the business's books, with what decides who can get a message. Newest visits first. */
export async function recipientsFor(b: Business): Promise<RecipientRow[]> {
  const spv = Math.max(1, b.stamps_per_visit ?? 1);
  const nearly =
    b.mode === "points"
      ? `c.points < ${b.points_required} and c.points >= ${Math.max(0, b.points_required - 2 * b.points_per_visit)}`
      : `c.stamps < ${b.stamps_required} and c.stamps >= ${Math.max(1, b.stamps_required - 2 * spv)}`;
  const rows = await q<RecipientRow & { last_visit_at: Date | null; created_at: Date; last_messaged_at: Date | null; last_winback_at: Date | null }>(
    `select c.id, c.first_name, c.last_visit_at, c.created_at, c.total_visits, c.wallet,
            (c.email is not null and c.email_verified and c.marketing_ok) as email_ok,
            c.messages_opt_out as opted_out,
            (select max(r.sent_at) from campaign_recipients r where r.card_id = c.id) as last_messaged_at,
            (select max(r.sent_at) from campaign_recipients r join campaigns k on k.id = r.campaign_id
              where r.card_id = c.id and k.kind = 'winback') as last_winback_at,
            (select count(*)::int from campaign_recipients r where r.card_id = c.id and r.sent_at > now() - interval '24 hours') as today_count,
            (c.total_visits >= 5 and c.last_visit_at > now() - interval '60 days') as regular,
            (c.created_at > now() - interval '30 days') as is_new,
            (${nearly}) as nearly
       from cards c
      where c.business_id = $1
      order by c.last_visit_at desc nulls last, c.created_at desc
      limit 5000`,
    [b.id],
  );
  return rows.map((r) => ({
    ...r,
    last_visit_at: r.last_visit_at ? new Date(r.last_visit_at).toISOString() : null,
    created_at: new Date(r.created_at).toISOString(),
    last_messaged_at: r.last_messaged_at ? new Date(r.last_messaged_at).toISOString() : null,
    last_winback_at: r.last_winback_at ? new Date(r.last_winback_at).toISOString() : null,
  }));
}

/** SQL version of eligibility() for the server's final check at send time. */
function eligibleSql(kind: MsgKind, winbackGap: number) {
  const gap = Math.max(WINBACK_GAP_DAYS, Math.min(60, Math.round(winbackGap) || WINBACK_GAP_DAYS));
  if (kind === "direct")
    return `(select count(*) from campaign_recipients r where r.card_id = c.id and r.sent_at > now() - interval '24 hours') < ${DIRECT_PER_DAY}`;
  return `not exists (select 1 from campaign_recipients r join campaigns k on k.id = r.campaign_id
                       where r.card_id = c.id and k.kind = 'winback' and r.sent_at > now() - make_interval(days => ${gap}))
          and not exists (select 1 from campaign_recipients r where r.card_id = c.id
                       and r.sent_at > now() - make_interval(days => ${kind === "winback" ? gap : PROMO_GAP_DAYS}))`;
}

export type SendInput = {
  kind: "winback" | "message";
  audience: string;
  cardIds: string[];
  message: string;
  /** iPhone lock-screen alert (Apple: not for marketing). Android alerts within Google's 3 a day. */
  alert: boolean;
  offer?: Offer;
  offerDays?: number;
};

export type SendResult = { campaignId: string; sent: number; skipped: number };

const msgKind = (i: Pick<SendInput, "kind" | "cardIds">): MsgKind =>
  i.kind === "winback" ? "winback" : i.cardIds.length === 1 ? "direct" : "group";

/**
 * Send now. Checks every recipient again (opted out, cooldowns, belongs to this business),
 * records the campaign, then delivers to each person separately and records what happened.
 * Pass campaignId to send a scheduled campaign that already exists.
 */
export async function sendCampaign(b: Business, input: SendInput, campaignId?: string): Promise<SendResult> {
  const ids = [...new Set(input.cardIds)].slice(0, MAX_RECIPIENTS);
  const offer = input.offer ?? { kind: "none" };
  const label = offerLabel(offer, b);
  const kind = msgKind({ kind: input.kind, cardIds: ids });

  const { id, sent, skipped } = await tx(async (t) => {
    const eligible = await t<Card>(
      `select * from cards c where c.business_id = $1 and c.id = any($2::uuid[]) and not c.messages_opt_out and ${eligibleSql(kind, b.winback_cooldown_days ?? WINBACK_GAP_DAYS)}`,
      [b.id, ids],
    );
    let id = campaignId;
    if (id) {
      await t(`update campaigns set status = 'sent', sent = $2, skipped = $3, created_at = now() where id = $1`, [
        id,
        eligible.length,
        ids.length - eligible.length,
      ]);
    } else {
      const [camp] = await t<{ id: string }>(
        `insert into campaigns (business_id, message, offer_text, offer_bonus, sent, skipped, kind, audience, alert, card_ids)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [b.id, input.message, label, offer.kind === "bonus" ? 1 : 0, eligible.length, ids.length - eligible.length, input.kind, input.audience, input.alert, ids],
      );
      id = camp.id;
    }
    const sent: { card: Card; reward: Reward | null }[] = [];
    for (const c of eligible) {
      const [u] = await t<Card>("update cards set message = $2, message_quiet = $3 where id = $1 returning *", [
        c.id,
        personalise(input.message, c.first_name),
        !input.alert,
      ]);
      await t("insert into campaign_recipients (campaign_id, card_id) values ($1,$2) on conflict do nothing", [id, c.id]);
      const reward = label
        ? await issueReward(
            b,
            {
              cardId: c.id,
              source: "welcome_back",
              title: label,
              bonusStamps: offer.kind === "bonus" ? 1 : 0,
              expiresInDays: input.offerDays ?? 14,
              campaignId: id,
              idemKey: `wb:${id}:${c.id}`,
            },
            { staffId: null, owner: true },
            t,
          )
        : null;
      sent.push({ card: u, reward });
    }
    return { id: id!, sent, skipped: ids.length - eligible.length };
  });

  // Deliver one at a time, outside the transaction (network calls), and record the outcome.
  for (const { card, reward } of sent) {
    const d = await notifyCustomer(b, card, card.message!, reward, { alert: input.alert });
    await q(
      `update campaign_recipients set via_wallet = $3, wallet_ok = $4, emailed = $5, email_note = $6 where campaign_id = $1 and card_id = $2`,
      [id, card.id, d.wallet, d.wallet ? d.walletOk : null, d.email, d.emailNote],
    );
  }
  return { campaignId: id, sent: sent.length, skipped };
}

/** Premium: save for later. The people ticked now are kept; limits are checked again when it goes. */
export async function scheduleCampaign(b: Business, input: SendInput, at: Date) {
  const ids = [...new Set(input.cardIds)].slice(0, MAX_RECIPIENTS);
  const r = await one<{ id: string }>(
    `insert into campaigns (business_id, message, sent, kind, audience, alert, card_ids, status, scheduled_for)
     values ($1,$2,0,$3,$4,$5,$6,'scheduled',$7) returning id`,
    [b.id, input.message, input.kind, input.audience, input.alert, ids, at],
  );
  return r!.id;
}

export async function cancelScheduled(businessId: string, id: string) {
  const r = await one<{ id: string }>(
    `update campaigns set status = 'cancelled' where id = $1 and business_id = $2 and status = 'scheduled' returning id`,
    [id, businessId],
  );
  return Boolean(r);
}

/** Cron: send scheduled messages that are due. Each one is claimed first so it can never go twice. */
export async function runDueCampaigns(limit = 20) {
  let done = 0;
  for (let i = 0; i < limit; i++) {
    const c = await one<{ id: string; business_id: string; message: string; audience: string; alert: boolean; card_ids: string[] }>(
      `update campaigns set status = 'sending'
        where id = (select id from campaigns where status = 'scheduled' and scheduled_for <= now()
                     order by scheduled_for limit 1 for update skip locked)
        returning id, business_id, message, audience, alert, card_ids`,
    );
    if (!c) break;
    const b = await getBusiness(c.business_id);
    if (!b || b.status === "restricted") {
      await q("update campaigns set status = 'cancelled' where id = $1", [c.id]);
      continue;
    }
    try {
      await sendCampaign(b, { kind: "message", audience: c.audience, cardIds: c.card_ids ?? [], message: c.message, alert: c.alert }, c.id);
      done++;
    } catch (e) {
      console.error("[messages] scheduled send failed", c.id, e);
      await q("update campaigns set status = 'scheduled', scheduled_for = now() + interval '15 minutes' where id = $1", [c.id]);
    }
  }
  return done;
}

export type HistoryRow = {
  id: string;
  created_at: Date;
  status: string;
  scheduled_for: Date | null;
  audience: string | null;
  message: string;
  offer_text: string | null;
  sent: number;
  skipped: number;
  planned: number;
  on_wallet: number;
  wallet_failed: number;
  emailed: number;
  email_limited: number;
  page_only: number;
  came_back: number;
  offers_used: number;
  counting: boolean;
};

/** How long after a message a visit still counts in the results. */
export const RESULT_WINDOW_DAYS = 14;

/** Campaign history with delivery outcomes and recorded visits (a guide, not proof the message caused them). */
export async function campaignHistory(
  businessId: string,
  kind: "winback" | "message",
  range?: { from: string; to: string },
  limit = 25,
) {
  const params: unknown[] = [businessId, kind, limit, RESULT_WINDOW_DAYS];
  let where = "";
  if (range) {
    params.push(range.from, range.to);
    where = `and (c.status = 'scheduled' or ${inRange("c.created_at", 5, 6)})`;
  }
  return q<HistoryRow>(
    `select c.id, c.created_at, c.status, c.scheduled_for, c.audience, c.message, c.offer_text, c.sent, c.skipped,
            coalesce(array_length(c.card_ids, 1), 0) as planned,
            count(r.card_id) filter (where r.wallet_ok)::int as on_wallet,
            count(r.card_id) filter (where r.via_wallet is not null and not coalesce(r.wallet_ok, false))::int as wallet_failed,
            count(r.card_id) filter (where r.emailed)::int as emailed,
            count(r.card_id) filter (where r.email_note = 'daily_limit')::int as email_limited,
            count(r.card_id) filter (where r.via_wallet is null and not r.emailed)::int as page_only,
            count(r.card_id) filter (where r.came_back_at is not null and r.came_back_at <= r.sent_at + make_interval(days => $4))::int as came_back,
            count(r.card_id) filter (where r.offer_used_at is not null)::int as offers_used,
            (c.status = 'sent' and c.created_at > now() - make_interval(days => $4)) as counting
       from campaigns c
       left join campaign_recipients r on r.campaign_id = c.id
      where c.business_id = $1 and c.kind = $2 and c.status <> 'cancelled' ${where}
      group by c.id
      order by (c.status = 'scheduled') desc, coalesce(c.scheduled_for, c.created_at) desc
      limit $3`,
    params,
  );
}
