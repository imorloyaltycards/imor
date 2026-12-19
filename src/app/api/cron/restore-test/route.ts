import { rawConnection } from "@/lib/db";
import { decodeBackup, listBackups, readBackup, restoreBackup } from "@/lib/backup";
import { cronAllowed } from "@/lib/cron-auth";

export const maxDuration = 300;

/**
 * Restoration test: takes the newest backup, restores it into a scratch schema (restore_test),
 * checks every table's row count and checksum against the backup, then removes the scratch schema.
 * Never touches the app's own tables. POST with header x-cron-secret (run monthly, and before each release).
 */
export async function POST(req: Request) {
  if (!cronAllowed(req)) return new Response("Not found", { status: 404 });
  const conn = await rawConnection();
  if (!conn) return Response.json({ error: "No database configured" }, { status: 500 });
  const target = "restore_test";
  try {
    const prefix = process.env.BACKUP_PREFIX?.trim() || (conn.schema === "public" ? "live" : conn.schema);
    const all = await listBackups(prefix);
    const latest = all.at(-1);
    if (!latest) return Response.json({ ok: false, error: "No backups yet" }, { status: 404 });
    const backup = decodeBackup(await readBackup(latest.name));
    await conn.sql.unsafe(`drop schema if exists ${target} cascade`);
    const t0 = Date.now();
    const report = await restoreBackup(conn.sql, backup, target);
    const ms = Date.now() - t0;
    console.log(`[restore-test] ${latest.name}: ${report.ok ? "OK" : "MISMATCH"} in ${ms} ms`);
    return Response.json({ ...report, file: latest.name, backup_created: backup.created_at, ms });
  } catch (e) {
    console.error("[restore-test] failed", e);
    return Response.json({ ok: false, error: String((e as Error).message).slice(0, 300) }, { status: 500 });
  } finally {
    await conn.sql.unsafe(`drop schema if exists ${target} cascade`).catch(() => {});
    await conn.sql.end({ timeout: 5 });
  }
}
