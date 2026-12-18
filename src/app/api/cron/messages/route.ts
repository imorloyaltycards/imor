import { timingSafeEqual } from "node:crypto";
import { runDueCampaigns } from "@/lib/messages";

/**
 * Sends scheduled messages that are due (Premium). Cloud Scheduler every 15 minutes,
 * POST with header "x-cron-secret: <CRON_SECRET>".
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret)))
    return new Response("Not found", { status: 404 });
  return Response.json({ sent: await runDueCampaigns() });
}
