import "server-only";
import { q, rawConnection } from "./db";
import { isolatedDatabase } from "./isolated-db";
import { decodeBackup, encodeBackup, listBackups, makeBackup, pruneBackups, readBackup, restoreBackup, storeBackup } from "./backup";

/** Backup and restore-test jobs, shared by the scheduled endpoints and the admin page. Every run is recorded. */

/**
 * Tell the platform admins (ADMIN_EMAILS) when a backup or restore test goes wrong. The "[backup-alert]" log line
 * also lets a Google Cloud log-based alert fire, which still works if email isn't set up.
 */
export async function backupAlert(subject: string, detail: string) {
  console.error(`[backup-alert] ${subject}: ${detail}`);
  const to = (process.env.ADMIN_EMAILS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!to.length || !process.env.RESEND_API_KEY) return;
  const { sendEmail } = await import("./email");
  const where = process.env.DB_SCHEMA?.trim() ? `preview (${process.env.DB_SCHEMA})` : "LIVE";
  for (const a of to)
    await sendEmail(a, `iMor ${where}: ${subject}`, `${subject}\n\n${detail}\n\nCheck /admin > Backups.`).catch((e) => console.error("[backup-alert] email failed", e));
}

/** Called by the scheduler: alert (once a day) if there has been no successful backup for 26 hours. */
export async function checkBackupsFresh() {
  const r = await q<{ last: Date | null; any: number }>(
    "select max(created_at) filter (where ok and kind = 'backup') as last, count(*)::int as any from backup_runs",
  );
  const last = r[0]?.last ? new Date(r[0].last) : null;
  if (last && Date.now() - last.getTime() < 26 * 3600_000) return { ok: true, last };
  const detail = last ? `The last successful backup was ${last.toISOString()}.` : "There has never been a successful backup.";
  await backupAlert("No backup in the last 26 hours", detail);
  return { ok: true, stale: true, last, alerted: true };
}

/**
 * Independent missing-backup monitor (e.g. a free healthchecks.io check, HEARTBEAT_URL). We ping it after each
 * successful backup; if the pings stop for any reason (app down, scheduler stopped, backups failing) the monitor
 * itself emails us. "/fail" tells it straight away that a run failed.
 */
async function heartbeat(ok: boolean, note: string) {
  const url = process.env.HEARTBEAT_URL?.trim();
  if (!url) return;
  await fetch(ok ? url : `${url.replace(/\/$/, "")}/fail`, { method: "POST", body: note.slice(0, 500), signal: AbortSignal.timeout(10_000) }).catch(
    (e) => console.error("[backup] heartbeat failed", e),
  );
}

/**
 * Admin "Send test alert": fires every alert path exactly as a real failure would (log line, admin emails,
 * heartbeat /fail), clearly marked as a test. The next successful backup clears the heartbeat again.
 */
export async function testAlert(by: string) {
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  await backupAlert("TEST alert (nothing failed)", `Sent from /admin by ${by} at ${new Date().toISOString()} to check that alerts reach you.`);
  await heartbeat(false, `TEST alert from /admin by ${by}`);
  await record("alert_test", true, null, { admins: admins.length, heartbeat: Boolean(process.env.HEARTBEAT_URL?.trim()) }, by);
  return { admins, email: Boolean(process.env.RESEND_API_KEY), heartbeat: Boolean(process.env.HEARTBEAT_URL?.trim()) };
}

const prefixFor = (schema: string) => process.env.BACKUP_PREFIX?.trim() || (schema === "public" ? "live" : schema);

async function record(kind: string, ok: boolean, file: string | null, detail: object, by: string) {
  await q("insert into backup_runs (kind, ok, file, detail, started_by) values ($1,$2,$3,($4::text)::jsonb,$5)", [
    kind,
    ok,
    file,
    JSON.stringify(detail),
    by,
  ]).catch((e) => console.error("[backup] could not record run", e));
}

export async function runBackup(by: string) {
  const conn = await rawConnection();
  if (!conn) return { ok: false, error: "No database configured" };
  try {
    const backup = await makeBackup(conn.sql, conn.schema);
    const prefix = prefixFor(conn.schema);
    const stored = await storeBackup(prefix, encodeBackup(backup));
    const pruned = await pruneBackups(prefix);
    const tables = Object.fromEntries(backup.tables.map((t) => [t.name, t.count]));
    await record("backup", true, stored.name, { bytes: stored.size, tables, pruned }, by);
    console.log(`[backup] ${stored.name} ${stored.size} bytes, pruned ${pruned}`);
    await heartbeat(true, `${stored.name} ${stored.size} bytes`);
    return { ok: true, file: stored.name, bytes: stored.size, tables, pruned };
  } catch (e) {
    const error = String((e as Error).message).slice(0, 300);
    console.error("[backup] failed", e);
    await record("backup", false, null, { error }, by);
    await backupAlert("Backup failed", error);
    await heartbeat(false, error);
    return { ok: false, error };
  } finally {
    await conn.sql.end({ timeout: 5 });
  }
}

/**
 * Restore the newest backup into a brand-new database that exists only in this server's memory, then check every
 * table's row count and checksum. The test database has no connection to the live database, so a restore test
 * cannot read or change live customer tables. It is thrown away afterwards.
 */
export async function runRestoreTest(by: string) {
  const conn = await rawConnection();
  if (!conn) return { ok: false, error: "No database configured" };
  const prefix = prefixFor(conn.schema);
  await conn.sql.end({ timeout: 5 }); // only needed to know which backups belong to this site
  let scratch: Awaited<ReturnType<typeof isolatedDatabase>> | null = null;
  try {
    const latest = (await listBackups(prefix)).at(-1);
    if (!latest) {
      await record("restore_test", false, null, { error: "No backups to test" }, by);
      await backupAlert("Restore test could not run", "There are no backups to test.");
      return { ok: false, error: "No backups yet" };
    }
    const backup = decodeBackup(await readBackup(latest.name));
    scratch = await isolatedDatabase(backup.timezone ?? "UTC");
    const t0 = Date.now();
    const report = await restoreBackup(scratch.sql, backup, "restore_test");
    const ms = Date.now() - t0;
    const mismatched = report.tables.filter((t) => !t.match);
    await record(
      "restore_test",
      report.ok,
      latest.name,
      { ms, where: "isolated in-memory database", tables: report.tables.length, rows: report.tables.reduce((n, t) => n + t.restored, 0), mismatched },
      by,
    );
    if (!report.ok) await backupAlert("Restore test found differences", `Tables: ${mismatched.map((t) => t.name).join(", ")} (backup ${latest.name})`);
    return { ...report, file: latest.name, backup_created: backup.created_at, ms, isolated: true };
  } catch (e) {
    const error = String((e as Error).message).slice(0, 300);
    console.error("[restore-test] failed", e);
    await record("restore_test", false, null, { error }, by);
    await backupAlert("Restore test failed", error);
    return { ok: false, error };
  } finally {
    await scratch?.close().catch(() => {});
  }
}

export type BackupRun = { id: string; kind: string; ok: boolean; file: string | null; detail: Record<string, unknown>; started_by: string; created_at: Date };
export const recentRuns = (limit = 8) => q<BackupRun>("select * from backup_runs order by created_at desc limit $1", [limit]);
