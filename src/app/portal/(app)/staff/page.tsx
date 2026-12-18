import { learnAppUrl } from "@/lib/url";
import { q } from "@/lib/db";
import { requireBusiness } from "@/lib/owner";
import { ActionForm } from "@/components/ActionForm";
import { addStaff, removeStaff, dismissAlertAction, reactivateStaff } from "../../actions";
import Link from "next/link";
import { ALERT_LABEL, openAlerts } from "@/lib/alerts";
import { hasFeature } from "@/lib/plan";

type Row = {
  staff_id: string | null;
  name: string;
  stamps: number;
  extras: number;
  redeemed: number;
  treats_sent: number;
  undos: number;
  blocked: number;
  reversed: number;
  active: boolean;
};

export const metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: PageProps<"/portal/staff">) {
  const b = await requireBusiness();
  const sp = await searchParams;
  const days = sp.days === "7" ? 7 : 30;
  const past = await q<{ id: string; name: string }>("select id, name from staff where business_id = $1 and not active order by name", [b.id]);
  const insights = hasFeature(b, "staff_insights");
  const STAMP = "e.kind = 'stamp' and not e.undone and coalesce(e.note,'') <> 'welcome bonus'";
  const rows = insights
    ? await q<Row>(
        `with people as (select id as staff_id, name || case when active then '' else ' (left)' end as name, active from staff where business_id = $1
                         union all select null::uuid, 'You (owner)', true)
         select p.staff_id, p.name, p.active,
           (select count(*)::int from events e where e.business_id = $1 and e.staff_id is not distinct from p.staff_id and ${STAMP}
               and e.created_at > now() - make_interval(days => $2)) as stamps,
           (select count(*)::int from events e where e.business_id = $1 and e.staff_id is not distinct from p.staff_id and ${STAMP}
               and e.note = 'extra stamp' and e.created_at > now() - make_interval(days => $2)) as extras,
           (select count(*)::int from events e where e.business_id = $1 and e.staff_id is not distinct from p.staff_id and e.kind = 'redeem'
               and not e.undone and e.created_at > now() - make_interval(days => $2))
             + (select count(*)::int from rewards r where r.business_id = $1 and r.state = 'redeemed'
               and r.redeemed_at > now() - make_interval(days => $2)
               and (case when p.staff_id is null then r.redeemed_by_owner else r.redeemed_by_staff = p.staff_id end)) as redeemed,
           (select count(*)::int from rewards r where r.business_id = $1 and r.source = 'personal'
               and r.issued_at > now() - make_interval(days => $2)
               and (case when p.staff_id is null then r.issued_by_owner else r.issued_by_staff = p.staff_id end)) as treats_sent,
           (select count(*)::int from events e where e.business_id = $1 and e.staff_id is not distinct from p.staff_id and e.kind = 'undo'
               and not e.by_owner and e.created_at > now() - make_interval(days => $2)) as undos,
           (select count(*)::int from metrics m where m.business_id = $1 and m.staff_id is not distinct from p.staff_id and m.kind = 'scan_failed'
               and m.detail in ('too_soon','already_today') and m.created_at > now() - make_interval(days => $2)) as blocked,
           (select count(*)::int from events u join events e on e.id::text = u.note
              where u.business_id = $1 and u.kind = 'undo' and u.by_owner and e.staff_id is not distinct from p.staff_id
                and u.created_at > now() - make_interval(days => $2)) as reversed
         from people p`,
        [b.id, days],
      )
    : [];
  const alerts = insights ? await openAlerts(b.id) : [];
  const reversals = insights
    ? await q<{ id: string; card_id: string; first_name: string; by_owner: boolean; reason: string | null; who: string | null; created_at: string; kind: string }>(
        `select u.id, u.card_id, c.first_name, u.by_owner, u.reason, s.name as who, u.created_at, e.kind
           from events u join cards c on c.id = u.card_id left join staff s on s.id = u.staff_id
           left join events e on e.id::text = u.note
          where u.business_id = $1 and u.kind = 'undo' and u.created_at > now() - make_interval(days => $2)
          order by u.created_at desc limit 15`,
        [b.id, days],
      )
    : [];
  const staff = await q<{ id: string; name: string; created_at: string }>(
    "select id, name, created_at from staff where business_id = $1 and active order by created_at",
    [b.id],
  );
  const appUrl = await learnAppUrl();

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div>
        <h1 className="font-display text-3xl font-semibold">Staff</h1>
        <p className="mt-1 text-lg text-ink-soft">Each person gets a 4-number PIN to use the till screen.</p>

        <div className="mt-6 flex flex-col gap-3">
          {staff.length === 0 && <div className="panel text-ink-soft">No staff yet. You can always scan cards yourself.</div>}
          {staff.map((s) => (
            <div key={s.id} className="panel flex items-center justify-between py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-cream font-semibold">{s.name.slice(0, 1)}</div>
                <div className="text-lg font-medium">{s.name}</div>
              </div>
              <details className="text-right">
                <summary className="cursor-pointer list-none rounded-xl px-3 py-2 text-ink-soft hover:bg-cream">Has left</summary>
                <form action={removeStaff.bind(null, s.id)} className="mt-2">
                  <p className="text-sm text-ink-soft">Their PIN stops working straight away. Their name stays on past visits.</p>
                  <button className="btn-ghost mt-2 py-2">Yes, {s.name} has left</button>
                </form>
              </details>
            </div>
          ))}
        </div>

        {past.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-ink-soft underline underline-offset-4">People who have left ({past.length})</summary>
            <div className="mt-2 flex flex-col gap-2">
              {past.map((s) => (
                <form key={s.id} action={reactivateStaff.bind(null, s.id)} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line px-4 py-3">
                  <span className="flex-1 font-medium">{s.name}</span>
                  <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="New PIN" className="field w-32 py-2 tracking-[0.3em]" />
                  <button className="btn-ghost py-2">Bring back</button>
                </form>
              ))}
            </div>
            {sp.e === "pintaken" && <p className="mt-2 text-bad">Someone already uses that PIN. Pick another.</p>}
            {sp.e === "pin4" && <p className="mt-2 text-bad">PIN must be 4 numbers.</p>}
          </details>
        )}

        <div className="panel mt-6">
          <div className="text-sm text-ink-soft">Staff sign in here, on the shop phone or tablet:</div>
          <div className="mt-1 font-mono">
            {appUrl}/staff/{b.slug}
          </div>
        </div>
      </div>

      <div className="panel h-fit">
        <h2 className="font-display text-xl font-semibold">Add someone</h2>
        <p className="mt-1 text-sm text-ink-soft">Give everyone their own PIN, so you can see who did what.</p>
        <ActionForm action={addStaff} submit="Add" className="mt-4 flex flex-col gap-4">
          <input name="name" required placeholder="Name" className="field" />
          <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="4-number PIN" className="field tracking-[0.4em]" />
        </ActionForm>
      </div>
      {insights && (
        <section className="lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Activity</h2>
              <p className="text-ink-soft">Who did what. Nothing here is sent to your staff.</p>
            </div>
            <nav className="flex gap-2">
              {[7, 30].map((d) => (
                <Link
                  key={d}
                  href={d === 30 ? "/portal/staff" : "/portal/staff?days=7"}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${d === days ? "bg-ink text-white" : "bg-soft text-ink-soft"}`}
                >
                  Last {d} days
                </Link>
              ))}
            </nav>
          </div>

          {alerts.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              {alerts.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold bg-gold/15 px-4 py-3">
                  <span aria-hidden>⚠️</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{ALERT_LABEL[a.kind] ?? "Check this"}</div>
                    <div className="text-sm">
                      {a.detail} ·{" "}
                      {new Date(a.created_at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                  {a.card_id && (
                    <Link href={`/portal/customers/${a.card_id}`} className="text-sm text-violet underline underline-offset-4">
                      See their card
                    </Link>
                  )}
                  <form action={dismissAlertAction.bind(null, a.id)}>
                    <button className="rounded-xl px-3 py-1.5 text-sm text-ink-soft hover:bg-paper">Looks fine</button>
                  </form>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 overflow-x-auto rounded-3xl border border-line bg-paper">
            <table className="w-full min-w-[640px] text-left">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="px-5 py-3 font-medium">Person</th>
                  <th className="px-3 py-3 font-medium">Visits added</th>
                  <th className="px-3 py-3 font-medium">of which extra purchases</th>
                  <th className="px-3 py-3 font-medium">Rewards redeemed</th>
                  <th className="px-3 py-3 font-medium">Treats sent</th>
                  <th className="px-3 py-3 font-medium">Undos</th>
                  <th className="px-3 py-3 font-medium">Blocked repeat scans</th>
                  <th className="px-3 py-3 font-medium">Reversed by you</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((r) => (r.staff_id && r.active) || r.stamps + r.redeemed + r.treats_sent + r.undos + r.blocked + r.reversed > 0)
                  .map((r) => (
                    <tr key={r.staff_id ?? "owner"} className="border-t border-line">
                      <td className="px-5 py-3 font-medium">{r.name}</td>
                      <td className="px-3 py-3">{r.stamps}</td>
                      <td className="px-3 py-3">{r.extras}</td>
                      <td className="px-3 py-3">{r.redeemed}</td>
                      <td className="px-3 py-3">{r.treats_sent}</td>
                      <td className="px-3 py-3">{r.undos}</td>
                      <td className="px-3 py-3">{r.blocked}</td>
                      <td className="px-3 py-3">{r.reversed}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            &ldquo;Blocked repeat scans&rdquo; are scans iMor refused because the card had just been scanned or hit its daily limit. To reverse a
            wrong visit, open the customer and tap Reverse. If something looks unusual, we&apos;ll show it here and email you (at most once a day).
          </p>

          {reversals.length > 0 && (
            <div className="mt-6">
              <h3 className="font-semibold">Undos and reversals</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {reversals.map((u) => (
                  <li key={u.id}>
                    <Link href={`/portal/customers/${u.card_id}`} className="text-violet underline underline-offset-4">
                      {u.first_name}
                    </Link>{" "}
                    · {u.kind === "redeem" ? "reward" : "visit"} {u.by_owner ? `reversed by you${u.reason ? `: ${u.reason}` : ""}` : `undone by ${u.who ?? "you on the till"}`} ·{" "}
                    {new Date(u.created_at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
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
