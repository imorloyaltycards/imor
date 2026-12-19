import { runBackup } from "@/lib/backup-jobs";
import { cronAllowed } from "@/lib/cron-auth";

export const maxDuration = 300;

/**
 * Daily off-site backup (Cloud Scheduler, e.g. 03:00 UK). POST with header x-cron-secret.
 * Saved as <prefix>/<time>.json.gz, where prefix is BACKUP_PREFIX (default "live", or the preview schema name).
 */
export async function POST(req: Request) {
  if (!cronAllowed(req)) return new Response("Not found", { status: 404 });
  const r = await runBackup("schedule");
  return Response.json(r, { status: r.ok ? 200 : 500 });
}
