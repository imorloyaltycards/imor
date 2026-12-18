import { learnAppUrl } from "@/lib/url";
import Link from "next/link";
import { requireBusiness, requireOwner } from "@/lib/owner";
import { one } from "@/lib/db";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { BarChart } from "@/components/BarChart";
import { atAGlance, byWeekday, COMPARE_TEXT, compare, growth, opportunities, REGULAR_MIN_VISITS, type Change, type CompareTo } from "@/lib/dashboard";
import { rangeFor } from "@/lib/date-range-server";
import { rangeText } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { CompareSelect } from "./CompareSelect";
import { hasFeature } from "@/lib/plan";

export const metadata = { title: "Home" };

const greeting = () => {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/London" }));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

function ChangeLine({ ch, cmp }: { ch: Change; cmp: CompareTo }) {
  if (ch.kind === "none") return <div className="mt-2 text-xs text-ink-soft">Not enough data to compare</div>;
  const same = ch.pct === 0;
  return (
    <div className={`mt-2 text-xs font-medium ${same ? "text-ink-soft" : ch.pct > 0 ? "text-good" : "text-bad"}`}>
      {same ? "Same as" : `${ch.pct > 0 ? "▲" : "▼"} ${Math.abs(ch.pct)}% vs`} {COMPARE_TEXT[cmp]} ({ch.prev})
    </div>
  );
}

export default async function Dashboard({ searchParams }: PageProps<"/portal">) {
  const b = await requireBusiness();
  const o = await requireOwner();
  const sp = await searchParams;
  const range = await rangeFor("home", sp, { fallback: "30d", earliest: new Date(b.created_at) });
  const period = { key: range.key, from: range.from, to: range.to, label: range.label };
  const canCompare = hasFeature(b, "comparisons");
  const cmp: CompareTo = sp.cmp === "last_year" ? "last_year" : "previous";
  const [g, opps, months, week, owner, appUrl] = await Promise.all([
    atAGlance(b, period, cmp),
    opportunities(b),
    growth(b.id),
    byWeekday(b.id),
    one<{ name: string }>("select name from owners where id = $1", [o.ownerId]),
    learnAppUrl(),
  ]);
  const first = owner?.name.trim().split(/\s+/)[0];
  const { cur, prev } = g;
  const list = (show: string) => `/portal/customers?show=${show}&range=${range.key}${range.key === "custom" ? `&from=${range.from}&to=${range.to}` : ""}`;
  const inPeriod = range.key === "all" ? "since you started" : range.key === "custom" ? `${rangeText(range)}` : range.label.toLowerCase();
  const rewards = cur.stamp_rewards + cur.treats;
  // "Get started" only when the business has no customers at all (not just none in this period).
  const empty = (await one<{ n: number }>("select count(*)::int as n from cards where business_id = $1", [b.id]))!.n === 0;

  const cards = [
    {
      label: "Loyalty customers",
      value: cur.customers,
      sub: `${cur.new_customers} joined ${inPeriod}`,
      ch: compare(cur.new_customers, prev.new_customers, g.history),
      chNote: "new joins",
      href: list("new"),
    },
    { label: "Recorded visits", value: cur.visits, sub: "Card scans at the till", ch: compare(cur.visits, prev.visits, g.history), href: list("visited") },
    {
      label: "Returning customers",
      value: cur.returning,
      sub: "Came in and had been before",
      ch: compare(cur.returning, prev.returning, g.history),
      href: list("returning"),
    },
    {
      label: "First-timers who came back",
      value: g.cameBackSecond,
      sub: g.firstTimers ? `of ${g.firstTimers} first visit${g.firstTimers === 1 ? "" : "s"} ${inPeriod}` : "No first visits in this period",
      ch: null,
      href: list("second"),
    },
    {
      label: "Need a reminder",
      value: g.needReminder,
      sub: `Regulars not in for ${g.missDays}+ days`,
      ch: null,
      href: "/portal/winback",
    },
    {
      label: "Rewards redeemed",
      value: rewards,
      sub: rewards
        ? `${cur.stamp_rewards} ${b.mode === "points" ? "points reward" : "full card"}${cur.stamp_rewards === 1 ? "" : "s"} · ${cur.treats} treat${cur.treats === 1 ? "" : "s"}`
        : b.mode === "points" ? "Points rewards and treats" : "Full cards and treats",
      ch: compare(rewards, prev.stamp_rewards + prev.treats, g.history),
      href: list("rewarded"),
    },
    {
      label: "Returned after an offer",
      value: cur.offer_returns,
      sub: "Came back within 30 days of a We miss you offer",
      ch: null,
      href: list("offer"),
    },
  ];

  const lastMonth = months.length - 1;
  const growthBars = months.map((m) => {
    const name = new Date(`${m.month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short" });
    return { label: name, value: m.members, tip: `${name}: ${m.members} members (${m.joined} joined)` };
  });
  const weekBars = week.days.map((d) => ({ label: d.label, value: d.visits, tip: `${d.name}: ${d.visits} loyalty visits` }));
  const busiestIdx = week.enough ? week.days.findIndex((d) => d.name === week.busiest) : -1;
  const quietestIdx = week.enough ? week.days.findIndex((d) => d.name === week.quietest) : -1;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-semibold">
          {greeting()}
          {first ? `, ${first}` : ""} 👋
        </h1>
        <p className="mt-1 text-lg text-ink-soft">Here&apos;s how {b.name} is doing.</p>

        {empty ? (
          <div className="panel mt-6">
            <h2 className="text-xl font-semibold">Let&apos;s get your first customers</h2>
            <p className="mt-1 text-ink-soft">Print your QR poster and put it next to the till. Customers scan it to get their card.</p>
            <Link href="/portal/poster" className="btn-primary mt-4 py-4 text-lg">
              🖨️ Print my QR poster
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <DateRangePicker screen="home" value={range} today={range.today} />
              {canCompare ? (
                range.key !== "all" && <CompareSelect value={cmp} />
              ) : (
                <span className="text-xs text-ink-soft">Comparisons with earlier periods are part of Premium</span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {cards.map((c) => (
                <Link key={c.label} href={c.href} className="panel block transition hover:border-violet">
                  <div className="text-sm font-medium text-ink-soft">{c.label}</div>
                  <div className="mt-1 font-display text-4xl font-semibold">{c.value}</div>
                  <div className="mt-1 text-xs text-ink-soft">{c.sub}</div>
                  {c.ch && canCompare && range.key !== "all" && <ChangeLine ch={c.ch} cmp={cmp} />}
                </Link>
              ))}
            </div>
            {cur.visits === 0 && (
              <p className="mt-3 text-sm text-ink-soft">
                No visits recorded {inPeriod}. Scan customers&apos; cards at the till with{" "}
                <Link href="/staff" className="text-violet underline underline-offset-4">
                  Scan a card
                </Link>
                .
              </p>
            )}
          </>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link href="/staff" className="btn-primary py-5 text-xl">
            📷 Scan a card
          </Link>
          <Link href="/portal/poster" className="btn-ghost py-5 text-xl">
            🖨️ Print my QR poster
          </Link>
        </div>

        {!empty && (
          <section className="mt-10">
            <h2 className="font-display text-2xl font-semibold">Opportunities</h2>
            {opps.length === 0 ? (
              <p className="mt-2 text-ink-soft">Nothing needs you right now. 👍</p>
            ) : (
              <div className="mt-3 grid gap-3">
                {opps.map((op) => (
                  <div key={op.id} className="panel flex flex-wrap items-center gap-4">
                    <div className="text-3xl" aria-hidden>
                      {op.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-lg font-semibold">{op.title}</div>
                      <div className="text-sm text-ink-soft">Why: {op.why}</div>
                    </div>
                    <Link href={op.href} className="btn-ghost whitespace-nowrap py-3">
                      {op.cta}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {!empty && (
          <section className="mt-10 grid gap-4 md:grid-cols-2">
            <div className="panel">
              <h2 className="font-semibold">Customer growth</h2>
              <p className="text-sm text-ink-soft">Members on your loyalty card, last 6 months</p>
              <div className="mt-3">
                <BarChart bars={growthBars} labelled={[lastMonth]} title="Loyalty members at the end of each month" valueName="members" />
              </div>
            </div>
            <div className="panel">
              <h2 className="font-semibold">Busiest days</h2>
              <p className="text-sm text-ink-soft">Loyalty visits by day, last {8} weeks</p>
              <div className="mt-3">
                <BarChart
                  bars={weekBars}
                  labelled={[busiestIdx, quietestIdx].filter((i) => i >= 0)}
                  title="Loyalty visits by day of the week"
                  valueName="loyalty visits"
                />
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                {week.enough
                  ? `${week.busiest} are busiest and ${week.quietest} are quietest for loyalty visits.`
                  : "Not enough visits yet to spot a pattern."}
              </p>
            </div>
          </section>
        )}

        <div className="panel mt-10">
          <h2 className="font-semibold">Your links</h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-ink-soft">Customers join here (this is what your QR code opens)</dt>
              <dd className="break-all font-mono">
                {appUrl}/{b.slug}
              </dd>
            </div>
            <div>
              <dt className="text-ink-soft">Staff till screen (bookmark it on the business phone or tablet)</dt>
              <dd className="break-all font-mono">
                {appUrl}/staff/{b.slug}
              </dd>
            </div>
          </dl>
        </div>
        <p className="mt-4 text-xs text-ink-soft">
          Numbers come from loyalty card scans only, not your till. &ldquo;Returning&rdquo; means they&apos;d been in before; &ldquo;need a
          reminder&rdquo; means {REGULAR_MIN_VISITS}+ visits and not seen for {g.missDays}+ days. A customer coming back after an offer
          doesn&apos;t prove the offer brought them in.
        </p>
      </div>

      <aside className="flex flex-col items-center gap-3">
        <div className="w-full max-w-[260px]">
          <LoyaltyCard look={b} firstName="Sam" stamps={Math.min(3, b.stamps_required - 1)} points={Math.round(b.points_required * 0.3)} size="sm" />
        </div>
        <Link href="/portal/card" className="btn-ghost w-full max-w-[260px] py-3">
          Change my card
        </Link>
        <Link href="/portal/report" className="w-full max-w-[260px] text-center text-sm text-violet underline underline-offset-4">
          📬 Monthly report{hasFeature(b, "monthly_report") ? "" : " (Premium)"}
        </Link>
      </aside>
    </div>
  );
}
