import { timingSafeEqual } from "node:crypto";
import { q } from "@/lib/db";
import { getBusiness } from "@/lib/store";
import { birthdaysForToday, issueBirthdayIfDue } from "@/lib/occasions";
import { notifyCustomer } from "@/lib/notify";
import { runDueCampaigns } from "@/lib/messages";

/**
 * Daily job (Cloud Scheduler, e.g. 8am UK) with header "x-cron-secret: <CRON_SECRET>".
 * Puts birthday treats on cards on the day (the till also catches any missed ones at the next scan).
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret)))
    return new Response("Not found", { status: 404 });
  const shops = await q<{ id: string }>("select id from businesses where status <> 'restricted'");
  let birthdays = 0;
  for (const s of shops) {
    const b = await getBusiness(s.id);
    if (!b) continue;
    for (const c of await birthdaysForToday(b)) {
      const r = await issueBirthdayIfDue(b, c);
      if (r && Date.now() - new Date(r.issued_at).getTime() < 60_000) {
        birthdays++;
        await notifyCustomer(b, c, `Happy birthday, ${c.first_name}! 🎂 ${r.title} is on your card.`, r);
      }
    }
  }
  // Backup for scheduled messages, in case the 15-minute job isn't set up.
  const scheduled = await runDueCampaigns();
  return Response.json({ birthdays, scheduled });
}
