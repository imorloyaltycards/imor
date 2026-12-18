"use server";

import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { checkSecret } from "@/lib/crypto";
import { learnAppUrl } from "@/lib/url";
import { clearStaff, getOwner, getActiveStaff, setStaffSession } from "@/lib/session";
import { getBusiness, getBusinessBySlug, getCard, redeem, stamp, stampExtra, undo, type Business, type Card, type ScanResult } from "@/lib/store";
import { hasFeature } from "@/lib/plan";
import { availableRewards, canSendTreat, issueReward, redeemReward, rewardLine, rewardSettings } from "@/lib/rewards";
import { notifyCustomer } from "@/lib/notify";
import { onCardChanged } from "@/lib/wallet";

export type StaffCardView = {
  id: string;
  firstName: string;
  stamps: number;
  points: number;
  rewards: number;
  visits: number;
  memberSince: string;
  /** Treats waiting to be handed over (bonus-stamp treats are added automatically instead). */
  treats: { id: string; title: string; line: string; message: string | null }[];
  /** The card's rules right now, so the till shows the right unit even if the owner switched since the page loaded. */
  rules: { mode: "stamps" | "points"; stamps_required: number; points_required: number; points_per_visit: number; stamps_per_visit: number };
};

export type ScanView =
  | { ok: true; card: StaffCardView; eventId: string; rewardJustEarned: boolean; bonusApplied?: string; surprise?: string; referral?: string; secondVisit?: string; birthday?: string }
  | { ok: false; error: "not_found" | "expired_code" | "already_today" | "too_soon" | "no_recent_visit" | "signed_out"; card?: StaffCardView; minutesLeft?: number; undoEventId?: string; maxPerDay?: number };

const view = async (c: Card, b: Business): Promise<StaffCardView> => ({
  rules: {
    mode: b.mode === "points" ? "points" : "stamps",
    stamps_required: b.stamps_required,
    points_required: b.points_required,
    points_per_visit: b.points_per_visit,
    stamps_per_visit: b.stamps_per_visit ?? 1,
  },
  id: c.id,
  firstName: c.first_name,
  stamps: c.stamps,
  points: c.points,
  rewards: c.rewards_available,
  visits: c.total_visits,
  memberSince: new Date(c.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
  treats: (await availableRewards(c.id, undefined, { usableNow: true }))
    .filter((r) => r.bonus_stamps === 0)
    .map((r) => ({ id: r.id, title: r.title, line: rewardLine(r), message: r.message })),
});

/** Staff on the till, or the owner (who can always stamp). */
async function who() {
  const s = await getActiveStaff();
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
  return toView(await stamp(b, raw, w.staffId), b);
}

/** "+1": another stamp for the same purchase, e.g. coffees bought for friends. */
export async function extraStampAction(cardId: string): Promise<ScanView> {
  const w = await who();
  if (!w) return { ok: false, error: "signed_out" };
  const b = (await getBusiness(w.businessId))!;
  return toView(await stampExtra(b, cardId, w.staffId), b);
}

async function toView(r: ScanResult, b: Business): Promise<ScanView> {
  const maxPerDay = b.max_stamps_per_day;
  if (r.ok) return { ok: true, card: await view(r.card, b), eventId: r.eventId, rewardJustEarned: r.rewardJustEarned, bonusApplied: r.bonusApplied, surprise: r.surprise, referral: r.referral, secondVisit: r.secondVisit, birthday: r.birthday };
  return { ok: false, error: r.error, card: r.card ? await view(r.card, b) : undefined, minutesLeft: r.minutesLeft, undoEventId: r.undoEventId, maxPerDay };
}

export async function redeemAction(cardId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const r = await redeem(b, cardId, w.staffId);
  return r ? { card: await view(r.card, b), eventId: r.eventId } : null;
}

/** Staff hand over a treat (after one confirm tap). Marked used on the server straight away; works only once. */
export async function giveTreatAction(rewardId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const r = await redeemReward(b, rewardId, { staffId: w.staffId, owner: w.staffId == null });
  if (!r) return { ok: false as const, error: "This treat was already used or has expired." };
  const c = (await getCard(r.card_id))!;
  await onCardChanged(b, c); // refresh their Wallet card so the treat disappears
  return { ok: true as const, card: await view(c, b), title: r.title };
}

export type SendTreatResult =
  | { ok: true; card: StaffCardView; title: string; delivered: string }
  | { ok: false; error: string };

/**
 * "Send a treat" from the till: a preset (staff, if the owner allows it) or a custom treat (owner only).
 * idemKey comes from the screen, so a double tap or a retry after a dropped connection issues it once.
 */
export async function sendTreatAction(
  cardId: string,
  idemKey: string,
  treat: { preset: string } | { title: string; message: string; days: number | null },
): Promise<SendTreatResult> {
  const w = await who();
  if (!w) return { ok: false, error: "Signed out. Enter your PIN again." };
  const b = (await getBusiness(w.businessId))!;
  const actor = { staffId: w.staffId, owner: w.staffId == null };
  const s = rewardSettings(b);
  if (!hasFeature(b, "treats")) return { ok: false, error: "Treats are part of Premium." };
  if (!canSendTreat(s, actor)) return { ok: false, error: "Treats are switched off for staff." };
  let title: string;
  let message: string | null = null;
  let days: number | null = 30;
  if ("preset" in treat) {
    if (!s.personal.presets.includes(treat.preset)) return { ok: false, error: "That treat isn't on the list any more." };
    title = treat.preset;
  } else {
    if (!actor.owner) return { ok: false, error: "Only the owner can make a custom treat." };
    title = treat.title.trim();
    message = treat.message.trim() || null;
    days = treat.days;
    if (!title) return { ok: false, error: "Give the treat a name, e.g. Free cake." };
  }
  if (!/^[\w-]{8,64}$/.test(idemKey)) return { ok: false, error: "Please try again." };
  const r = await issueReward(b, { cardId, source: "personal", title, message, expiresInDays: days, idemKey: `till:${idemKey}` }, actor);
  if (!r) return { ok: false, error: "Card not found." };
  const c = (await getCard(cardId))!;
  const d = await notifyCustomer(b, c, message ?? `A treat from ${b.name}: ${title}`, r);
  const delivered =
    d.wallet === "apple" ? "On their Apple Wallet card" : d.wallet === "google" ? "On their Google Wallet card" : "On their card page";
  return { ok: true, card: await view(c, b), title: r.title, delivered: delivered + (d.email ? " and by email" : "") };
}

export async function undoAction(eventId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const c = await undo(b, eventId, { staffId: w.staffId, owner: w.staffId == null });
  return c ? await view(c, b) : null;
}
