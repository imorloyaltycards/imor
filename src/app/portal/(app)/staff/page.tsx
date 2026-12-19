import { learnAppUrl } from "@/lib/url";
import { one, q } from "@/lib/db";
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
import { inRange, rangeText } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Pager } from "@/components/Pager";
import { listDevices } from "@/lib/devices";
import { setSwitchStaffAction } from "../../device-actions";
import { CopyButton, Devices, StatusChip, type DeviceRow } from "./Devices";
import { MIcon } from "@/components/MIcon";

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
  last_at: string | null;
};

export const metadata = { title: "Staff & Devices" };

/** Events done by this person/device. Staff = their PIN (also on a shared device); device = scans with no personal PIN. */
const BY = (e: string) =>
  `(case a.kind when 'staff' then ${e}.staff_id = a.id when 'device' then ${e}.staff_id is null and ${e}.device_id = a.id
               else ${e}.staff_id is null and ${e}.device_id is null end)`;
const BY_REWARD = (col: "redeemed" | "issued") =>
  `(case a.kind when 'staff' then r.${col}_by_staff = a.id when 'device' then r.${col}_by_staff is null and r.${col}_by_device = a.id
               else r.${col}_by_owner end)`;

const LONDON = { timeZone: "Europe/London" } as const;
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", LONDON);
/** "Today, 10:42", "Yesterday" or "14/11/2026" (UK time). */
function lastText(d: string | Date) {
  const t = new Date(d);
  if (dayKey(t) === dayKey(new Date())) return `Today, ${t.toLocaleTimeString("en-GB", { ...LONDON, hour: "2-digit", minute: "2-digit" })}`;
  if (dayKey(t) === dayKey(new Date(Date.now() - 86_400_000))) return "Yesterday";
  return t.toLocaleDateString("en-GB", LONDON);
}
function deviceSub(d: { set_up_at: string | Date | null; last_seen_at: string | Date | null; setup_expires: string | Date | null }) {
  if (d.set_up_at) return `Paired ${shortDate(d.set_up_at)}${d.last_seen_at ? ` · Last activity ${lastText(d.last_seen_at).toLowerCase()}` : ""}`;
  const left = d.setup_expires ? Math.round((new Date(d.setup_expires).getTime() - Date.now()) / 60000) : 0;
  return left > 0 ? `Single-use link expires in ${left} mins` : "Not set up yet";
}
const shortDate = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { ...LONDON, day: "numeric", month: "short" });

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
              where u.business_id = $1 and u.kind = 'undo' and u.by_owner and ${BY("e")} and ${SINCE("u.created_at")}) as reversed,
           (select max(e.created_at) from events e where e.business_id = $1 and ${BY("e")}) as last_at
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
    sub: deviceSub(d),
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
  const staff = await q<{ id: string; name: string; created_at: string; last_at: string | null }>(
    `select s.id, s.name, s.created_at, (select max(e.created_at) from events e where e.staff_id = s.id) as last_at
       from staff s where s.business_id = $1 and s.active order by s.created_at`,
    [b.id],
  );
  const owner = await one<{ name: string; last_at: string | null }>(
    `select o.name, (select max(e.created_at) from events e where e.business_id = $1 and e.staff_id is null and e.device_id is null) as last_at
       from owners o where o.business_id = $1 order by o.created_at limit 1`,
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
  const staffLink = `${appUrl}/staff/${b.slug}`;
  const showAll = sp.cols === "all";
  const colsHref = (all: boolean) => {
    const qs = new URLSearchParams();
    for (const k of ["range", "from", "to", "show"] as const) if (typeof sp[k] === "string") qs.set(k, sp[k] as string);
    if (all) qs.set("cols", "all");
    const str = qs.toString();
    return `/portal/staff${str ? `?${str}` : ""}#activity`;
  };
  const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple";
  const card = "flex flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl";
  const outlineBtn = `inline-flex min-h-[40px] items-center justify-center gap-s-xs rounded-st border border-light-outline-variant bg-light-surface px-s-md font-label text-label-md text-light-on-surface hover:border-light-primary ${focus}`;
  const pinInput =
    "min-h-[44px] rounded-st border border-light-outline bg-light-surface px-s-md font-body text-body-lg tracking-[0.3em] text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20";
  const when = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const unitWord = t.Units.toLowerCase();
  const detailLine = (r: Row) =>
    `${r.visits} visits · ${r.extras} extra · ${r.treats_sent} treats sent · ${r.undos} undos · ${r.blocked} blocked scans · ${r.reversed} reversed by you`;

  return (
    <div className="flex flex-col gap-s-lg lg:gap-s-xl">
      <section className="flex flex-col gap-s-xs">
        <h1 className="font-headline text-headline-sm text-light-on-surface sm:text-headline-md">Staff &amp; Devices</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">Choose how your team scans loyalty cards.</p>
      </section>

      <section className="grid grid-cols-1 items-stretch gap-s-md sm:grid-cols-2 sm:gap-s-lg lg:gap-s-xl">
        {/* Staff */}
        <article className="relative flex flex-col justify-between gap-s-lg rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl">
          <div className="flex flex-col gap-s-md">
            <div className="flex items-start justify-between gap-s-md">
              <div className="flex flex-col gap-s-xs">
                <div className="flex items-center gap-s-sm">
                  <MIcon name="badge" size={22} className="hidden text-light-primary lg:block" />
                  <h2 className="font-title text-title-lg text-light-on-surface">Staff</h2>
                </div>
                <p className="hidden font-body text-body-md text-light-on-surface-variant lg:block">Each staff member has their own PIN.</p>
              </div>
              {/* the button sits here visually; its form opens below the header */}
              <span className="min-h-[40px] w-[150px] shrink-0 lg:w-[170px]" aria-hidden />
            </div>
            <p className="-mt-s-sm font-body text-body-sm text-light-on-surface-variant lg:hidden">Each staff member has their own PIN.</p>
            <details className="group/add">
              <summary
                className={`absolute right-s-lg top-s-lg inline-flex min-h-[40px] cursor-pointer list-none items-center gap-s-xs rounded-st bg-light-primary px-s-md font-label text-label-md text-light-on-primary hover:bg-light-primary-hover sm:right-s-xl sm:top-s-xl [&::-webkit-details-marker]:hidden ${focus}`}
              >
                <MIcon name="person_add" size={18} className="hidden lg:block" />
                Add staff member
              </summary>
              <div className="flex flex-col gap-s-sm rounded-st-md border border-light-outline-variant bg-light-background p-s-md">
                <p className="font-title text-title-md text-light-on-surface">Add staff member</p>
                <ActionForm
                  action={addStaff}
                  submit="Add"
                  className="grid grid-cols-1 gap-s-sm sm:grid-cols-2"
                  submitClass={`sm:col-span-2 inline-flex min-h-[44px] items-center justify-center rounded-st bg-light-primary px-s-lg font-label text-label-lg text-light-on-primary hover:bg-light-primary-hover ${focus}`}
                >
                  <label className="flex flex-col gap-s-xs">
                    <span className="font-label text-label-md text-light-on-surface">Name</span>
                    <input
                      name="name"
                      required
                      maxLength={30}
                      className="min-h-[44px] rounded-st border border-light-outline bg-light-surface px-s-md font-body text-body-lg text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20"
                    />
                  </label>
                  <label className="flex flex-col gap-s-xs">
                    <span className="font-label text-label-md text-light-on-surface">4-number PIN</span>
                    <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} className={pinInput} />
                  </label>
                </ActionForm>
              </div>
            </details>
            <div className="divide-y divide-light-outline-variant border-t border-light-outline-variant">
              <div className="flex items-center justify-between gap-s-md py-s-md">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-title text-title-md text-light-on-surface">{owner?.name ?? "You"} (Owner)</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Email sign-in{owner?.last_at ? ` · Last activity ${lastText(owner.last_at).toLowerCase()}` : ""}
                  </span>
                </div>
                <StatusChip tone="good">Active</StatusChip>
              </div>
              {staff.map((x) => (
                <div key={x.id} className="flex items-center justify-between gap-s-md py-s-md">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-title text-title-md text-light-on-surface">{x.name}</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      PIN set{x.last_at ? ` · Last activity ${lastText(x.last_at).toLowerCase()}` : " · No activity yet"}
                    </span>
                  </div>
                  <div className="flex items-center gap-s-xs">
                    <StatusChip tone="good">Active</StatusChip>
                    <details className="relative">
                      <summary
                        aria-label={`${x.name} actions`}
                        className={`flex h-[36px] w-[36px] cursor-pointer list-none items-center justify-center rounded-st text-light-on-surface-variant hover:bg-light-background [&::-webkit-details-marker]:hidden ${focus}`}
                      >
                        <MIcon name="more_vert" size={20} />
                      </summary>
                      <div className="absolute right-0 top-[40px] z-30 flex w-[240px] flex-col gap-s-xs rounded-st-md border border-light-outline-variant bg-light-surface p-s-sm shadow-md">
                        <Link href="/portal/staff?show=staff#activity" className="rounded-st-sm px-s-sm py-s-sm font-label text-label-md text-light-on-surface hover:bg-light-background">
                          View activity
                        </Link>
                        <form action={removeStaff.bind(null, x.id)} className="flex flex-col gap-s-xs border-t border-light-outline-variant px-s-sm pt-s-sm">
                          <p className="font-body text-body-sm text-light-on-surface-variant">Has left? Their PIN stops working straight away. Their name stays on past visits.</p>
                          <button className={`min-h-[36px] rounded-st bg-light-error px-s-sm font-label text-label-md text-light-on-error ${focus}`}>
                            Yes, {x.name} has left
                          </button>
                        </form>
                      </div>
                    </details>
                  </div>
                </div>
              ))}
            </div>
            {staff.length === 0 && <p className="font-body text-body-sm text-light-on-surface-variant">No staff yet. You can always scan cards yourself.</p>}
          </div>
          <div className="flex flex-col gap-s-md">
            {past.length > 0 && (
              <details className="group border-t border-light-outline-variant pt-s-md" open={sp.e === "pintaken" || sp.e === "pin4"}>
                <summary className="flex cursor-pointer list-none items-center justify-between font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface [&::-webkit-details-marker]:hidden">
                  <span>Former staff ({past.length})</span>
                  <MIcon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
                </summary>
                <div className="flex flex-col divide-y divide-light-outline-variant pt-s-sm">
                  {past.map((x) => (
                    <form key={x.id} action={reactivateStaff.bind(null, x.id)} className="flex flex-wrap items-center justify-between gap-s-sm py-s-sm">
                      <span className="flex flex-col">
                        <span className="font-body text-body-md text-light-on-surface-variant">{x.name}</span>
                        <StatusChip tone="off">Revoked</StatusChip>
                      </span>
                      <span className="flex items-center gap-s-xs">
                        <input
                          name="pin"
                          required
                          inputMode="numeric"
                          pattern="[0-9]{4}"
                          maxLength={4}
                          aria-label={`New PIN for ${x.name}`}
                          placeholder="New PIN"
                          className={`${pinInput} w-[120px] text-body-md`}
                        />
                        <button className={outlineBtn}>Bring back</button>
                      </span>
                    </form>
                  ))}
                </div>
                {sp.e === "pintaken" && <p className="pt-s-xs font-body text-body-sm text-light-error">Someone already uses that PIN. Pick another.</p>}
                {sp.e === "pin4" && <p className="pt-s-xs font-body text-body-sm text-light-error">PIN must be 4 numbers.</p>}
              </details>
            )}
            <div className="grid grid-cols-2 gap-s-sm border-t border-light-outline-variant pt-s-md lg:flex lg:flex-wrap lg:items-center">
              <span className="hidden font-label text-label-md text-light-on-surface-variant lg:inline">Staff sign-in:</span>
              <a href={`/staff/${b.slug}`} target="_blank" rel="noreferrer" className={outlineBtn}>
                <MIcon name="open_in_new" size={16} />
                Open scanner
              </a>
              <CopyButton text={staffLink} />
            </div>
          </div>
        </article>

        {/* Shared devices */}
        <Devices
          devices={deviceRows}
          footer={
            <form action={setSwitchStaffAction.bind(null, !b.switch_staff)} className="flex flex-col gap-s-xs border-t border-light-outline-variant pt-s-md">
              <button type="submit" aria-pressed={Boolean(b.switch_staff)} className={`flex w-full items-center justify-between gap-s-md rounded-st-sm text-left ${focus}`}>
                <span className="font-title text-title-md text-light-on-surface">Allow quick staff switching</span>
                <span
                  aria-hidden
                  className={`flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-st-sm border ${b.switch_staff ? "border-light-primary bg-light-primary text-light-on-primary" : "border-light-outline bg-light-surface"}`}
                >
                  {b.switch_staff && <MIcon name="check" size={16} />}
                </span>
              </button>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Adds a &ldquo;Switch staff&rdquo; button on the scanner. A personal PIN is required for rewards and corrections that need staff approval.
              </p>
            </form>
          }
        />
      </section>

      {insights && (
        <section id="activity" className="grid grid-cols-1 items-start gap-s-md sm:gap-s-lg lg:grid-cols-12 lg:gap-s-xl">
          {/* Staff activity */}
          <article className={`${card} lg:col-span-8`}>
            <div className="flex flex-wrap items-start justify-between gap-s-md">
              <div className="flex min-w-[120px] flex-1 basis-0 flex-col gap-s-xs">
                <h2 className="font-title text-title-lg text-light-on-surface">Staff activity</h2>
                <p className="hidden font-body text-body-sm text-light-on-surface-variant lg:block">Recorded scans and rewards by team member or counter device.</p>
              </div>
              <div className="flex max-w-full flex-col items-end gap-s-xs">
                <div className="flex flex-wrap items-center justify-end gap-s-sm">
                  <nav aria-label="Filter activity" className="hidden gap-s-xs rounded-st border border-light-outline-variant bg-light-background p-s-xs sm:inline-flex">
                    {(["all", "staff", "devices"] as const).map((x) => (
                      <Link
                        key={x}
                        href={filterHref({ show: x })}
                        aria-current={show === x ? "true" : undefined}
                        className={`inline-flex min-h-[32px] items-center rounded-st px-s-sm font-label text-label-sm ${show === x ? "border border-light-outline-variant bg-light-surface text-light-primary" : "text-light-on-surface-variant hover:text-light-on-surface"}`}
                      >
                        {x === "all" ? "All" : x === "staff" ? "Staff" : "Devices"}
                      </Link>
                    ))}
                  </nav>
                  <DateRangePicker screen="staff" value={range} today={range.today} fallback="7d" compact showDates={false} />
                </div>
              </div>
            </div>

            {/* Phone: compact list */}
            <ul className="divide-y divide-light-outline-variant sm:hidden">
              {visible.length === 0 && <li className="py-s-sm font-body text-body-sm text-light-on-surface-variant">Nothing yet in this period.</li>}
              {visible.map((r) => (
                <li key={`p:${r.kind}:${r.id ?? "owner"}`} className="flex flex-col gap-s-xs py-s-sm">
                  <div className="flex items-center justify-between gap-s-sm">
                    <span className={`font-body text-body-md ${r.active ? "text-light-on-surface" : "text-light-on-surface-variant"}`}>{r.name}</span>
                    <span className="font-label text-label-sm tabular-nums text-light-on-surface-variant">
                      {r.units} {unitWord} · {r.redeemed} reward{r.redeemed === 1 ? "" : "s"}
                    </span>
                  </div>
                  {showAll && <span className="font-body text-body-sm tabular-nums text-light-on-surface-variant">{detailLine(r)}</span>}
                </li>
              ))}
            </ul>

            {/* Tablet & desktop: table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-s-sm pr-s-md font-normal">Staff / Device</th>
                    {showAll && <th className="px-s-sm py-s-sm text-right font-normal">Visits</th>}
                    <th className="px-s-sm py-s-sm text-right font-normal">
                      {t.Units}
                      <span className="hidden lg:inline"> added</span>
                    </th>
                    {showAll && <th className="px-s-sm py-s-sm text-right font-normal">Extra purchases</th>}
                    <th className="px-s-sm py-s-sm text-right font-normal">
                      Rewards<span className="hidden lg:inline"> redeemed</span>
                    </th>
                    {showAll && (
                      <>
                        <th className="px-s-sm py-s-sm text-right font-normal">Treats sent</th>
                        <th className="px-s-sm py-s-sm text-right font-normal">Undos</th>
                        <th className="px-s-sm py-s-sm text-right font-normal">Blocked scans</th>
                        <th className="px-s-sm py-s-sm text-right font-normal">Reversed by you</th>
                      </>
                    )}
                    <th className="py-s-sm pl-s-sm text-right font-normal">Last activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                  {visible.length === 0 && (
                    <tr>
                      <td colSpan={showAll ? 10 : 4} className="py-s-md text-light-on-surface-variant">
                        Nothing yet in this period.
                      </td>
                    </tr>
                  )}
                  {visible.map((r) => {
                    const n = `px-s-sm py-s-md text-right tabular-nums ${r.active ? "" : "text-light-on-surface-variant"}`;
                    return (
                      <tr key={`${r.kind}:${r.id ?? "owner"}`}>
                        <td className={`py-s-md pr-s-md ${r.active ? "font-title text-title-md text-light-on-surface" : "text-light-on-surface-variant"}`}>{r.name}</td>
                        {showAll && <td className={n}>{r.visits}</td>}
                        <td className={n}>{r.units}</td>
                        {showAll && <td className={n}>{r.extras}</td>}
                        <td className={n}>{r.redeemed}</td>
                        {showAll && (
                          <>
                            <td className={n}>{r.treats_sent}</td>
                            <td className={n}>{r.undos}</td>
                            <td className={n}>{r.blocked}</td>
                            <td className={n}>{r.reversed}</td>
                          </>
                        )}
                        <td className="py-s-md pl-s-sm text-right tabular-nums text-light-on-surface-variant">{r.last_at ? lastText(r.last_at) : "None"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-s-sm">
              <p className="font-body text-label-sm tabular-nums text-light-on-surface-variant">
                {rangeText(range)} · Europe/London. History stays when staff leave or a device is removed.
              </p>
              <Link href={colsHref(!showAll)} className="font-label text-label-md text-light-primary hover:underline">
                {showAll ? "Fewer details" : "More details (undos, blocked scans…)"}
              </Link>
            </div>
          </article>

          {/* Fraud alerts */}
          <article className={`${card} lg:col-span-4`}>
            <div className="flex items-center justify-between gap-s-sm">
              <div className="flex items-center gap-s-xs">
                <MIcon name="shield" size={20} className="text-warning" />
                <h2 className="font-title text-title-lg text-light-on-surface">Fraud alerts</h2>
              </div>
              {alerts.length > 0 ? (
                <span className="rounded-full bg-warning-container px-s-sm py-s-xs font-label text-label-sm tabular-nums text-on-warning-container">{alerts.length} to review</span>
              ) : (
                <StatusChip tone="good">All clear</StatusChip>
              )}
            </div>
            {alerts.length === 0 && <p className="font-body text-body-sm text-light-on-surface-variant">Nothing unusual right now. We&apos;ll show it here and email you (at most once a day).</p>}
            {alerts.map((a) => (
              <div key={a.id} className="flex flex-col gap-s-xs rounded-st-md border border-warning/30 bg-warning-container/40 p-s-md">
                <div className="flex items-start justify-between gap-s-sm">
                  <span className="font-title text-title-md text-light-on-surface">{ALERT_LABEL[a.kind] ?? "Check this"}</span>
                  <span className="shrink-0 font-label text-label-sm text-light-on-surface-variant">{lastText(a.created_at)}</span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">{a.detail}</p>
                <div className="flex items-center gap-s-sm pt-s-xs">
                  {a.card_id && (
                    <Link href={`/portal/customers/${a.card_id}`} className={`${outlineBtn} min-h-[36px] font-label text-label-sm`}>
                      Review activity
                    </Link>
                  )}
                  <form action={dismissAlertAction.bind(null, a.id)}>
                    <button className={`min-h-[36px] rounded-st px-s-sm font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface ${focus}`}>Looks fine</button>
                  </form>
                </div>
              </div>
            ))}
            <details className="group border-t border-light-outline-variant pt-s-sm">
              <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-s-xs">
                  <MIcon name="history" size={16} />
                  History in this period
                </span>
                <MIcon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-s-md pt-s-sm font-body text-body-sm text-light-on-surface">
                <div>
                  <p className="font-label text-label-md">Fraud alert history</p>
                  {history.length === 0 ? (
                    <p className="text-light-on-surface-variant">No alerts in this period.</p>
                  ) : (
                    <>
                      <ul className="flex flex-col gap-s-xs pt-s-xs">
                        {history.slice(0, 25).map((a) => (
                          <li key={a.id}>
                            <span className="text-light-on-surface-variant">{ukDate(new Date(a.created_at).toLocaleDateString("en-CA", { timeZone: "Europe/London" }))}</span> ·{" "}
                            <span className="font-label">{ALERT_LABEL[a.kind] ?? "Check this"}</span>: {a.detail}
                            {a.dismissed_at ? <span className="text-light-on-surface-variant"> · marked fine</span> : ""}
                          </li>
                        ))}
                      </ul>
                      <Pager page={alertPage} more={history.length > 25} sp={sp} path="/portal/staff" />
                    </>
                  )}
                </div>
                <div>
                  <p className="font-label text-label-md">Undos and reversals</p>
                  {reversals.length === 0 ? (
                    <p className="text-light-on-surface-variant">None in this period. To reverse a wrong visit, open the customer and tap Reverse.</p>
                  ) : (
                    <ul className="flex flex-col gap-s-xs pt-s-xs">
                      {reversals.map((u) => (
                        <li key={u.id}>
                          <Link href={`/portal/customers/${u.card_id}`} className="text-light-primary underline underline-offset-4">
                            {u.first_name}
                          </Link>{" "}
                          · {u.kind === "redeem" ? "reward" : "visit"} {u.by_owner ? `reversed by you${u.reason ? `: ${u.reason}` : ""}` : `undone by ${u.who ?? "you on the till"}`} ·{" "}
                          {when(u.created_at)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </details>
          </article>
        </section>
      )}
    </div>
  );
}
