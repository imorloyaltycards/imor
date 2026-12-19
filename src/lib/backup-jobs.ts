import "server-only";
import { q, rawConnection } from "./db";
import { decodeBackup, encodeBackup, listBackups, makeBackup, pruneBackups, readBackup, restoreBackup, storeBackup } from "./backup";

/** Backup and restore-test jobs, shared by the scheduled endpoints and the admin page. Every run is recorded. */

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
    return { ok: true, file: stored.name, bytes: stored.size, tables, pruned };
  } catch (e) {
    const error = String((e as Error).message).slice(0, 300);
    console.error("[backup] failed", e);
    await record("backup", false, null, { error }, by);
    return { ok: false, error };
  } finally {
    await conn.sql.end({ timeout: 5 });
  }
}

export async function runRestoreTest(by: string) {
  const conn = await rawConnection();
  if (!conn) return { ok: false, error: "No database configured" };
  const target = "restore_test";
  try {
    const latest = (await listBackups(prefixFor(conn.schema))).at(-1);
    if (!latest) return { ok: false, error: "No backups yet" };
    const backup = decodeBackup(await readBackup(latest.name));
    await conn.sql.unsafe(`drop schema if exists ${target} cascade`);
    const t0 = Date.now();
    const report = await restoreBackup(conn.sql, backup, target);
    const ms = Date.now() - t0;
    const mismatched = report.tables.filter((t) => !t.match);
    await record("restore_test", report.ok, latest.name, { ms, tables: report.tables.length, rows: report.tables.reduce((n, t) => n + t.restored, 0), mismatched }, by);
    return { ...report, file: latest.name, backup_created: backup.created_at, ms };
  } catch (e) {
    const error = String((e as Error).message).slice(0, 300);
    console.error("[restore-test] failed", e);
    await record("restore_test", false, null, { error }, by);
    return { ok: false, error };
  } finally {
    await conn.sql.unsafe(`drop schema if exists ${target} cascade`).catch(() => {});
    await conn.sql.end({ timeout: 5 });
  }
}

export type BackupRun = { id: string; kind: string; ok: boolean; file: string | null; detail: Record<string, unknown>; started_by: string; created_at: Date };
export const recentRuns = (limit = 8) => q<BackupRun>("select * from backup_runs order by created_at desc limit $1", [limit]);
