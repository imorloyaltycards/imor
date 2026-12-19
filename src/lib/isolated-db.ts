import "server-only";

type Sql = import("postgres").Sql;

/**
 * A brand-new, empty Postgres database that lives only in this server's memory (PGlite), for restore tests.
 * It has no network connection and no credentials, so nothing done in it can reach the live database.
 * It is thrown away when close() is called. Only the small part of the postgres.js API that backup.ts uses
 * (unsafe and begin) is provided.
 */
export async function isolatedDatabase(timezone = "UTC"): Promise<{ sql: Sql; close: () => Promise<void> }> {
  const mod = "@electric-sql/pglite";
  const { PGlite } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ mod)) as typeof import("@electric-sql/pglite");
  const db = await PGlite.create();
  type Runner = Pick<typeof db, "query" | "exec">;
  const unsafeOf = (d: Runner) => async (text: string, params?: unknown[]) => {
    if (params?.length) return (await d.query(text, params)).rows;
    const results = await d.exec(text);
    return results.at(-1)?.rows ?? [];
  };
  await db.exec(`set timezone to '${timezone.replace(/'/g, "")}'`);
  const sql = {
    unsafe: unsafeOf(db),
    begin: (fn: (t: unknown) => Promise<unknown>) => db.transaction((t) => fn({ unsafe: unsafeOf(t) })),
  };
  return { sql: sql as unknown as Sql, close: () => db.close() };
}
