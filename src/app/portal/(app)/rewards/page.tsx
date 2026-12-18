import { requireBusiness } from "@/lib/owner";
import { rewardSettings, rewardStats } from "@/lib/rewards";
import { RewardsForm } from "./RewardsForm";

export const metadata = { title: "Treats" };

export default async function RewardsPage() {
  const b = await requireBusiness();
  const s = rewardSettings(b);
  const stats = await rewardStats(b.id);
  const tiles = [
    { label: "Treats sent this month", value: stats.issued },
    { label: "Waiting to be used", value: stats.available },
    { label: "Used this month", value: stats.redeemed },
    { label: "Expired unused", value: stats.expired },
  ];
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">Treats 🎁</h1>
      <p className="mt-1 text-lg text-ink-soft">Surprise a regular with something free. It goes straight onto their card.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="panel">
            <div className="font-display text-4xl font-semibold">{t.value}</div>
            <div className="mt-1 text-sm text-ink-soft">{t.label}</div>
          </div>
        ))}
      </div>
      <RewardsForm initial={s.personal} />
    </div>
  );
}
