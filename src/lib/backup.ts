import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { SCHEMA } from "./schema";

/**
 * Database backups (A0 Safety, 19 Dec 2026).
 *
 * Supabase's free plan has no automatic backups, so iMor makes its own:
 *  - A logical backup of every iMor table (rows as JSON, gzipped) with a row count and checksum per table.
 *    Stored off-site in a private Google Cloud Storage bucket in London (BACKUP_BUCKET), or in a local
 *    folder during development (BACKUP_DIR). In the bucket a lifecycle rule deletes files after 31 days (the app cannot
 *    delete or overwrite backups); locally the app deletes files older than BACKUP_KEEP_DAYS (default 30).
 *  - Restores only ever write into a scratch schema (restore_*) or into an EMPTY app schema.
 *    They never overwrite live data.
 *
 * Everything here talks to Postgres through a raw postgres.js connection (not the app's scoped
 * query helpers), so it can work across schemas.
 */

type Sql = import("postgres").Sql;

export const schemaHash = () => createHash("sha256").update(SCHEMA).digest("hex").slice(0, 16);

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Unsafe identifier: ${s}`);
  return `"${s}"`;
};

export type TableInfo = { name: string; count: number; checksum: string; identity: string[] };
export type ForeignKey = { table: string; column: string; ref: string };
export type BackupFile = {
  format: "imor-backup-1";
  created_at: string;
  schema: string;
  schema_hash: string;
  /** Session time zone when the backup was made (dates inside the checksums are written in it). */
  timezone?: string;
  tables: TableInfo[];
  fks: ForeignKey[];
  rows: Record<string, unknown[]>;
};

/** Base tables in a schema, skipping our own snapshot bookkeeping. */
async function tablesOf(sql: Sql, schema: string): Promise<string[]> {
  const r = await sql.unsafe<{ t: string }[]>(
    `select table_name as t from information_schema.tables
      where table_schema = $1 and table_type = 'BASE TABLE' order by table_name`,
    [schema],
  );
  return r.map((x) => x.t);
}

/** Order-independent checksum of a table's contents (jsonb sorts keys, rows sorted by their text). */
async function checksum(sql: Sql, schema: string, table: string) {
  const [r] = await sql.unsafe<{ n: number; h: string | null }[]>(
    `select count(*)::int n, md5(coalesce(string_agg(j, '|' order by j), '')) h
       from (select to_jsonb(t)::text j from ${ident(schema)}.${ident(table)} t) x`,
  );
  return { count: r.n, checksum: r.h ?? "" };
}

async function foreignKeys(sql: Sql, schema: string): Promise<ForeignKey[]> {
  return sql.unsafe<ForeignKey[]>(
    `select c.conrelid::regclass::text as table_full, a.attname as column, c.confrelid::regclass::text as ref_full,
            cl.relname as table, rf.relname as ref
       from pg_constraint c
       join pg_class cl on cl.oid = c.conrelid
       join pg_class rf on rf.oid = c.confrelid
       join pg_namespace n on n.oid = cl.relnamespace
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
      where c.contype = 'f' and n.nspname = $1`,
    [schema],
  ).then((rows) => rows.map((r) => ({ table: r.table, column: r.column, ref: r.ref })));
}

async function identityColumns(sql: Sql, schema: string, table: string) {
  const r = await sql.unsafe<{ c: string }[]>(
    `select column_name as c from information_schema.columns
      where table_schema = $1 and table_name = $2 and is_identity = 'YES'`,
    [schema, table],
  );
  return r.map((x) => x.c);
}

/** Read every table in a schema into one backup object. Runs in one read-only snapshot so it is consistent. */
export async function makeBackup(sql: Sql, schema: string): Promise<BackupFile> {
  return sql.begin("isolation level repeatable read read only", async (t) => {
    const tx = t as unknown as Sql;
    const names = await tablesOf(tx, schema);
    const tables: TableInfo[] = [];
    const rows: Record<string, unknown[]> = {};
    for (const name of names) {
      const [{ data }] = await tx.unsafe<{ data: unknown[] }[]>(
        `select coalesce(json_agg(t), '[]'::json) as data from ${ident(schema)}.${ident(name)} t`,
      );
      rows[name] = data;
      tables.push({ name, ...(await checksum(tx, schema, name)), identity: await identityColumns(tx, schema, name) });
    }
    return {
      format: "imor-backup-1" as const,
      created_at: new Date().toISOString(),
      schema,
      schema_hash: schemaHash(),
      timezone: (await tx.unsafe<{ tz: string }[]>("select current_setting('TimeZone') as tz"))[0]?.tz ?? "UTC",
      tables,
      fks: await foreignKeys(tx, schema),
      rows,
    };
  }) as Promise<BackupFile>;
}

export const encodeBackup = (b: BackupFile) => gzipSync(Buffer.from(JSON.stringify(b)));
export const decodeBackup = (buf: Buffer): BackupFile => {
  const b = JSON.parse(gunzipSync(buf).toString("utf8"));
  if (b?.format !== "imor-backup-1") throw new Error("Not an iMor backup file");
  return b;
};

/** Parents before children, so foreign keys are satisfied while inserting. Self-references are handled separately. */
export function insertOrder(tables: string[], fks: ForeignKey[]): string[] {
  const deps = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const f of fks) if (f.table !== f.ref && deps.has(f.table) && deps.has(f.ref)) deps.get(f.table)!.add(f.ref);
  const out: string[] = [];
  const seen = new Set<string>();
  const visit = (t: string, path: Set<string>) => {
    if (seen.has(t)) return;
    if (path.has(t)) throw new Error(`Foreign key cycle at ${t}`);
    path.add(t);
    for (const d of deps.get(t) ?? []) visit(d, path);
    path.delete(t);
    seen.add(t);
    out.push(t);
  };
  for (const t of [...tables].sort()) visit(t, new Set());
  return out;
}

export type RestoreReport = {
  target: string;
  tables: { name: string; expected: number; restored: number; match: boolean }[];
  ok: boolean;
};

/**
 * Restore a backup into `target`. Allowed only when target is a scratch schema named restore_*,
 * or when it is completely empty of data. The app's own table definitions (SCHEMA) are created
 * first, so every constraint is checked while the rows go back in.
 */
export async function restoreBackup(sql: Sql, backup: BackupFile, target: string): Promise<RestoreReport> {
  ident(target);
  if (target === "public" || target === backup.schema) {
    // Only into an empty schema (e.g. a brand-new database after a disaster).
    const existing = (await tablesOf(sql, target)).filter((t) => t !== "imor_migrations");
    for (const t of existing) {
      const [{ n }] = await sql.unsafe<{ n: number }[]>(`select count(*)::int n from ${ident(target)}.${ident(t)}`);
      if (n > 0) throw new Error(`Refusing to restore: ${target}.${t} already has data`);
    }
  } else if (!target.startsWith("restore_")) {
    throw new Error("Restore target must be named restore_… or be an empty schema");
  }

  await sql.begin(async (t) => {
    const tx = t as unknown as Sql;
    await tx.unsafe(`create schema if not exists ${ident(target)}`);
    await tx.unsafe(`set local search_path to ${ident(target)}, public, extensions`);
    await tx.unsafe(SCHEMA);
    await tx.unsafe(
      `create table if not exists ${ident(target)}.imor_migrations (hash text primary key, applied_at timestamptz not null default now(), snapshot text)`,
    );
    // SCHEMA creates its tables empty, but a few one-off data fixes in it may have inserted rows: clear them.
    const created = await tablesOf(tx, target);
    if (created.length) await tx.unsafe(`truncate ${created.map((c) => `${ident(target)}.${ident(c)}`).join(", ")} cascade`);

    const names = backup.tables.map((x) => x.name).filter((n) => created.includes(n));
    const selfRefs = backup.fks.filter((f) => f.table === f.ref);
    for (const name of insertOrder(names, backup.fks)) {
      const data = backup.rows[name] ?? [];
      if (!data.length) continue;
      const info = backup.tables.find((x) => x.name === name)!;
      const self = selfRefs.filter((f) => f.table === name).map((f) => f.column);
      // Self-references (e.g. who referred whom): insert with the link empty, then fill it in.
      const firstPass = self.length ? data.map((r) => ({ ...(r as object), ...Object.fromEntries(self.map((c) => [c, null])) })) : data;
      for (let i = 0; i < firstPass.length; i += 500) {
        await tx.unsafe(
          `insert into ${ident(target)}.${ident(name)} ${info.identity.length ? "overriding system value" : ""}
           select * from json_populate_recordset(null::${ident(target)}.${ident(name)}, ($1::text)::json)`,
          [JSON.stringify(firstPass.slice(i, i + 500))],
        );
      }
      for (const col of self) {
        await tx.unsafe(
          `update ${ident(target)}.${ident(name)} d set ${ident(col)} = s.${ident(col)}
             from json_populate_recordset(null::${ident(target)}.${ident(name)}, ($1::text)::json) s
            where s.id = d.id and s.${ident(col)} is not null`,
          [JSON.stringify(data)],
        );
      }
      for (const col of info.identity) {
        await tx.unsafe(
          `select setval(pg_get_serial_sequence('${target}.${name}', '${col}'),
                         greatest(1, (select coalesce(max(${ident(col)}), 0) from ${ident(target)}.${ident(name)})))`,
        );
      }
    }
  });

  const tables: RestoreReport["tables"] = [];
  for (const info of backup.tables) {
    const now = (await tablesOf(sql, target)).includes(info.name) ? await checksum(sql, target, info.name) : { count: -1, checksum: "" };
    tables.push({ name: info.name, expected: info.count, restored: now.count, match: now.count === info.count && now.checksum === info.checksum });
  }
  return { target, tables, ok: tables.every((x) => x.match) };
}

/* ---------- Where backups are kept ---------- */

const keepDays = () => Math.max(7, Number(process.env.BACKUP_KEEP_DAYS ?? 30) || 30);

async function gcsToken(): Promise<string> {
  const r = await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", {
    headers: { "Metadata-Flavor": "Google" },
  });
  if (!r.ok) throw new Error(`No Google Cloud credentials (${r.status})`);
  return ((await r.json()) as { access_token: string }).access_token;
}

export type StoredBackup = { name: string; size: number; created: string };

/** Store a backup file. Name like "live/2026-12-19T03-00-00Z.json.gz". */
export async function storeBackup(prefix: string, file: Buffer): Promise<StoredBackup> {
  const name = `${prefix}/${new Date().toISOString().replace(/[:.]/g, "-")}.json.gz`;
  const bucket = process.env.BACKUP_BUCKET?.trim();
  if (bucket) {
    const r = await fetch(
      `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(name)}`,
      { method: "POST", headers: { authorization: `Bearer ${await gcsToken()}`, "content-type": "application/gzip" }, body: new Uint8Array(file) },
    );
    if (!r.ok) throw new Error(`Backup upload failed ${r.status}: ${(await r.text()).slice(0, 200)}`);
  } else {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { join, dirname } = await import("node:path");
    const path = join(localDir(), name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file);
  }
  return { name, size: file.length, created: new Date().toISOString() };
}

const localDir = () => process.env.BACKUP_DIR?.trim() || ".backups";

export async function listBackups(prefix: string): Promise<StoredBackup[]> {
  const bucket = process.env.BACKUP_BUCKET?.trim();
  if (bucket) {
    const out: StoredBackup[] = [];
    let page = "";
    do {
      const r = await fetch(
        `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o?prefix=${encodeURIComponent(prefix + "/")}${page ? `&pageToken=${page}` : ""}`,
        { headers: { authorization: `Bearer ${await gcsToken()}` } },
      );
      if (!r.ok) throw new Error(`Backup list failed ${r.status}`);
      const j = (await r.json()) as { items?: { name: string; size: string; timeCreated: string }[]; nextPageToken?: string };
      for (const i of j.items ?? []) out.push({ name: i.name, size: Number(i.size), created: i.timeCreated });
      page = j.nextPageToken ?? "";
    } while (page);
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  const { readdir, stat } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const dir = join(localDir(), prefix);
  const files = await readdir(dir).catch(() => [] as string[]);
  const out: StoredBackup[] = [];
  for (const f of files.sort()) {
    const s = await stat(join(dir, f));
    out.push({ name: `${prefix}/${f}`, size: s.size, created: s.mtime.toISOString() });
  }
  return out;
}

export async function readBackup(name: string): Promise<Buffer> {
  const bucket = process.env.BACKUP_BUCKET?.trim();
  if (bucket) {
    const r = await fetch(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(name)}?alt=media`, {
      headers: { authorization: `Bearer ${await gcsToken()}` },
    });
    if (!r.ok) throw new Error(`Backup download failed ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  }
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  return readFile(join(localDir(), name));
}

/**
 * Delete backups older than BACKUP_KEEP_DAYS, always keeping the newest 7. Local folder only: in a Cloud Storage
 * bucket the bucket's own lifecycle rule deletes old files, so the app needs no permission to delete backups.
 */
export async function pruneBackups(prefix: string) {
  if (process.env.BACKUP_BUCKET?.trim()) return 0;
  const all = await listBackups(prefix);
  const cutoff = Date.now() - keepDays() * 86_400_000;
  const old = all.slice(0, Math.max(0, all.length - 7)).filter((b) => new Date(b.created).getTime() < cutoff);
  const bucket = process.env.BACKUP_BUCKET?.trim();
  for (const b of old) {
    if (bucket) {
      await fetch(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(b.name)}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${await gcsToken()}` },
      });
    } else {
      const { unlink } = await import("node:fs/promises");
      const { join } = await import("node:path");
      await unlink(join(localDir(), b.name)).catch(() => {});
    }
  }
  return old.length;
}

/* ---------- Snapshot before a database change ---------- */

/**
 * Before the app changes the database structure (a new SCHEMA), copy every table into
 * snap_<schema>_<time> inside the same database. Gives an instant way back if a change goes wrong.
 * Keeps the newest 3 snapshots per schema. Runs inside the caller's transaction.
 */
export async function snapshotBeforeMigration(tx: Sql, schema: string): Promise<string | null> {
  const names = (await tablesOf(tx, schema)).filter((t) => t !== "imor_migrations");
  if (!names.length) return null; // brand-new database: nothing to protect
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const snap = `snap_${schema}_${stamp}`.slice(0, 60);
  await tx.unsafe(`create schema if not exists ${ident(snap)}`);
  for (const t of names) await tx.unsafe(`create table if not exists ${ident(snap)}.${ident(t)} as table ${ident(schema)}.${ident(t)}`);
  const old = await tx.unsafe<{ s: string }[]>(
    `select nspname as s from pg_namespace where nspname like $1 order by nspname desc offset 3`,
    [`snap\\_${schema}\\_%`],
  );
  for (const o of old) await tx.unsafe(`drop schema ${ident(o.s)} cascade`);
  return snap;
}

/**
 * Moving to a new, empty database (e.g. giving the preview its own Supabase project): set
 * RESTORE_IF_EMPTY_FROM=<prefix> (e.g. "preview") for the first start. If every iMor table is empty,
 * the newest backup under that prefix is restored. If there is any data at all, nothing happens.
 */
export async function restoreIfEmpty(sql: Sql, schema: string, prefix: string) {
  const names = (await tablesOf(sql, schema)).filter((t) => t !== "imor_migrations");
  for (const t of names) {
    const [{ n }] = await sql.unsafe<{ n: number }[]>(`select count(*)::int n from ${ident(schema)}.${ident(t)}`);
    if (n > 0) return { restored: false, reason: "database already has data" };
  }
  const latest = (await listBackups(prefix)).at(-1);
  if (!latest) return { restored: false, reason: `no backups under ${prefix}/` };
  const report = await restoreBackup(sql, decodeBackup(await readBackup(latest.name)), schema);
  console.log(`[db] restored ${latest.name} into empty ${schema}: ${report.ok ? "all tables match" : "MISMATCH"}`);
  return { restored: true, file: latest.name, ok: report.ok };
}
