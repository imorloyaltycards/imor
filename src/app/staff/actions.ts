"use server";

import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { checkSecret } from "@/lib/crypto";
import { learnAppUrl } from "@/lib/url";
import { clearStaff, getOwner, getStaff, setStaffSession } from "@/lib/session";
import { activeOffer, getBusiness, getBusinessBySlug, redeem, stamp, stampExtra, undo, type Card, type ScanResult } from "@/lib/store";
import { giveOffer } from "@/lib/winback";

export type StaffCardView = {
  id: string;
  firstName: string;
  stamps: number;
  points: number;
  rewards: number;
  visits: number;
  memberSince: string;
  /** A "we miss you" gift to hand over (e.g. "Free cake"). Bonus-stamp offers are added automatically instead. */
  offer: string | null;
};

export type ScanView =
  | { ok: true; card: StaffCardView; eventId: string; rewardJustEarned: boolean; bonusApplied?: string }
  | { ok: false; error: "not_found" | "expired_code" | "already_today" | "too_soon" | "no_recent_visit" | "signed_out"; card?: StaffCardView; minutesLeft?: number; undoEventId?: string; maxPerDay?: number };

const view = (c: Card): StaffCardView => ({
  id: c.id,
  firstName: c.first_name,
  stamps: c.stamps,
  points: c.points,
  rewards: c.rewards_available,
  visits: c.total_visits,
  memberSince: new Date(c.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
  offer: (() => {
    const o = activeOffer(c);
    return o && o.bonus === 0 ? o.text : null;
  })(),
});

/** Staff on the till, or the owner (who can always stamp). */
async function who() {
  const s = await getStaff();
  if (s) return { businessId: s.businessId, staffId: s.staffId as string | null };
  const o = await getOwner();
  if (o?.businessId) return { businessId: o.businessId, staffId: null };
  return null;
}

export async function pinLogin(slug: string, _prev: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  const pin = String(fd.get("pin") ?? "");
  const b = await getBusinessBySlug(slug);
  if (!b || !/^\d{4}$/.test(pin)) return { error: "Wrong PIN" };
  const staff = await q<{ id: string; name: string; pin_hash: string }>(
    "select id, name, pin_hash from staff where business_id = $1 and active",
    [b.id],
  );
  const match = staff.find((s) => checkSecret(pin, s.pin_hash));
  if (!match) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "Wrong PIN" };
  }
  await setStaffSession({ staffId: match.id, businessId: b.id, name: match.name });
  redirect("/staff");
}

export async function staffLogout() {
  await clearStaff();
  redirect("/staff");
}

export async function scanAction(raw: string): Promise<ScanView> {
  await learnAppUrl();
  const w = await who();
  if (!w) return { ok: false, error: "signed_out" };
  const b = (await getBusiness(w.businessId))!;
  return toView(await stamp(b, raw, w.staffId), b.max_stamps_per_day);
}

/** "+1": another stamp for the same purchase, e.g. coffees bought for friends. */
export async function extraStampAction(cardId: string): Promise<ScanView> {
  const w = await who();
  if (!w) return { ok: false, error: "signed_out" };
  const b = (await getBusiness(w.businessId))!;
  return toView(await stampExtra(b, cardId, w.staffId), b.max_stamps_per_day);
}

function toView(r: ScanResult, maxPerDay: number): ScanView {
  if (r.ok) return { ok: true, card: view(r.card), eventId: r.eventId, rewardJustEarned: r.rewardJustEarned, bonusApplied: r.bonusApplied };
  return { ok: false, error: r.error, card: r.card ? view(r.card) : undefined, minutesLeft: r.minutesLeft, undoEventId: r.undoEventId, maxPerDay };
}

export async function redeemAction(cardId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const r = await redeem(b, cardId, w.staffId);
  return r ? { card: view(r.card), eventId: r.eventId } : null;
}

/** Staff hand over a "we miss you" gift. */
export async function giveOfferAction(cardId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const c = await giveOffer(b, cardId);
  return c ? view(c) : null;
}

export async function undoAction(eventId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const c = await undo(b, eventId);
  return c ? view(c) : null;
}
