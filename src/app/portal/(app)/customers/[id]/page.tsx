import { termsFor } from "@/lib/terms";
import { rangeFor } from "@/lib/date-range-server";
import { inRange } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Pager } from "@/components/Pager";
import { hasFeature } from "@/lib/plan";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness } from "@/lib/owner";
import { q } from "@/lib/db";
import { getCard } from "@/lib/store";
import { rewardLine, rewardSettings, type Reward } from "@/lib/rewards";
import { cancelTreatAction, correctBirthdayAction, ownerReverseAction } from "../../../actions";
import { MONTHS } from "@/lib/occasions";
import { missDaysOf } from "@/lib/dashboard";
import { prettyUkMobile } from "@/lib/phone";
import { SendTreat } from "./SendTreat";

export const metadata = { title: "Customer" };

const daysSince = (d: string | Date | null) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000) : null);

const SOURCE: Record<string, string> = { personal: "Treat", welcome_back: "We miss you", surprise: "Surprise", birthday: "Birthday", referral: "Refer a friend" };

const PAGE = 25;

export default async function CustomerPage({ params, searchParams }: PageProps<"/portal/customers/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const b = await requireBusiness();
  const c = await getCard(id);
  if (!c || c.business_id !== b.id) notFound();
  const s = rewardSettings(b);
  const treats = await q<Reward & { cancel_note: string | null }>(
    "select * from rewards where card_id = $1 and business_id = $2 order by issued_at desc limit 20",
    [c.id, b.id],
  );
  const status = (r: Reward) =>
    r.state === "redeemed"
      ? "✓ Used"
      : r.state === "cancelled"
        ? "Withdrawn"
        : r.expires_at && new Date(r.expires_at) <= new Date()
          ? "Expired"
          : "Waiting";

  const [extra] = await q<{ treats_used: number; treats_waiting: number }>(
    `select count(*) filter (where state = 'redeemed')::int as treats_used,
            count(*) filter (where state = 'available' and (expires_at is null or expires_at > now()))::int as treats_waiting
       from rewards where card_id = $1`,
    [c.id],
  );
  const range = await rangeFor("customer", sp, { fallback: "all", earliest: new Date(c.created_at) });
  const pageNo = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const fetched = await q<{
    id: string;
    kind: string;
    note: string | null;
    stamps_delta: number;
    points_delta: number;
    rewards_delta: number;
    unit: string | null;
    units: number | null;
    device_name: string | null;
    undone: boolean;
    by_owner: boolean;
    reason: string | null;
    staff_name: string | null;
    created_at: string;
    reversible: boolean;
  }>(
    `select e.id, e.kind, e.note, e.stamps_delta, e.points_delta, e.rewards_delta, e.unit, e.units, d.name as device_name,
            e.undone, e.by_owner, e.reason, s.name as staff_name, e.created_at,
            (e.kind in ('stamp','redeem') and not e.undone and coalesce(e.note,'') <> 'welcome bonus'
              and e.created_at > now() - interval '30 days') as reversible
       from events e left join staff s on s.id = e.staff_id left join devices d on d.id = e.device_id
      where e.card_id = $1 and e.business_id = $2 and e.kind in ('join','stamp','redeem','undo','recovered')
        and ${inRange("e.created_at", 3, 4)}
      order by e.created_at desc limit $5 offset $6`,
    [c.id, b.id, range.from, range.to, PAGE + 1, (pageNo - 1) * PAGE],
  );
  const more = fetched.length > PAGE;
  const history = fetched.slice(0, PAGE);
  const missDays = missDaysOf(b);
  const daysAway = daysSince(c.last_visit_at);
  const label =
    c.total_visits <= 1
      ? { t: "New customer", cls: "bg-soft" }
      : daysAway != null && daysAway >= missDays
        ? { t: "Not seen lately", cls: "bg-gold/30" }
        : c.total_visits >= 5
          ? { t: "Regular customer", cls: "bg-good/15 text-good" }
          : { t: "Occasional customer", cls: "bg-soft" };
  const ago = (d: number | null) => (d == null ? "Not yet" : d === 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`);
  const tiles = [
    { label: "Total visits", value: String(c.total_visits) },
    { label: "Last visit", value: ago(daysAway) },
    { label: b.mode === "stamps" ? "Stamps collected" : "Points collected", value: b.mode === "stamps" ? `${c.stamps} / ${b.stamps_required}` : `${c.points} / ${b.points_required}` },
    { label: "Rewards redeemed", value: String(c.rewards_redeemed + (extra?.treats_used ?? 0)) },
  ];
  const when = (d: string) =>
    new Date(d).toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const t = termsFor(b);
  // What this event awarded, in the unit it was awarded in (kept if the business later switched type).
  const award = (h: (typeof history)[number]) => {
    const unit = h.unit ?? (h.points_delta !== 0 ? "points" : h.stamps_delta !== 0 ? "stamps" : b.mode === "points" ? "points" : "stamps");
    const n =
      h.units ??
      (unit === "points" ? h.points_delta + h.rewards_delta * b.points_required : h.stamps_delta + h.rewards_delta * b.stamps_required);
    return { n, unit: n === 1 ? unit.replace(/s$/, "") : unit, plural: unit };
  };
  const what = (h: (typeof history)[number]) =>
    h.kind === "join"
      ? "Joined"
      : h.kind === "recovered"
        ? "Card moved to a new phone"
        : h.kind === "redeem"
          ? `Reward redeemed: ${b.reward_text}`
          : h.kind === "undo"
            ? h.by_owner && h.reason
              ? `Reversed by owner: ${h.reason}`
              : "Undone on the till"
            : h.note === "welcome bonus"
              ? `Free ${award(h).plural} for joining (+${award(h).n})`
              : h.note === "extra stamp"
                ? `Extra purchase (+${award(h).n} ${award(h).unit})`
                : `Visit (+${award(h).n} ${award(h).unit})`;

  return (
    <div className="max-w-2xl">
      <Link href="/portal/customers" className="text-ink-soft underline underline-offset-4">
        ← Customers
      </Link>
      <div className="mt-4 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-soft font-display text-3xl font-semibold">{c.first_name.slice(0, 1)}</div>
        <div>
          <h1 className="font-display text-3xl font-semibold">{c.first_name}</h1>
          <p className="text-ink-soft">
            Customer since {new Date(c.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" })}
            {c.wallet ? ` · ${c.wallet === "apple" ? "Apple" : "Google"} Wallet` : ""}
            {c.marketing_ok ? " · happy to get offers" : ""}
          </p>
          {c.phone && (
            <p className="text-ink-soft">
              📱 {prettyUkMobile(c.phone)} {c.phone_verified ? "✓ verified" : "(not verified)"}
            </p>
          )}
          <span className={`mt-1 inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${label.cls}`}>{label.t}</span>
        </div>
        <Link href={`/portal/customers/message?to=${c.id}`} className="btn-ghost ml-auto shrink-0 py-2 text-sm">
          ✉️ Send a message
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="panel">
            <div className="text-sm text-ink-soft">{t.label}</div>
            <div className="mt-1 font-display text-2xl font-semibold">{t.value}</div>
          </div>
        ))}
      </div>
      {(c.rewards_available > 0 || (extra?.treats_waiting ?? 0) > 0) && (
        <p className="mt-3 font-medium text-good">
          🎁 Waiting to use:{" "}
          {[c.rewards_available > 0 && `${c.rewards_available} × ${b.reward_text}`, (extra?.treats_waiting ?? 0) > 0 && `${extra!.treats_waiting} treat${extra!.treats_waiting === 1 ? "" : "s"}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      <section className="mt-8">
        <h2 className="label text-base">Send {c.first_name} a treat</h2>
        {!hasFeature(b, "treats") ? (
          <p className="panel text-ink-soft">Personal treats are part of Premium. Treats already sent can still be used.</p>
        ) : s.personal.enabled ? (
          <SendTreat cardId={c.id} name={c.first_name} presets={s.personal.presets} />
        ) : (
          <p className="panel text-ink-soft">
            Treats are switched off.{" "}
            <Link href="/portal/rewards" className="text-violet underline underline-offset-4">
              Switch them on
            </Link>
          </p>
        )}
      </section>

      {treats.length > 0 && (
        <section className="mt-8">
          <h2 className="label text-base">Treats</h2>
          <div className="overflow-hidden rounded-3xl border border-line bg-paper">
            {treats.map((r, i) => (
              <div key={r.id} className={`flex items-center gap-4 px-5 py-4 ${i ? "border-t border-line" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">🎁 {rewardLine(r)}</div>
                  <div className="text-sm text-ink-soft">
                    {SOURCE[r.source]} · {new Date(r.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {status(r)}
                  </div>
                </div>
                {status(r) === "Waiting" && (
                  <form action={cancelTreatAction.bind(null, r.id, c.id)}>
                    <button className="text-sm text-ink-soft underline underline-offset-4">Withdraw</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {(c.birthday_day || (hasFeature(b, "birthday") && s.birthday.enabled)) && (
        <section className="mt-8">
          <h2 className="label text-base">Birthday</h2>
          <div className="panel">
            <p>{c.birthday_day && c.birthday_month ? `🎂 ${c.birthday_day} ${MONTHS[c.birthday_month - 1]}` : "Not given"}</p>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-ink-soft underline underline-offset-4">Correct it</summary>
              <form action={correctBirthdayAction.bind(null, c.id)} className="mt-2 flex flex-wrap items-end gap-2">
                <select name="day" defaultValue={c.birthday_day ?? 1} className="field w-24 py-2">
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
                <select name="month" defaultValue={c.birthday_month ?? 1} className="field w-40 py-2">
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <input name="reason" placeholder="Why? e.g. customer typed it wrong" className="field flex-1 py-2" />
                <button className="btn-ghost py-2">Save</button>
              </form>
              <p className="mt-1 text-ink-soft">Customers can only set their birthday once. Your change is kept on record.</p>
            </details>
          </div>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="label mb-0 text-base">Visit history</h2>
          <DateRangePicker screen="customer" value={range} today={range.today} fallback="all" />
        </div>
        {history.length === 0 && <p className="rounded-2xl border border-line bg-paper px-5 py-4 text-ink-soft">Nothing in this period.</p>}
        <div className="overflow-hidden rounded-3xl border border-line bg-paper">
          {history.map((h, i) => (
            <div key={h.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${i ? "border-t border-line" : ""} ${h.undone ? "opacity-50" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className={`font-medium ${h.undone ? "line-through" : ""}`}>{what(h)}</div>
                <div className="text-sm text-ink-soft">
                  {when(h.created_at)}
                  {h.kind !== "join" && h.kind !== "recovered"
                    ? ` · ${[h.staff_name, h.device_name].filter(Boolean).join(" on ") || (h.kind === "undo" && !h.by_owner ? "till" : "Owner")}`
                    : ""}
                  {h.undone ? " · reversed" : ""}
                </div>
              </div>
              {h.reversible && (
                <details className="text-sm">
                  <summary className="cursor-pointer list-none text-ink-soft underline underline-offset-4">Reverse</summary>
                  <form action={ownerReverseAction.bind(null, h.id, c.id)} className="mt-2 flex gap-2">
                    <input name="reason" placeholder="Why? e.g. scanned twice by mistake" maxLength={200} className="field py-2 text-sm" />
                    <button className="btn-ghost whitespace-nowrap py-2 text-sm">Reverse it</button>
                  </form>
                </details>
              )}
            </div>
          ))}
        </div>
        <Pager page={pageNo} more={more} sp={sp} path={`/portal/customers/${c.id}`} />
        <p className="mt-2 text-sm text-ink-soft">You can reverse a visit or reward from the last 30 days. It stays on record with your reason.</p>
      </section>
    </div>
  );
}
