import { learnAppUrl } from "@/lib/url";
import { q } from "@/lib/db";
import { requireBusiness } from "@/lib/owner";
import { ActionForm } from "@/components/ActionForm";
import {
  addStaff,
  removeStaff,
  dismissAlertAction,
  reactivateStaff,
} from "../../actions";
import Link from "next/link";
import { ALERT_LABEL, alertsIn, openAlerts } from "@/lib/alerts";
import { ukDate } from "@/lib/date-range";
import { hasFeature } from "@/lib/plan";
import { termsFor } from "@/lib/terms";
import { rangeFor } from "@/lib/date-range-server";
import { inRange } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Pager } from "@/components/Pager";
import { listDevices } from "@/lib/devices";
import { setSwitchStaffAction } from "../../device-actions";
import { CopyButton, DeviceIcon, Devices, type DeviceRow } from "./Devices";

type Row = {
  kind: "staff" | "device" | "owner";
  id: string | null;
  name: string;
  active: boolean;
  visits: number;
  units: number;
  extras: number;
  redeemed: number;
  treats_sent: number;
  undos: number;
  blocked: number;
  reversed: number;
};

export const metadata = { title: "Staff & Devices" };

/** Events done by this person/device. Staff = their PIN (also on a shared device); device = scans with no personal PIN. */
const BY = (e: string) =>
  `(case a.kind when 'staff' then ${e}.staff_id = a.id when 'device' then ${e}.staff_id is null and ${e}.device_id = a.id
               else ${e}.staff_id is null and ${e}.device_id is null end)`;
const BY_REWARD = (col: "redeemed" | "issued") =>
  `(case a.kind when 'staff' then r.${col}_by_staff = a.id when 'device' then r.${col}_by_staff is null and r.${col}_by_device = a.id
               else r.${col}_by_owner end)`;

function ago(d: string | null) {
  if (!d) return null;
  const m = Math.round((Date.now() - Date.parse(d)) / 60000);
  return m < 2
    ? "just now"
    : m < 60
      ? `${m} min ago`
      : m < 1440
        ? `${Math.round(m / 60)} h ago`
        : `${Math.round(m / 1440)} days ago`;
}

export default async function StaffPage({
  searchParams,
}: PageProps<"/portal/staff">) {
  const b = await requireBusiness();
  const sp = await searchParams;
  const range = await rangeFor("staff", sp, {
    fallback: "7d",
    earliest: new Date(b.created_at),
  });
  const show = sp.show === "staff" || sp.show === "devices" ? sp.show : "all";
  const t = termsFor(b);
  const past = await q<{ id: string; name: string }>(
    "select id, name from staff where business_id = $1 and not active order by name",
    [b.id],
  );
  const insights = hasFeature(b, "staff_insights");
  const STAMP =
    "e.kind = 'stamp' and not e.undone and coalesce(e.note,'') <> 'welcome bonus'";
  const SINCE = (col: string) => inRange(col, 2, 3);
  // Only awards in the card's current unit (history from before a stamps/points switch keeps its own unit).
  const fallbackUnits =
    b.mode === "points"
      ? `e.points_delta + e.rewards_delta * ${Math.max(1, b.points_required)}`
      : `e.stamps_delta + e.rewards_delta * ${Math.max(1, b.stamps_required)}`;
  const units = `case when coalesce(e.unit, '${b.mode === "points" ? "points" : "stamps"}') = '${b.mode === "points" ? "points" : "stamps"}' then coalesce(e.units, ${fallbackUnits}) else 0 end`;
  const rows = insights
    ? await q<Row>(
        `with a as (
           select 'staff' as kind, id, name || case when active then '' else ' (left)' end as name, active from staff where business_id = $1
           union all
           select 'device', id, name || case when active then '' else ' (removed)' end, active from devices where business_id = $1
           union all
           select 'owner', null::uuid, 'You (owner)', true)
         select a.kind, a.id, a.name, a.active,
           (select count(*)::int from events e where e.business_id = $1 and ${BY("e")} and ${STAMP} and coalesce(e.note,'') <> 'extra stamp' and ${SINCE("e.created_at")}) as visits,
           (select coalesce(sum(${units}), 0)::int from events e where e.business_id = $1 and ${BY("e")} and ${STAMP} and ${SINCE("e.created_at")}) as units,
           (select count(*)::int from events e where e.business_id = $1 and ${BY("e")} and ${STAMP} and e.note = 'extra stamp' and ${SINCE("e.created_at")}) as extras,
           (select count(*)::int from events e where e.business_id = $1 and ${BY("e")} and e.kind = 'redeem' and not e.undone and ${SINCE("e.created_at")})
             + (select count(*)::int from rewards r where r.business_id = $1 and r.state = 'redeemed' and ${SINCE("r.redeemed_at")} and ${BY_REWARD("redeemed")}) as redeemed,
           (select count(*)::int from rewards r where r.business_id = $1 and r.source = 'personal' and ${SINCE("r.issued_at")} and ${BY_REWARD("issued")}) as treats_sent,
           (select count(*)::int from events e where e.business_id = $1 and ${BY("e")} and e.kind = 'undo' and not e.by_owner and ${SINCE("e.created_at")}) as undos,
           (select count(*)::int from metrics e where e.business_id = $1 and ${BY("e")} and e.kind = 'scan_failed'
               and e.detail in ('too_soon','already_today') and ${SINCE("e.created_at")}) as blocked,
           (select count(*)::int from events u join events e on e.id::text = u.note
              where u.business_id = $1 and u.kind = 'undo' and u.by_owner and ${BY("e")} and ${SINCE("u.created_at")}) as reversed
         from a`,
        [b.id, range.from, range.to],
      )
    : [];
  const devices = await listDevices(b.id);
  const deviceRows: DeviceRow[] = devices.map((d) => ({
    id: d.id,
    name: d.name,
    setUp: Boolean(d.set_up_at),
    locked: d.locked,
    lastSeen: d.set_up_at ? ago(d.last_seen_at) : null,
  }));
  const alerts = insights ? await openAlerts(b.id) : [];
  const alertPage = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const history = insights ? await alertsIn(b.id, range.from, range.to, 26, (alertPage - 1) * 25) : [];
  const reversals = insights
    ? await q<{
        id: string;
        card_id: string;
        first_name: string;
        by_owner: boolean;
        reason: string | null;
        who: string | null;
        created_at: string;
        kind: string;
      }>(
        `select u.id, u.card_id, c.first_name, u.by_owner, u.reason, s.name as who, u.created_at, e.kind
           from events u join cards c on c.id = u.card_id left join staff s on s.id = u.staff_id
           left join events e on e.id::text = u.note
          where u.business_id = $1 and u.kind = 'undo' and ${inRange("u.created_at", 2, 3)}
          order by u.created_at desc limit 15`,
        [b.id, range.from, range.to],
      )
    : [];
  const staff = await q<{ id: string; name: string; created_at: string }>(
    "select id, name, created_at from staff where business_id = $1 and active order by created_at",
    [b.id],
  );
  const appUrl = await learnAppUrl();

  const visible = rows.filter(
    (r) =>
      (show === "all" ||
        (show === "staff" ? r.kind !== "device" : r.kind === "device")) &&
      ((r.kind !== "owner" && r.active) ||
        r.visits +
          r.extras +
          r.redeemed +
          r.treats_sent +
          r.undos +
          r.blocked +
          r.reversed >
          0),
  );
  const filterHref = (o: { show?: string }) => {
    const qs = new URLSearchParams();
    const sh = o.show ?? show;
    for (const k of ["range", "from", "to"] as const)
      if (typeof sp[k] === "string") qs.set(k, sp[k] as string);
    if (sh !== "all") qs.set("show", sh);
    const str = qs.toString();
    return `/portal/staff${str ? `?${str}` : ""}`;
  };
  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium ${active ? "bg-ink text-white" : "bg-soft text-ink-soft"}`;
  const staffLink = `${appUrl}/staff/${b.slug}`;

  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">
        Staff &amp; Devices
      </h1>
      <p className="mt-1 text-ink-soft">
        Manage who can scan loyalty cards at your business. You can use both.
      </p>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {/* Staff */}
        <section className="panel flex flex-col">
          <svg
            viewBox="0 0 28 24"
            fill="none"
            className="h-7 w-8 text-violet"
            aria-hidden
          >
            <circle
              cx="9"
              cy="7"
              r="4.5"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle
              cx="20"
              cy="8"
              r="3.5"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M1.5 22c0-4.4 3.4-7.5 7.5-7.5s7.5 3.1 7.5 7.5M17 15.2c.9-.4 1.9-.7 3-.7 3.6 0 6.5 2.7 6.5 6.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <h2 className="mt-2 font-display text-xl font-semibold">Staff</h2>
          <p className="text-sm text-ink-soft">
            Individual staff with their own PIN.
          </p>
          <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
            {staff.length === 0 && (
              <p className="text-sm text-ink-soft">
                No staff yet. You can always scan cards yourself.
              </p>
            )}
            {staff.map((x) => (
              <div
                key={x.id}
                className="rounded-2xl border border-line px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-sm font-semibold">
                    {x.name.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1 truncate font-medium">
                    {x.name}
                  </div>
                  <span className="rounded-full bg-good/15 px-2.5 py-0.5 text-sm font-medium text-good">
                    Active
                  </span>
                </div>
                <details className="mt-1 text-sm">
                  <summary className="inline-block cursor-pointer list-none rounded-lg px-2 py-1 text-ink-soft hover:bg-soft">
                    Has left
                  </summary>
                  <form
                    action={removeStaff.bind(null, x.id)}
                    className="mt-1 px-2"
                  >
                    <p className="text-ink-soft">
                      Their PIN stops working straight away. Their name stays on
                      past visits.
                    </p>
                    <button className="btn-ghost mt-2 py-2">
                      Yes, {x.name} has left
                    </button>
                  </form>
                </details>
              </div>
            ))}
            {past.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm text-ink-soft underline underline-offset-4">
                  People who have left ({past.length})
                </summary>
                <div className="mt-2 flex flex-col gap-2">
                  {past.map((x) => (
                    <form
                      key={x.id}
                      action={reactivateStaff.bind(null, x.id)}
                      className="flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2"
                    >
                      <span className="flex-1 font-medium">{x.name}</span>
                      <input
                        name="pin"
                        required
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        maxLength={4}
                        aria-label={`New PIN for ${x.name}`}
                        placeholder="New PIN"
                        className="field w-28 py-2 tracking-[0.3em]"
                      />
                      <button className="btn-ghost py-2">Bring back</button>
                    </form>
                  ))}
                </div>
                {sp.e === "pintaken" && (
                  <p className="mt-2 text-bad">
                    Someone already uses that PIN. Pick another.
                  </p>
                )}
                {sp.e === "pin4" && (
                  <p className="mt-2 text-bad">PIN must be 4 numbers.</p>
                )}
              </details>
            )}
            <details className="group">
              <summary className="btn-primary mt-1 w-full cursor-pointer list-none py-3 text-center group-open:hidden">
                + Add staff member
              </summary>
              <div className="rounded-2xl border border-line p-3">
                <div className="font-semibold">Add staff member</div>
                <ActionForm
                  action={addStaff}
                  submit="Add"
                  className="mt-2 flex flex-col gap-3"
                  submitClass="btn-primary w-full py-3"
                >
                  <label>
                    <span className="label">Name</span>
                    <input
                      name="name"
                      required
                      maxLength={30}
                      className="field"
                    />
                  </label>
                  <label>
                    <span className="label">4-number PIN</span>
                    <input
                      name="pin"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      className="field tracking-[0.4em]"
                    />
                  </label>
                </ActionForm>
              </div>
            </details>
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
            <span className="text-ink-soft">Staff sign-in:</span>
            <a
              href={`/staff/${b.slug}`}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost py-2"
            >
              Open scanner
            </a>
            <CopyButton text={staffLink} className="btn-ghost py-2" />
          </div>
          <form
            action={setSwitchStaffAction.bind(null, !b.switch_staff)}
            className="mt-2 flex items-center justify-between gap-3 text-sm"
          >
            <span className="text-ink-soft">
              &ldquo;Switch staff&rdquo; button on the till, for staff sharing
              one phone
            </span>
            <button
              className={`rounded-full px-3 py-1.5 font-medium ${b.switch_staff ? "bg-violet text-white" : "bg-soft text-ink-soft"}`}
              aria-pressed={Boolean(b.switch_staff)}
            >
              {b.switch_staff ? "On" : "Off"}
            </button>
          </form>
        </section>

        {/* Shared devices */}
        <section className="panel">
          <DeviceIcon className="h-7 w-6 text-violet" />
          <h2 className="mt-2 font-display text-xl font-semibold">
            Shared devices
          </h2>
          <p className="text-sm text-ink-soft">
            For a phone or tablet the whole team uses. Best for busy counters:
            scans need no PIN and show under the device name.
          </p>
          <div className="mt-3 border-t border-line pt-3">
            <Devices devices={deviceRows} />
          </div>
          <p className="mt-3 text-xs text-ink-soft">
            Undo and sending a treat on a shared device ask for a staff PIN, so
            you always know who did it.
          </p>
        </section>
      </div>

      {insights && (
        <section className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Activity</h2>
              <p className="text-ink-soft">
                Staff and devices together. Nothing here is sent to your staff.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <DateRangePicker
                screen="staff"
                value={range}
                today={range.today}
                fallback="7d"
              />
              <nav
                className="flex flex-wrap gap-2"
                aria-label="Filter activity"
              >
                {(["all", "staff", "devices"] as const).map((x) => (
                  <Link
                    key={x}
                    href={filterHref({ show: x })}
                    className={chip(show === x)}
                  >
                    {x === "all" ? "All" : x === "staff" ? "Staff" : "Devices"}
                  </Link>
                ))}
              </nav>
            </div>
          </div>

          {alerts.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              {alerts.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold bg-gold/15 px-4 py-3"
                >
                  <span aria-hidden>⚠️</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                      {ALERT_LABEL[a.kind] ?? "Check this"}
                    </div>
                    <div className="text-sm">
                      {a.detail} ·{" "}
                      {new Date(a.created_at).toLocaleString("en-GB", {
                        timeZone: "Europe/London",
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                  {a.card_id && (
                    <Link
                      href={`/portal/customers/${a.card_id}`}
                      className="text-sm text-violet underline underline-offset-4"
                    >
                      See their card
                    </Link>
                  )}
                  <form action={dismissAlertAction.bind(null, a.id)}>
                    <button className="rounded-xl px-3 py-1.5 text-sm text-ink-soft hover:bg-paper">
                      Looks fine
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 overflow-x-auto rounded-3xl border border-line bg-paper">
            <table className="w-full min-w-[720px] text-left">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="px-5 py-3 font-medium">Staff / Device</th>
                  <th className="px-3 py-3 text-right font-medium">Visits</th>
                  <th className="px-3 py-3 text-right font-medium">
                    {t.Units}
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Extra purchases
                  </th>
                  <th className="px-3 py-3 text-right font-medium">Rewards</th>
                  <th className="px-3 py-3 text-right font-medium">
                    Treats sent
                  </th>
                  <th className="px-3 py-3 text-right font-medium">Undos</th>
                  <th className="px-3 py-3 text-right font-medium">
                    Blocked scans
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Reversed by you
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <tr className="border-t border-line">
                    <td colSpan={9} className="px-5 py-4 text-ink-soft">
                      Nothing yet in this period.
                    </td>
                  </tr>
                )}
                {visible.map((r) => (
                  <tr
                    key={`${r.kind}:${r.id ?? "owner"}`}
                    className="border-t border-line"
                  >
                    <td className="px-5 py-2.5 font-medium">
                      <span className="flex items-center gap-2">
                        {r.kind === "device" ? (
                          <DeviceIcon className="h-4 w-4 text-violet" />
                        ) : (
                          <span
                            className="flex h-5 w-5 items-center justify-center rounded-full bg-soft text-[11px]"
                            aria-hidden
                          >
                            {r.name.slice(0, 1)}
                          </span>
                        )}
                        {r.name}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.visits}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.units}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.extras}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.redeemed}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.treats_sent}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.undos}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.blocked}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.reversed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            {t.Units} counts everything added, including extra purchases.
            &ldquo;Blocked scans&rdquo; are scans iMor refused because the card
            had just been scanned or hit its daily limit. Anything done with a
            staff PIN on a shared device counts under that person. To reverse a
            wrong visit, open the customer and tap Reverse. If something looks
            unusual, we&apos;ll show it here and email you (at most once a day).
          </p>

          <div className="mt-6">
            <h3 className="font-semibold">Fraud alert history</h3>
            {history.length === 0 ? (
              <p className="mt-1 text-sm text-ink-soft">No alerts in this period.</p>
            ) : (
              <>
                <ul className="mt-2 space-y-1 text-sm">
                  {history.slice(0, 25).map((a) => (
                    <li key={a.id}>
                      <span className="text-ink-soft">{ukDate(new Date(a.created_at).toLocaleDateString("en-CA", { timeZone: "Europe/London" }))}</span> ·{" "}
                      <span className="font-medium">{ALERT_LABEL[a.kind] ?? "Check this"}</span>: {a.detail}
                      {a.dismissed_at ? <span className="text-ink-soft"> · marked fine</span> : ""}
                    </li>
                  ))}
                </ul>
                <Pager page={alertPage} more={history.length > 25} sp={sp} path="/portal/staff" />
              </>
            )}
          </div>

          {reversals.length > 0 && (
            <div className="mt-6">
              <h3 className="font-semibold">Undos and reversals</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {reversals.map((u) => (
                  <li key={u.id}>
                    <Link
                      href={`/portal/customers/${u.card_id}`}
                      className="text-violet underline underline-offset-4"
                    >
                      {u.first_name}
                    </Link>{" "}
                    · {u.kind === "redeem" ? "reward" : "visit"}{" "}
                    {u.by_owner
                      ? `reversed by you${u.reason ? `: ${u.reason}` : ""}`
                      : `undone by ${u.who ?? "you on the till"}`}{" "}
                    ·{" "}
                    {new Date(u.created_at).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
