import { learnAppUrl } from "@/lib/url";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { dashboardStats } from "@/lib/store";
import { LoyaltyCard } from "@/components/LoyaltyCard";

export const metadata = { title: "Home" };

export default async function Dashboard() {
  const b = await requireBusiness();
  const s = await dashboardStats(b.id);
  const appUrl = await learnAppUrl();

  const tiles = [
    { label: "Visits today", value: s.visits_today },
    { label: "Visits this week", value: s.visits_week },
    { label: "New customers this week", value: s.new_week },
    { label: "Rewards given this week", value: s.rewards_week },
    { label: "Regulars (came back in 30 days)", value: s.returning_30 },
    { label: "Customers in total", value: s.customers },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div>
        <h1 className="font-display text-3xl font-semibold">Hello 👋</h1>
        <p className="mt-1 text-lg text-ink-soft">Here&apos;s how {b.name} is doing.</p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tiles.map((t) => (
            <div key={t.label} className="panel">
              <div className="font-display text-4xl font-semibold">{t.value}</div>
              <div className="mt-1 text-sm text-ink-soft">{t.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Link href="/staff" className="btn-primary py-6 text-xl">
            📷 Stamp a card
          </Link>
          <Link href="/portal/poster" className="btn-ghost py-6 text-xl">
            🖨️ Print my QR poster
          </Link>
        </div>

        <div className="panel mt-8">
          <h2 className="font-semibold">Your links</h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-ink-soft">Customers join here (this is what your QR code opens)</dt>
              <dd className="font-mono">
                {appUrl}/{b.slug}
              </dd>
            </div>
            <div>
              <dt className="text-ink-soft">Staff stamping screen (bookmark it on the shop phone or tablet)</dt>
              <dd className="font-mono">
                {appUrl}/staff/{b.slug}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <aside className="flex flex-col items-center gap-4">
        <LoyaltyCard look={b} firstName="Sam" stamps={Math.min(3, b.stamps_required - 1)} points={Math.round(b.points_required * 0.3)} />
        <Link href="/portal/card" className="btn-ghost w-full max-w-[380px]">
          Change my card
        </Link>
      </aside>
    </div>
  );
}
