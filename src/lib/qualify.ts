/** What counts as a qualifying purchase, in plain words for staff and customers. Pure. */
type Q = { qualify_kind?: string | null; qualify_item?: string | null; qualify_min_pence?: number | null; programme_terms?: string | null };

export const pounds = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;

export function qualifyText(b: Q): string {
  if (b.qualify_kind === "item" && b.qualify_item)
    return b.qualify_min_pence ? `${b.qualify_item}, spend ${pounds(b.qualify_min_pence)} or more` : `${b.qualify_item} only`;
  if (b.qualify_kind === "min_spend" && b.qualify_min_pence) return `Spend ${pounds(b.qualify_min_pence)} or more`;
  return "Any purchase";
}

/** Has the owner set a condition staff need to check? Then Staff approval is recommended. */
export const hasCondition = (b: Q) => (b.qualify_kind === "item" && !!b.qualify_item) || (b.qualify_kind === "min_spend" && !!b.qualify_min_pence);

/** One line for cards, join page and passes, e.g. "Hot drinks only. One stamp per visit." */
export function termsLine(b: Q): string | null {
  const parts = [hasCondition(b) ? qualifyText(b) : null, b.programme_terms?.trim() || null].filter(Boolean);
  return parts.length ? parts.join(". ").replace(/\.\./g, ".") : null;
}
