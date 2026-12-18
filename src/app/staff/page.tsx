import { getActiveStaff, getOwner } from "@/lib/session";
import { getBusiness } from "@/lib/store";
import { canSendTreat, rewardSettings } from "@/lib/rewards";
import { hasFeature } from "@/lib/plan";
import { getDevice } from "@/lib/devices";
import { one } from "@/lib/db";
import { termsFor } from "@/lib/terms";
import { Wordmark } from "@/components/Wordmark";
import { Scanner } from "./Scanner";
import { PinPad } from "./[slug]/PinPad";
import { lockDeviceAction, ownerUnlockAction, staffLogout, switchStaffAction, unlockDeviceAction } from "./actions";
import Link from "next/link";

export const metadata = { title: "Till" };

function DevicePill({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 px-3 py-1 text-sm font-medium text-good">
      <svg width="12" height="14" viewBox="0 0 12 14" fill="none" aria-hidden>
        <rect x="1" y="1" width="10" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="6" cy="10.5" r="0.9" fill="currentColor" />
      </svg>
      {name}
    </span>
  );
}

export default async function StaffHome() {
  const staff = await getActiveStaff();
  const device = await getDevice();
  const owner = await getOwner();
  const businessId = staff?.businessId ?? device?.businessId ?? owner?.businessId;

  if (!businessId) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-2xl font-semibold">Staff sign in</h1>
        <p className="mt-2 text-ink-soft">Ask the owner to set up this phone or tablet from Staff &amp; Devices, or open your business&apos;s staff link.</p>
      </main>
    );
  }

  const b = (await getBusiness(businessId))!;
  const onDevice = device && device.businessId === b.id ? device : null;

  // A locked shared device: any staff PIN unlocks it (or the owner, if signed in here).
  if (onDevice?.locked && !staff) {
    const ownerHere = owner?.businessId === b.id;
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center px-6 py-8 text-center">
        <Wordmark href="/staff" className="text-[24px]" />
        <div className="mt-4 font-display text-2xl font-semibold">{b.name}</div>
        <div className="mt-2">
          <DevicePill name={onDevice.name} />
        </div>
        <div className="mt-5 text-lg font-semibold">🔒 Locked</div>
        {ownerHere ? (
          <form action={ownerUnlockAction} className="mt-4 w-full">
            <button className="btn-primary w-full py-4 text-lg">Unlock</button>
          </form>
        ) : (
          <>
            <div className="text-ink-soft">Enter any staff PIN to unlock</div>
            <PinPad action={unlockDeviceAction} />
          </>
        )}
      </main>
    );
  }

  const rs = rewardSettings(b);
  const actor = staff ? { staffId: staff.staffId, owner: false } : onDevice ? { staffId: null, owner: false } : { staffId: null, owner: true };
  const allowed = hasFeature(b, "treats") && canSendTreat(rs, actor);
  const treats = { canSend: allowed, canCustom: allowed && actor.owner, presets: rs.personal.presets };

  let lastScan: { name: string; progress: string } | null = null;
  if (onDevice) {
    const r = await one<{ first_name: string; stamps: number; points: number }>(
      `select c.first_name, c.stamps, c.points from events e join cards c on c.id = e.card_id
        where e.device_id = $1 and e.kind = 'stamp' and not e.undone order by e.created_at desc limit 1`,
      [onDevice.deviceId],
    );
    if (r) lastScan = { name: r.first_name, progress: termsFor(b).progress(r.stamps, r.points) };
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-5 pt-4">
      {onDevice ? (
        <header className="mb-3 text-center">
          <Wordmark href="/staff" className="text-[22px]" />
          <div className="mt-2 font-display text-xl font-semibold">{b.name}</div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
            <DevicePill name={onDevice.name} />
            {staff && <span className="rounded-full bg-soft px-3 py-1 text-sm font-medium">{staff.name}</span>}
          </div>
        </header>
      ) : (
        <header className="mb-4 flex items-center justify-between">
          <div>
            <div className="font-display text-xl font-semibold">{b.name}</div>
            <div className="text-sm text-ink-soft">{staff ? staff.name : "Owner"}</div>
          </div>
          {staff && (
            <form action={b.switch_staff ? switchStaffAction : staffLogout}>
              <button className="rounded-xl px-3 py-2 text-sm text-ink-soft hover:bg-paper">{b.switch_staff ? "Switch staff" : "Sign out"}</button>
            </form>
          )}
        </header>
      )}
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
        shared={Boolean(onDevice && !staff)}
        lastScan={lastScan}
      />
      {onDevice && (
        <footer className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-soft">
          {b.switch_staff &&
            (staff ? (
              <form action={switchStaffAction}>
                <button className="rounded-xl px-3 py-2 hover:bg-paper">Switch staff</button>
              </form>
            ) : (
              <Link href={`/staff/${b.slug}`} className="rounded-xl px-3 py-2 hover:bg-paper">
                Staff sign in
              </Link>
            ))}
          <form action={lockDeviceAction}>
            <button className="rounded-xl px-3 py-2 hover:bg-paper">Lock device</button>
          </form>
        </footer>
      )}
    </main>
  );
}
