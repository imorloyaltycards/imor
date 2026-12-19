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
import { MIcon } from "@/components/MIcon";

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

  const ownerHere = !staff && owner?.businessId === b.id;
  const who = onDevice ? (staff ? `${onDevice.name} · ${staff.name}` : onDevice.name) : staff ? staff.name : "Owner";
  const iconBtn =
    "inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-s-xs rounded-st border border-light-outline-variant bg-light-surface px-s-sm font-label text-label-sm text-light-on-surface hover:border-light-primary sm:px-s-md";
  const switchLabel = staff ? (b.switch_staff ? "Switch staff" : "Sign out") : "Staff sign in";

  return (
    <>
      <header className="border-b border-light-outline-variant bg-light-surface">
        <div className="mx-auto flex w-full max-w-[420px] items-center justify-between gap-s-sm px-s-lg py-s-sm sm:max-w-[768px] lg:max-w-[960px]">
          <div className="flex min-w-0 items-center gap-s-sm">
            {ownerHere && (
              <>
                <Link href="/portal" aria-label="Back to dashboard" className="inline-flex min-h-[44px] items-center gap-s-xs rounded-st pr-s-xs font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">
                  <MIcon name="arrow_back" size={20} />
                  <span className="hidden sm:inline">Dashboard</span>
                </Link>
                <span className="hidden h-5 w-px bg-light-outline-variant sm:block" aria-hidden />
              </>
            )}
            <div className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-s-sm">
              <span className="truncate font-title text-title-md text-light-on-surface">{b.name}</span>
              <span className="truncate font-label text-label-sm text-light-on-surface-variant sm:rounded-full sm:bg-light-surface-container sm:px-s-sm sm:py-s-xs sm:text-light-on-primary-container">
                {who}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-s-xs">
            {staff ? (
              <form action={b.switch_staff ? switchStaffAction : staffLogout}>
                <button aria-label={switchLabel} className={iconBtn}>
                  <MIcon name="switch_account" size={20} className="text-light-primary" />
                  <span className="hidden sm:inline">{switchLabel}</span>
                </button>
              </form>
            ) : (
              onDevice &&
              b.switch_staff && (
                <Link href={`/staff/${b.slug}`} aria-label={switchLabel} className={iconBtn}>
                  <MIcon name="switch_account" size={20} className="text-light-primary" />
                  <span className="hidden sm:inline">{switchLabel}</span>
                </Link>
              )
            )}
            {onDevice && (
              <form action={lockDeviceAction}>
                <button aria-label="Lock device" className={iconBtn}>
                  <MIcon name="lock" size={20} />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col px-s-lg py-s-md sm:max-w-[768px] lg:max-w-[960px] lg:py-s-xl">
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
          context={`${b.name} · ${onDevice ? onDevice.name : staff ? staff.name : "Owner"}`}
          approval={b.approval_mode === "staff" ? "staff" : "auto"}
        />
      </main>
    </>
  );
}
