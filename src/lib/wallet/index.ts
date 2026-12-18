import "server-only";
import { q } from "../db";
import type { Business, Card } from "../store";
import { addMessage, googleConfigured, updateObject, upsertClass } from "./google";
import { appleConfigured, pushUpdate } from "./apple";

/** Called after any change to a card: keeps the pass on the customer's phone in sync. Never throws. */
export async function onCardChanged(b: Business, c: Card) {
  try {
    await q("update cards set updated_at = now() where id = $1", [c.id]);
    if (c.wallet === "google" && googleConfigured()) await updateObject(b, c);
    if (c.wallet === "apple" && appleConfigured()) {
      const rows = await q<{ push_token: string }>("select push_token from apple_registrations where card_id = $1", [c.id]);
      await pushUpdate(rows.map((r) => r.push_token));
    }
  } catch (e) {
    console.error("[wallet] update failed", c.id, e);
  }
}

/** Called after the owner changes the card's look. */
export async function onBusinessChanged(b: Business) {
  try {
    if (googleConfigured()) await upsertClass(b);
    if (appleConfigured()) {
      await q("update cards set updated_at = now() where business_id = $1 and wallet = 'apple'", [b.id]);
      const rows = await q<{ push_token: string }>(
        `select r.push_token from apple_registrations r join cards c on c.id = r.card_id where c.business_id = $1`,
        [b.id],
      );
      await pushUpdate(rows.map((r) => r.push_token));
    }
  } catch (e) {
    console.error("[wallet] business update failed", b.id, e);
  }
}

/** Google Wallet notification. (Apple shows the note via the pass update itself.) */
export async function sendWalletMessage(_b: Business, c: Card, header: string, body: string) {
  if (c.wallet === "google" && googleConfigured()) await addMessage(c, header, body);
}

export { googleConfigured, appleConfigured };
