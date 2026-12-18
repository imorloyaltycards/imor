import "server-only";
import { one, q, type Q } from "./db";

/**
 * Platform-wide switches, set by iMor's super-admin (not by shops).
 *
 * phone_verification: customer mobile verification by one-time code (Asif, 18 Dec 2026).
 *   Off for the Larks pilot. When switched on:
 *   - new customers verify their number when they join (if a text provider is set up);
 *   - existing customers see "Let's keep your rewards safe" on their card for `transitionDays`
 *     ("Remind me later" hides it for a week). They keep collecting and using stamps either way;
 *   - refer-a-friend rewards wait until both numbers are verified.
 */
export type PhoneVerification = {
  enabled: boolean;
  channel: "sms" | "whatsapp";
  transitionDays: number;
  enabledAt: string | null;
};

const DEFAULT: PhoneVerification = { enabled: false, channel: "sms", transitionDays: 90, enabledAt: null };

/** Pass `t` when called inside a transaction (never open a second connection mid-transaction). */
export async function phoneVerification(t?: Q): Promise<PhoneVerification> {
  const sqlText = "select value from platform_settings where key = 'phone_verification'";
  const r = t ? (await t<{ value: unknown }>(sqlText))[0] : await one<{ value: unknown }>(sqlText).catch(() => null);
  let v = r?.value ?? {};
  if (typeof v === "string") v = JSON.parse(v);
  return { ...DEFAULT, ...(v as Partial<PhoneVerification>) };
}

export async function setPhoneVerification(v: PhoneVerification, by: string) {
  await q(
    `insert into platform_settings (key, value, updated_by) values ('phone_verification', ($1::text)::jsonb, $2)
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [JSON.stringify(v), by],
  );
}

/** Is a text provider set up? Without one, codes are only written to the server log (dev/preview). */
export const textProviderReady = () => Boolean(process.env.SMS_PROVIDER);
