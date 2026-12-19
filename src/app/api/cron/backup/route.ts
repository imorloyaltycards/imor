import { rawConnection } from "@/lib/db";
import { encodeBackup, makeBackup, pruneBackups, storeBackup } from "@/lib/backup";
import { cronAllowed } from "@/lib/cron-auth";

export const maxDuration = 300;

/**
 * Daily off-site backup (Cloud Scheduler, e.g. 03:00 UK). POST with header x-cron-secret.
 * Saved as <prefix>/<time>.json.gz, where prefix is BACKUP_PREFIX (default "live", or the preview schema name).
 */
export async function POST(req: Request) {
  if (!cronAllowed(req)) return new Response("Not found", { status: 404 });
  const conn = await rawConnection();
  if (!conn) return Response.json({ error: "No database configured" }, { status: 500 });
  try {
    const backup = await makeBackup(conn.sql, conn.schema);
    const prefix = process.env.BACKUP_PREFIX?.trim() || (conn.schema === "public" ? "live" : conn.schema);
    const stored = await storeBackup(prefix, encodeBackup(backup));
    const pruned = await pruneBackups(prefix);
    console.log(`[backup] ${stored.name} ${stored.size} bytes, ${backup.tables.length} tables, pruned ${pruned}`);
    return Response.json({
      ok: true,
      file: stored.name,
      bytes: stored.size,
      tables: Object.fromEntries(backup.tables.map((t) => [t.name, t.count])),
      pruned,
    });
  } catch (e) {
    console.error("[backup] failed", e);
    return Response.json({ ok: false, error: String((e as Error).message).slice(0, 300) }, { status: 500 });
  } finally {
    await conn.sql.end({ timeout: 5 });
  }
}
