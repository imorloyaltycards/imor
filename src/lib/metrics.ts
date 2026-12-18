import "server-only";
import { q } from "./db";
import { background } from "./background";

export type MetricKind = "join_page_view" | "card_view" | "wallet_google" | "wallet_apple" | "scan_failed";

/**
 * Record a funnel/speed event (enrol time, wallet-save rate, failed scans) for the
 * Larks case study. Never blocks or breaks the page.
 */
export function track(kind: MetricKind, businessId: string | null, cardId: string | null = null, detail: string | null = null, staffId: string | null = null) {
  background(async () => {
    try {
      await q("insert into metrics (business_id, card_id, kind, detail, staff_id) values ($1,$2,$3,$4,$5)", [businessId, cardId, kind, detail, staffId]);
    } catch (e) {
      console.error("[metrics]", e);
    }
  });
}

/** Same, but waits for it (used where a check right after needs to see it). */
export async function trackNow(kind: MetricKind, businessId: string | null, cardId: string | null = null, detail: string | null = null, staffId: string | null = null) {
  try {
    await q("insert into metrics (business_id, card_id, kind, detail, staff_id) values ($1,$2,$3,$4,$5)", [businessId, cardId, kind, detail, staffId]);
  } catch (e) {
    console.error("[metrics]", e);
  }
}
