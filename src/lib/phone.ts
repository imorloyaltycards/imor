/**
 * UK mobile numbers. Accepts "07700 900123", "+44 7700 900123", "447700900123", "(07700) 900-123".
 * Returns E.164 (+447700900123) or null.
 */
export function normaliseUkMobile(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const d = raw.replace(/[\s()\-.]/g, "");
  const m = d.match(/^(?:\+44|0044|44|0)(7\d{9})$/);
  return m ? `+44${m[1]}` : null;
}

/** +447700900123 -> 07700 900123 */
export function prettyUkMobile(e164: string | null) {
  if (!e164) return "";
  const n = e164.replace(/^\+44/, "0");
  return `${n.slice(0, 5)} ${n.slice(5)}`;
}

/** 07700 •••123, for places where the full number isn't needed. */
export function maskedMobile(e164: string | null) {
  if (!e164) return "";
  const p = prettyUkMobile(e164);
  return `${p.slice(0, 5)} •••${p.slice(-3)}`;
}
