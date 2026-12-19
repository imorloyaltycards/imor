import "server-only";
import { SCHEMA } from "./schema";

/**
 * Tiny database layer.
 * - Cloudflare (production): Supabase Postgres (London) reached through Cloudflare
 *   Hyperdrive, which keeps the real connections warm. Workers may not share a
 *   connection between requests, so each query/transaction opens a light client
 *   through Hyperdrive and closes it again.
 * - Node with DATABASE_URL: one shared connection pool (DB_SCHEMA puts the design preview in its own schema).
 * - Local dev / demo (no DATABASE_URL): real Postgres in-process via PGlite, stored in ./.data.
 */

export type Q = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;
type Driver = { q: Q; tx: <R>(fn: (q: Q) => Promise<R>) => Promise<R> };

const g = globalThis as unknown as { __imorDb?: Promise<Driver>; __imorMigrated?: boolean };

const isWorkers = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

type Sql = import("postgres").Sql;
const wrap = (s: Sql): Q => async (text, params = []) => (await s.unsafe(text, params as never[])) as never;

async function workersConnectionString(): Promise<string> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  const hd = (env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE;
  return hd?.connectionString ?? process.env.DATABASE_URL!;
}

/** Per-request client for Cloudflare Workers. */
async function withWorkersClient<R>(fn: (s: Sql) => Promise<R>): Promise<R> {
  const { default: postgres } = await import("postgres");
  const sql = postgres(await workersConnectionString(), { max: 1, prepare: false, fetch_types: false, onnotice: () => {} });
  try {
    if (!g.__imorMigrated && process.env.DB_AUTO_MIGRATE !== "false") {
      await sql.unsafe(SCHEMA);
      g.__imorMigrated = true;
    }
    return await fn(sql);
  } finally {
    // Don't hold the request open waiting for the socket to close.
    void sql.end({ timeout: 1 });
  }
}

/**
 * Apply the database structure (SCHEMA) only when it has changed, one instance at a time,
 * and take a snapshot of every table first (A0 Safety). All in one transaction: if the change
 * fails, nothing is left half-done.
 */
async function migrate(sql: Sql, schema: string) {
  const { schemaHash, snapshotBeforeMigration } = await import("./backup");
  const hash = schemaHash();
  await sql.begin(async (t) => {
    const tx = t as unknown as Sql;
    await tx.unsafe("select pg_advisory_xact_lock(hashtext($1))", [`imor-migrate-${schema}`]);
    await tx.unsafe(`set local search_path to ${schema}, public, extensions`);
    await tx.unsafe(
      `create table if not exists ${schema}.imor_migrations (hash text primary key, applied_at timestamptz not null default now(), snapshot text)`,
    );
    const done = await tx.unsafe(`select 1 from ${schema}.imor_migrations where hash = $1`, [hash]);
    if (done.length) return;
    // Snapshots live in the same database (free plan: 500 MB), so skip them once it gets big;
    // the daily off-site backup still covers it.
    const [{ mb }] = await tx.unsafe<{ mb: number }[]>("select (pg_database_size(current_database()) / 1048576)::int as mb");
    const snapshot = mb < 150 ? await snapshotBeforeMigration(tx, schema) : null;
    await tx.unsafe(SCHEMA);
    await tx.unsafe(`insert into ${schema}.imor_migrations (hash, snapshot) values ($1, $2)`, [hash, snapshot]);
    console.log(`[db] ${schema}: structure updated (${hash})${snapshot ? `, snapshot ${snapshot}` : ""}`);
  });
  const from = process.env.RESTORE_IF_EMPTY_FROM?.trim();
  if (from) {
    const { restoreIfEmpty } = await import("./backup");
    await restoreIfEmpty(sql, schema, from).catch((e) => console.error("[db] restore into empty database failed", e));
  }
}

async function makeNodeDriver(): Promise<Driver> {
  // Trimmed: secrets uploaded from a text file often end with a newline.
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const { default: postgres } = await import("postgres");
    // prepare:false is required for Supabase's transaction pooler (port 6543).
    const sql = postgres(url, { prepare: false, max: 5, onnotice: () => {}, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require" });

    // Design preview: keep all its tables in their own schema (e.g. DB_SCHEMA=preview) inside the same
    // database, fully apart from the live tables. The pooler doesn't keep session settings, so every
    // query runs in a short transaction that sets the schema first.
    const schema = process.env.DB_SCHEMA?.trim();
    if (schema) {
      if (!/^[a-z_][a-z0-9_]*$/.test(schema) || schema === "public") throw new Error("DB_SCHEMA must be a simple lowercase name other than public");
      const scoped = <R>(fn: (t: Sql) => Promise<R>) =>
        sql.begin(async (t) => {
          await t.unsafe(`set local search_path to ${schema}, public, extensions`);
          return fn(t as unknown as Sql);
        }) as Promise<R>;
      if (process.env.DB_AUTO_MIGRATE !== "false") {
        await sql.unsafe(`create schema if not exists ${schema}`);
        await migrate(sql, schema);
      }
      return { q: (text, params) => scoped((t) => wrap(t)(text, params)), tx: (fn) => scoped((t) => fn(wrap(t))) };
    }

    if (process.env.DB_AUTO_MIGRATE !== "false") await migrate(sql, "public");
    return { q: wrap(sql), tx: (fn) => sql.begin((t) => fn(wrap(t as unknown as Sql))) as never };
  }

  // Local only. The specifier is hidden from the bundler so PGlite never ships to Cloudflare.
  const pgliteMod = "@electric-sql/pglite";
  const { PGlite } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pgliteMod)) as typeof import("@electric-sql/pglite");
  const fs = await import("node:fs");
  const path = await import("node:path");
  // Design preview (PREVIEW_DEMO=1): throwaway in-memory database, reset on every restart.
  let db: InstanceType<typeof PGlite>;
  if (process.env.PREVIEW_DEMO === "1") db = await PGlite.create();
  else {
    const dir = path.join(process.cwd(), ".data", "pglite");
    fs.mkdirSync(dir, { recursive: true });
    db = await PGlite.create(dir);
  }
  await db.exec(SCHEMA);
  const wrapLite = (d: { query: typeof db.query }): Q => async (text, params = []) =>
    (await d.query(text, params as unknown[])).rows as never;
  return { q: wrapLite(db), tx: (fn) => db.transaction((t) => fn(wrapLite(t))) };
}

export const q: Q = async (text, params) => {
  if (isWorkers) return withWorkersClient((s) => wrap(s)(text, params));
  g.__imorDb ??= makeNodeDriver();
  return (await g.__imorDb).q(text, params);
};

export const tx = async <R>(fn: (q: Q) => Promise<R>): Promise<R> => {
  if (isWorkers) return withWorkersClient((s) => s.begin((t) => fn(wrap(t as unknown as Sql))) as Promise<R>);
  g.__imorDb ??= makeNodeDriver();
  return (await g.__imorDb).tx(fn);
};

export async function one<T = Record<string, unknown>>(text: string, params?: unknown[]) {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/** A separate raw connection for backups and restore tests (not scoped to one schema). Caller must end() it. */
export async function rawConnection(): Promise<{ sql: Sql; schema: string } | null> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {}, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require" });
  return { sql, schema: process.env.DB_SCHEMA?.trim() || "public" };
}
