import { requireBusiness } from "@/lib/owner";
import { rewardSettings, rewardStats } from "@/lib/rewards";
import { RewardsForm } from "./RewardsForm";
import { hasFeature, onTrial } from "@/lib/plan";

export const metadata = { title: "Rewards" };

export default async function RewardsPage() {
  const b = await requireBusiness();
  const s = rewardSettings(b);
  const stats = await rewardStats(b.id);
  const allowed = hasFeature(b, "treats");
  const trial = onTrial(b);
  const tiles = [
    { label: "Treats sent this month", value: stats.issued },
    { label: "Waiting to be used", value: stats.available },
    { label: "Used this month", value: stats.redeemed },
    { label: "Expired unused", value: stats.expired },
  ];
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">Rewards 🎁</h1>
      <p className="mt-1 text-lg text-ink-soft">Surprise a regular with something free. It goes straight onto their card.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="panel">
            <div className="font-display text-4xl font-semibold">{t.value}</div>
            <div className="mt-1 text-sm text-ink-soft">{t.label}</div>
          </div>
        ))}
      </div>
      {allowed ? (
        <>
          {trial && b.plan !== "premium" && (
            <p className="mt-6 rounded-2xl bg-gold/20 px-4 py-3 text-sm">
              ✨ Treats are a Premium feature. You can use them free during your trial (until{" "}
              {new Date(b.trial_ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}).
            </p>
          )}
          <RewardsForm initial={s.personal} />
        </>
      ) : (
        <div className="panel mt-6">
          <h2 className="font-semibold">✨ Treats are part of Premium</h2>
          <p className="mt-1 text-ink-soft">
            Premium lets you and your staff send a regular a free treat in a couple of taps. Treats already on customers&apos; cards still work.
          </p>
        </div>
      )}
    </div>
  );
}
