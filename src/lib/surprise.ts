import "server-only";
import crypto from "node:crypto";
import type { Q } from "./db";
import type { Business, Card } from "./store";
import { issueReward, rewardSettings, type Reward } from "./rewards";
import { hasFeature } from "./plan";

/**
 * Surprise rewards (Rewards brief phase 2, Premium).
 * On a real visit (not a "+1 extra"), a regular who has made at least `minVisits` visits has a `chancePct` chance
 * of winning a treat picked from the shop's treat list. Limits: one surprise per customer per `cooldownDays`,
 * and at most `monthlyCap` surprises per shop per calendar month. The treat lands on the card straight away;
 * staff see it on the till and can hand it over now or next time.
 */
export async function maybeSurprise(t: Q, b: Business, before: Card, staffId: string | null, roll = () => crypto.randomInt(100)): Promise<Reward | null> {
  if (!hasFeature(b, "surprise")) return null;
  const rs = rewardSettings(b);
  const s = rs.surprise;
  if (!s.enabled || before.total_visits + 1 < s.minVisits || !rs.personal.presets.length) return null;
  const [r] = await t<{ recent: number; month: number }>(
    `select (select count(*)::int from rewards where card_id = $1 and source = 'surprise'
               and issued_at > now() - make_interval(days => $3)) as recent,
            (select count(*)::int from rewards where business_id = $2 and source = 'surprise'
               and issued_at >= date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London') as month`,
    [before.id, b.id, s.cooldownDays],
  );
  if (r.recent > 0 || r.month >= s.monthlyCap) return null;
  if (roll() >= s.chancePct) return null;
  const title = rs.personal.presets[crypto.randomInt(rs.personal.presets.length)];
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  return issueReward(
    b,
    {
      cardId: before.id,
      source: "surprise",
      title,
      message: "A little surprise to say thank you for being a regular!",
      expiresInDays: 30,
      idemKey: `surprise:${before.id}:${day}`,
    },
    { staffId, owner: staffId == null },
    t,
  );
}
