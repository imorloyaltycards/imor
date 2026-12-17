import "server-only";
import fs from "node:fs";
import path from "node:path";

/**
 * Tiny database layer.
 * - Production: DATABASE_URL points at Supabase Postgres (London).
 * - Local dev / demo: no DATABASE_URL, so we run real Postgres in-process
 *   with PGlite and store it in ./.data. Same SQL either way.
 */

export type Q = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

type Driver = { q: Q; tx: <R>(fn: (q: Q) => Promise<R>) => Promise<R> };

const g = globalThis as unknown as { __imorDb?: Promise<Driver> };

async function makeDriver(): Promise<Driver> {
  const schema = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");

  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    // prepare:false is required for Supabase's transaction pooler (port 6543).
    const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 5, ssl: "require" });
    const wrap = (s: typeof sql): Q => async (text, params = []) =>
      (await s.unsafe(text, params as never[])) as never;
    if (process.env.DB_AUTO_MIGRATE !== "false") await sql.unsafe(schema);
    return {
      q: wrap(sql),
      tx: (fn) => sql.begin((t) => fn(wrap(t as unknown as typeof sql))) as never,
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const db = await PGlite.create(dir, {});
  await db.exec(schema);
  const wrap = (d: { query: typeof db.query }): Q => async (text, params = []) =>
    (await d.query(text, params as unknown[])).rows as never;
  return {
    q: wrap(db),
    tx: (fn) => db.transaction((t) => fn(wrap(t))),
  };
}

function driver() {
  if (!g.__imorDb) g.__imorDb = makeDriver();
  return g.__imorDb;
}

export const q: Q = async (text, params) => (await driver()).q(text, params);
export const tx = async <R>(fn: (q: Q) => Promise<R>) => (await driver()).tx(fn);

export async function one<T = Record<string, unknown>>(text: string, params?: unknown[]) {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}
