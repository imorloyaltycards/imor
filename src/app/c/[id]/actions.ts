"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getBusiness, getBusinessBySlug, getCard } from "@/lib/store";
import { checkCode, sendCode } from "@/lib/recovery";

export type CodeState = { step: "email" | "code" | "done"; email?: string; error?: string; cardId?: string; marketing?: boolean };

/** Add/verify an email on an existing card ("protect your stamps"). */
export async function protectAction(cardId: string, prev: CodeState, fd: FormData): Promise<CodeState> {
  const card = await getCard(cardId);
  if (!card) return { step: "email", error: "Card not found." };
  const b = (await getBusiness(card.business_id))!;

  if (prev.step === "email") {
    const email = String(fd.get("email") ?? "");
    const r = await sendCode(b, email, card.id);
    return r.ok ? { step: "code", email: email.trim().toLowerCase(), marketing: fd.get("marketing") === "1" } : { step: "email", error: r.error };
  }
  const ok = await checkCode(b, prev.email ?? "", String(fd.get("code") ?? ""));
  if (ok) {
    // Consent is only recorded once they've proved the email is theirs.
    const { q } = await import("@/lib/db");
    await q("update cards set marketing_ok = $2 where id = $1", [card.id, prev.marketing === true]);
    // Refer a friend: an email another card here already uses means an existing customer, not a new one.
    const { checkExistingByEmail } = await import("@/lib/referral");
    await checkExistingByEmail(b.id, card.id, prev.email ?? "");
  }
  return ok ? { step: "done" } : { ...prev, error: "That code didn't work. Check the email and try again." };
}

/** Lost/new phone: find the card by email, then hand it to this phone. */
export async function recoverAction(slug: string, prev: CodeState, fd: FormData): Promise<CodeState> {
  const b = await getBusinessBySlug(slug);
  if (!b) return { step: "email", error: "Shop not found." };
  if (prev.step === "email") {
    const email = String(fd.get("email") ?? "");
    const r = await sendCode(b, email, null);
    return r.ok ? { step: "code", email: email.trim().toLowerCase() } : { step: "email", error: r.error };
  }
  const cardId = await checkCode(b, prev.email ?? "", String(fd.get("code") ?? ""));
  if (!cardId) return { ...prev, error: "That code didn't work. Check the email and try again." };
  (await cookies()).set(`imor_card_${b.id}`, cardId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 400,
    path: "/",
  });
  return { step: "done", cardId };
}

/** "Stop messages" / "Send me offers again" on the customer's card page. */
export async function messagesAction(cardId: string, optOut: boolean) {
  const { setOptOut } = await import("@/lib/winback");
  const { revalidatePath } = await import("next/cache");
  await setOptOut(cardId, optOut);
  revalidatePath(`/c/${cardId}`);
}

// ---------- Mobile number ----------

/** Cards made before we asked for a mobile can add one (once; changing it later needs verification). */
export async function addPhoneAction(cardId: string, fd: FormData) {
  const { normaliseUkMobile } = await import("@/lib/phone");
  const { q } = await import("@/lib/db");
  const phone = normaliseUkMobile(fd.get("phone"));
  if (!phone) redirect(`/c/${cardId}?e=phone`);
  await q("update cards set phone = $2 where id = $1 and phone is null", [cardId, phone]);
  redirect(`/c/${cardId}`);
}

export async function snoozeVerifyAction(cardId: string) {
  const { q } = await import("@/lib/db");
  await q("update cards set verify_snoozed_until = now() + interval '7 days' where id = $1", [cardId]);
  redirect(`/c/${cardId}`);
}

export async function sendPhoneCodeAction(cardId: string) {
  const card = await getCard(cardId);
  if (!card) redirect("/");
  const b = (await getBusiness(card.business_id))!;
  const { sendPhoneCode } = await import("@/lib/phone-verify");
  const r = await sendPhoneCode(b, card);
  redirect(r.ok ? `/c/${cardId}/verify?sent=1` : `/c/${cardId}/verify?e=send`);
}

export async function checkPhoneCodeAction(cardId: string, fd: FormData) {
  const card = await getCard(cardId);
  if (!card) redirect("/");
  const { checkPhoneCode } = await import("@/lib/phone-verify");
  const ok = await checkPhoneCode(card, String(fd.get("code") ?? ""));
  redirect(ok ? `/c/${cardId}?verified=1` : `/c/${cardId}/verify?sent=1&e=code`);
}

// ---------- Birthday (day + month only) ----------

/** Set once by the customer. After that it's locked; the shop can correct it. */
export async function saveBirthdayAction(cardId: string, fd: FormData) {
  const { validBirthday } = await import("@/lib/occasions");
  const { q } = await import("@/lib/db");
  const day = Number(fd.get("day"));
  const month = Number(fd.get("month"));
  if (!validBirthday(day, month)) redirect(`/c/${cardId}?e=bday`);
  await q(
    `update cards set birthday_day = $2, birthday_month = $3, birthday_set_at = now(), birthday_prompt_done = true
      where id = $1 and birthday_day is null`,
    [cardId, day, month],
  );
  redirect(`/c/${cardId}?bday=1`);
}

export async function skipBirthdayAction(cardId: string) {
  const { q } = await import("@/lib/db");
  await q("update cards set birthday_prompt_done = true where id = $1", [cardId]);
  redirect(`/c/${cardId}`);
}
