import "server-only";
import { one } from "./db";
import type { Business, Card } from "./store";
import { rewardLine, type Reward } from "./rewards";
import { onCardChanged, sendWalletMessage } from "./wallet";
import { sendEmail } from "./email";
import { appUrl } from "./url";

export type Delivery = {
  wallet: "apple" | "google" | null;
  /** Apple/Google accepted the update (the phone may still be off, or have notifications turned off). */
  walletOk: boolean;
  email: boolean;
  /** Why no email went: "daily_limit" (iMor's free email allowance for today is used up) or "failed". */
  emailNote: string | null;
};

/**
 * Marketing emails per UTC day across all of iMor. Resend's free plan allows 100 emails a day in total,
 * so we keep the rest for sign-in and reset codes. Set MARKETING_EMAILS_PER_DAY to change.
 */
export const marketingEmailsPerDay = () => Math.max(0, Number(process.env.MARKETING_EMAILS_PER_DAY ?? 60) || 0);

/** Take one email from today's allowance. False when it's used up. */
async function reserveEmail(): Promise<boolean> {
  const limit = marketingEmailsPerDay();
  const r = await one<{ n: number }>(
    `insert into email_quota (day, n) values ((now() at time zone 'UTC')::date, 1)
     on conflict (day) do update set n = email_quota.n + 1 where email_quota.n < $1
     returning n`,
    [limit],
  );
  return Boolean(r) && limit > 0;
}

/**
 * Tell a customer about a note or treat from the shop, using free channels only:
 * 1. Their Wallet card is refreshed (Apple shows changed fields on the lock screen; Google gets a message).
 *    Customers can switch these off with "Stop messages" on their card page.
 * 2. Email, only if they ticked "happy to get offers by email". Sent as "<Shop> via iMor",
 *    replies go to the owner, and every email has a one-tap unsubscribe link.
 * Never throws: the treat is already safely saved, so a failed delivery only means it shows next time.
 */
export async function notifyCustomer(
  b: Business,
  c: Card,
  message: string,
  reward: Reward | null,
  opts: { alert?: boolean } = {},
): Promise<Delivery> {
  const alert = opts.alert ?? true;
  const out: Delivery = { wallet: null, walletOk: false, email: false, emailNote: null };
  try {
    const synced = await onCardChanged(b, c);
    if (c.wallet && !c.messages_opt_out) {
      out.wallet = c.wallet;
      out.walletOk = synced;
      if (c.wallet === "google") {
        const r = await sendWalletMessage(b, c, reward ? `🎁 ${reward.title}` : b.name, message, alert);
        out.walletOk = r === "alert" || r === "quiet";
      }
    }
  } catch (e) {
    console.error("[notify] wallet", c.id, e);
  }
  try {
    if (c.email && c.email_verified && c.marketing_ok && !c.messages_opt_out && !(await reserveEmail())) {
      out.emailNote = "daily_limit";
    } else if (c.email && c.email_verified && c.marketing_ok && !c.messages_opt_out) {
      const owner = await one<{ email: string }>("select email from owners where business_id = $1 order by created_at limit 1", [b.id]);
      const unsub = `${appUrl()}/c/${c.id}/email-off`;
      await sendEmail(
        c.email,
        reward ? `${b.name}: a treat for you 🎁` : `${b.name}: ${message.split(/[.!?]/)[0].slice(0, 60)}`,
        [
          message,
          reward ? `\n🎁 ${rewardLine(reward)}. Just show your card at the counter.` : "",
          `\nYour card: ${appUrl()}/c/${c.id}`,
          `\n---\nYou're getting this because you said yes to offers from ${b.name}. Stop these emails: ${unsub}`,
        ].join("\n"),
        { fromName: `${b.name} via iMor`, replyTo: owner?.email, unsubscribeUrl: unsub },
      );
      out.email = true;
    }
  } catch (e) {
    console.error("[notify] email", c.id, e);
    out.emailNote = "failed";
  }
  return out;
}
