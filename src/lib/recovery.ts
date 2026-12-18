import "server-only";
import { one, q } from "./db";
import { checkSecret, hashSecret, sixDigitCode } from "./crypto";
import { sendEmail } from "./email";
import type { Business, Card } from "./store";

/**
 * "Protect your stamps": the customer adds an email after a visit or two.
 * If they lose or change phone, a one-time code sent to that email brings the
 * same card (same stamps) back on the new phone.
 */

const validEmail = (e: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;

export async function sendCode(
  b: Business,
  email: string,
  cardId: string | null,
) {
  email = email.trim().toLowerCase();
  if (!validEmail(email))
    return { ok: false as const, error: "Please check the email address." };

  // Recovery: find the card by email within this shop.
  if (!cardId) {
    const c = await one<Card>(
      "select * from cards where business_id = $1 and lower(email) = $2 and email_verified order by created_at desc limit 1",
      [b.id, email],
    );
    // Don't reveal whether the email exists; just say a code was sent.
    if (!c) return { ok: true as const };
    cardId = c.id;
  }

  // Simple throttle: at most 5 codes per card per hour.
  const recent = await one<{ n: number }>(
    "select count(*)::int as n from email_codes where card_id = $1 and expires_at > now() - interval '45 minutes'",
    [cardId],
  );
  if ((recent?.n ?? 0) >= 5)
    return {
      ok: false as const,
      error: "Too many tries. Please wait a little while.",
    };

  const firstName = (
    await one<{ first_name: string }>(
      "select first_name from cards where id = $1",
      [cardId],
    )
  )?.first_name;
  const code = sixDigitCode();
  await q(
    "insert into email_codes (card_id, email, code_hash, expires_at) values ($1, $2, $3, now() + interval '15 minutes')",
    [cardId, email, hashSecret(code)],
  );
  try {
    const { cardCodeEmail } = await import("./security-emails");
    const { learnAppUrl } = await import("./url");
    const m = cardCodeEmail({
      appUrl: await learnAppUrl(),
      business: b,
      firstName,
      code,
      minutes: 15,
    });
    await sendEmail(email, m.subject, m.text, {
      html: m.html,
      fromName: `${b.name} via iMor`,
    });
  } catch (e) {
    console.error("[email] code email failed:", e);
    return {
      ok: false as const,
      error:
        "We couldn't send the email just now. Please try again in a minute.",
    };
  }
  return { ok: true as const };
}

/** Returns the card id the code unlocks, or null. */
export async function checkCode(
  b: Business,
  email: string,
  code: string,
): Promise<string | null> {
  email = email.trim().toLowerCase();
  const rows = await q<{
    id: string;
    card_id: string;
    code_hash: string;
    attempts: number;
  }>(
    `select ec.id, ec.card_id, ec.code_hash, ec.attempts from email_codes ec
       join cards c on c.id = ec.card_id
      where c.business_id = $1 and ec.email = $2 and not ec.used and ec.expires_at > now()
      order by ec.expires_at desc limit 3`,
    [b.id, email],
  );
  for (const r of rows) {
    if (r.attempts >= 5) continue;
    if (checkSecret(code.trim(), r.code_hash)) {
      await q("update email_codes set used = true where id = $1", [r.id]);
      await q(
        "update cards set email = $2, email_verified = true where id = $1",
        [r.card_id, email],
      );
      return r.card_id;
    }
    await q("update email_codes set attempts = attempts + 1 where id = $1", [
      r.id,
    ]);
  }
  return null;
}
