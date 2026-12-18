/**
 * "We miss you" wording and absence periods by business type. Pure, so the page and the server share it.
 * Messages are short and natural, written the way a friendly owner would text a regular.
 */

/** Absence periods (days) that make sense for each kind of business. The kind's default is always included. */
const PERIODS: Record<string, number[]> = {
  cafe: [4, 7, 14, 30],
  restaurant: [14, 21, 30, 60],
  barber: [30, 42, 60, 90],
  nails: [21, 30, 42, 60],
  beauty: [30, 42, 60, 90],
  massage: [30, 60, 90],
  drycleaner: [14, 21, 30, 60],
  carwash: [14, 30, 60],
  retail: [30, 60, 90],
  fitness: [7, 14, 30],
  other: [14, 30, 60, 90],
};

export function absencePeriods(kind: string, defaultDays: number) {
  const list = PERIODS[kind] ?? PERIODS.other;
  return [...new Set([...list, defaultDays])].sort((a, b) => a - b);
}

export function periodLabel(d: number) {
  if (d % 30 === 0) return d === 30 ? "1 month" : `${d / 30} months`;
  if (d % 7 === 0) return d === 7 ? "1 week" : `${d / 7} weeks`;
  return `${d} days`;
}

/** One natural line per business type. */
const LINE: Record<string, string> = {
  cafe: "Your usual is waiting for you.",
  restaurant: "We'd love to cook for you again.",
  barber: "Time for a fresh cut?",
  nails: "Ready for a fresh set?",
  beauty: "Time for a little treat for yourself?",
  massage: "Time to relax again?",
  drycleaner: "We're here whenever your clothes need us.",
  carwash: "Your car would love a shine.",
  retail: "Come and see what's new.",
  fitness: "Ready for your next session?",
  other: "It would be lovely to see you.",
};

export type MessageStyle = "friendly" | "short" | "offer" | "custom";
export const STYLES: { id: MessageStyle; label: string }[] = [
  { id: "friendly", label: "Friendly" },
  { id: "short", label: "Short & simple" },
  { id: "offer", label: "With an offer" },
  { id: "custom", label: "Custom message" },
];

/** {name} becomes the customer's first name when it's sent. */
export function messageFor(style: MessageStyle, shop: string, kind: string, gift: string) {
  switch (style) {
    case "friendly":
      return `Hi {name}, we've missed you at ${shop}! ${LINE[kind] ?? LINE.other} 😊`;
    case "short":
      return `Hi {name}, we miss you! See you soon at ${shop}.`;
    case "offer":
      return `Hi {name}, we miss you at ${shop}! Here's ${gift} on your next visit.`;
    case "custom":
      return "";
  }
}

/** "a bonus stamp", "10 bonus points", "free cake" for use inside a sentence. */
export function giftPhrase(offer: "bonus" | "item", bonusLabel: string, itemText: string) {
  if (offer === "bonus") return bonusLabel === "+1 bonus stamp" ? "a bonus stamp" : bonusLabel.replace(/^\+/, "");
  const t = itemText.trim();
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : "a little treat";
}

/** Enough visits to know someone's own rhythm (2+ gaps between visits). */
export const MIN_VISITS_FOR_PATTERN = 3;
