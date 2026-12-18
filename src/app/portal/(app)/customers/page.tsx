import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { recentCustomers } from "@/lib/store";
import { customersFor, listOf, LISTS, PERIOD_LABEL, periodOf } from "@/lib/dashboard";

export const metadata = { title: "Customers" };

const ago = (d: string | Date | null) => {
  if (!d) return "Not yet";
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
};

export default async function CustomersPage({ searchParams }: PageProps<"/portal/customers">) {
  const b = await requireBusiness();
  const sp = await searchParams;
  const list = listOf(sp.show);
  const period = periodOf(sp.p);
  const rows = list ? await customersFor(b, list, period) : await recentCustomers(b.id, 200);
  const timed = list && list !== "nearly" && list !== "regulars";
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">{list ? `${LISTS[list]}${timed ? ` · ${PERIOD_LABEL[period].toLowerCase()}` : ""}` : "Customers"}</h1>
      {list && (
        <Link href="/portal/customers" className="mt-1 inline-block text-violet underline underline-offset-4">
          Show all customers
        </Link>
      )}
      <p className="mt-1 text-lg text-ink-soft">
        {rows.length === 0
          ? list
            ? "Nobody here right now."
            : "Nobody yet. Put your QR poster on the counter!"
          : `${rows.length} ${rows.length === 1 ? "person" : "people"}. Tap someone to see their card${list === "regulars" ? " and send a treat" : ""}.`}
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
    </div>
  );
}
