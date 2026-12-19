/**
 * Who can get a message right now, and how it reaches them. Pure, so the page and the server agree.
 *
 * Limits (free channels only, no SMS/WhatsApp):
 *  - "We miss you": at most one message of any kind in the last 14 days.
 *  - Group messages (promotions/announcements): at most one message of any kind in the last 7 days.
 *  - A message to one customer: at most 2 a day (Google Wallet allows 3 alerts a day per card,
 *    and stamps use those too).
 *  - "Stop messages" on the card page always wins.
 */

export const WINBACK_GAP_DAYS = 14;
export const PROMO_GAP_DAYS = 7;
export const DIRECT_PER_DAY = 2;

/** winback = We miss you, group = sent to more than one customer, direct = one customer. */
export type MsgKind = "winback" | "group" | "direct";

export type RecipientRow = {
  id: string;
  first_name: string;
  last_visit_at: string | null;
  created_at: string;
  total_visits: number;
  wallet: "apple" | "google" | null;
  /** Verified email and said yes to offers by email. */
  email_ok: boolean;
  opted_out: boolean;
  last_messaged_at: string | null;
  /** Last "We miss you" sent to them. */
  last_winback_at?: string | null;
  /** Messages in the last 24 hours. */
  today_count: number;
  regular: boolean;
  is_new: boolean;
  nearly: boolean;
};

export type Audience = "one" | "picked" | "everyone" | "regulars" | "new" | "nearly";

export const AUDIENCES: { id: Audience; label: string; hint: string; premium: boolean }[] = [
  { id: "one", label: "One customer", hint: "A personal note to one person", premium: false },
  { id: "everyone", label: "Everyone", hint: "All customers who can get it", premium: true },
  { id: "regulars", label: "Regulars", hint: "5+ visits, seen in the last 2 months", premium: true },
  { id: "new", label: "New customers", hint: "Joined in the last 30 days", premium: true },
  { id: "nearly", label: "Close to a reward", hint: "One or two visits away", premium: true },
  { id: "picked", label: "Pick customers", hint: "Tick the people you want", premium: true },
];

export const AUDIENCE_LABEL: Record<string, string> = {
  ...Object.fromEntries(AUDIENCES.map((a) => [a.id, a.label])),
  absence: "Not been back",
};

export const isAudience = (s: unknown): s is Audience => AUDIENCES.some((a) => a.id === s);

export function inAudience(r: RecipientRow, a: Audience) {
  return a === "everyone" ? true : a === "regulars" ? r.regular : a === "new" ? r.is_new : a === "nearly" ? r.nearly : false;
}

const DAY = 86_400_000;
export const ukDay = (d: string | Date) =>
  new Date(d).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "2-digit", year: "numeric" });

export type Eligibility = { ok: boolean; why: string };

/**
 * winbackGap = the business's We miss you cooldown (14, 21 or 30 days). It applies to We miss you
 * (after any message) and to group messages (after a We miss you), so another feature can't get round it.
 */
export function eligibility(r: RecipientRow, kind: MsgKind, now: number, winbackGap = WINBACK_GAP_DAYS): Eligibility {
  if (r.opted_out) return { ok: false, why: "Turned messages off" };
  if (kind === "direct") {
    if (r.today_count >= DIRECT_PER_DAY) return { ok: false, why: "Already messaged twice today" };
    return { ok: true, why: channelText(r) };
  }
  if (r.last_winback_at && now - new Date(r.last_winback_at).getTime() < winbackGap * DAY)
    return { ok: false, why: `We miss you sent ${ukDay(r.last_winback_at)}` };
  if (r.last_messaged_at) {
    const gap = kind === "winback" ? winbackGap : PROMO_GAP_DAYS;
    if (now - new Date(r.last_messaged_at).getTime() < gap * DAY) return { ok: false, why: `Messaged ${ukDay(r.last_messaged_at)}` };
  }
  return { ok: true, why: channelText(r) };
}

/** How it will reach them. */
export function channelText(r: Pick<RecipientRow, "wallet" | "email_ok">) {
  if (r.wallet) return `${r.wallet === "apple" ? "Apple" : "Google"} Wallet${r.email_ok ? " + email" : ""}`;
  return r.email_ok ? "Email" : "Card page only";
}

/** Counts for the confirm step. */
export function channelCounts(rows: Pick<RecipientRow, "wallet" | "email_ok">[]) {
  return {
    wallet: rows.filter((r) => r.wallet).length,
    email: rows.filter((r) => r.email_ok).length,
    pageOnly: rows.filter((r) => !r.wallet && !r.email_ok).length,
  };
}

export const MESSAGE_MAX = 300;
export const personalise = (text: string, name: string) => text.replaceAll("{name}", name).trim();

export type Offer = { kind: "none" } | { kind: "bonus" } | { kind: "item"; text: string };

/** "+1 bonus stamp" on stamp cards, "+10 bonus points" on points cards (one extra visit's worth). */
export function bonusLabel(b: { mode: string; points_per_visit: number; stamps_per_visit?: number }) {
  const spv = Math.max(1, b.stamps_per_visit ?? 1);
  return b.mode === "points" ? `+${Math.max(1, b.points_per_visit)} bonus points` : spv > 1 ? `+${spv} bonus stamps` : "+1 bonus stamp";
}

export function offerLabel(o: Offer, b: { mode: string; points_per_visit: number; stamps_per_visit?: number }) {
  return o.kind === "bonus" ? bonusLabel(b) : o.kind === "item" ? o.text : null;
}


/** "12 Wallet · 3 email · 2 card page". Wallet = Apple/Google accepted the update; it can't confirm the person read it. */
export const deliveryText = (r: { on_wallet: number; emailed: number; page_only: number; email_limited: number; wallet_failed?: number }) =>
  [
    r.on_wallet && `${r.on_wallet} Wallet`,
    r.emailed && `${r.emailed} email`,
    r.page_only && `${r.page_only} card page`,
    r.wallet_failed && `${r.wallet_failed} Wallet not updated`,
    r.email_limited && `${r.email_limited} no email (daily limit)`,
  ]
    .filter(Boolean)
    .join(" · ") || "–";
