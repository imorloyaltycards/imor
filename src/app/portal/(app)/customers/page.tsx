import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { recentCustomers } from "@/lib/store";
import { customersFor, listOf, LISTS } from "@/lib/dashboard";
import { rangeFor } from "@/lib/date-range-server";
import { rangeText } from "@/lib/date-range";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Pager } from "@/components/Pager";

const PAGE = 50;

export const metadata = { title: "Customers" };

const ago = (d: string | Date | null) => {
  if (!d) return "Not yet";
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
};

export default async function CustomersPage({ searchParams }: PageProps<"/portal/customers">) {
  const b = await requireBusiness();
  const sp = await searchParams;
  // Picking a period on the plain list shows who joined in it (registrations).
  const range = await rangeFor("customers", sp, { fallback: sp.show ? "30d" : "all", earliest: new Date(b.created_at) });
  const list = listOf(sp.show) ?? (range.key !== "all" ? "new" : null);
  const pageNo = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const fetched = list
    ? await customersFor(b, list, range, { limit: PAGE + 1, offset: (pageNo - 1) * PAGE })
    : await recentCustomers(b.id, 200);
  const more = list ? fetched.length > PAGE : false;
  const rows = list ? fetched.slice(0, PAGE) : fetched;
  const timed = list && list !== "nearly" && list !== "regulars";
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold">{list ? LISTS[list] : "Customers"}</h1>
        <Link href="/portal/customers/message" className="btn-primary py-2.5">
          ✉️ Send a message
        </Link>
      </div>
      {timed && <p className="mt-1 font-medium">{range.key === "all" ? "All time" : `${range.key === "custom" ? "" : `${range.label} · `}${rangeText(range)}`}</p>}
      <div className="mt-3">
        <DateRangePicker screen="customers" value={range} today={range.today} fallback="all" label="Joined or active in" />
      </div>
      {list && (
        <Link href="/portal/customers" className="mt-1 inline-block text-violet underline underline-offset-4">
          Show all customers
        </Link>
      )}
      <p className="mt-1 text-lg text-ink-soft">
        {rows.length === 0
          ? list
            ? "Nobody in this period. Try a longer one."
            : "Nobody yet. Put your QR poster on the counter!"
          : `${list ? `${(pageNo - 1) * PAGE + rows.length}${more ? "+" : ""}` : rows.length} ${rows.length === 1 ? "person" : "people"}. Tap someone to see their card${list === "regulars" ? " and send a treat" : ""}.`}
      </p>
      <div className="mt-6 overflow-hidden rounded-3xl border border-line bg-paper">
        {rows.map((c, i) => (
          <Link key={c.id} href={`/portal/customers/${c.id}`} className={`flex items-center gap-4 px-5 py-4 hover:bg-soft ${i ? "border-t border-line" : ""}`}>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream font-semibold">{c.first_name.slice(0, 1)}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-medium">{c.first_name}</div>
              <div className="text-sm text-ink-soft">
                {c.total_visits} visits · last {ago(c.last_visit_at).toLowerCase()}
                {c.email_verified && " · ✓ protected"}
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold">{b.mode === "stamps" ? `${c.stamps}/${b.stamps_required}` : `${c.points}/${b.points_required} pts`}</div>
              {c.rewards_available > 0 && <div className="text-sm font-medium text-good">🎁 {c.rewards_available} ready</div>}
            </div>
          </Link>
        ))}
      </div>
      {list && <Pager page={pageNo} more={more} sp={sp} path="/portal/customers" />}
    </div>
  );
}
