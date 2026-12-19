"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { q } from "@/lib/db";
import { checkSecret } from "@/lib/crypto";
import { learnAppUrl } from "@/lib/url";
import { clearStaff, getOwner, getActiveStaff, setStaffSession } from "@/lib/session";
import { getDevice, setLocked, consumeSetup } from "@/lib/devices";
import { withDevice } from "@/lib/actor";
import { trackNow } from "@/lib/metrics";
import { checkCard, checkScan, confirmStamp, getBusiness, getBusinessBySlug, getCard, redeem, stamp, stampExtra, undo, type Business, type Card, type ScanResult } from "@/lib/store";
import { hasFeature } from "@/lib/plan";
import { availableRewards, canSendTreat, issueReward, redeemReward, rewardLine, rewardSettings } from "@/lib/rewards";
import { notifyCustomer } from "@/lib/notify";
import { onCardChanged } from "@/lib/wallet";
import { qualifyText } from "@/lib/qualify";
import { normaliseUkMobile } from "@/lib/phone";
import { SignJWT, jwtVerify } from "jose";
import { sessionKey } from "@/lib/session";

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

/**
 * Staff approval mode: the scan found the card and it can take a stamp, but nothing is added until staff
 * check the purchase and tap "Confirm & add". The ticket proves the card was really scanned (5 minutes).
 */
export type ConfirmView = { ok: null; card: StaffCardView; ticket: string; condition: string; terms: string | null };
export type ScanReply = ScanView | ConfirmView;

const TICKET_MINUTES = 5;
async function scanTicket(cardId: string, businessId: string) {
  return new SignJWT({ k: "scan", c: cardId, b: businessId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TICKET_MINUTES}m`)
    .sign(await sessionKey());
}
async function readTicket(ticket: string, businessId: string): Promise<{ cardId: string; at: Date } | null> {
  try {
    const { payload } = await jwtVerify(ticket, await sessionKey());
    return payload.k === "scan" && payload.b === businessId && typeof payload.c === "string" && payload.iat
      ? { cardId: payload.c, at: new Date(payload.iat * 1000) }
      : null;
  } catch {
    return null;
  }
}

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

/**
 * Who is using the till: a signed-in staff member (optionally on a shared device), a shared counter
 * device on its own, or the owner (who can always stamp). A locked device acts as nobody.
 */
type Who = { businessId: string; staffId: string | null; deviceId: string | null; owner: boolean };
async function who(): Promise<Who | null> {
  const s = await getActiveStaff();
  const d = await getDevice();
  if (s) return { businessId: s.businessId, staffId: s.staffId, deviceId: d && d.businessId === s.businessId && !d.locked ? d.deviceId : null, owner: false };
  if (d) return d.locked ? null : { businessId: d.businessId, staffId: null, deviceId: d.deviceId, owner: false };
  const o = await getOwner();
  if (o?.businessId) return { businessId: o.businessId, staffId: null, deviceId: null, owner: true };
  return null;
}

const PIN_FAILS_PER_15_MIN = 10;

/** Who is guessing: a hash of the caller's IP (the raw address is never stored). */
async function callerKey() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return "ip:" + createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

/**
 * Find the active staff member with this PIN. Wrong PINs are slowed down and counted per caller:
 * after 10 wrong PINs in 15 minutes that caller gets no more tries (a 4-digit PIN can't be guessed).
 */
async function staffByPin(businessId: string, pin: string): Promise<{ id: string; name: string } | { locked: true } | null> {
  const who = await callerKey();
  const [{ n }] = await q<{ n: number }>(
    `select count(*)::int n from metrics where business_id = $1 and kind = 'pin_failed' and detail = $2 and created_at > now() - interval '15 minutes'`,
    [businessId, who],
  );
  if (n >= PIN_FAILS_PER_15_MIN) return { locked: true };
  const staff = /^\d{4}$/.test(pin)
    ? await q<{ id: string; name: string; pin_hash: string }>("select id, name, pin_hash from staff where business_id = $1 and active", [businessId])
    : [];
  const match = staff.find((x) => checkSecret(pin, x.pin_hash)) ?? null;
  if (!match) {
    await trackNow("pin_failed", businessId, null, who);
    await new Promise((r) => setTimeout(r, 800));
    return null;
  }
  return { id: match.id, name: match.name };
}
const TOO_MANY = "Too many wrong PINs. Try again in 15 minutes.";

/**
 * Sensitive actions on a shared device (undo, sending a treat) need a personal PIN.
 * Returns the person to record the action against, or why it can't go ahead.
 */
async function personFor(w: Who, pin: string | undefined): Promise<{ staffId: string | null } | { pinRequired: true; error?: string }> {
  if (!w.deviceId || w.staffId) return { staffId: w.staffId };
  if (!pin) return { pinRequired: true };
  const m = await staffByPin(w.businessId, pin);
  if (m && "locked" in m) return { pinRequired: true, error: TOO_MANY };
  return m ? { staffId: m.id } : { pinRequired: true, error: "Wrong PIN" };
}

export async function pinLogin(slug: string, _prev: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  const pin = String(fd.get("pin") ?? "");
  const b = await getBusinessBySlug(slug);
  if (!b) return { error: "Wrong PIN" };
  const match = await staffByPin(b.id, pin);
  if (match && "locked" in match) return { error: TOO_MANY };
  if (!match) return { error: "Wrong PIN" };
  await setStaffSession({ staffId: match.id, businessId: b.id, name: match.name });
  redirect("/staff");
}

export async function staffLogout() {
  await clearStaff();
  redirect("/staff");
}

/** typed = the card code was typed in by hand: like a phone lookup, nothing is added until staff confirm. */
export async function scanAction(raw: string, typed = false): Promise<ScanReply> {
  await learnAppUrl();
  const w = await who();
  if (!w) return { ok: false, error: "signed_out" };
  const b = (await getBusiness(w.businessId))!;
  if (b.approval_mode === "staff" || typed) {
    return withDevice(w.deviceId, async () => {
      const r = await checkScan(b, raw, w.staffId);
      if (!r.ok) return toView(r, b);
      return {
        ok: null,
        card: await view(r.card, b),
        ticket: await scanTicket(r.card.id, b.id),
        condition: qualifyText(b),
        terms: b.programme_terms?.trim() || null,
      };
    });
  }
  return withDevice(w.deviceId, async () => toView(await stamp(b, raw, w.staffId), b));
}

export type LookupMatch = { firstName: string; last4: string; reply: ScanReply };
export type LookupResult = { ok: true; matches: LookupMatch[] } | { ok: false; error: string } | { pinRequired: true; error?: string };

const LOOKUP_PER_10_MIN = 10;

/**
 * Phone-number lookup, for when a customer can't show their card. Never adds anything by itself:
 * staff see the first name + last 4 digits, then "Confirm & add" as in staff approval.
 * Personal PIN on a shared device, rate-limited per person/device, and every lookup is logged.
 */
export async function lookupAction(raw: string, pin?: string): Promise<LookupResult> {
  const w = await who();
  if (!w) return { ok: false, error: "Signed out. Enter your PIN again." };
  const phone = normaliseUkMobile(raw);
  if (!phone) return { ok: false, error: "Enter their full UK mobile number, e.g. 07700 900123." };
  const person = await personFor(w, pin);
  if ("pinRequired" in person) return person;
  const [{ n }] = await q<{ n: number }>(
    `select count(*)::int n from metrics where business_id = $1 and kind = 'phone_lookup' and created_at > now() - interval '10 minutes'
       and staff_id is not distinct from $2 and device_id is not distinct from $3`,
    [w.businessId, person.staffId, w.deviceId],
  );
  if (n >= LOOKUP_PER_10_MIN) return { ok: false, error: "Too many lookups. Try again in a few minutes, or scan their card." };
  const b = (await getBusiness(w.businessId))!;
  const cards = await q<Card>("select * from cards where business_id = $1 and phone = $2 order by created_at limit 5", [b.id, phone]);
  const last4 = phone.slice(-4);
  return withDevice(w.deviceId, async () => {
    await trackNow("phone_lookup", b.id, cards.length === 1 ? cards[0].id : null, `matches:${cards.length} ending:${last4}`, person.staffId);
    if (!cards.length) return { ok: false as const, error: `No card with a mobile ending ${last4}. Check the number, or ask them to join.` };
    const matches: LookupMatch[] = [];
    for (const c of cards) {
      const r = await checkCard(b, c, person.staffId);
      const reply: ScanReply = r.ok
        ? { ok: null, card: await view(c, b), ticket: await scanTicket(c.id, b.id), condition: qualifyText(b), terms: b.programme_terms?.trim() || null }
        : await toView(r, b);
      matches.push({ firstName: c.first_name, last4, reply });
    }
    return { ok: true as const, matches };
  });
}

/** Staff approval mode: "Confirm & add stamp/points" after checking the purchase. Limits are checked again here. */
export async function confirmScanAction(ticket: string): Promise<ScanView> {
  const w = await who();
  if (!w) return { ok: false, error: "signed_out" };
  const b = (await getBusiness(w.businessId))!;
  const t = await readTicket(ticket, b.id);
  if (!t) return { ok: false, error: "expired_code" };
  return withDevice(w.deviceId, async () => toView(await confirmStamp(b, t.cardId, w.staffId, t.at), b));
}

/** "+1": another stamp for the same purchase, e.g. coffees bought for friends. */
export async function extraStampAction(cardId: string): Promise<ScanView> {
  const w = await who();
  if (!w) return { ok: false, error: "signed_out" };
  const b = (await getBusiness(w.businessId))!;
  return withDevice(w.deviceId, async () => toView(await stampExtra(b, cardId, w.staffId), b));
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
  const r = await withDevice(w.deviceId, () => redeem(b, cardId, w.staffId));
  return r ? { card: await view(r.card, b), eventId: r.eventId } : null;
}

/** Staff hand over a treat (after one confirm tap). Marked used on the server straight away; works only once. */
export async function giveTreatAction(rewardId: string) {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const r = await withDevice(w.deviceId, () => redeemReward(b, rewardId, { staffId: w.staffId, owner: w.owner }));
  if (!r) return { ok: false as const, error: "This treat was already used or has expired." };
  const c = (await getCard(r.card_id))!;
  await onCardChanged(b, c); // refresh their Wallet card so the treat disappears
  return { ok: true as const, card: await view(c, b), title: r.title };
}

export type SendTreatResult =
  | { ok: true; card: StaffCardView; title: string; delivered: string }
  | { ok: false; error: string; pinRequired?: boolean };

/**
 * "Send a treat" from the till: a preset (staff, if the owner allows it) or a custom treat (owner only).
 * idemKey comes from the screen, so a double tap or a retry after a dropped connection issues it once.
 */
export async function sendTreatAction(
  cardId: string,
  idemKey: string,
  treat: { preset: string } | { title: string; message: string; days: number | null },
  pin?: string,
): Promise<SendTreatResult> {
  const w = await who();
  if (!w) return { ok: false, error: "Signed out. Enter your PIN again." };
  const b = (await getBusiness(w.businessId))!;
  const person = await personFor(w, pin);
  if ("pinRequired" in person) return { ok: false, pinRequired: true, error: person.error ?? "Enter your staff PIN to send a treat." };
  const actor = { staffId: person.staffId, owner: w.owner };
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
  const r = await withDevice(w.deviceId, () =>
    issueReward(b, { cardId, source: "personal", title, message, expiresInDays: days, idemKey: `till:${idemKey}` }, actor),
  );
  if (!r) return { ok: false, error: "Card not found." };
  const c = (await getCard(cardId))!;
  const d = await notifyCustomer(b, c, message ?? `A treat from ${b.name}: ${title}`, r);
  const delivered =
    d.wallet === "apple" ? "On their Apple Wallet card" : d.wallet === "google" ? "On their Google Wallet card" : "On their card page";
  return { ok: true, card: await view(c, b), title: r.title, delivered: delivered + (d.email ? " and by email" : "") };
}

/** Undo needs a personal PIN on a shared device. */
export async function undoAction(eventId: string, pin?: string): Promise<{ card: StaffCardView | null } | { pinRequired: true; error?: string } | null> {
  const w = await who();
  if (!w) return null;
  const b = (await getBusiness(w.businessId))!;
  const person = await personFor(w, pin);
  if ("pinRequired" in person) return person;
  const c = await withDevice(w.deviceId, () => undo(b, eventId, { staffId: person.staffId, owner: w.owner }));
  return { card: c ? await view(c, b) : null };
}

/** Lock a shared device (e.g. leaving the counter). Any staff PIN unlocks it. */
export async function lockDeviceAction() {
  const d = await getDevice();
  if (d) {
    await setLocked(d.businessId, d.deviceId, true);
    await clearStaff();
  }
  redirect("/staff");
}

export async function unlockDeviceAction(_prev: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  const d = await getDevice();
  if (!d) redirect("/staff");
  const o = await getOwner();
  const ownerHere = o?.businessId === d.businessId;
  if (!ownerHere) {
    const m = await staffByPin(d.businessId, String(fd.get("pin") ?? ""));
    if (m && "locked" in m) return { error: TOO_MANY };
    if (!m) return { error: "Wrong PIN" };
    await withDevice(d.deviceId, async () => trackNow("device_unlock", d.businessId, null, null, m.id));
  }
  await setLocked(d.businessId, d.deviceId, false);
  redirect("/staff");
}

/** Shared device with personal sign-in: hand over to the next person. The device stays authorised. */
export async function switchStaffAction() {
  const s = await getActiveStaff();
  const b = s ? await getBusiness(s.businessId) : null;
  await clearStaff();
  redirect(b ? `/staff/${b.slug}` : "/staff");
}

/** First-time setup of a shared device from the owner's one-time link. */
export async function claimSetupAction(token: string) {
  await clearStaff();
  const d = await consumeSetup(token);
  redirect(d ? "/staff" : `/staff/setup/${encodeURIComponent(token)}?e=used`);
}

/** Owner signed in on a locked device: unlock without a PIN. */
export async function ownerUnlockAction() {
  await unlockDeviceAction({}, new FormData());
}
