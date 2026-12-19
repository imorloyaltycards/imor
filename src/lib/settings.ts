import "server-only";
import { one, q } from "./db";
import type { Closure } from "./trading";

/** Business settings (A1): closures. Opening days, approval etc. are columns on businesses. */

export type ClosureRow = Closure & { id: string; note: string | null; removed_at: Date | null };

const asDate = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

/** Closures that count (not removed). Removed ones stay in the table for history. */
export async function closuresFor(businessId: string): Promise<ClosureRow[]> {
  const rows = await q<ClosureRow>(
    `select id, start_date, end_date, note, removed_at from closures
      where business_id = $1 and removed_at is null order by start_date`,
    [businessId],
  );
  return rows.map((r) => ({ ...r, start_date: asDate(r.start_date), end_date: asDate(r.end_date) }));
}

export async function addClosure(businessId: string, start: string, end: string, note: string | null) {
  return one<{ id: string }>(
    "insert into closures (business_id, start_date, end_date, note) values ($1, $2::date, $3::date, $4) returning id",
    [businessId, start, end, note],
  );
}

export async function removeClosure(businessId: string, id: string) {
  await q("update closures set removed_at = now() where id = $1 and business_id = $2 and removed_at is null", [id, businessId]);
}
