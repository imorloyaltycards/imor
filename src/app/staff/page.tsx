import { getActiveStaff, getOwner } from "@/lib/session";
import { getBusiness } from "@/lib/store";
import { canSendTreat, rewardSettings } from "@/lib/rewards";
import { hasFeature } from "@/lib/plan";
import { Scanner } from "./Scanner";
import { staffLogout } from "./actions";

export const metadata = { title: "Till" };

export default async function StaffHome() {
  const staff = await getActiveStaff();
  const owner = await getOwner();
  const businessId = staff?.businessId ?? owner?.businessId;

  if (!businessId) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-2xl font-semibold">Staff sign in</h1>
        <p className="mt-2 text-ink-soft">Open your shop&apos;s staff link, for example imor.co.uk/staff/larks-cafe</p>
      </main>
    );
  }

  const b = (await getBusiness(businessId))!;
  const rs = rewardSettings(b);
  const actor = staff ? { staffId: staff.staffId, owner: false } : { staffId: null, owner: true };
  const allowed = hasFeature(b, "treats") && canSendTreat(rs, actor);
  const treats = { canSend: allowed, canCustom: allowed && actor.owner, presets: rs.personal.presets };
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-6 pt-5">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <div className="font-display text-xl font-semibold">{b.name}</div>
          <div className="text-sm text-ink-soft">{staff ? staff.name : "Owner"}</div>
        </div>
        {staff && (
          <form action={staffLogout}>
            <button className="rounded-xl px-3 py-2 text-sm text-ink-soft hover:bg-paper">Sign out</button>
          </form>
        )}
      </header>
      <Scanner
        mode={b.mode}
        stampsRequired={b.stamps_required}
        pointsRequired={b.points_required}
        pointsPerVisit={b.points_per_visit}
        stampsPerVisit={b.stamps_per_visit ?? 1}
        rewardText={b.reward_text}
        accent={b.accent_color}
        maxPerDay={b.max_stamps_per_day}
        treats={treats}
      />
    </main>
  );
}
