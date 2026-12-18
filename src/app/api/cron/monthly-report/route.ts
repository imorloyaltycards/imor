import { timingSafeEqual } from "node:crypto";
import { q } from "@/lib/db";
import { lastMonth, monthlyReport } from "@/lib/dashboard";
import { hasFeature } from "@/lib/plan";
import { getBusiness } from "@/lib/store";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/url";

/**
 * Sends last month's report to each Premium (or trial) shop owner who hasn't switched it off. Once per shop per month.
 * Called on the 1st by Cloud Scheduler (free: 3 jobs) with header "x-cron-secret: <CRON_SECRET>".
 * Does nothing until CRON_SECRET and the email service (RESEND_API_KEY) are set.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret)))
    return new Response("Not found", { status: 404 });
  if (!process.env.RESEND_API_KEY) return Response.json({ sent: 0, skipped: "email service not set up yet" });

  const month = await lastMonth();
  const rows = await q<{ business_id: string; name: string; email: string }>(
    `select b.id as business_id, o.name, o.email from businesses b join owners o on o.business_id = b.id
      where o.report_email and coalesce(b.report_sent_month, '') <> $1
        and b.created_at < (($1 || '-01')::timestamp + interval '1 month') at time zone 'Europe/London'`,
    [month],
  );
  let sent = 0;
  const failed: string[] = [];
  for (const row of rows) {
    const b = await getBusiness(row.business_id);
    if (!b || !hasFeature(b, "monthly_report")) continue;
    try {
      const r = await monthlyReport(b, row.name, `${appUrl()}/portal`, month);
      await sendEmail(row.email, r.subject, r.text);
      await q("update businesses set report_sent_month = $2 where id = $1", [b.id, month]);
      sent++;
    } catch (e) {
      console.error("[monthly-report]", b.slug, e);
      failed.push(b.slug);
    }
  }
  return Response.json({ month, sent, failed });
}
