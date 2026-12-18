import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { recentCustomers } from "@/lib/store";

export const metadata = { title: "Customers" };

const ago = (d: string | Date | null) => {
  if (!d) return "Not yet";
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
};

export default async function CustomersPage() {
  const b = await requireBusiness();
  const rows = await recentCustomers(b.id, 200);
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">Customers</h1>
      <p className="mt-1 text-lg text-ink-soft">{rows.length === 0 ? "Nobody yet. Put your QR poster on the counter!" : "Most recent first. Tap someone to send them a treat."}</p>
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
              <div className="font-semibold">{b.mode === "stamps" ? `${c.stamps}/${b.stamps_required}` : `${c.points} pts`}</div>
              {c.rewards_available > 0 && <div className="text-sm font-medium text-good">🎁 {c.rewards_available} ready</div>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
