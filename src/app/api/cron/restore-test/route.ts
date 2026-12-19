import { runRestoreTest } from "@/lib/backup-jobs";
import { cronAllowed } from "@/lib/cron-auth";

export const maxDuration = 300;

/**
 * Restoration test: restores the newest backup into a scratch schema (restore_test), checks every
 * table's row count and checksum, then removes it. Never touches the app's own tables.
 * POST with header x-cron-secret (monthly, and before each release).
 */
export async function POST(req: Request) {
  if (!cronAllowed(req)) return new Response("Not found", { status: 404 });
  const r = await runRestoreTest("schedule");
  return Response.json(r, { status: r.ok ? 200 : 500 });
}
