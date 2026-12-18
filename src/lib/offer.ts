/** The card's "we miss you" offer, if it hasn't expired. Pure, so wallet code can use it without importing the store. */
export function activeOffer(c: { offer_text: string | null; offer_bonus: number; offer_expires_at: string | Date | null }) {
  return c.offer_text && c.offer_expires_at && new Date(c.offer_expires_at).getTime() > Date.now()
    ? { text: c.offer_text, bonus: c.offer_bonus, expires: new Date(c.offer_expires_at) }
    : null;
}
