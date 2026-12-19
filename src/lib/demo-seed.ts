import { q, one } from "./db";
import { hashSecret } from "./crypto";
import { changeRules, createCard, getBusinessBySlug, rulesOf, stamp } from "./store";

/**
 * Demo data: Larks Café with an owner login, one staff PIN and a few customers.
 * Used by `npm run seed` locally and by the design-preview server (PREVIEW_DEMO=1).
 * Owner: demo@imor.co.uk / larks-demo-2027 · Staff PIN: 1234 (demo only, never on the live site).
 */
export const DEMO = { slug: "larks-cafe", email: "demo@imor.co.uk", password: "larks-demo-2027", pin: "1234" };

export async function seedDemo() {
  let b = await getBusinessBySlug(DEMO.slug);
  if (!b) {
    await q(
      `insert into businesses (slug, name, kind, brand_color, accent_color, reward_text, stamps_required, max_stamps_per_day, stamp_gap_minutes, trial_ends_at)
       values ($1,'Larks Café','cafe','#543623','#F4CD91','Regular hot drink',9, 3, 30, now() + interval '30 days')`,
      [DEMO.slug],
    );
    b = (await getBusinessBySlug(DEMO.slug))!;
  } else if (b.stamps_required === 10 && b.mode === "stamps") {
    // Demo follows the agreed Larks rule (Asif 19 Dec): buy 9 qualifying drinks, the 10th is free. Nobody loses stamps.
    await changeRules(b, { ...rulesOf(b), stamps_required: 9 });
    await q("update businesses set reward_text = 'Regular hot drink', trial_ends_at = least(trial_ends_at, created_at + interval '30 days') where id = $1", [b.id]);
    b = (await getBusinessBySlug(DEMO.slug))!;
  }
  if (!(await one("select 1 from owners where email = $1", [DEMO.email]))) {
    await q("insert into owners (business_id, email, name, password_hash) values ($1,$2,'Asif',$3)", [b.id, DEMO.email, hashSecret(DEMO.password)]);
  }
  if (!(await one("select 1 from staff where business_id = $1", [b.id]))) {
    await q("insert into staff (business_id, name, pin_hash) values ($1,'Till',$2)", [b.id, hashSecret(DEMO.pin)]);
  }
  const n = await one<{ n: number }>("select count(*)::int as n from cards where business_id = $1", [b.id]);
  if (!n?.n) {
    for (const [name, visits] of [["Sam", 7], ["Priya", 3], ["Tom", 9], ["Grace", 1], ["Mo", 0]] as const) {
      const c = await createCard(b, name);
      // backdate visits so the 1-per-day rule lets us add several
      for (let i = 0; i < visits; i++) {
        await stamp(b, c.code, null);
        await q(
          "update events set created_at = now() - ($2::int * interval '1 day') where card_id = $1 and kind='stamp' and created_at > now() - interval '1 minute'",
          [c.id, i + 1],
        );
      }
    }
  }
  // Customers who haven't been back, for the "We miss you" screen: [name, visits, days since last visit, days since joining].
  if (!(await one("select 1 from cards where business_id = $1 and first_name = 'Chloe'", [b.id]))) {
    for (const [name, visits, away, joined] of [
      ["Chloe", 12, 6, 30],
      ["Dan", 5, 9, 40],
      ["Ellie", 3, 21, 50],
      ["Femi", 8, 35, 90],
      ["Hannah", 2, 60, 80],
    ] as const) {
      const c = await createCard(b, name);
      await q(
        `update cards set total_visits = $2, stamps = $2 % 10, last_visit_at = now() - make_interval(days => $3),
           created_at = now() - make_interval(days => $4) where id = $1`,
        [c.id, visits, away, joined],
      );
    }
  }
  return b.id;
}
