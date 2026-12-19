import Link from "next/link";
import { requireBusiness, requireOwner } from "@/lib/owner";
import { one } from "@/lib/db";
import Image from "next/image";
import { MIcon } from "@/components/MIcon";
import { GiftIcon, StampIcon } from "@/components/StampIcon";
import { stampIconOf, textOn } from "@/lib/design";
import { effectiveStatus, trialDaysLeft, type Business } from "@/lib/store";
import { PLAN_LABEL } from "@/lib/plan";
import { atAGlance, COMPARE_TEXT, compare, opportunities, REGULAR_MIN_VISITS, type Change, type CompareTo } from "@/lib/dashboard";
import { rangeFor } from "@/lib/date-range-server";
import { rangeText } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { CompareSelect } from "./CompareSelect";
import { hasFeature } from "@/lib/plan";

export const metadata = { title: "Home" };

/** Stitch uses different wording per screen size: phone, tablet, desktop. */
function Bp({ p, t, d }: { p: React.ReactNode; t: React.ReactNode; d: React.ReactNode }) {
  return (
    <>
      <span className="sm:hidden">{p}</span>
      <span className="hidden sm:inline lg:hidden">{t}</span>
      <span className="hidden lg:inline">{d}</span>
    </>
  );
}

function ChangeLine({ ch, cmp }: { ch: Change; cmp: CompareTo }) {
  if (ch.kind === "none") return <div className="font-body text-body-sm text-light-on-surface-variant">Not enough data to compare</div>;
  const same = ch.pct === 0;
  return (
    <div className={`font-label text-label-sm ${same ? "text-light-on-surface-variant" : ch.pct > 0 ? "text-success" : "text-light-error"}`}>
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
  const [g, opps, owner] = await Promise.all([
    atAGlance(b, period, cmp),
    opportunities(b),
    one<{ name: string }>("select name from owners where id = $1", [o.ownerId]),
  ]);
  const first = owner?.name.trim().split(/\s+/)[0];
  const { cur, prev } = g;
  const list = (show: string) => `/portal/customers?show=${show}&range=${range.key}${range.key === "custom" ? `&from=${range.from}&to=${range.to}` : ""}`;
  const inPeriod = range.key === "all" ? "since you started" : range.key === "custom" ? `${rangeText(range)}` : range.label.toLowerCase();
  const rewards = cur.stamp_rewards + cur.treats;
  // "Get started" only when the business has no customers at all (not just none in this period).
  const empty = (await one<{ n: number }>("select count(*)::int as n from cards where business_id = $1", [b.id]))!.n === 0;

  const tiles: { label: string; short?: string; icon: string; value: number; sub: string; subT?: string; subP?: string; subClass: string; ch: Change | null; href: string; highlight?: boolean }[] = [
    {
      label: "Loyalty customers",
      icon: "group",
      value: cur.customers,
      sub: `+${cur.new_customers} joined ${inPeriod} · View list`,
      subT: `+${cur.new_customers} joined ${inPeriod}`,
      subP: `+${cur.new_customers} ${inPeriod}`,
      subClass: cur.new_customers ? "text-success" : "text-light-on-surface-variant",
      ch: compare(cur.new_customers, prev.new_customers, g.history),
      href: list("new"),
    },
    { label: "Recorded visits", icon: "qr_code_scanner", value: cur.visits, sub: "Scanned at the counter", subT: "At the counter", subP: "At counter", subClass: "text-light-on-surface-variant", ch: compare(cur.visits, prev.visits, g.history), href: list("visited") },
    { label: "Returning customers", short: "Returning", icon: "repeat", value: cur.returning, sub: "Came in and had been before", subT: "Had been before", subP: "Been before", subClass: "text-light-on-surface-variant", ch: compare(cur.returning, prev.returning, g.history), href: list("returning") },
    { label: "Due a reminder", icon: "schedule", value: g.needReminder, sub: "Review customers", subClass: "text-light-primary", ch: null, href: "/portal/winback" },
    {
      label: "Rewards redeemed",
      short: "Redeemed",
      icon: "redeem",
      value: rewards,
      sub: "Claimed at the till",
      subT: "Claimed at till",
      subP: "Claimed",
      subClass: "text-light-on-surface-variant",
      ch: compare(rewards, prev.stamp_rewards + prev.treats, g.history),
      href: list("rewarded"),
    },
    { label: "Returned after message", short: "Returned after msg", icon: "notifications_active", value: cur.offer_returns, sub: "Observed returns after We miss you", subT: "Observed returns", subP: "Observed returns", subClass: "text-light-on-primary-container", ch: null, href: list("offer"), highlight: true },
  ];

  const planBadge =
    effectiveStatus(b) === "trial" ? `${PLAN_LABEL[b.plan === "premium" ? "premium" : "standard"]} · Free trial, ${trialDaysLeft(b)} day${trialDaysLeft(b) === 1 ? "" : "s"} left` : `${PLAN_LABEL[b.plan === "premium" ? "premium" : "standard"]} plan`;
  const showCompare = canCompare && range.key !== "all";
  const planName = PLAN_LABEL[b.plan === "premium" ? "premium" : "standard"];
  const trialing = effectiveStatus(b) === "trial";
  const mainBtn =
    "inline-flex min-h-[44px] items-center justify-center gap-s-xs rounded-st px-s-lg py-s-sm font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple";
  const ACTION_ICON: Record<string, string> = { "bring-back": "mail", nearly: "stars", regulars: "redeem" };
  const SHORT: Record<string, (n: number) => string> = {
    "bring-back": (n) => `${n} regular${n === 1 ? " is" : "s are"} due a reminder`,
    nearly: (n) => `${n} customer${n === 1 ? "" : "s"} 1 ${b.mode === "points" ? "visit" : "stamp"} from reward`,
    regulars: (n) => `${n} regular${n === 1 ? "" : "s"} could get a treat`,
  };

  return (
    <div className="flex flex-col gap-s-md sm:gap-s-lg lg:gap-s-xl">
      {/* Welcome & primary actions */}
      <section className="flex flex-wrap items-center justify-between gap-s-md lg:gap-s-lg">
        <div className="flex flex-col gap-s-xs">
          <div className="flex flex-wrap items-center gap-s-sm">
            <h1 className="font-headline text-headline-sm text-light-on-surface sm:text-headline-md max-sm:flex-1">
              Welcome back{first ? `, ${first}` : ""}
            </h1>
            <span className="inline-flex items-center gap-s-xs rounded-full bg-light-surface-container px-s-md py-s-xs font-label text-label-sm text-light-on-primary-container">
              <MIcon name="verified" size={14} className="hidden text-light-primary sm:block" />
              <Bp p={planName} t={planBadge} d={planBadge} />
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {b.name} ·{" "}
            {empty ? (
              "Your loyalty card is ready. Put your QR poster by the till to get your first customers."
            ) : (
              <Bp p={trialing ? "Free trial active" : "Active and ready at the counter."} t="Active and ready at the counter." d="Your loyalty programme is active and ready at the counter." />
            )}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 items-center gap-s-sm sm:flex sm:w-auto">
          <Link href="/portal/poster" className={`${mainBtn} order-2 border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary sm:order-1`}>
            <MIcon name="print" size={18} className="text-light-primary" />
            <Bp p="QR poster" t="Print QR poster" d="Print my QR poster" />
          </Link>
          <Link href="/staff" className={`${mainBtn} order-1 bg-light-primary text-light-on-primary hover:bg-light-primary-hover sm:order-2`}>
            <MIcon name="qr_code_scanner" size={18} />
            <Bp p="Scan card" t="Scan customer card" d="Scan customer card" />
          </Link>
        </div>
      </section>

      {/* The 6 agreed Standard metrics, each opens its customer list */}
      <section className="flex flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl lg:gap-s-lg">
        <div className="flex flex-wrap items-start justify-between gap-s-md">
          <div className="flex flex-col gap-s-xs">
            <h2 className="font-title text-title-lg text-light-on-surface">
              <Bp p="Performance" t="How your loyalty card is performing" d="How your loyalty card is performing" />
            </h2>
            <p className="hidden font-body text-body-sm text-light-on-surface-variant lg:block">
              Recorded loyalty visits and observed customer activity at {b.name}. Select any figure to view the customer list.
            </p>
          </div>
          <div className="flex flex-col items-start gap-s-xs lg:items-end">
            <DateRangePicker screen="home" value={range} today={range.today} />
            <div className="flex flex-wrap items-center gap-s-sm">
              {showCompare && <CompareSelect value={cmp} />}
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Europe/London · {canCompare ? "Premium comparisons" : "Standard filtering (Premium adds comparisons)"}
              </span>
            </div>
          </div>
        </div>

        {empty && (
          <div className="flex flex-wrap items-center justify-between gap-s-md rounded-st-md border border-light-outline-variant bg-light-background p-s-lg">
            <div className="flex items-center gap-s-md">
              <MIcon name="qr_code_2" size={24} className="text-light-primary" />
              <div>
                <p className="font-title text-title-md text-light-on-surface">No recorded loyalty visits yet</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Place your A4 QR poster by the till or scan your first customer to see real activity here.
                </p>
              </div>
            </div>
            <Link href="/portal/poster" className="inline-flex min-h-[40px] shrink-0 items-center rounded-st bg-light-primary px-s-md font-label text-label-sm text-light-on-primary hover:bg-light-primary-hover">
              Print QR poster
            </Link>
          </div>
        )}

        <div className="grid grid-cols-2 gap-s-sm sm:gap-s-md lg:grid-cols-3">
          {tiles.map((c) => (
            <Link
              key={c.label}
              href={c.href}
              className={`group flex flex-col gap-s-xs rounded-st-md border p-s-md hover:border-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple sm:p-s-lg ${
                c.highlight ? "border-light-primary/30 bg-light-surface-container" : "border-light-outline-variant bg-light-background"
              }`}
            >
              <div className="flex items-start justify-between gap-s-xs">
                <span className={`font-label text-label-md ${c.highlight ? "text-light-on-primary-container" : "text-light-on-surface-variant group-hover:text-light-primary"}`}>
                  <Bp p={c.short ?? c.label} t={c.label} d={c.label} />
                </span>
                <MIcon name={c.icon} size={20} className="hidden text-light-primary lg:block" />
              </div>
              <p className={`font-display text-headline-md tabular-nums ${c.highlight ? "text-light-on-primary-container" : "text-light-on-surface"}`}>{c.value}</p>
              <p className={`font-body text-body-sm tabular-nums ${c.subClass}`}>
                <Bp p={c.subP ?? c.sub} t={c.subT ?? c.sub} d={c.sub} />
              </p>
              {c.ch && showCompare && <ChangeLine ch={c.ch} cmp={cmp} />}
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-s-md sm:gap-s-lg lg:grid-cols-12 lg:gap-s-xl">
        {/* Suggested actions (max 3, nothing sends without the owner) */}
        <section className="flex flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-s-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">Suggested actions</h2>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              <Bp p="Your approval needed" t="Requires your approval" d="Nothing sends without your approval" />
            </span>
          </div>
          {opps.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant">Nothing needs you right now.</p>
          ) : (
            <div className="flex flex-col divide-y divide-light-outline-variant">
              {opps.map((op) => (
                <Link key={`${op.id}-p`} href={op.href} className="flex items-center justify-between gap-s-sm py-s-sm first:pt-0 last:pb-0 sm:hidden">
                  <span className="flex items-center gap-s-sm">
                    <MIcon name={ACTION_ICON[op.id] ?? "info"} size={20} className="text-light-primary" />
                    <span className="font-body text-body-md text-light-on-surface">{SHORT[op.id]?.(op.count) ?? op.title}</span>
                  </span>
                  <MIcon name="chevron_right" size={20} className="text-light-on-surface-variant" />
                </Link>
              ))}
              {opps.map((op) => (
                <div key={op.id} className="hidden items-center justify-between gap-s-md py-s-md first:pt-0 last:pb-0 sm:flex">
                  <div className="flex items-start gap-s-md">
                    <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-st bg-light-surface-container text-light-primary">
                      <MIcon name={ACTION_ICON[op.id] ?? "info"} size={20} />
                    </div>
                    <div>
                      <p className="font-title text-title-md text-light-on-surface lg:font-title">
                        <span className="lg:hidden font-body text-body-md">{op.title}</span>
                        <span className="hidden lg:inline">{op.title}</span>
                      </p>
                      <p className="hidden font-body text-body-sm text-light-on-surface-variant lg:block">{op.why}</p>
                    </div>
                  </div>
                  <Link
                    href={op.href}
                    className="inline-flex min-h-[40px] shrink-0 items-center rounded-st border border-light-outline-variant bg-light-surface px-s-md py-s-xs font-label text-label-md text-light-on-surface hover:border-light-primary"
                  >
                    {op.cta}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Compact card preview */}
        <section className="flex flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl lg:col-span-5">
          <div className="flex items-center justify-between gap-s-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">Your live card</h2>
            <Link href="/portal/card" className="inline-flex items-center gap-s-xs font-label text-label-md text-light-primary hover:underline">
              <MIcon name="edit" size={16} />
              Edit card
            </Link>
          </div>
          <LiveCardMini b={b} />
          <div className="flex items-center justify-between gap-s-sm border-t border-light-outline-variant pt-s-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">Works in Apple &amp; Google Wallet</span>
            <Image src="/brand/imor-powered-by.png" alt="Powered by iMor" width={216} height={48} className="h-[22px] w-auto" />
          </div>
        </section>
      </div>

      <p className="font-body text-body-sm text-light-on-surface-variant">
        Numbers come from loyalty card scans only, not your till. &ldquo;Returning&rdquo; means they&apos;d been in before; &ldquo;due a reminder&rdquo;
        means {REGULAR_MIN_VISITS}+ visits and not seen for {g.missDays}+ days. A customer coming back after a message doesn&apos;t prove the
        message brought them in.
      </p>
    </div>
  );
}

/** Stitch "Your live card": the owner's card colour, stamp icon and gift space. */
function LiveCardMini({ b }: { b: Business }) {
  const fg = textOn(b.brand_color);
  const icon = stampIconOf(b);
  const points = b.mode === "points";
  const filled = points ? 0 : Math.min(3, b.stamps_required - 1);
  return (
    <div className="flex flex-col gap-s-md rounded-st-lg p-s-lg" style={{ background: b.brand_color, color: fg }}>
      <div className="flex items-center justify-between gap-s-sm">
        <span className="font-title text-title-md">{b.name}</span>
        <span className="font-label text-label-sm opacity-80">
          {points ? "Points" : "Stamps"} · {b.approval_mode === "staff" ? "Staff approval" : "Automatic"}
        </span>
      </div>
      {points ? (
        <p className="font-display text-headline-sm tabular-nums">
          {Math.round(b.points_required * 0.3)} / {b.points_required} points
        </p>
      ) : (
        <div className="grid grid-cols-5 gap-s-sm sm:grid-cols-10 lg:grid-cols-5">
          {Array.from({ length: b.stamps_required + 1 }, (_, i) => {
            const gift = i === b.stamps_required;
            const done = i < filled;
            return (
              <span
                key={i}
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={
                  gift ? { background: b.accent_color } : done ? { background: b.accent_color } : { border: `1px solid color-mix(in srgb, ${fg} 40%, transparent)` }
                }
              >
                {gift ? <GiftIcon color={textOn(b.accent_color)} size={16} /> : done ? <StampIcon id={icon} color={textOn(b.accent_color)} cut={b.accent_color} size={16} /> : null}
              </span>
            );
          })}
        </div>
      )}
      <p className="font-body text-body-sm opacity-80">{points ? `Collect ${b.points_required} points for ${b.reward_text.toLowerCase()}.` : `${b.stamps_required} visits, then ${b.reward_text.toLowerCase()}.`}</p>
    </div>
  );
}
