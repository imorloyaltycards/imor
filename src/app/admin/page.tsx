import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, q } from "@/lib/db";
import { RESERVED_SLUGS } from "@/lib/presets";
import { getOwner, isAdminEmail } from "@/lib/session";
import { effectiveStatus, slugify, type Business } from "@/lib/store";
import { recentRuns, runBackup, runRestoreTest } from "@/lib/backup-jobs";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Super-admin", robots: { index: false } };

/**
 * Asif's private view: every shop, its usage, and the deal it was offered.
 * Deals: free period, free customer cap, price. Every change is recorded in `deals`.
 */

async function requireAdmin() {
  const o = await getOwner();
  if (!o || !isAdminEmail(o.email)) notFound();
  return o;
}

async function saveDeal(businessId: string, fd: FormData) {
  "use server";
  await requireAdmin();
  const num = (k: string) => {
    const v = String(fd.get(k) ?? "").trim();
    return v === "" ? null : Math.max(0, parseInt(v, 10) || 0);
  };
  const freeDays = num("free_days");
  const cap = num("free_customer_cap");
  const pricePounds = String(fd.get("price") ?? "").trim();
  const pricePence = pricePounds ? Math.round(parseFloat(pricePounds) * 100) : null;
  const status = String(fd.get("status") ?? "");
  const newSlug = slugify(String(fd.get("slug") ?? ""));
  if (newSlug && !RESERVED_SLUGS.has(newSlug)) {
    const taken = await one<{ id: string }>("select id from businesses where slug = $1", [newSlug]);
    if (!taken) await q("update businesses set slug = $2 where id = $1", [businessId, newSlug]);
  }
  const notes = String(fd.get("notes") ?? "").slice(0, 500);

  await q(
    `update businesses set
       trial_ends_at = case when $2::int is null then trial_ends_at else created_at + ($2::int * interval '1 day') end,
       free_customer_cap = $3,
       price_pence = coalesce($4, price_pence),
       status = case when $5 in ('trial','active','restricted') then $5 else status end
     where id = $1`,
    [businessId, freeDays, cap, pricePence, status],
  );
  await q(
    "insert into deals (business_id, free_days, free_customer_cap, price_pence, notes) values ($1,$2,$3,$4,$5)",
    [businessId, freeDays, cap, pricePence, notes || null],
  );
  revalidatePath("/admin");
}

async function backupNow(): Promise<{ error?: string; ok?: string }> {
  "use server";
  const admin = await requireAdmin();
  const r = await runBackup(admin.email);
  revalidatePath("/admin");
  return r.ok ? { ok: `Backup saved: ${r.file} (${Math.round((r.bytes ?? 0) / 1024)} KB).` } : { error: `Backup failed: ${r.error}` };
}

async function restoreTestNow(): Promise<{ error?: string; ok?: string }> {
  "use server";
  const admin = await requireAdmin();
  const r = await runRestoreTest(admin.email);
  revalidatePath("/admin");
  if ("tables" in r && r.tables) {
    const bad = r.tables.filter((t) => !t.match);
    return r.ok
      ? { ok: `Restore test passed: all ${r.tables.length} tables match the backup (${r.ms} ms).` }
      : { error: `Restore test found differences in: ${bad.map((t) => t.name).join(", ")}` };
  }
  return { error: `Restore test failed: ${"error" in r ? r.error : "unknown"}` };
}

const backupWhere = () =>
  process.env.BACKUP_BUCKET ? `Google Cloud Storage bucket ${process.env.BACKUP_BUCKET}` : "this server's disk only (no BACKUP_BUCKET set: not off-site)";

export default async function AdminPage() {
  await requireAdmin();
  const runs = await recentRuns();
  const shops = await q<
    Business & { customers: number; visits_30: number; owner_email: string | null; last_note: string | null }
  >(
    `select b.*,
       (select count(*)::int from cards c where c.business_id = b.id) as customers,
       (select count(*)::int from events e where e.business_id = b.id and e.kind = 'stamp' and not e.undone and e.created_at > now() - interval '30 days') as visits_30,
       (select email from owners o where o.business_id = b.id limit 1) as owner_email,
       (select notes from deals d where d.business_id = b.id order by created_at desc limit 1) as last_note
     from businesses b order by b.created_at desc`,
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">All shops</h1>
        <Link href="/portal" className="btn-ghost">
          My portal
        </Link>
      </div>
      <p className="mt-1 text-ink-soft">{shops.length} shops</p>

      <div className="panel mt-6">
        <h2 className="font-semibold">Backups</h2>
        <p className="mb-3 text-sm text-ink-soft">
          Kept in {backupWhere()}. Daily by schedule, plus a copy inside the database before every structure change.
          A restore test puts the newest backup into a scratch area, checks every table, then removes it.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <ActionForm action={backupNow} submit="Back up now" className="flex flex-col gap-2" submitClass="btn-primary py-3">
            <span className="sr-only">Back up now</span>
          </ActionForm>
          <ActionForm action={restoreTestNow} submit="Run restore test" className="flex flex-col gap-2" submitClass="btn-ghost py-3">
            <span className="sr-only">Run restore test</span>
          </ActionForm>
        </div>
        {runs.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line text-sm">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2">
                <span className={r.ok ? "font-semibold text-good" : "font-semibold text-bad"}>{r.ok ? "✓" : "✗"}</span>
                <span className="font-medium">{r.kind === "backup" ? "Backup" : "Restore test"}</span>
                <span className="text-ink-soft">
                  {new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {" · "}
                  {r.started_by}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">
                  {r.kind === "backup"
                    ? r.ok
                      ? `${Math.round(Number(r.detail.bytes ?? 0) / 1024)} KB`
                      : String(r.detail.error ?? "")
                    : r.ok
                      ? `${r.detail.tables} tables, ${r.detail.rows} rows match`
                      : String(r.detail.error ?? "differences found")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>


      <div className="mt-6 flex flex-col gap-4">
        {shops.map((s) => {
          const st = effectiveStatus(s);
          return (
            <details key={s.id} className="panel">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1">
                <span className="h-4 w-4 rounded-full" style={{ background: s.brand_color }} />
                <span className="text-lg font-semibold">{s.name}</span>
                <span className="text-sm text-ink-soft">/{s.slug}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st === "active" ? "bg-good/15 text-good" : st === "trial" ? "bg-gold/30" : "bg-bad/15 text-bad"}`}>
                  {st}
                </span>
                <span className="text-sm">{s.customers} customers</span>
                <span className="text-sm">{s.visits_30} visits (30d)</span>
                <span className="text-sm">£{(s.price_pence / 100).toFixed(2)}/mo</span>
                <span className="text-sm text-ink-soft">{s.owner_email}</span>
              </summary>
              <form action={saveDeal.bind(null, s.id)} className="mt-5 grid gap-3 sm:grid-cols-5">
                <label className="sm:col-span-5">
                  <span className="label">Web address (imor.co.uk/…). Changing it breaks QR posters already printed.</span>
                  <input name="slug" defaultValue={s.slug} className="field py-3 font-mono" />
                </label>
                <label>
                  <span className="label">Free days (from sign-up)</span>
                  <input name="free_days" type="number" min={0} placeholder="e.g. 90" className="field py-3" />
                </label>
                <label>
                  <span className="label">Free customer cap</span>
                  <input name="free_customer_cap" type="number" min={0} defaultValue={s.free_customer_cap ?? ""} placeholder="none" className="field py-3" />
                </label>
                <label>
                  <span className="label">Price £/month</span>
                  <input name="price" type="number" step="0.01" min={0} defaultValue={(s.price_pence / 100).toFixed(2)} className="field py-3" />
                </label>
                <label>
                  <span className="label">Status</span>
                  <select name="status" defaultValue={s.status} className="field py-3">
                    <option value="trial">trial</option>
                    <option value="active">active (paying)</option>
                    <option value="restricted">restricted</option>
                  </select>
                </label>
                <label className="sm:col-span-5">
                  <span className="label">What did we offer them? (saved in history)</span>
                  <input name="notes" defaultValue={s.last_note ?? ""} placeholder="e.g. Pilot: 3 months free, then £19 founding price for life" className="field py-3" />
                </label>
                <div className="flex items-center justify-between sm:col-span-5">
                  <span className="text-sm text-ink-soft">
                    Trial ends {new Date(s.trial_ends_at).toLocaleDateString("en-GB")} · joined {new Date(s.created_at).toLocaleDateString("en-GB")}
                  </span>
                  <button className="btn-primary py-3">Save deal</button>
                </div>
              </form>
            </details>
          );
        })}
      </div>
    </main>
  );
}
