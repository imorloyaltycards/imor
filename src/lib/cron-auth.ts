import { timingSafeEqual } from "node:crypto";

/** Scheduled jobs send header "x-cron-secret: <CRON_SECRET>". Anything else looks like a missing page. */
export function cronAllowed(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = req.headers.get("x-cron-secret") ?? "";
  return Boolean(secret) && given.length === secret!.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret!));
}
