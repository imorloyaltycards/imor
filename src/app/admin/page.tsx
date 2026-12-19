import Link from "next/link";
import { rangeFor } from "@/lib/date-range-server";
import { inRange } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, q } from "@/lib/db";
import { RESERVED_SLUGS } from "@/lib/presets";
import { hasFeature, onTrial, premiumGranted } from "@/lib/plan";
import {
  phoneVerification,
  setPhoneVerification,
  textProviderReady,
} from "@/lib/platform";
import { getOwner, isAdminEmail } from "@/lib/session";
import { ActionForm } from "@/components/ActionForm";
import { emailAllowed, sendEmail } from "@/lib/email";
import { effectiveStatus, slugify, type Business } from "@/lib/store";
import { recentRuns, runBackup, runRestoreTest, testAlert } from "@/lib/backup-jobs";
import { emailAllowed as allowedForAlert } from "@/lib/email";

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
  const pricePence = pricePounds
    ? Math.round(parseFloat(pricePounds) * 100)
    : null;
  const status = String(fd.get("status") ?? "");
  const newSlug = slugify(String(fd.get("slug") ?? ""));
  if (newSlug && !RESERVED_SLUGS.has(newSlug)) {
    const taken = await one<{ id: string }>(
      "select id from businesses where slug = $1",
      [newSlug],
    );
    if (!taken)
      await q("update businesses set slug = $2 where id = $1", [
        businessId,
        newSlug,
      ]);
  }
  let notes = String(fd.get("notes") ?? "").slice(0, 500);
  // Time zone: set automatically (UK = Europe/London), hidden from owners; only corrected here.
  const tz = String(fd.get("timezone") ?? "").trim();
  if (tz && Intl.supportedValuesOf("timeZone").concat("UTC").includes(tz)) {
    const changed = await q("update businesses set timezone = $2 where id = $1 and timezone is distinct from $2 returning id", [businessId, tz]);
    if (changed.length) notes = `${notes ? `${notes} · ` : ""}Time zone set to ${tz}`.slice(0, 500);
  }
  const plan = String(fd.get("plan") ?? "");
  const premiumUntilRaw = String(fd.get("premium_until") ?? "").trim();
  // A date (UK) means "Premium free until the end of that day"; empty clears it.
  const premiumUntil = /^\d{4}-\d{2}-\d{2}$/.test(premiumUntilRaw)
    ? premiumUntilRaw
    : null;
  const priceLocked = fd.get("price_locked") === "1";
  const admin = await requireAdmin();

  await q(
    `update businesses set
       trial_ends_at = case when $2::int is null then trial_ends_at else created_at + ($2::int * interval '1 day') end,
       free_customer_cap = $3,
       price_pence = coalesce($4, price_pence),
       status = case when $5 in ('trial','active','restricted') then $5 else status end,
       plan = case when $6 in ('standard','premium') then $6 else plan end,
       premium_until = case when $7::text is null then null
                            else (($7::text)::date + 1)::timestamp at time zone 'Europe/London' end,
       price_locked = $8
     where id = $1`,
    [
      businessId,
      freeDays,
      cap,
      pricePence,
      status,
      plan,
      premiumUntil,
      priceLocked,
    ],
  );
  await q(
    `insert into deals (business_id, free_days, free_customer_cap, price_pence, notes, plan, status, premium_until, price_locked, set_by)
     select id, $2, $3, price_pence, $4, plan, status, premium_until, price_locked, $5 from businesses where id = $1`,
    [businessId, freeDays, cap, notes || null, admin.email],
  );
  revalidatePath("/admin");
}

async function saveVerification(fd: FormData) {
  "use server";
  const admin = await requireAdmin();
  const cur = await phoneVerification();
  const enabled = fd.get("enabled") === "1";
  await setPhoneVerification(
    {
      enabled,
      channel: fd.get("channel") === "whatsapp" ? "whatsapp" : "sms",
      transitionDays: [60, 90].includes(Number(fd.get("transitionDays")))
        ? Number(fd.get("transitionDays"))
        : 90,
      enabledAt: enabled ? (cur.enabledAt ?? new Date().toISOString()) : null,
    },
    admin.email,
  );
  revalidatePath("/admin");
}

/** Sends one test email and shows Resend's exact answer, so email setup can be checked without server logs. */
async function testEmail(
  _p: { error?: string; ok?: string },
  fd: FormData,
): Promise<{ error?: string; ok?: string }> {
  "use server";
  const admin = await requireAdmin();
  if (!process.env.RESEND_API_KEY)
    return {
      error:
        "RESEND_API_KEY isn't set on this server, so emails only go to the log.",
    };
  const to = String(fd.get("to") ?? "").trim() || admin.email;
  if (!emailAllowed(to))
    return { error: `Blocked: ${to} isn't on this site's EMAIL_ALLOW list, so nothing was sent (test-site safety net).` };
  try {
    await sendEmail(
      to,
      "iMor test email",
      `This is a test email from iMor (${new Date().toISOString()}).\n\nIf you can read this, email is working.`,
    );
    return { ok: `Sent to ${to}. Check the inbox (and spam).` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

async function alertTestNow(): Promise<{ error?: string; ok?: string }> {
  "use server";
  const admin = await requireAdmin();
  const r = await testAlert(admin.email);
  const mailed = r.email ? r.admins.filter((a) => allowedForAlert(a)) : [];
  const skipped = r.admins.filter((a) => !mailed.includes(a));
  return {
    ok:
      `Test alert sent. Email: ${mailed.length ? mailed.join(", ") : "none"}` +
      (skipped.length ? ` (not emailed: ${skipped.join(", ")}${r.email ? ", not on EMAIL_ALLOW" : ", no RESEND_API_KEY"})` : "") +
      `. Heartbeat: ${r.heartbeat ? "marked failed (run a backup to clear it)" : "HEARTBEAT_URL not set"}. Log line: [backup-alert].`,
  };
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

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const admin = await requireAdmin();
  const range = await rangeFor("admin", await searchParams, { fallback: "30d" });
  // Platform numbers for the chosen period (UK dates). Onboarding = owner finished the card step (kind chosen + first customer).
  const stats = (await one<{
    businesses: number;
    with_customer: number;
    customers: number;
    visits: number;
    plan_changes: number;
    restricted: number;
    premium_grants: number;
  }>(
    `select
       (select count(*)::int from businesses where ${inRange("created_at", 1, 2)}) as businesses,
       (select count(*)::int from businesses b where ${inRange("b.created_at", 1, 2)}
          and exists (select 1 from cards c where c.business_id = b.id)) as with_customer,
       (select count(*)::int from cards where ${inRange("created_at", 1, 2)}) as customers,
       (select count(*)::int from events e where e.kind = 'stamp' and not e.undone
          and coalesce(e.note,'') not in ('welcome bonus','extra stamp') and ${inRange("e.created_at", 1, 2)}) as visits,
       (select count(*)::int from deals where ${inRange("created_at", 1, 2)}) as plan_changes,
       (select count(*)::int from deals where status = 'restricted' and ${inRange("created_at", 1, 2)}) as restricted,
       (select count(*)::int from deals where premium_until is not null and ${inRange("created_at", 1, 2)}) as premium_grants`,
    [range.from, range.to],
  ))!;
  const pv = await phoneVerification();
  const provider = textProviderReady();
  const shops = await q<
    Business & {
      customers: number;
      visits_30: number;
      owner_email: string | null;
      last_note: string | null;
      history: {
        created_at: string;
        plan: string | null;
        status: string | null;
        price_pence: number | null;
        price_locked: boolean | null;
        premium_until: string | null;
        free_days: number | null;
        free_customer_cap: number | null;
        notes: string | null;
        set_by: string | null;
      }[];
    }
  >(
    `select b.*,
       (select count(*)::int from cards c where c.business_id = b.id) as customers,
       (select count(*)::int from events e where e.business_id = b.id and e.kind = 'stamp' and not e.undone
          and coalesce(e.note,'') not in ('welcome bonus','extra stamp') and ${inRange("e.created_at", 1, 2)}) as visits_30,
       (select email from owners o where o.business_id = b.id limit 1) as owner_email,
       (select notes from deals d where d.business_id = b.id order by created_at desc limit 1) as last_note,
       coalesce((select json_agg(h) from (select created_at, plan, status, price_pence, price_locked, premium_until, free_days,
                                                 free_customer_cap, notes, set_by
                                            from deals d where d.business_id = b.id order by created_at desc limit 8) h), '[]'::json) as history
     from businesses b order by b.created_at desc`,
    [range.from, range.to],
  );

  for (const s of shops)
    if (typeof s.history === "string") s.history = JSON.parse(s.history);
  const runs = await recentRuns();

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8">
      <datalist id="tz-list">
        {["Europe/London", "Europe/Dublin", "Europe/Paris", "Europe/Madrid", "America/New_York", "Asia/Dubai", "UTC"].map((z) => (
          <option key={z} value={z} />
        ))}
      </datalist>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">All shops</h1>
        <Link href="/portal" className="btn-ghost">
          My portal
        </Link>
      </div>
      <p className="mt-1 text-ink-soft">{shops.length} shops</p>

      <section className="panel mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Platform activity</h2>
          <DateRangePicker screen="admin" value={range} today={range.today} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            ["Businesses registered", stats.businesses],
            ["…of those with a customer", stats.with_customer],
            ["Customers joined", stats.customers],
            ["Recorded visits", stats.visits],
            ["Plan / price changes", stats.plan_changes],
            ["Set to restricted", stats.restricted],
            ["Premium granted", stats.premium_grants],
          ].map(([l, v]) => (
            <div key={l as string} className="rounded-2xl bg-cream px-3 py-2">
              <div className="font-display text-2xl font-semibold">{v}</div>
              <div className="text-xs text-ink-soft">{l}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-soft">Billing isn&apos;t connected yet, so there are no payment or cancellation figures; &ldquo;restricted&rdquo; is the closest to a cancellation for now.</p>
      </section>

      <form
        action={saveVerification}
        className="panel mt-6 grid gap-3 sm:grid-cols-4 sm:items-end"
      >
        <div className="sm:col-span-4">
          <h2 className="font-semibold">
            Customer mobile verification (all shops)
          </h2>
          <p className="text-sm text-ink-soft">
            Off for the pilot: customers give their mobile when they join and
            it&apos;s stored unverified. When on, new customers verify by code,
            existing customers see &ldquo;Let&apos;s keep your rewards
            safe&rdquo; (they can keep collecting stamps), and refer-a-friend
            rewards wait for verified numbers.
            {!provider &&
              " No text provider is set up yet, so codes only go to the server log."}
          </p>
        </div>
        <label>
          <span className="label">Verification</span>
          <select
            name="enabled"
            defaultValue={pv.enabled ? "1" : "0"}
            className="field py-3"
          >
            <option value="0">Off</option>
            <option value="1">On</option>
          </select>
        </label>
        <label>
          <span className="label">Send codes by</span>
          <select
            name="channel"
            defaultValue={pv.channel}
            className="field py-3"
          >
            <option value="sms">Text (SMS)</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
        </label>
        <label>
          <span className="label">Existing customers have</span>
          <select
            name="transitionDays"
            defaultValue={String(pv.transitionDays)}
            className="field py-3"
          >
            <option value="60">60 days</option>
            <option value="90">90 days</option>
          </select>
        </label>
        <button className="btn-primary py-3">Save</button>
      </form>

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
          <ActionForm action={alertTestNow} submit="Send test alert" className="flex flex-col gap-2" submitClass="btn-ghost py-3">
            <span className="sr-only">Send test alert</span>
          </ActionForm>
        </div>
        {runs.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line text-sm">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2">
                <span className={r.ok ? "font-semibold text-good" : "font-semibold text-bad"}>{r.ok ? "✓" : "✗"}</span>
                <span className="font-medium">{r.kind === "backup" ? "Backup" : r.kind === "alert_test" ? "Test alert" : "Restore test"}</span>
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

      <div className="panel mt-6">
        <h2 className="font-semibold">Test email</h2>
        <p className="mb-3 text-sm text-ink-soft">
          {process.env.RESEND_API_KEY
            ? `Sends from ${process.env.EMAIL_FROM ?? "iMor <hello@imor.co.uk>"} and shows Resend's exact answer.`
            : "Email isn't set up on this server yet."}
        </p>
        <ActionForm
          action={testEmail}
          submit="Send test email"
          className="flex flex-col gap-3 sm:flex-row"
          submitClass="btn-primary py-3"
        >
          <input
            name="to"
            type="email"
            defaultValue={admin.email}
            className="field py-3 sm:flex-1"
            aria-label="Send to"
          />
        </ActionForm>
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {shops.map((s) => {
          const st = effectiveStatus(s);
          return (
            <details key={s.id} className="panel">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1">
                <span
                  className="h-4 w-4 rounded-full"
                  style={{ background: s.brand_color }}
                />
                <span className="text-lg font-semibold">{s.name}</span>
                <span className="text-sm text-ink-soft">/{s.slug}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st === "active" ? "bg-good/15 text-good" : st === "trial" ? "bg-gold/30" : "bg-bad/15 text-bad"}`}
                >
                  {st}
                </span>
                <span className="rounded-full bg-violet/10 px-2.5 py-0.5 text-xs font-semibold text-violet">
                  {hasFeature(s, "treats") ? "Premium features" : "Standard"}
                  {s.plan !== "premium" && onTrial(s) ? " (trial)" : ""}
                  {s.plan !== "premium" && !onTrial(s) && premiumGranted(s)
                    ? " (granted)"
                    : ""}
                </span>
                <span className="text-sm">{s.customers} customers</span>
                <span className="text-sm">{s.visits_30} visits ({range.key === "custom" ? "period" : range.label.toLowerCase()})</span>
                <span className="text-sm">
                  £{(s.price_pence / 100).toFixed(2)}/mo
                </span>
                <span className="text-sm text-ink-soft">{s.owner_email}</span>
              </summary>
              <form
                action={saveDeal.bind(null, s.id)}
                className="mt-5 grid gap-3 sm:grid-cols-3"
              >
                <label className="sm:col-span-3">
                  <span className="label">
                    Web address (imor.co.uk/…). Changing it breaks QR posters
                    already printed.
                  </span>
                  <input
                    name="slug"
                    defaultValue={s.slug}
                    className="field py-3 font-mono"
                  />
                </label>
                <label>
                  <span className="label">Free days (from sign-up)</span>
                  <input
                    name="free_days"
                    type="number"
                    min={0}
                    placeholder="e.g. 90"
                    className="field py-3"
                  />
                </label>
                <label>
                  <span className="label">Free customer cap</span>
                  <input
                    name="free_customer_cap"
                    type="number"
                    min={0}
                    defaultValue={s.free_customer_cap ?? ""}
                    placeholder="none"
                    className="field py-3"
                  />
                </label>
                <label>
                  <span className="label">Price £/month</span>
                  <input
                    name="price"
                    type="number"
                    step="0.01"
                    min={0}
                    defaultValue={(s.price_pence / 100).toFixed(2)}
                    className="field py-3"
                  />
                </label>
                <label>
                  <span className="label">Status</span>
                  <select
                    name="status"
                    defaultValue={s.status}
                    className="field py-3"
                  >
                    <option value="trial">trial</option>
                    <option value="active">active (paying)</option>
                    <option value="restricted">restricted</option>
                  </select>
                </label>
                <label>
                  <span className="label">Plan</span>
                  <select
                    name="plan"
                    defaultValue={s.plan === "premium" ? "premium" : "standard"}
                    className="field py-3"
                  >
                    <option value="standard">Standard</option>
                    <option value="premium">Premium</option>
                  </select>
                </label>
                <label>
                  <span className="label">Premium free until (any plan)</span>
                  <input
                    name="premium_until"
                    type="date"
                    defaultValue={
                      s.premium_until
                        ? new Date(
                            new Date(s.premium_until).getTime() - 86_400_000,
                          )
                            .toISOString()
                            .slice(0, 10)
                        : ""
                    }
                    className="field py-3"
                  />
                </label>
                <label>
                  <span className="label">Time zone (owners don&apos;t see this)</span>
                  <input
                    name="timezone"
                    list="tz-list"
                    defaultValue={s.timezone ?? "Europe/London"}
                    className="field py-3"
                  />
                </label>
                <label className="flex items-center gap-3 sm:col-span-2">
                  <input
                    name="price_locked"
                    type="checkbox"
                    value="1"
                    defaultChecked={s.price_locked}
                    className="h-6 w-6 accent-violet"
                  />
                  <span>
                    Price locked for life (founding price, never raised)
                  </span>
                </label>
                <label className="sm:col-span-3">
                  <span className="label">
                    What did we offer them? (saved in history)
                  </span>
                  <input
                    name="notes"
                    defaultValue={s.last_note ?? ""}
                    placeholder="e.g. Pilot: 3 months free, then £19 founding price for life"
                    className="field py-3"
                  />
                </label>
                <div className="flex items-center justify-between sm:col-span-3">
                  <span className="text-sm text-ink-soft">
                    {s.status === "trial" &&
                    new Date(s.trial_ends_at) > new Date()
                      ? "Premium free on trial until "
                      : "Trial ended "}
                    {new Date(s.trial_ends_at).toLocaleDateString("en-GB")} ·
                    joined {new Date(s.created_at).toLocaleDateString("en-GB")}
                  </span>
                  <button className="btn-primary py-3">Save deal</button>
                </div>
              </form>
              {s.history.length > 0 && (
                <div className="mt-5 text-sm">
                  <div className="label">History</div>
                  <ul className="mt-1 space-y-1 text-ink-soft">
                    {s.history.map((d, i) => (
                      <li key={i}>
                        {new Date(d.created_at).toLocaleString("en-GB", {
                          timeZone: "Europe/London",
                          dateStyle: "short",
                          timeStyle: "short",
                        })}{" "}
                        ·{" "}
                        {[
                          d.plan &&
                            (d.plan === "premium" ? "Premium" : "Standard"),
                          d.status,
                          d.price_pence != null &&
                            `£${(d.price_pence / 100).toFixed(2)}/mo${d.price_locked ? " locked" : ""}`,
                          d.premium_until &&
                            `Premium free to ${new Date(new Date(d.premium_until).getTime() - 86_400_000).toLocaleDateString("en-GB")}`,
                          d.free_days != null && `${d.free_days} free days`,
                          d.free_customer_cap != null &&
                            `cap ${d.free_customer_cap}`,
                          d.notes,
                          d.set_by && `by ${d.set_by}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </details>
          );
        })}
      </div>
    </main>
  );
}
