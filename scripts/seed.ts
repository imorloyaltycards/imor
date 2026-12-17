/**
 * Demo data: Larks Cafe with an owner login, one staff PIN and a few customers.
 *   npm run seed
 * Owner:  demo@imor.co.uk / larks-demo-2027   Staff PIN: 1234   (local demo only)
 */
import { q, one } from "../src/lib/db";
import { hashSecret } from "../src/lib/crypto";
import { createCard, getBusinessBySlug, stamp } from "../src/lib/store";

async function main() {
  let b = await getBusinessBySlug("larks-cafe");
  if (!b) {
    await q(
      `insert into businesses (slug, name, kind, brand_color, accent_color, reward_text, stamps_required, trial_ends_at)
       values ('larks-cafe','Larks Cafe','cafe','#2B1D14','#E8B04B','Free coffee',10, now() + interval '90 days')`,
    );
    b = (await getBusinessBySlug("larks-cafe"))!;
  }
  if (!(await one("select 1 from owners where email = 'demo@imor.co.uk'"))) {
    await q("insert into owners (business_id, email, name, password_hash) values ($1,'demo@imor.co.uk','Asif',$2)", [
      b.id,
      hashSecret("larks-demo-2027"),
    ]);
  }
  if (!(await one("select 1 from staff where business_id = $1", [b.id]))) {
    await q("insert into staff (business_id, name, pin_hash) values ($1,'Till',$2)", [b.id, hashSecret("1234")]);
  }
  const n = await one<{ n: number }>("select count(*)::int as n from cards where business_id = $1", [b.id]);
  if (!n?.n) {
    for (const [name, visits] of [["Sam", 7], ["Priya", 3], ["Tom", 9], ["Grace", 1], ["Mo", 0]] as const) {
      const c = await createCard(b, name);
      // backdate visits so the 1-per-day rule lets us add several
      for (let i = 0; i < visits; i++) {
        await stamp(b, c.code, null);
        await q("update events set created_at = now() - ($2::int * interval '1 day') where card_id = $1 and kind='stamp' and created_at > now() - interval '1 minute'", [c.id, i + 1]);
      }
    }
  }
  console.log("Seeded Larks Cafe:", b.id);
  process.exit(0);
}
main();
