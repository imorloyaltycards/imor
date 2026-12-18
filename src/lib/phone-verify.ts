import "server-only";
import { one, q } from "./db";
import { checkSecret, hashSecret, sixDigitCode } from "./crypto";
import type { Business, Card } from "./store";
import { phoneVerification, textProviderReady } from "./platform";

/**
 * Mobile verification by one-time code (built for later; switched off at platform level for the pilot).
 * Verifying only marks THIS card's number as verified. It never merges cards or moves stamps between cards,
 * even if another card has the same number. Duplicates go through recovery instead.
 */

async function sendText(phone: string, channel: "sms" | "whatsapp", text: string) {
  if (!textProviderReady()) {
    console.log(`\n[${channel}:dev] to=${phone}\n${text}\n`);
    return;
  }
  // Provider (e.g. Twilio / WhatsApp Business) gets wired in here when verification goes live.
  throw new Error(`Text provider ${process.env.SMS_PROVIDER} not wired in yet`);
}

export async function sendPhoneCode(b: Business, c: Card) {
  if (!c.phone) return { ok: false as const, error: "Add your mobile number first." };
  const v = await phoneVerification();
  const recent = await one<{ n: number }>(
    "select count(*)::int as n from phone_codes where card_id = $1 and expires_at > now() - interval '45 minutes'",
    [c.id],
  );
  if ((recent?.n ?? 0) >= 5) return { ok: false as const, error: "Too many tries. Please wait a little while." };
  const code = sixDigitCode();
  await q(
    "insert into phone_codes (card_id, phone, channel, code_hash, expires_at) values ($1,$2,$3,$4, now() + interval '10 minutes')",
    [c.id, c.phone, v.channel, hashSecret(code)],
  );
  try {
    await sendText(c.phone, v.channel, `${code} is your ${b.name} card code. It works for 10 minutes.`);
  } catch (e) {
    console.error("[phone-verify]", e);
    return { ok: false as const, error: "We couldn't send a text just now. Please try later." };
  }
  return { ok: true as const };
}

export async function checkPhoneCode(c: Card, code: string) {
  const rows = await q<{ id: string; phone: string; channel: "sms" | "whatsapp"; code_hash: string; attempts: number }>(
    `select id, phone, channel, code_hash, attempts from phone_codes
      where card_id = $1 and not used and expires_at > now() order by expires_at desc limit 3`,
    [c.id],
  );
  for (const r of rows) {
    if (r.attempts >= 5 || r.phone !== c.phone) continue;
    if (checkSecret(code.trim(), r.code_hash)) {
      await q("update phone_codes set used = true where id = $1", [r.id]);
      await q("update cards set phone_verified = true, phone_verified_at = now(), phone_verify_method = $2 where id = $1", [c.id, r.channel]);
      return true;
    }
    await q("update phone_codes set attempts = attempts + 1 where id = $1", [r.id]);
  }
  return false;
}

/** Should this card see "Let's keep your rewards safe"? */
export async function shouldPromptVerify(c: Card) {
  const v = await phoneVerification();
  if (!v.enabled || c.phone_verified || !c.phone) return false;
  if (c.verify_snoozed_until && new Date(c.verify_snoozed_until) > new Date()) return false;
  return true;
}
