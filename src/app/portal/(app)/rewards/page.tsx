import { requireBusiness } from "@/lib/owner";
import { rewardSettings, rewardStats, SOURCE_LABEL } from "@/lib/rewards";
import { rangeFor } from "@/lib/date-range-server";
import { DateRangePicker } from "@/components/DateRangePicker";
import { RewardsForm } from "./RewardsForm";
import { SurpriseForm } from "./SurpriseForm";
import { ReferralForm } from "./ReferralForm";
import { OccasionForm } from "./OccasionForm";
import { referralList, REFERRAL_STATE_LABEL } from "@/lib/referral";
import { decideReferralAction } from "../../actions";
import Link from "next/link";
import { hasFeature, onTrial } from "@/lib/plan";

export const metadata = { title: "Rewards" };

export default async function RewardsPage({ searchParams }: PageProps<"/portal/rewards">) {
  const b = await requireBusiness();
  const s = rewardSettings(b);
  const range = await rangeFor("rewards", await searchParams, { fallback: "this_month", earliest: new Date(b.created_at) });
  const stats = await rewardStats(b.id, range.from, range.to);
  const allowed = hasFeature(b, "treats");
  const refs = hasFeature(b, "referrals") ? await referralList(b.id) : [];
  const trial = onTrial(b);
  const tiles = [
    { label: "Full-card rewards given", value: stats.full_cards },
    { label: "Treats issued", value: stats.issued },
    { label: "Treats used", value: stats.redeemed },
    { label: "Waiting to be used (now)", value: stats.available },
  ];
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">Rewards 🎁</h1>
      <p className="mt-1 text-lg text-ink-soft">Surprise a regular with something free. It goes straight onto their card.</p>
      <div className="mt-5">
        <DateRangePicker screen="rewards" value={range} today={range.today} fallback="this_month" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="panel">
            <div className="font-display text-4xl font-semibold">{t.value}</div>
            <div className="mt-1 text-sm text-ink-soft">{t.label}</div>
          </div>
        ))}
      </div>
      {stats.bySource.length > 0 ? (
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-ink-soft">
              <tr>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-3 py-2 text-right font-medium">Issued</th>
                <th className="px-4 py-2 text-right font-medium">Used</th>
              </tr>
            </thead>
            <tbody>
              {stats.bySource.map((r) => (
                <tr key={r.source} className="border-t border-line">
                  <td className="px-4 py-2">{SOURCE_LABEL[r.source] ?? r.source}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.issued}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.redeemed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">No treats issued or used in this period.</p>
      )}
      <p className="mt-1 text-xs text-ink-soft">{stats.expired} treat{stats.expired === 1 ? "" : "s"} expired unused so far.</p>
      {hasFeature(b, "second_visit") && (
        <OccasionForm
          which="secondVisit"
          title="Second-visit reward 👋"
          description="After someone's first visit, they get a treat for coming back soon. It works from the next day."
          daysLabel="They have to come back within"
          dayOptions={[3, 7, 14]}
          initial={{ enabled: s.secondVisit.enabled, reward: s.secondVisit.reward, days: s.secondVisit.days }}
          note="Once per customer. It shows on their card and in their Wallet straight after the first scan."
        />
      )}
      {allowed ? (
        <>
          {trial && b.plan !== "premium" && (
            <p className="mt-6 rounded-2xl bg-gold/20 px-4 py-3 text-sm">
              ✨ Treats, surprises and refer a friend are Premium. You can use them free during your trial (until{" "}
              {new Date(b.trial_ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}).
            </p>
          )}
          <RewardsForm initial={s.personal} />
          {hasFeature(b, "birthday") && (
            <OccasionForm
              which="birthday"
              title="Birthday treat 🎂"
              description="Customers can tell you their birthday (day and month only). On the day, a treat lands on their card."
              daysLabel="They can use it for"
              dayOptions={[7, 14, 30]}
              initial={{ enabled: s.birthday.enabled, reward: s.birthday.reward, days: s.birthday.validDays }}
              note="Once a year. We only ask for birthdays while this is on. Customers set it once; you can correct it on their page."
            />
          )}
          {hasFeature(b, "surprise") && <SurpriseForm initial={s.surprise} treats={s.personal.presets} />}
          {hasFeature(b, "referrals") && <ReferralForm initial={s.referral} />}
          {refs.length > 0 && (
            <section className="mt-8 max-w-2xl">
              <h2 className="label text-base">Invited friends</h2>
              <div className="overflow-hidden rounded-3xl border border-line bg-paper">
                {refs.map((r, i) => (
                  <div key={r.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${i ? "border-t border-line" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <Link href={`/portal/customers/${r.id}`} className="font-medium underline-offset-4 hover:underline">
                        {r.first_name}
                      </Link>{" "}
                      <span className="text-ink-soft">invited by {r.referrer_name}</span>
                      <div className="text-sm text-ink-soft">
                        {REFERRAL_STATE_LABEL[r.referral_state] ?? r.referral_state} · {r.days} of {s.referral.visitsRequired} visit days
                      </div>
                    </div>
                    {r.referral_state === "awaiting_approval" && (
                      <div className="flex gap-2">
                        <form action={decideReferralAction.bind(null, r.id, true)}>
                          <button className="btn-primary py-2">Approve</button>
                        </form>
                        <form action={decideReferralAction.bind(null, r.id, false)}>
                          <button className="btn-ghost py-2">Decline</button>
                        </form>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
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
